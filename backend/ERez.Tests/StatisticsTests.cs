using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using ERez.Api.Data;
using ERez.Api.Dtos;
using ERez.Api.Models;
using ERez.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace ERez.Tests;

public class StatisticsServiceTests
{
    private static readonly DateTime Now = new(2026, 12, 15, 12, 0, 0, DateTimeKind.Utc);
    private readonly AppDbContext _db;
    private readonly StatisticsService _service;

    public StatisticsServiceTests()
    {
        _db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        _db.ServiceCategories.AddRange(
            new ServiceCategory { Id = 1, Name = "Vodoinstalater" },
            new ServiceCategory { Id = 2, Name = "Električar" });
        _db.SaveChanges();
        _service = new StatisticsService(_db, new ManualTime { Now = Now });
    }

    private void Job(int category, DateTime createdAt, JobStatus status = JobStatus.Open,
        params (int Minutes, decimal Price, OfferStatus Status)[] offers)
    {
        _db.JobRequests.Add(new JobRequest
        {
            ClientId = 1, ServiceCategoryId = category, Title = "t", Description = "d", City = "Zagreb",
            CreatedAt = createdAt, Status = status,
            Offers = offers.Select((o, i) => new Offer
            {
                ContractorId = 10 + i, Price = o.Price, Status = o.Status, CreatedAt = createdAt.AddMinutes(o.Minutes)
            }).ToList()
        });
        _db.SaveChanges();
    }

    [Fact]
    public async Task EmptyPeriod_HasZeroCountsAndNoAverage()
    {
        var s = await _service.GetAsync(7);
        Assert.Equal((0, 0, 0, 0), (s.Jobs, s.JobsWithOffer, s.Offers, s.CompletedJobs));
        Assert.Null(s.AverageMinutesToFirstOffer);
        Assert.Equal(7, s.Daily.Count);
        Assert.All(s.Daily, d => Assert.Equal(0, d.Jobs));
        Assert.Equal(new DateOnly(2026, 12, 9), s.From);
        Assert.Equal(new DateOnly(2026, 12, 15), s.To);
    }

    [Fact]
    public async Task CountsJobsOffersAndAverageWaitForFirstOffer()
    {
        Job(1, Now.AddDays(-1), JobStatus.Completed, (90, 50, OfferStatus.Rejected), (30, 40, OfferStatus.Accepted));
        Job(1, Now.AddDays(-2), JobStatus.Open, (60, 70, OfferStatus.Pending));
        Job(2, Now.AddDays(-2));
        Job(2, Now.AddDays(-20), JobStatus.Completed, (10, 500, OfferStatus.Accepted)); // izvan razdoblja

        var s = await _service.GetAsync(7);
        Assert.Equal((3, 2, 3, 1), (s.Jobs, s.JobsWithOffer, s.Offers, s.CompletedJobs));
        Assert.Equal(45, s.AverageMinutesToFirstOffer); // (30 + 60) / 2
        Assert.Equal(1, s.Daily.Single(d => d.Date == new DateOnly(2026, 12, 14)).Jobs);
        Assert.Equal(2, s.Daily.Single(d => d.Date == new DateOnly(2026, 12, 13)).Jobs);

        var plumber = s.Categories.Single(c => c.CategoryId == 1);
        Assert.Equal((2, 2, 3, (decimal?)50), (plumber.Jobs, plumber.JobsWithOffer, plumber.Offers, plumber.MedianPrice));
        Assert.Null(s.Categories.Single(c => c.CategoryId == 2).MedianPrice);
        Assert.Equal(4, (await _service.GetAsync(30)).Jobs);
    }

    [Fact]
    public async Task WithdrawnOffers_AreIgnored()
    {
        Job(1, Now.AddDays(-1), JobStatus.Open, (5, 10, OfferStatus.Withdrawn));
        var s = await _service.GetAsync(7);
        Assert.Equal((1, 0, 0), (s.Jobs, s.JobsWithOffer, s.Offers));
        Assert.Null(s.AverageMinutesToFirstOffer);
    }

    [Fact]
    public async Task DayBoundaries_FollowZagrebTime()
    {
        // 8. 12. u 23:30 UTC u Zagrebu je već 9. 12. u 00:30, a 22:59 UTC još je 8. 12.
        Job(1, new DateTime(2026, 12, 8, 23, 30, 0, DateTimeKind.Utc));
        Job(1, new DateTime(2026, 12, 8, 22, 59, 0, DateTimeKind.Utc));
        var s = await _service.GetAsync(7);
        Assert.Equal(1, s.Jobs);
        Assert.Equal(1, s.Daily[0].Jobs);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(10)]
    [InlineData(365)]
    public async Task OtherPeriods_AreRejected(int days) =>
        Assert.Equal(400, (await Assert.ThrowsAsync<BusinessRuleException>(() => _service.GetAsync(days))).StatusCode);
}

[Collection("api")]
public class StatisticsApiTests : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };
    private readonly ApiFactory _factory;

    public StatisticsApiTests(ApiFactory factory) => _factory = factory;

    private async Task<HttpClient> LoginAs(string name)
    {
        var client = _factory.CreateClient();
        var res = await client.PostAsJsonAsync("/api/auth/login", new { email = $"{name}@primjer.hr", password = "Lozinka123!" });
        var auth = await res.Content.ReadFromJsonAsync<AuthResponse>(Json);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth!.Token);
        return client;
    }

    [Fact]
    public async Task Admin_GetsStatistics_OverPostgres()
    {
        var admin = await LoginAs("admin");
        var s = await admin.GetFromJsonAsync<StatisticsDto>("/api/admin/statistics?days=14", Json);
        // demo podaci: tri otvorena zahtjeva u zadnja dva dana, jedan s tri ponude nakon 30 minuta
        Assert.Equal((3, 1, 3, 0), (s!.Jobs, s.JobsWithOffer, s.Offers, s.CompletedJobs));
        Assert.Equal(30, s.AverageMinutesToFirstOffer!.Value, 3);
        Assert.Equal(3, s.Daily.Sum(d => d.Jobs));
        Assert.Equal(50, s.Categories.Single(c => c.CategoryId == 1).MedianPrice);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.GetAsync("/api/admin/statistics?days=5")).StatusCode);
    }

    [Fact]
    public async Task OtherRoles_AreForbidden()
    {
        foreach (var name in new[] { "ana.horvat", "ivan.babic" })
            Assert.Equal(HttpStatusCode.Forbidden, (await (await LoginAs(name)).GetAsync("/api/admin/statistics")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _factory.CreateClient().GetAsync("/api/admin/statistics")).StatusCode);
    }
}
