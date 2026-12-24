using ERez.Api.Data;
using ERez.Api.Dtos;
using ERez.Api.Models;
using ERez.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace ERez.Tests;

public class AvailabilityTests
{
    // 14.12.2026. je ponedjeljak.
    private static readonly DateOnly Monday = new(2026, 12, 14);

    [Fact]
    public void WorkingDay_IsAvailable()
    {
        var p = new ContractorProfile { WorkDays = WorkDays.Weekdays };
        Assert.True(Availability.IsAvailableOn(p, Monday));
        Assert.False(Availability.IsAvailableOn(p, Monday.AddDays(5))); // subota
    }

    [Fact]
    public void UnavailableUntil_BlocksThatDayAndEarlier()
    {
        var p = new ContractorProfile { WorkDays = WorkDays.Weekdays, UnavailableUntil = Monday.AddDays(1) };
        Assert.False(Availability.IsAvailableOn(p, Monday));
        Assert.False(Availability.IsAvailableOn(p, Monday.AddDays(1)));
        Assert.True(Availability.IsAvailableOn(p, Monday.AddDays(2)));
    }

    [Fact]
    public void NextAvailableDay_SkipsNonWorkingDays_AndUnavailablePeriod()
    {
        var weekend = new ContractorProfile { WorkDays = WorkDays.Saturday | WorkDays.Sunday };
        Assert.Equal(Monday.AddDays(5), Availability.NextAvailableDay(weekend, Monday));

        var away = new ContractorProfile { WorkDays = WorkDays.Weekdays, UnavailableUntil = Monday.AddDays(4) };
        Assert.Equal(Monday.AddDays(7), Availability.NextAvailableDay(away, Monday));
    }

    [Fact]
    public void NextAvailableDay_WithoutWorkDays_IsNull()
    {
        Assert.Null(Availability.NextAvailableDay(new ContractorProfile { WorkDays = WorkDays.None }, Monday));
    }

    [Fact]
    public void Today_UsesCroatianTime()
    {
        // 23:30 UTC 31.12. je već 1.1. po zagrebačkom vremenu (UTC+1).
        Assert.Equal(new DateOnly(2027, 1, 1), Availability.Today(new DateTime(2026, 12, 31, 23, 30, 0, DateTimeKind.Utc)));
    }
}

public class PriceStatisticsTests
{
    [Fact]
    public void TooFewOffers_GiveNoRange()
    {
        Assert.Null(PriceStatistics.Compute(new decimal[] { 40, 50 }));
    }

    [Fact]
    public void Range_UsesQuartilesAndMedian()
    {
        var r = PriceStatistics.Compute(new decimal[] { 60, 40, 50, 45, 70 })!;
        Assert.Equal(5, r.SampleSize);
        Assert.Equal(40, r.Min);
        Assert.Equal(45, r.Low);
        Assert.Equal(50, r.Median);
        Assert.Equal(60, r.High);
        Assert.Equal(70, r.Max);
    }

    [Fact]
    public void Median_OfEvenCount_IsInterpolated()
    {
        var r = PriceStatistics.Compute(new decimal[] { 40, 50, 60, 70 })!;
        Assert.Equal(55, r.Median);
    }

    [Fact]
    public void Classify_ComparesWithTypicalRange()
    {
        var r = new PriceRange(5, 40, 45, 50, 60, 70);
        Assert.Equal(PricePosition.Below, PriceStatistics.Classify(42, r));
        Assert.Equal(PricePosition.Within, PriceStatistics.Classify(45, r));
        Assert.Equal(PricePosition.Within, PriceStatistics.Classify(60, r));
        Assert.Equal(PricePosition.Above, PriceStatistics.Classify(61, r));
    }
}

public class OibValidatorTests
{
    [Theory]
    [InlineData("12345678903", true)]
    [InlineData("98765432106", true)]
    [InlineData("12345678901", true)]
    [InlineData("00000000000", true)]
    [InlineData("123456789012", false)]
    [InlineData("1234567890", false)]
    [InlineData("1234567890a", false)]
    [InlineData(null, false)]
    public void AcceptsAnyElevenDigits(string? oib, bool expected) => Assert.Equal(expected, OibValidator.IsValid(oib));
}

/// <summary>Pravila uređivanja profila i provjere majstora nad bazom u memoriji.</summary>
public class ProfileAndTrustServiceTests
{
    private static readonly DateOnly Today = new(2026, 12, 14);
    private readonly AppDbContext _db;
    private readonly ProfileService _profiles;
    private readonly TrustService _trust;
    private readonly User _admin, _client, _contractor;

    public ProfileAndTrustServiceTests()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        _db = new AppDbContext(options);
        _db.Database.EnsureCreated();
        _profiles = new ProfileService(_db);
        _trust = new TrustService(_db);

        _admin = new User { Email = "a@t.hr", FirstName = "Admin", LastName = "E", City = "Zagreb", Role = UserRole.Admin };
        _client = new User { Email = "k@t.hr", FirstName = "Ana", LastName = "H", City = "Zaprešić", Role = UserRole.Client };
        _contractor = new User
        {
            Email = "m@t.hr", FirstName = "Marko", LastName = "K", City = "Zaprešić", Role = UserRole.Contractor,
            ContractorProfile = new ContractorProfile { Services = { new() { ServiceCategoryId = 1, PriceFrom = 30 } } }
        };
        _db.Users.AddRange(_admin, _client, _contractor);
        _db.SaveChanges();
    }

    private static UpdateProfileRequest Profile(List<ContractorServiceInput> services, List<PriceListItemInput>? priceList = null,
        int workDays = 31, DateOnly? unavailableUntil = null) =>
        new("Opis", 5, "Zaprešić", services, workDays, true, unavailableUntil, priceList);

    [Fact]
    public async Task Update_SavesAvailabilityAndPriceList_AndKeepsExistingService()
    {
        var p = await _profiles.UpdateAsync(_contractor.Id, Profile(
            new() { new(1, 35), new(2, 40) },
            new() { new(1, " Zamjena kartuše ", PriceUnit.PerPiece, 35), new(2, "Utičnica", PriceUnit.PerPiece, 25) },
            workDays: (int)(WorkDays.Monday | WorkDays.Saturday)), Today);

        Assert.Equal(WorkDays.Monday | WorkDays.Saturday, p.WorkDays);
        Assert.True(p.AcceptsUrgent);
        Assert.Equal(2, p.Services.Count);
        Assert.Equal(35, p.Services.Single(s => s.ServiceCategoryId == 1).PriceFrom);
        Assert.Contains(p.PriceList, i => i.Name == "Zamjena kartuše");
    }

    [Fact]
    public async Task Update_WithoutPriceList_KeepsExistingItems()
    {
        await _profiles.UpdateAsync(_contractor.Id, Profile(new() { new(1, 35) }, new() { new(1, "Pregled", PriceUnit.Fixed, 20) }), Today);
        var p = await _profiles.UpdateAsync(_contractor.Id, Profile(new() { new(1, 35) }), Today);
        Assert.Single(p.PriceList);
    }

    [Fact]
    public async Task Update_PriceItemForServiceNotOffered_IsRejected()
    {
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => _profiles.UpdateAsync(_contractor.Id,
            Profile(new() { new(1, 35) }, new() { new(3, "Polica", PriceUnit.PerPiece, 20) }), Today));
        Assert.Equal(400, ex.StatusCode);
    }

    [Fact]
    public async Task Update_UnavailableUntilInPast_IsRejected()
    {
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            _profiles.UpdateAsync(_contractor.Id, Profile(new() { new(1, 35) }, unavailableUntil: Today.AddDays(-1)), Today));
    }

    [Fact]
    public async Task Update_UnknownCategory_IsRejected()
    {
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            _profiles.UpdateAsync(_contractor.Id, Profile(new() { new(999, 35) }), Today));
    }

    private Task<VerificationRequest> Submit(string oib = "12345678903") =>
        _trust.SubmitAsync(_contractor.Id, new SubmitVerificationRequest(BusinessType.Craft, "Obrt Kovač", oib, null));

    [Fact]
    public async Task Submit_WithInvalidOib_IsRejected()
    {
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => Submit("1234567890a"));
        Assert.Equal(400, ex.StatusCode);
    }

    [Fact]
    public async Task Submit_ByClient_IsForbidden()
    {
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            _trust.SubmitAsync(_client.Id, new SubmitVerificationRequest(BusinessType.Craft, "X", "12345678903", null)));
        Assert.Equal(403, ex.StatusCode);
    }

    [Fact]
    public async Task Submit_WhilePending_IsConflict()
    {
        await Submit();
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => Submit());
        Assert.Equal(409, ex.StatusCode);
    }

    [Fact]
    public async Task Approve_MarksProfileVerified_AndBlocksNewRequests()
    {
        var v = await Submit();
        await _trust.ApproveAsync(_admin.Id, v.Id);

        Assert.True(_contractor.ContractorProfile!.IsVerified);
        Assert.Equal(VerificationStatus.Approved, v.Status);
        Assert.Equal(_admin.Id, v.ReviewedById);
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => Submit());
        Assert.Equal(409, ex.StatusCode);
    }

    [Fact]
    public async Task Approve_ByNonAdmin_IsForbidden()
    {
        var v = await Submit();
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => _trust.ApproveAsync(_contractor.Id, v.Id));
        Assert.Equal(403, ex.StatusCode);
    }

    [Fact]
    public async Task Reject_RequiresReason_AndAllowsNewRequest()
    {
        var v = await Submit();
        await Assert.ThrowsAsync<BusinessRuleException>(() => _trust.RejectAsync(_admin.Id, v.Id, " "));

        await _trust.RejectAsync(_admin.Id, v.Id, "OIB ne odgovara obrtu.");
        Assert.Equal(VerificationStatus.Rejected, v.Status);
        Assert.False(_contractor.ContractorProfile!.IsVerified);

        var again = await Submit();
        Assert.Equal(VerificationStatus.Pending, again.Status);
    }

    [Fact]
    public async Task ProcessedRequest_CannotBeProcessedAgain()
    {
        var v = await Submit();
        await _trust.ApproveAsync(_admin.Id, v.Id);
        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => _trust.RejectAsync(_admin.Id, v.Id, "Ipak ne"));
        Assert.Equal(409, ex.StatusCode);
    }

    [Fact]
    public async Task Revoke_RemovesVerifiedMark()
    {
        var v = await Submit();
        await _trust.ApproveAsync(_admin.Id, v.Id);
        await _trust.RevokeAsync(_admin.Id, _contractor.ContractorProfile!.Id);
        Assert.False(_contractor.ContractorProfile.IsVerified);
        Assert.Equal(VerificationStatus.Revoked, v.Status);
        Assert.Equal(VerificationStatus.Pending, (await Submit()).Status); // majstor može ponovno zatražiti provjeru
    }

    [Fact]
    public async Task HideReview_RequiresReason_AndCanBeUndone()
    {
        var job = new JobRequest { ClientId = _client.Id, ServiceCategoryId = 1, Title = "T", Description = "D", City = "Z", Status = JobStatus.Completed };
        _db.JobRequests.Add(job);
        await _db.SaveChangesAsync();
        var review = new Review { ContractorProfileId = _contractor.ContractorProfile!.Id, ClientId = _client.Id, JobRequestId = job.Id, Rating = 1, Comment = "Reklama" };
        _db.Reviews.Add(review);
        await _db.SaveChangesAsync();

        await Assert.ThrowsAsync<BusinessRuleException>(() => _trust.HideReviewAsync(_admin.Id, review.Id, ""));
        await _trust.HideReviewAsync(_admin.Id, review.Id, "Oglašavanje");
        Assert.True(review.IsHidden);

        await _trust.ShowReviewAsync(_admin.Id, review.Id);
        Assert.False(review.IsHidden);
        Assert.Null(review.HiddenReason);
    }
}
