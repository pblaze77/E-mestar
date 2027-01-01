using ERez.Api.Data;
using ERez.Api.Dtos;
using ERez.Api.Models;
using ERez.Api.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace ERez.Tests;

/// <summary>Vrijeme koje test pomiče ručno.</summary>
public class ManualTime : TimeProvider
{
    public DateTimeOffset Now { get; set; } = new(2026, 12, 14, 10, 0, 0, TimeSpan.Zero);
    public override DateTimeOffset GetUtcNow() => Now;
    public void Advance(TimeSpan by) => Now += by;
}

public class AuthServiceTests
{
    private readonly AppDbContext _db;
    private readonly ManualTime _time = new();
    private readonly AuthService _auth;
    private readonly User _user;

    public AuthServiceTests()
    {
        _db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Jwt:Key"] = "testni-kljuc-koji-ima-vise-od-32-znaka",
            ["Jwt:Issuer"] = "ERez",
            ["Jwt:Audience"] = "ERez.Web",
            ["Auth:RefreshTokenDays"] = "14"
        }).Build();
        _auth = new AuthService(_db, new TokenService(config, _time), _time, config);
        _user = new User
        {
            Email = "ana@t.hr", FirstName = "Ana", LastName = "H", City = "Zagreb", Role = UserRole.Client,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword("Lozinka123!", 4)
        };
        _db.Users.Add(_user);
        _db.SaveChanges();
    }

    [Fact]
    public async Task Login_ReturnsShortLivedAccessToken_AndRefreshToken()
    {
        var r = await _auth.LoginAsync(" ANA@t.hr ", "Lozinka123!");
        Assert.Equal(_time.Now.UtcDateTime.AddMinutes(15), r.ExpiresAt);
        Assert.False(string.IsNullOrEmpty(r.RefreshToken));
        var stored = await _db.RefreshTokens.SingleAsync();
        Assert.NotEqual(r.RefreshToken, stored.TokenHash); // u bazi je samo sažetak
    }

    [Fact]
    public async Task WrongPasswords_NeverLockAccount()
    {
        for (int i = 0; i < 20; i++)
            Assert.Equal(401, (await Assert.ThrowsAsync<BusinessRuleException>(() => _auth.LoginAsync("ana@t.hr", "kriva"))).StatusCode);
        Assert.Equal(_user.Id, (await _auth.LoginAsync("ana@t.hr", "Lozinka123!")).User.Id);
    }

    [Fact]
    public async Task Refresh_RotatesToken()
    {
        var first = await _auth.LoginAsync("ana@t.hr", "Lozinka123!");
        var second = await _auth.RefreshAsync(first.RefreshToken);
        Assert.NotEqual(first.RefreshToken, second.RefreshToken);

        var old = await _db.RefreshTokens.SingleAsync(t => t.TokenHash == AuthService.Hash(first.RefreshToken));
        Assert.NotNull(old.RevokedAt);
        Assert.Equal(AuthService.Hash(second.RefreshToken), old.ReplacedByHash);
    }

    [Fact]
    public async Task ReusingRevokedToken_RevokesWholeSession()
    {
        var first = await _auth.LoginAsync("ana@t.hr", "Lozinka123!");
        var second = await _auth.RefreshAsync(first.RefreshToken);
        var third = await _auth.RefreshAsync(second.RefreshToken);

        _time.Advance(TimeSpan.FromMinutes(5));
        await Assert.ThrowsAsync<BusinessRuleException>(() => _auth.RefreshAsync(first.RefreshToken));
        // i token koji je zakoniti korisnik dobio nakon rotacije više ne vrijedi
        await Assert.ThrowsAsync<BusinessRuleException>(() => _auth.RefreshAsync(third.RefreshToken));
    }

    [Fact]
    public async Task LostRefreshResponse_DoesNotEndSession()
    {
        var phone = await _auth.LoginAsync("ana@t.hr", "Lozinka123!");
        var other = await _auth.LoginAsync("ana@t.hr", "Lozinka123!");
        await _auth.RefreshAsync(phone.RefreshToken); // odgovor nije stigao do mobitela

        _time.Advance(TimeSpan.FromHours(3));
        var renewed = await _auth.RefreshAsync(phone.RefreshToken);
        _time.Advance(TimeSpan.FromHours(3));
        Assert.Equal(_user.Id, (await _auth.RefreshAsync(renewed.RefreshToken)).User.Id);
        Assert.Equal(_user.Id, (await _auth.RefreshAsync(other.RefreshToken)).User.Id); // ostali uređaji ostaju prijavljeni
    }

    [Fact]
    public async Task StolenOldToken_IsDetected_WhenOwnerReturns()
    {
        var first = await _auth.LoginAsync("ana@t.hr", "Lozinka123!");
        var owner = await _auth.RefreshAsync(first.RefreshToken);
        _time.Advance(TimeSpan.FromMinutes(5));
        var thief = await _auth.RefreshAsync(first.RefreshToken);

        _time.Advance(TimeSpan.FromMinutes(5));
        await Assert.ThrowsAsync<BusinessRuleException>(() => _auth.RefreshAsync(owner.RefreshToken));
        await Assert.ThrowsAsync<BusinessRuleException>(() => _auth.RefreshAsync(thief.RefreshToken));
    }

    [Fact]
    public async Task OldToken_AfterLogout_IsRejected()
    {
        var first = await _auth.LoginAsync("ana@t.hr", "Lozinka123!");
        var second = await _auth.RefreshAsync(first.RefreshToken);
        await _auth.LogoutAsync(second.RefreshToken);
        await Assert.ThrowsAsync<RecentlyRefreshedException>(() => _auth.RefreshAsync(first.RefreshToken));
        _time.Advance(TimeSpan.FromMinutes(5));
        await Assert.ThrowsAsync<BusinessRuleException>(() => _auth.RefreshAsync(first.RefreshToken));
    }

    [Fact]
    public async Task ConcurrentRefresh_WithinGrace_DoesNotEndSession()
    {
        var first = await _auth.LoginAsync("ana@t.hr", "Lozinka123!");
        var second = await _auth.RefreshAsync(first.RefreshToken);

        _time.Advance(TimeSpan.FromSeconds(2));
        var sameTime = await _auth.RefreshAsync(first.RefreshToken); // druga kartica, isti kolačić
        Assert.Equal(_user.Id, (await _auth.RefreshAsync(second.RefreshToken)).User.Id);
        Assert.Equal(_user.Id, (await _auth.RefreshAsync(sameTime.RefreshToken)).User.Id);
        await Assert.ThrowsAsync<RecentlyRefreshedException>(() => _auth.RefreshAsync(first.RefreshToken));
    }

    [Fact]
    public async Task ExpiredRefreshToken_IsRejected()
    {
        var r = await _auth.LoginAsync("ana@t.hr", "Lozinka123!");
        _time.Advance(TimeSpan.FromDays(15));
        Assert.Equal(401, (await Assert.ThrowsAsync<BusinessRuleException>(() => _auth.RefreshAsync(r.RefreshToken))).StatusCode);
    }

    [Fact]
    public async Task Logout_RevokesToken()
    {
        var r = await _auth.LoginAsync("ana@t.hr", "Lozinka123!");
        await _auth.LogoutAsync(r.RefreshToken);
        await Assert.ThrowsAsync<BusinessRuleException>(() => _auth.RefreshAsync(r.RefreshToken));
        await _auth.LogoutAsync("nepostojeci"); // ne baca iznimku
    }

    [Fact]
    public async Task RevokeAll_EndsSessionsOnAllDevices()
    {
        var web = await _auth.LoginAsync("ana@t.hr", "Lozinka123!");
        var phone = await _auth.LoginAsync("ana@t.hr", "Lozinka123!");
        await _auth.RevokeAllAsync(_user.Id);
        await Assert.ThrowsAsync<BusinessRuleException>(() => _auth.RefreshAsync(web.RefreshToken));
        await Assert.ThrowsAsync<BusinessRuleException>(() => _auth.RefreshAsync(phone.RefreshToken));
    }

    [Fact]
    public async Task UnknownEmail_Returns401()
    {
        Assert.Equal(401, (await Assert.ThrowsAsync<BusinessRuleException>(() => _auth.LoginAsync("nema@t.hr", "x"))).StatusCode);
    }
}

/// <summary>Otkazivanje zahtjeva i povlačenje ponude.</summary>
public class JobLifecycleTests
{
    private readonly AppDbContext _db;
    private readonly MarketplaceService _svc;
    private readonly User _client, _otherClient, _contractor, _contractor2;

    public JobLifecycleTests()
    {
        _db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        _db.Database.EnsureCreated();
        _svc = new MarketplaceService(_db);
        _client = new User { Email = "k@t.hr", FirstName = "Ana", LastName = "H", City = "Z", Role = UserRole.Client };
        _otherClient = new User { Email = "k2@t.hr", FirstName = "Petra", LastName = "M", City = "Z", Role = UserRole.Client };
        _contractor = new User { Email = "m@t.hr", FirstName = "Marko", LastName = "K", City = "Z", Role = UserRole.Contractor, ContractorProfile = new() };
        _contractor2 = new User { Email = "m2@t.hr", FirstName = "Ivan", LastName = "B", City = "Z", Role = UserRole.Contractor, ContractorProfile = new() };
        _db.Users.AddRange(_client, _otherClient, _contractor, _contractor2);
        _db.SaveChanges();
    }

    private Task<JobRequest> NewJob() =>
        _svc.CreateJobAsync(_client.Id, new CreateJobRequest(1, "Curi slavina", "Kapa", "Zaprešić", Urgency.ThisWeek));

    [Fact]
    public async Task Cancel_OpenJob_RejectsPendingOffers_AndReturnsOfferors()
    {
        var job = await NewJob();
        var a = await _svc.CreateOfferAsync(_contractor.Id, job.Id, new CreateOfferRequest(45, ""));
        await _svc.CreateOfferAsync(_contractor2.Id, job.Id, new CreateOfferRequest(50, ""));

        var (cancelled, notify) = await _svc.CancelJobAsync(_client.Id, job.Id, " Popravio sam sam ");

        Assert.Equal(JobStatus.Cancelled, cancelled.Status);
        Assert.Equal("Popravio sam sam", cancelled.CancelReason);
        Assert.NotNull(cancelled.CancelledAt);
        Assert.Equal(OfferStatus.Rejected, (await _db.Offers.FindAsync(a.Id))!.Status);
        Assert.Equal(new[] { _contractor.Id, _contractor2.Id }.Order(), notify.Order());
    }

    [Fact]
    public async Task Cancel_JobInProgress_IsAllowed_AndNotifiesAcceptedContractor()
    {
        var job = await NewJob();
        var a = await _svc.CreateOfferAsync(_contractor.Id, job.Id, new CreateOfferRequest(45, ""));
        await _svc.AcceptOfferAsync(_client.Id, a.Id);
        var (_, notify) = await _svc.CancelJobAsync(_client.Id, job.Id, null);
        Assert.Equal(new[] { _contractor.Id }, notify);
    }

    [Fact]
    public async Task Cancel_ByOtherClient_IsForbidden()
    {
        var job = await NewJob();
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => _svc.CancelJobAsync(_otherClient.Id, job.Id, null));
        Assert.Equal(403, ex.StatusCode);
    }

    [Fact]
    public async Task Cancel_CompletedJob_IsConflict()
    {
        var job = await NewJob();
        var a = await _svc.CreateOfferAsync(_contractor.Id, job.Id, new CreateOfferRequest(45, ""));
        await _svc.AcceptOfferAsync(_client.Id, a.Id);
        await _svc.CompleteJobAsync(_client.Id, job.Id);
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => _svc.CancelJobAsync(_client.Id, job.Id, null));
        Assert.Equal(409, ex.StatusCode);
    }

    [Fact]
    public async Task CancelledJob_AcceptsNoOffers()
    {
        var job = await NewJob();
        await _svc.CancelJobAsync(_client.Id, job.Id, null);
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => _svc.CreateOfferAsync(_contractor.Id, job.Id, new CreateOfferRequest(45, "")));
        Assert.Equal(409, ex.StatusCode);
    }

    [Fact]
    public async Task Withdraw_PendingOffer_ThenSendNewOne()
    {
        var job = await NewJob();
        var a = await _svc.CreateOfferAsync(_contractor.Id, job.Id, new CreateOfferRequest(45, "Prva"));
        await _svc.WithdrawOfferAsync(_contractor.Id, a.Id);
        Assert.Equal(OfferStatus.Withdrawn, a.Status);

        var again = await _svc.CreateOfferAsync(_contractor.Id, job.Id, new CreateOfferRequest(40, "Nova"));
        Assert.Equal(a.Id, again.Id);
        Assert.Equal(OfferStatus.Pending, again.Status);
        Assert.Equal(40, again.Price);
    }

    [Fact]
    public async Task Withdraw_OthersOffer_IsForbidden()
    {
        var job = await NewJob();
        var a = await _svc.CreateOfferAsync(_contractor.Id, job.Id, new CreateOfferRequest(45, ""));
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => _svc.WithdrawOfferAsync(_contractor2.Id, a.Id));
        Assert.Equal(403, ex.StatusCode);
    }

    [Fact]
    public async Task Withdraw_AcceptedOffer_IsConflict()
    {
        var job = await NewJob();
        var a = await _svc.CreateOfferAsync(_contractor.Id, job.Id, new CreateOfferRequest(45, ""));
        await _svc.AcceptOfferAsync(_client.Id, a.Id);
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => _svc.WithdrawOfferAsync(_contractor.Id, a.Id));
        Assert.Equal(409, ex.StatusCode);
    }
}
