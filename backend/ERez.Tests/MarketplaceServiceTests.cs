using ERez.Api.Data;
using ERez.Api.Dtos;
using ERez.Api.Models;
using ERez.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace ERez.Tests;

/// <summary>Jedinični testovi poslovnih pravila nad bazom u memoriji.</summary>
public class MarketplaceServiceTests
{
    private readonly AppDbContext _db;
    private readonly MarketplaceService _svc;
    private readonly User _client, _otherClient, _contractor, _contractor2;

    public MarketplaceServiceTests()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        _db = new AppDbContext(options);
        _db.Database.EnsureCreated();
        _svc = new MarketplaceService(_db);

        _client = new User { Email = "k@t.hr", FirstName = "Ana", LastName = "H", City = "Zaprešić", Role = UserRole.Client };
        _otherClient = new User { Email = "k2@t.hr", FirstName = "Petra", LastName = "M", City = "Zagreb", Role = UserRole.Client };
        _contractor = new User { Email = "m@t.hr", FirstName = "Marko", LastName = "K", City = "Zaprešić", Role = UserRole.Contractor, ContractorProfile = new ContractorProfile() };
        _contractor2 = new User { Email = "m2@t.hr", FirstName = "Ivan", LastName = "B", City = "Zagreb", Role = UserRole.Contractor, ContractorProfile = new ContractorProfile() };
        _db.Users.AddRange(_client, _otherClient, _contractor, _contractor2);
        _db.SaveChanges();
    }

    private Task<JobRequest> NewJob() =>
        _svc.CreateJobAsync(_client.Id, new CreateJobRequest(1, "Curi slavina", "Kapa i kad je zatvorena", "Zaprešić", Urgency.ThisWeek));

    [Fact]
    public async Task CreateJob_ByClient_IsOpen()
    {
        var job = await NewJob();
        Assert.Equal(JobStatus.Open, job.Status);
        Assert.Equal(_client.Id, job.ClientId);
    }

    [Fact]
    public async Task CreateJob_ByContractor_IsForbidden()
    {
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            _svc.CreateJobAsync(_contractor.Id, new CreateJobRequest(1, "X", "Y", "Z", Urgency.Urgent)));
        Assert.Equal(403, ex.StatusCode);
    }

    [Fact]
    public async Task CreateJob_UnknownCategory_IsRejected()
    {
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            _svc.CreateJobAsync(_client.Id, new CreateJobRequest(999, "X", "Y", "Z", Urgency.Urgent)));
        Assert.Equal(400, ex.StatusCode);
    }

    [Fact]
    public async Task CreateOffer_Twice_ForSameJob_IsConflict()
    {
        var job = await NewJob();
        await _svc.CreateOfferAsync(_contractor.Id, job.Id, new CreateOfferRequest(45, "Kartuša"));
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            _svc.CreateOfferAsync(_contractor.Id, job.Id, new CreateOfferRequest(40, "Jeftinije")));
        Assert.Equal(409, ex.StatusCode);
    }

    [Fact]
    public async Task CreateOffer_ByClient_IsForbidden()
    {
        var job = await NewJob();
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            _svc.CreateOfferAsync(_otherClient.Id, job.Id, new CreateOfferRequest(45, "")));
        Assert.Equal(403, ex.StatusCode);
    }

    [Fact]
    public async Task AcceptOffer_RejectsOthers_AndStartsJob()
    {
        var job = await NewJob();
        var a = await _svc.CreateOfferAsync(_contractor.Id, job.Id, new CreateOfferRequest(45, ""));
        var b = await _svc.CreateOfferAsync(_contractor2.Id, job.Id, new CreateOfferRequest(50, ""));

        await _svc.AcceptOfferAsync(_client.Id, a.Id);

        Assert.Equal(OfferStatus.Accepted, (await _db.Offers.FindAsync(a.Id))!.Status);
        Assert.Equal(OfferStatus.Rejected, (await _db.Offers.FindAsync(b.Id))!.Status);
        Assert.Equal(JobStatus.InProgress, (await _db.JobRequests.FindAsync(job.Id))!.Status);
    }

    [Fact]
    public async Task AcceptOffer_ByOtherClient_IsForbidden()
    {
        var job = await NewJob();
        var a = await _svc.CreateOfferAsync(_contractor.Id, job.Id, new CreateOfferRequest(45, ""));
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => _svc.AcceptOfferAsync(_otherClient.Id, a.Id));
        Assert.Equal(403, ex.StatusCode);
    }

    [Fact]
    public async Task CreateOffer_OnJobInProgress_IsConflict()
    {
        var job = await NewJob();
        var a = await _svc.CreateOfferAsync(_contractor.Id, job.Id, new CreateOfferRequest(45, ""));
        await _svc.AcceptOfferAsync(_client.Id, a.Id);
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            _svc.CreateOfferAsync(_contractor2.Id, job.Id, new CreateOfferRequest(30, "")));
        Assert.Equal(409, ex.StatusCode);
    }

    [Fact]
    public async Task Review_BeforeCompletion_IsConflict()
    {
        var job = await NewJob();
        var a = await _svc.CreateOfferAsync(_contractor.Id, job.Id, new CreateOfferRequest(45, ""));
        await _svc.AcceptOfferAsync(_client.Id, a.Id);
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            _svc.CreateReviewAsync(_client.Id, new CreateReviewRequest(job.Id, 5, "Odlično")));
        Assert.Equal(409, ex.StatusCode);
    }

    [Fact]
    public async Task Review_AfterCompletion_GoesToAcceptedContractor_Once()
    {
        var job = await NewJob();
        var a = await _svc.CreateOfferAsync(_contractor.Id, job.Id, new CreateOfferRequest(45, ""));
        await _svc.AcceptOfferAsync(_client.Id, a.Id);
        await _svc.CompleteJobAsync(_client.Id, job.Id);

        var review = await _svc.CreateReviewAsync(_client.Id, new CreateReviewRequest(job.Id, 5, "Odlično"));
        Assert.Equal(_contractor.ContractorProfile!.Id, review.ContractorProfileId);

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            _svc.CreateReviewAsync(_client.Id, new CreateReviewRequest(job.Id, 4, "Opet")));
        Assert.Equal(409, ex.StatusCode);
    }

    [Fact]
    public async Task CompleteJob_ThatIsStillOpen_IsConflict()
    {
        var job = await NewJob();
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => _svc.CompleteJobAsync(_client.Id, job.Id));
        Assert.Equal(409, ex.StatusCode);
    }

    [Fact]
    public async Task Message_FromContractorWithOffer_ToClient_IsAllowed()
    {
        var job = await NewJob();
        await _svc.CreateOfferAsync(_contractor.Id, job.Id, new CreateOfferRequest(45, ""));
        var m = await _svc.SendMessageAsync(_contractor.Id, job.Id, new SendMessageRequest(_client.Id, " Pozdrav "));
        Assert.Equal("Pozdrav", m.Content);
    }

    [Fact]
    public async Task Message_FromContractorWithoutOffer_IsAllowedWhileOpen_AndClientCanReply()
    {
        var job = await NewJob();
        await _svc.SendMessageAsync(_contractor2.Id, job.Id, new SendMessageRequest(_client.Id, "Koji je model slavine?"));
        var reply = await _svc.SendMessageAsync(_client.Id, job.Id, new SendMessageRequest(_contractor2.Id, "Jednoručna."));
        Assert.Equal(_contractor2.Id, reply.RecipientId);
    }

    [Fact]
    public async Task Message_WithoutOffer_AfterJobIsTaken_IsConflict()
    {
        var job = await NewJob();
        await _svc.SendMessageAsync(_contractor2.Id, job.Id, new SendMessageRequest(_client.Id, "Bok"));
        var a = await _svc.CreateOfferAsync(_contractor.Id, job.Id, new CreateOfferRequest(45, ""));
        await _svc.AcceptOfferAsync(_client.Id, a.Id);

        foreach (var (from, to) in new[] { (_contractor2.Id, _client.Id), (_client.Id, _contractor2.Id) })
        {
            var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
                _svc.SendMessageAsync(from, job.Id, new SendMessageRequest(to, "Još ste tu?")));
            Assert.Equal(409, ex.StatusCode);
        }
        await _svc.SendMessageAsync(_contractor.Id, job.Id, new SendMessageRequest(_client.Id, "Dolazim sutra."));
    }

    [Fact]
    public async Task Message_FromOtherClient_OrToThirdPerson_IsForbidden()
    {
        var job = await NewJob();
        foreach (var (from, to) in new[] { (_otherClient.Id, _client.Id), (_contractor.Id, _contractor2.Id) })
        {
            var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
                _svc.SendMessageAsync(from, job.Id, new SendMessageRequest(to, "Bok")));
            Assert.Equal(403, ex.StatusCode);
        }
    }

    [Fact]
    public async Task Message_FromClient_ToContractorWithoutOffer_IsForbidden()
    {
        var job = await NewJob();
        await _svc.CreateOfferAsync(_contractor.Id, job.Id, new CreateOfferRequest(45, ""));
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            _svc.SendMessageAsync(_client.Id, job.Id, new SendMessageRequest(_contractor2.Id, "Bok")));
        Assert.Equal(403, ex.StatusCode);
    }
}
