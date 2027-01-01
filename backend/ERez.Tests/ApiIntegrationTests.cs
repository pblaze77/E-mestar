using Microsoft.AspNetCore.TestHost;
using System.Net.Mail;
using System.Collections.Concurrent;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using ERez.Api.Data;
using ERez.Api.Dtos;
using ERez.Api.Models;
using ERez.Api.Services;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR.Client;using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace ERez.Tests;

/// <summary>
/// Pokreće cijeli API nad zasebnom PostgreSQL bazom (erez_test).
/// Connection string se može promijeniti varijablom okruženja EREZ_TEST_DB.
/// </summary>
/// <summary>Umjesto slanja pamti poruke i zadnji kod za svaku adresu.</summary>
public class FakeEmailSender : IEmailSender
{
    public ConcurrentDictionary<string, string> Codes { get; } = new();
    public ConcurrentQueue<(string To, string Subject, string Text, string Html)> Messages { get; } = new();
    public int Sent;
    public bool Fails { get; set; }

    public Task SendAsync(string to, string subject, string text, string html)
    {
        if (Fails) throw new SmtpException("Poslužitelj nije dostupan.");
        Interlocked.Increment(ref Sent);
        Messages.Enqueue((to, subject, text, html));
        var code = subject.Split(' ')[0];
        if (!code.All(char.IsAsciiDigit)) return Task.CompletedTask; // obavijest, a ne kod
        Codes[to] = code;
        Assert.Contains(code, text);
        Assert.Contains(code, html);
        return Task.CompletedTask;
    }
}

public class ApiFactory : WebApplicationFactory<Program>
{
    public FakeEmailSender Emails { get; } = new();

    public static readonly string ConnectionString =
        Environment.GetEnvironmentVariable("EREZ_TEST_DB")
        ?? "Host=localhost;Port=5432;Database=erez_test;Username=erez;Password=erez";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.ConfigureAppConfiguration(c => c.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["ConnectionStrings:Default"] = ConnectionString,
            ["SeedDemoData"] = "true",
            ["RateLimiting:AuthPerMinute"] = "10000"
        }));
        builder.ConfigureServices(s =>
        {
            using var scope = s.BuildServiceProvider().CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Database.EnsureDeleted();
        });
        builder.ConfigureTestServices(s => s.AddSingleton<IEmailSender>(Emails));
    }
}

[Collection("api")] // API testovi dijele bazu erez_test pa se ne izvode istodobno
public class ApiIntegrationTests : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };
    private readonly ApiFactory _factory;

    public ApiIntegrationTests(ApiFactory factory) => _factory = factory;

    private async Task<HttpClient> LoginAs(string email)
    {
        var client = _factory.CreateClient();
        var res = await client.PostAsJsonAsync("/api/auth/login", new { email, password = "Lozinka123!" });
        res.EnsureSuccessStatusCode();
        var auth = await res.Content.ReadFromJsonAsync<AuthResponse>(Json);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth!.Token);
        return client;
    }

    private async Task ConfirmEmail(HttpClient client, string email) =>
        (await client.PostAsJsonAsync("/api/auth/me/email/confirm", new { code = _factory.Emails.Codes[email] })).EnsureSuccessStatusCode();

    [Fact]
    public async Task Categories_ArePublic()
    {
        var res = await _factory.CreateClient().GetAsync("/api/categories");
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var list = await res.Content.ReadFromJsonAsync<List<CategoryDto>>(Json);
        Assert.Contains(list!, c => c.Name == "Vodoinstalater");
    }

    [Fact]
    public async Task Login_WithWrongPassword_Returns401()
    {
        var res = await _factory.CreateClient().PostAsJsonAsync("/api/auth/login", new { email = "ana.horvat@primjer.hr", password = "kriva" });
        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }

    [Fact]
    public async Task Jobs_WithoutToken_Returns401()
    {
        var res = await _factory.CreateClient().GetAsync("/api/jobs");
        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }

    [Fact]
    public async Task Register_DuplicateEmail_Returns409()
    {
        var res = await _factory.CreateClient().PostAsJsonAsync("/api/auth/register", new
        {
            email = "ana.horvat@primjer.hr", password = "Lozinka123!", firstName = "A", lastName = "H", city = "Zagreb", role = "Client"
        });
        Assert.Equal(HttpStatusCode.Conflict, res.StatusCode);
    }

    [Fact]
    public async Task Contractor_CannotCreateJob_Returns403()
    {
        var marko = await LoginAs("marko.kovac@primjer.hr");
        var res = await marko.PostAsJsonAsync("/api/jobs", new { serviceCategoryId = 1, title = "X", description = "Y", city = "Z", urgency = "Urgent" });
        Assert.Equal(HttpStatusCode.Forbidden, res.StatusCode);
    }

    [Fact]
    public async Task FullFlow_Job_Offer_Accept_Complete_Review()
    {
        var ana = await LoginAs("ana.horvat@primjer.hr");
        var created = await ana.PostAsJsonAsync("/api/jobs", new
        {
            serviceCategoryId = 1, title = "Vodokotlić pušta vodu", description = "Curi nakon ispiranja", city = "Zaprešić", urgency = "ThisWeek", paymentMethod = "Cash"
        });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var job = await created.Content.ReadFromJsonAsync<JobDto>(Json);

        var marko = await LoginAs("marko.kovac@primjer.hr");
        var search = (await marko.GetFromJsonAsync<PageDto<JobDto>>("/api/jobs?categoryId=1&city=zapre", Json))!.Items;
        Assert.Equal(PaymentMethod.Cash, Assert.Single(search!, j => j.Id == job!.Id).PaymentMethod);

        var offer = await marko.PostAsJsonAsync($"/api/jobs/{job!.Id}/offers", new { price = 40, note = "Zamjena mehanizma" });
        Assert.Equal(HttpStatusCode.Created, offer.StatusCode);
        var mine = (await marko.GetFromJsonAsync<List<MyOfferDto>>("/api/offers/mine", Json))!;
        Assert.Equal(PaymentMethod.Cash, mine.Single(o => o.JobRequestId == job.Id).PaymentMethod);

        var offers = (await ana.GetFromJsonAsync<List<OfferDto>>($"/api/jobs/{job.Id}/offers", Json))!;
        var accept = await ana.PostAsync($"/api/offers/{offers.Single().Id}/accept", null);
        Assert.Equal(HttpStatusCode.NoContent, accept.StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await ana.PostAsync($"/api/jobs/{job.Id}/complete", null)).StatusCode);
        var review = await ana.PostAsJsonAsync("/api/contractors/reviews", new { jobRequestId = job.Id, rating = 5, comment = "Brzo i uredno" });
        Assert.Equal(HttpStatusCode.Created, review.StatusCode);

        var profile = await ana.GetFromJsonAsync<ContractorProfileDto>($"/api/contractors/{offers.Single().ContractorProfileId}", Json);
        Assert.True(profile!.ReviewCount >= 1);
    }

    [Fact]
    public async Task PriceRange_ForTapJob_UsesOtherLocalOffers()
    {
        var ana = await LoginAs("ana.horvat@primjer.hr");
        var tap = (await ana.GetFromJsonAsync<List<JobDto>>("/api/jobs/mine", Json))!.First(j => j.Title == "Curi slavina u kuhinji");

        var range = await ana.GetFromJsonAsync<PriceRangeDto>($"/api/prices/range?categoryId=1&city=Zaprešić&excludeJobId={tap.Id}", Json);
        Assert.True(range!.CityOnly);
        Assert.True(range.SampleSize >= 5);
        Assert.True(range.Low <= range.Median && range.Median <= range.High);
    }

    [Fact]
    public async Task PriceRange_WithoutEnoughOffers_Returns204()
    {
        var ana = await LoginAs("ana.horvat@primjer.hr");
        var res = await ana.GetAsync("/api/prices/range?categoryId=4");
        Assert.Equal(HttpStatusCode.NoContent, res.StatusCode);
    }

    [Fact]
    public async Task ContractorSearch_FiltersByUrgentAndAvailableDay()
    {
        var ana = await LoginAs("ana.horvat@primjer.hr");
        var urgent = (await ana.GetFromJsonAsync<PageDto<ContractorProfileDto>>("/api/contractors?urgent=true", Json))!.Items;
        Assert.Contains(urgent!, p => p.FullName == "Marko Kovač");
        Assert.DoesNotContain(urgent!, p => p.FullName == "Ivan Babić");

        // 20.12.2026. je nedjelja: radi samo Tomislav.
        var sunday = (await ana.GetFromJsonAsync<PageDto<ContractorProfileDto>>("/api/contractors?availableOn=2026-12-20", Json))!.Items;
        Assert.Contains(sunday!, p => p.FullName == "Tomislav Perić");
        Assert.DoesNotContain(sunday!, p => p.FullName == "Marko Kovač");
    }

    [Fact]
    public async Task Phone_IsSavedInSettings_AndHiddenFromOthers()
    {
        var marko = await LoginAs("marko.kovac@primjer.hr");
        Assert.Equal(HttpStatusCode.Unauthorized, (await _factory.CreateClient().PutAsJsonAsync("/api/auth/me", new { firstName = "Marko", lastName = "Kovač", phone = "091 234 5678" })).StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await marko.PutAsJsonAsync("/api/auth/me", new { firstName = "Marko", lastName = "Kovač", phone = "+385 (0)91/234-5678" })).StatusCode);
        Assert.Equal("+385 (0)91/234-5678", (await marko.GetFromJsonAsync<UserDto>("/api/auth/me", Json))!.Phone);

        foreach (var wrong in new[] { "12345", "nije broj", "   ", "1234567890123456", "091 234 5678 kućni" })
        {
            var res = await marko.PutAsJsonAsync("/api/auth/me", new { firstName = "Marko", lastName = "Kovač", phone = wrong });
            Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
            Assert.Contains("ispravan broj telefona", await res.Content.ReadAsStringAsync());
        }

        // klijent broj ne dobiva na popisu majstora
        var ana = await LoginAs("ana.horvat@primjer.hr");
        var list = await ana.GetStringAsync("/api/contractors?name=marko");
        Assert.Contains("Marko", list);
        Assert.DoesNotContain("234-5678", list);

        Assert.Equal(HttpStatusCode.OK, (await marko.PutAsJsonAsync("/api/auth/me", new { firstName = "Marko", lastName = "Kovač", phone = "" })).StatusCode);
        Assert.Null((await marko.GetFromJsonAsync<UserDto>("/api/auth/me", Json))!.Phone);
    }

    [Fact]
    public async Task PersonalData_IsUpdated_AndServiceAreaFollowsCityOnlyWhenUnchanged()
    {
        var client = _factory.CreateClient();
        var reg = await client.PostAsJsonAsync("/api/auth/register", new
        {
            email = $"podaci.{Guid.NewGuid():N}@primjer.hr", password = "Lozinka123!", firstName = "Stari", lastName = "Podatak", city = "Zagreb", role = "Contractor"
        });
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", (await reg.Content.ReadFromJsonAsync<AuthResponse>(Json))!.Token);

        var res = await client.PutAsJsonAsync("/api/auth/me", new { firstName = " Luka ", lastName = "Jurić", city = "Split", phone = "" });
        var saved = (await res.Content.ReadFromJsonAsync<UserDto>(Json))!;
        await ConfirmEmail(client, saved.Email);
        Assert.Equal(("Luka", "Jurić", "Split"), (saved.FirstName, saved.LastName, saved.City));
        var profile = (await client.GetFromJsonAsync<ContractorProfileDto>("/api/contractors/me", Json))!;
        Assert.Equal(("Luka Jurić", "Split"), (profile.FullName, profile.ServiceArea));

        // ručno upisano područje rada ostaje, a izostavljen grad se ne mijenja
        Assert.True((await client.PutAsJsonAsync("/api/contractors/me", new { bio = "", yearsOfExperience = 1, serviceArea = "Split i okolica", services = Array.Empty<object>() })).IsSuccessStatusCode);
        await client.PutAsJsonAsync("/api/auth/me", new { firstName = "Luka", lastName = "Jurić", city = "Zagreb" });
        await client.PutAsJsonAsync("/api/auth/me", new { firstName = "Luka", lastName = "Jurić" });
        profile = (await client.GetFromJsonAsync<ContractorProfileDto>("/api/contractors/me", Json))!;
        Assert.Equal(("Zagreb", "Split i okolica"), (profile.City, profile.ServiceArea));

        foreach (var wrong in new object[] { new { firstName = "  ", lastName = "Jurić" }, new { firstName = "Luka" }, new { firstName = new string('a', 101), lastName = "Jurić" } })
            Assert.Equal(HttpStatusCode.BadRequest, (await client.PutAsJsonAsync("/api/auth/me", wrong)).StatusCode);
    }

    [Fact]
    public async Task NewContractor_SavesPriceList_AndRequestsVerification_AdminApproves()
    {
        var client = _factory.CreateClient();
        var reg = await client.PostAsJsonAsync("/api/auth/register", new
        {
            email = $"novi.{Guid.NewGuid():N}@primjer.hr", password = "Lozinka123!", firstName = "Novi", lastName = "Majstor", city = "Zagreb", role = "Contractor"
        });
        var auth = await reg.Content.ReadFromJsonAsync<AuthResponse>(Json);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth!.Token);
        await ConfirmEmail(client, auth.User.Email);

        var put = await client.PutAsJsonAsync("/api/contractors/me", new
        {
            bio = "Ličilac", yearsOfExperience = 4, serviceArea = "Zagreb",
            services = new[] { new { categoryId = 4, priceFrom = 8 } },
            workDays = 1 | 2 | 4, acceptsUrgent = false,
            priceList = new[] { new { categoryId = 4, name = "Bojanje zidova", unit = "PerSquareMeter", price = 8 } }
        });
        Assert.Equal(HttpStatusCode.OK, put.StatusCode);
        var mine = await client.GetFromJsonAsync<ContractorProfileDto>("/api/contractors/me", Json);
        Assert.Equal(7, mine!.WorkDays);
        Assert.Equal("Bojanje zidova", mine.PriceList.Single().Name);

        var bad = await client.PostAsJsonAsync("/api/contractors/me/verification", new { businessType = "Craft", businessName = "Obrt", oib = "1234567890a" });
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        var sent = await client.PostAsJsonAsync("/api/contractors/me/verification", new { businessType = "Craft", businessName = "Obrt Ličilac", oib = "12345678901" });
        Assert.Equal(HttpStatusCode.Created, sent.StatusCode);
        var request = await sent.Content.ReadFromJsonAsync<VerificationDto>(Json);

        var ana = await LoginAs("ana.horvat@primjer.hr");
        Assert.Equal(HttpStatusCode.Forbidden, (await ana.GetAsync("/api/admin/verifications")).StatusCode);

        var admin = await LoginAs("admin@primjer.hr");
        var pending = await admin.GetFromJsonAsync<List<VerificationDto>>("/api/admin/verifications", Json);
        Assert.Contains(pending!, v => v.Id == request!.Id);
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PostAsync($"/api/admin/verifications/{request!.Id}/approve", null)).StatusCode);

        var profile = await ana.GetFromJsonAsync<ContractorProfileDto>($"/api/contractors/{mine.Id}", Json);
        Assert.True(profile!.IsVerified);
    }

    [Fact]
    public async Task HiddenReview_IsNotShownOnProfile()
    {
        var admin = await LoginAs("admin@primjer.hr");
        var reviews = await admin.GetFromJsonAsync<List<AdminReviewDto>>("/api/admin/reviews", Json);
        var spam = reviews!.First(r => r.Comment.Contains("091"));

        var hide = await admin.PostAsJsonAsync($"/api/admin/reviews/{spam.Id}/hide", new { reason = "Oglašavanje" });
        Assert.Equal(HttpStatusCode.NoContent, hide.StatusCode);

        var profile = await admin.GetFromJsonAsync<ContractorProfileDto>($"/api/contractors/{spam.ContractorProfileId}", Json);
        Assert.DoesNotContain(profile!.Reviews, r => r.Id == spam.Id);
        Assert.Equal(profile.Reviews.Count, profile.ReviewCount);
    }

    [Fact]
    public async Task Admin_RejectsPendingRequest_ContractorSeesReason()
    {
        var ivan = await LoginAs("ivan.babic@primjer.hr");
        var mine = await ivan.GetFromJsonAsync<VerificationDto>("/api/contractors/me/verification", Json);
        Assert.Equal("Pending", mine!.Status.ToString());

        var admin = await LoginAs("admin@primjer.hr");
        var noReason = await admin.PostAsJsonAsync($"/api/admin/verifications/{mine.Id}/reject", new { note = "" });
        Assert.Equal(HttpStatusCode.BadRequest, noReason.StatusCode);
        var reject = await admin.PostAsJsonAsync($"/api/admin/verifications/{mine.Id}/reject", new { note = "Naziv obrta ne odgovara OIB-u." });
        Assert.Equal(HttpStatusCode.NoContent, reject.StatusCode);

        var after = await ivan.GetFromJsonAsync<VerificationDto>("/api/contractors/me/verification", Json);
        Assert.Equal("Naziv obrta ne odgovara OIB-u.", after!.AdminNote);
        var rejected = await admin.GetFromJsonAsync<List<VerificationDto>>("/api/admin/verifications?status=Rejected", Json);
        Assert.Contains(rejected!, v => v.Id == mine.Id);
    }

    [Fact]
    public async Task Admin_RevokesVerification_AndRestoresHiddenReview()
    {
        var admin = await LoginAs("admin@primjer.hr");
        var marko = (await admin.GetFromJsonAsync<PageDto<ContractorProfileDto>>("/api/contractors", Json))!.Items.First(p => p.FullName == "Marko Kovač");
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PostAsync($"/api/admin/contractors/{marko.Id}/revoke-verification", null)).StatusCode);
        Assert.False((await admin.GetFromJsonAsync<ContractorProfileDto>($"/api/contractors/{marko.Id}", Json))!.IsVerified);

        var review = (await admin.GetFromJsonAsync<List<AdminReviewDto>>("/api/admin/reviews", Json))!.First();
        await admin.PostAsJsonAsync($"/api/admin/reviews/{review.Id}/hide", new { reason = "Provjera" });
        Assert.Contains((await admin.GetFromJsonAsync<List<AdminReviewDto>>("/api/admin/reviews?hiddenOnly=true", Json))!, r => r.Id == review.Id);
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PostAsync($"/api/admin/reviews/{review.Id}/show", null)).StatusCode);
    }

    [Fact]
    public async Task Me_And_JobDetail_ReturnCurrentData()
    {
        var ana = await LoginAs("ana.horvat@primjer.hr");
        var me = await ana.GetFromJsonAsync<UserDto>("/api/auth/me", Json);
        Assert.Equal("Ana", me!.FirstName);
        var job = (await ana.GetFromJsonAsync<List<JobDto>>("/api/jobs/mine", Json))!.First();
        Assert.Equal(job.Id, (await ana.GetFromJsonAsync<JobDto>($"/api/jobs/{job.Id}", Json))!.Id);
        Assert.Equal(HttpStatusCode.NotFound, (await ana.GetAsync("/api/jobs/999999")).StatusCode);
    }

    [Fact]
    public async Task Web_RefreshTokenCookie_RenewsSession_UntilLogout()
    {
        var web = _factory.CreateClient(); // klijent pamti kolačiće kao preglednik
        var login = await web.PostAsJsonAsync("/api/auth/login", new { email = "petra.maric@primjer.hr", password = "Lozinka123!" });
        Assert.Contains(login.Headers.GetValues("Set-Cookie"), c => c.StartsWith("erez_refresh=") && c.Contains("httponly"));
        Assert.Null((await login.Content.ReadFromJsonAsync<AuthResponse>(Json))!.RefreshToken);

        var refresh = await web.PostAsync("/api/auth/refresh", null);
        Assert.Equal(HttpStatusCode.OK, refresh.StatusCode);
        var renewed = await refresh.Content.ReadFromJsonAsync<AuthResponse>(Json);
        Assert.Equal("Petra", renewed!.User.FirstName);

        Assert.Equal(HttpStatusCode.NoContent, (await web.PostAsync("/api/auth/logout", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await web.PostAsync("/api/auth/refresh", null)).StatusCode);
    }

    [Fact]
    public async Task Mobile_GetsRefreshTokenInBody()
    {
        var phone = _factory.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = false });
        phone.DefaultRequestHeaders.Add("X-Client", "mobile");
        var login = await (await phone.PostAsJsonAsync("/api/auth/login", new { email = "ivan.babic@primjer.hr", password = "Lozinka123!" }))
            .Content.ReadFromJsonAsync<AuthResponse>(Json);
        Assert.NotNull(login!.RefreshToken);

        var refreshed = await phone.PostAsJsonAsync("/api/auth/refresh", new { refreshToken = login.RefreshToken });
        Assert.Equal(HttpStatusCode.OK, refreshed.StatusCode);
        var renewed = (await refreshed.Content.ReadFromJsonAsync<AuthResponse>(Json))!;
        Assert.Equal(HttpStatusCode.OK, (await phone.PostAsJsonAsync("/api/auth/refresh", new { refreshToken = renewed.RefreshToken })).StatusCode);
        var again = await phone.PostAsJsonAsync("/api/auth/refresh", new { refreshToken = login.RefreshToken });
        Assert.Equal(HttpStatusCode.Unauthorized, again.StatusCode); // zamjena je iskorištena, pa stari token više ne vrijedi
    }

    [Fact]
    public async Task Web_LateRefresh_DoesNotDeleteNewCookie()
    {
        var web = _factory.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = false });
        static string Cookie(HttpResponseMessage r) => r.Headers.GetValues("Set-Cookie").First(c => c.StartsWith("erez_refresh=")).Split(';')[0];
        Task<HttpResponseMessage> Refresh(string cookie)
        {
            var req = new HttpRequestMessage(HttpMethod.Post, "/api/auth/refresh");
            req.Headers.Add("Cookie", cookie);
            return web.SendAsync(req);
        }
        var old = Cookie(await web.PostAsJsonAsync("/api/auth/login", new { email = "petra.maric@primjer.hr", password = "Lozinka123!" }));
        var next = Cookie(await Refresh(old));
        Assert.Equal(HttpStatusCode.OK, (await Refresh(next)).StatusCode);
        var late = await Refresh(old);
        Assert.Equal(HttpStatusCode.Unauthorized, late.StatusCode);
        Assert.False(late.Headers.Contains("Set-Cookie"));
    }

    [Fact]
    public async Task PastUnavailability_IsNotShown()
    {
        var ivan = await LoginAs("ivan.babic@primjer.hr");
        var id = (await ivan.GetFromJsonAsync<ContractorProfileDto>("/api/contractors/me", Json))!.Id;
        async Task<DateOnly?> Shown(int daysFromToday)
        {
            using var scope = _factory.Services.CreateScope();
            var until = Availability.Today().AddDays(daysFromToday);
            await scope.ServiceProvider.GetRequiredService<AppDbContext>().ContractorProfiles.Where(p => p.Id == id)
                .ExecuteUpdateAsync(u => u.SetProperty(p => p.UnavailableUntil, (DateOnly?)until));
            return (await ivan.GetFromJsonAsync<ContractorProfileDto>($"/api/contractors/{id}", Json))!.UnavailableUntil;
        }
        Assert.Equal(Availability.Today().AddDays(1), await Shown(1));
        Assert.Null(await Shown(-1));
    }

    [Fact]
    public async Task SimultaneousActions_OnlyOneSucceeds()
    {
        var (ana, marko, ivan) = (await LoginAs("ana.horvat@primjer.hr"), await LoginAs("marko.kovac@primjer.hr"), await LoginAs("ivan.babic@primjer.hr"));
        async Task<int> NewJob() => (await (await ana.PostAsJsonAsync("/api/jobs", new { serviceCategoryId = 1, title = "Istodobno", description = "Opis", city = "Split", urgency = "Flexible" }))
            .Content.ReadFromJsonAsync<JobDto>(Json))!.Id;
        async Task<int> NewOffer(HttpClient c, int job) => (await (await c.PostAsJsonAsync($"/api/jobs/{job}/offers", new { price = 50, note = "" })).Content.ReadFromJsonAsync<OfferDto>(Json))!.Id;
        static async Task OneWins(HttpStatusCode won, params Task<HttpResponseMessage>[] calls) =>
            Assert.Equal(new[] { won, HttpStatusCode.Conflict }, (await Task.WhenAll(calls)).Select(r => r.StatusCode).Order());

        for (var i = 0; i < 5; i++)
        {
            var job = await NewJob();
            await OneWins(HttpStatusCode.Created, marko.PostAsJsonAsync($"/api/jobs/{job}/offers", new { price = 50, note = "" }), marko.PostAsJsonAsync($"/api/jobs/{job}/offers", new { price = 50, note = "" }));
            var first = (await ana.GetFromJsonAsync<List<OfferDto>>($"/api/jobs/{job}/offers", Json))!.Single().Id;
            var second = await NewOffer(ivan, job);
            await OneWins(HttpStatusCode.NoContent, ana.PostAsync($"/api/offers/{first}/accept", null), ana.PostAsync($"/api/offers/{second}/accept", null));
            Assert.Single((await ana.GetFromJsonAsync<List<OfferDto>>($"/api/jobs/{job}/offers", Json))!, o => o.Status == OfferStatus.Accepted);
            await ana.PostAsync($"/api/jobs/{job}/complete", null);
            var review = new { jobRequestId = job, rating = 5, comment = "" };
            await OneWins(HttpStatusCode.Created, ana.PostAsJsonAsync("/api/contractors/reviews", review), ana.PostAsJsonAsync("/api/contractors/reviews", review));

            var other = await NewJob();
            var offer = await NewOffer(marko, other);
            await OneWins(HttpStatusCode.NoContent, ana.PostAsync($"/api/offers/{offer}/accept", null), marko.PostAsync($"/api/offers/{offer}/withdraw", null));
        }
    }

    [Fact]
    public async Task Contractor_WithdrawsOffer_ClientCancelsJob()
    {
        var petra = await LoginAs("petra.maric@primjer.hr");
        var created = await (await petra.PostAsJsonAsync("/api/jobs", new
        {
            serviceCategoryId = 2, title = "Ne radi utičnica", description = "Kupaonica", city = "Zagreb", urgency = "Flexible"
        })).Content.ReadFromJsonAsync<JobDto>(Json);

        var ivan = await LoginAs("ivan.babic@primjer.hr");
        await ivan.PostAsJsonAsync($"/api/jobs/{created!.Id}/offers", new { price = 30, note = "" });
        var mine = await ivan.GetFromJsonAsync<List<MyOfferDto>>("/api/offers/mine", Json);
        var offer = mine!.First(o => o.JobRequestId == created.Id);
        Assert.Equal(HttpStatusCode.NoContent, (await ivan.PostAsync($"/api/offers/{offer.Id}/withdraw", null)).StatusCode);
        Assert.Empty((await petra.GetFromJsonAsync<List<OfferDto>>($"/api/jobs/{created.Id}/offers", Json))!);

        var cancel = await petra.PostAsJsonAsync($"/api/jobs/{created.Id}/cancel", new { reason = "Riješeno" });
        Assert.Equal(HttpStatusCode.NoContent, cancel.StatusCode);
        var job = await petra.GetFromJsonAsync<JobDto>($"/api/jobs/{created.Id}", Json);
        Assert.Equal(JobStatus.Cancelled, job!.Status);
        Assert.Equal("Riješeno", job.CancelReason);
        Assert.DoesNotContain((await ivan.GetFromJsonAsync<PageDto<JobDto>>("/api/jobs", Json))!.Items, j => j.Id == created.Id);
    }

    [Fact]
    public async Task Client_ReceivesRealtimeNotification_ForNewOffer()
    {
        var petraToken = await TokenFor("petra.maric@primjer.hr");
        var received = new TaskCompletionSource<Notification>(TaskCreationOptions.RunContinuationsAsynchronously);
        await using var hub = new HubConnectionBuilder()
            .WithUrl(new Uri(_factory.Server.BaseAddress, "hubs/notifications"), o =>
            {
                o.HttpMessageHandlerFactory = _ => _factory.Server.CreateHandler();
                o.Transports = HttpTransportType.LongPolling;
                o.AccessTokenProvider = () => Task.FromResult<string?>(petraToken);
            })
            .AddJsonProtocol(o => o.PayloadSerializerOptions.Converters.Add(new JsonStringEnumConverter()))
            .Build();
        hub.On<Notification>("notify", n => { if (n.Type == "OfferReceived") received.TrySetResult(n); });
        await hub.StartAsync();

        var petra = await LoginAs("petra.maric@primjer.hr");
        var job = await (await petra.PostAsJsonAsync("/api/jobs", new
        {
            serviceCategoryId = 1, title = "Pušta sifon", description = "Ispod sudopera", city = "Zagreb", urgency = "Urgent"
        })).Content.ReadFromJsonAsync<JobDto>(Json);
        var ivan = await LoginAs("ivan.babic@primjer.hr");
        await ivan.PostAsJsonAsync($"/api/jobs/{job!.Id}/offers", new { price = 35, note = "Danas" });

        var n = await received.Task.WaitAsync(TimeSpan.FromSeconds(10));
        Assert.Equal(job.Id, n.JobId);
        Assert.Contains("35", n.Text);
    }

    private async Task<string> TokenFor(string email)
    {
        var res = await _factory.CreateClient().PostAsJsonAsync("/api/auth/login", new { email, password = "Lozinka123!" });
        return (await res.Content.ReadFromJsonAsync<AuthResponse>(Json))!.Token;
    }

    [Fact]
    public async Task EditedOffer_IsAcceptedOnlyWhenSeen_AndMessagesAreReturnedInOrder()
    {
        var ana = await LoginAs("ana.horvat@primjer.hr");
        var marko = await LoginAs("marko.kovac@primjer.hr");
        var tap = (await (await ana.PostAsJsonAsync("/api/jobs", new
        {
            serviceCategoryId = 1, title = "Curi tuš", description = "Crijevo", city = "Zagreb", urgency = "Flexible"
        })).Content.ReadFromJsonAsync<JobDto>(Json))!;
        async Task<OfferDto> Seen() => (await ana.GetFromJsonAsync<List<OfferDto>>($"/api/jobs/{tap.Id}/offers", Json))!.Single();
        Task<HttpResponseMessage> Accept(OfferDto o) => ana.PostAsJsonAsync($"/api/offers/{o.Id}/accept", new { seenAt = o.ChangedAt ?? o.CreatedAt });

        await marko.PostAsJsonAsync($"/api/jobs/{tap.Id}/offers", new { price = 45, note = "" });
        var first = await Seen();
        Assert.Equal(HttpStatusCode.Forbidden, (await ana.PutAsJsonAsync($"/api/offers/{first.Id}", new { price = 1, note = "" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await marko.PutAsJsonAsync($"/api/offers/{first.Id}", new { price = 0, note = "" })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await marko.PutAsJsonAsync($"/api/offers/{first.Id}", new { price = 60, note = "S dijelovima" })).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await Accept(first)).StatusCode);
        var changed = await Seen();
        Assert.Equal((60m, "S dijelovima"), (changed.Price, changed.Note));
        Assert.Null(first.ChangedAt);
        Assert.NotNull(changed.ChangedAt);
        Assert.Equal(HttpStatusCode.NoContent, (await Accept(changed)).StatusCode);
        var markoId = changed.ContractorId;
        foreach (var text in new[] { "Dobar dan.", "Kada dolazite?" })
            await ana.PostAsJsonAsync($"/api/jobs/{tap.Id}/messages", new { recipientId = markoId, content = text });

        var send = await ana.PostAsJsonAsync($"/api/jobs/{tap.Id}/messages", new { recipientId = markoId, content = "Srijeda odgovara." });
        Assert.Equal(HttpStatusCode.Created, send.StatusCode);

        var thread = (await ana.GetFromJsonAsync<PageDto<MessageDto>>($"/api/jobs/{tap.Id}/messages?withUserId={markoId}", Json))!.Items;
        Assert.Equal("Srijeda odgovara.", thread.Last().Content);
        Assert.True(thread.Zip(thread.Skip(1)).All(p => p.First.SentAt <= p.Second.SentAt));
    }
}
