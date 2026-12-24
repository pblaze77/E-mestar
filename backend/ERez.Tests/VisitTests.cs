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
using Microsoft.Extensions.DependencyInjection;

namespace ERez.Tests;

/// <summary>Adresa zahtjeva i dogovor termina: tko ih vidi i tko ih smije mijenjati.</summary>
[Collection("api")]
public class VisitTests : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };
    private static readonly DateTime First = DateTime.UtcNow.Date.AddDays(3).AddHours(9), Second = First.AddDays(1);
    private readonly ApiFactory _factory;

    public VisitTests(ApiFactory factory) => _factory = factory;

    private async Task<HttpClient> LoginAs(string name)
    {
        var client = _factory.CreateClient();
        var res = await client.PostAsJsonAsync("/api/auth/login", new { email = $"{name}@primjer.hr", password = "Lozinka123!" });
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", (await res.Content.ReadFromJsonAsync<AuthResponse>(Json))!.Token);
        return client;
    }

    private static async Task<int> NewJob(HttpClient client) => (await (await client.PostAsJsonAsync("/api/jobs", new
    {
        serviceCategoryId = 1, title = "Curi bojler", description = "Kapa", city = "Split", urgency = "Urgent", address = " Ulica slobode 5 "
    })).Content.ReadFromJsonAsync<JobDto>(Json))!.Id;

    private static async Task<int> NewOffer(HttpClient contractor, int job, DateTime? visitAt)
    {
        var res = await contractor.PostAsJsonAsync($"/api/jobs/{job}/offers", new { price = 50, note = "", visitAt });
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        return (await res.Content.ReadFromJsonAsync<OfferDto>(Json))!.Id;
    }

    private static async Task<JobDto> Job(HttpClient client, int id) => (await client.GetFromJsonAsync<JobDto>($"/api/jobs/{id}", Json))!;
    private static async Task<HttpStatusCode> Post(HttpClient client, string url, object? body = null) => (await client.PostAsJsonAsync(url, body ?? new { })).StatusCode;

    [Fact]
    public async Task Address_IsVisibleOnlyToOwnerAndAcceptedContractor()
    {
        var (ana, petra, ivan, marko, admin) = (await LoginAs("ana.horvat"), await LoginAs("petra.maric"), await LoginAs("ivan.babic"), await LoginAs("marko.kovac"), await LoginAs("admin"));
        var job = await NewJob(ana);
        var offer = await NewOffer(ivan, job, First);
        await NewOffer(marko, job, null);

        Assert.Equal("Ulica slobode 5", (await Job(ana, job)).Address);
        Assert.Null((await Job(ivan, job)).Address);
        Assert.Null((await ivan.GetFromJsonAsync<List<MyOfferDto>>("/api/offers/mine", Json))!.Single(o => o.JobRequestId == job).Address);
        Assert.Null((await ivan.GetFromJsonAsync<PageDto<JobDto>>("/api/jobs", Json))!.Items.Single(j => j.Id == job).Address);

        Assert.Equal(HttpStatusCode.NoContent, await Post(ana, $"/api/offers/{offer}/accept"));
        var seen = await Job(ivan, job);
        Assert.Equal(("Ulica slobode 5", (DateTime?)First), (seen.Address, seen.VisitAt));
        var mine = (await ivan.GetFromJsonAsync<List<MyOfferDto>>("/api/offers/mine", Json))!.Single(o => o.JobRequestId == job);
        Assert.Equal(("Ulica slobode 5", (DateTime?)First), (mine.Address, mine.VisitAt));
        foreach (var other in new[] { marko, admin })
        {
            var hidden = await Job(other, job);
            Assert.Equal((null, null), (hidden.Address, hidden.VisitAt));
        }
        Assert.Null((await marko.GetFromJsonAsync<List<MyOfferDto>>("/api/offers/mine", Json))!.Single(o => o.JobRequestId == job).Address);

        Assert.Equal(HttpStatusCode.Forbidden, (await petra.PutAsJsonAsync($"/api/jobs/{job}/address", new { address = "Tuđa 1" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await ana.PutAsJsonAsync($"/api/jobs/{job}/address", new { address = " " })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await ana.PutAsJsonAsync($"/api/jobs/{job}/address", new { address = "Nova 7" })).StatusCode);
        Assert.Equal("Nova 7", (await Job(ivan, job)).Address);

        await Post(ana, $"/api/jobs/{job}/cancel");
        Assert.Null((await Job(ivan, job)).Address);
        Assert.Equal(HttpStatusCode.Conflict, (await ana.PutAsJsonAsync($"/api/jobs/{job}/address", new { address = "Kasno 1" })).StatusCode);
    }

    [Fact]
    public async Task NewVisit_AppliesOnlyAfterOtherSideConfirms()
    {
        var (ana, ivan, marko) = (await LoginAs("ana.horvat"), await LoginAs("ivan.babic"), await LoginAs("marko.kovac"));
        var job = await NewJob(ana);
        var offer = await NewOffer(ivan, job, First);
        var url = $"/api/jobs/{job}/visit";
        Assert.Equal(HttpStatusCode.Conflict, await Post(ana, url, new { at = Second })); // još nema prihvaćene ponude
        await Post(ana, $"/api/offers/{offer}/accept");

        Assert.Equal(HttpStatusCode.Forbidden, await Post(marko, url, new { at = Second }));
        Assert.Equal(HttpStatusCode.BadRequest, await Post(ivan, url, new { at = DateTime.UtcNow.AddHours(-1) }));
        Assert.Equal(HttpStatusCode.BadRequest, await Post(ivan, url));
        Assert.Equal(HttpStatusCode.Conflict, await Post(ivan, url, new { at = First }));
        Assert.Equal(HttpStatusCode.NoContent, await Post(ivan, url, new { at = Second }));
        var waiting = await Job(ana, job);
        Assert.Equal((First, Second, false), (waiting.VisitAt!.Value, waiting.ProposedVisitAt!.Value, waiting.VisitProposedByClient));

        Assert.Equal(HttpStatusCode.Conflict, await Post(ivan, $"{url}/confirm", new { at = Second })); // vlastiti prijedlog
        Assert.Equal(HttpStatusCode.Conflict, await Post(ana, $"{url}/confirm", new { at = First })); // zastario prikaz
        Assert.Equal(HttpStatusCode.NoContent, await Post(ana, $"{url}/confirm", new { at = Second }));
        var agreed = await Job(ivan, job);
        Assert.Equal((Second, null), (agreed.VisitAt!.Value, agreed.ProposedVisitAt));

        Assert.Equal(HttpStatusCode.NoContent, await Post(ana, url, new { at = First }));
        Assert.Equal(HttpStatusCode.NoContent, await Post(ivan, $"{url}/decline"));
        Assert.Equal(HttpStatusCode.Conflict, await Post(ivan, $"{url}/decline"));
        Assert.Equal(Second, (await Job(ana, job)).VisitAt);
    }

    [Fact]
    public async Task Accept_IgnoresOfferedVisitThatHasPassed()
    {
        var (ana, ivan) = (await LoginAs("ana.horvat"), await LoginAs("ivan.babic"));
        var job = await NewJob(ana);
        Assert.Equal(HttpStatusCode.BadRequest, await Post(ivan, $"/api/jobs/{job}/offers", new { price = 50, note = "", visitAt = DateTime.UtcNow.AddDays(-1) }));
        var offer = await NewOffer(ivan, job, First);
        using (var scope = _factory.Services.CreateScope())
            await scope.ServiceProvider.GetRequiredService<AppDbContext>().Offers.Where(o => o.Id == offer)
                .ExecuteUpdateAsync(u => u.SetProperty(o => o.VisitAt, DateTime.UtcNow.AddDays(-1)));
        Assert.Equal(HttpStatusCode.NoContent, await Post(ana, $"/api/offers/{offer}/accept"));
        Assert.Null((await Job(ana, job)).VisitAt);
        Assert.Equal(HttpStatusCode.NoContent, await Post(ana, $"/api/jobs/{job}/visit", new { at = Second }));
    }

    [Fact]
    public void Visit_IsWrittenInCroatianTime()
    {
        Assert.Equal("pon, 4. 1. u 09:30", Availability.FormatVisit(new DateTime(2027, 1, 4, 8, 30, 0, DateTimeKind.Utc)));
        Assert.Equal("čet, 1. 7. u 10:30", Availability.FormatVisit(new DateTime(2027, 7, 1, 8, 30, 0, DateTimeKind.Utc)));
    }
}
