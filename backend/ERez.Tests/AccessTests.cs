using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using ERez.Api.Dtos;
using ERez.Api.Models;

namespace ERez.Tests;

/// <summary>Tko smije vidjeti zahtjeve, ponude i razgovore te odbijanje neispravnih vrijednosti na razini API-ja.</summary>
[Collection("api")]
public class AccessTests : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };
    private readonly ApiFactory _factory;

    public AccessTests(ApiFactory factory) => _factory = factory;

    private async Task<(HttpClient Http, int Id)> LoginAs(string name)
    {
        var client = _factory.CreateClient();
        var res = await client.PostAsJsonAsync("/api/auth/login", new { email = $"{name}@primjer.hr", password = "Lozinka123!" });
        var auth = await res.Content.ReadFromJsonAsync<AuthResponse>(Json);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth!.Token);
        return (client, auth.User.Id);
    }

    private static async Task<int> NewJob(HttpClient client)
    {
        var res = await client.PostAsJsonAsync("/api/jobs", new
        {
            serviceCategoryId = 1, title = "Curi bojler", description = "Kapa na spoju", city = "Zagreb", urgency = "Urgent"
        });
        return (await res.Content.ReadFromJsonAsync<JobDto>(Json))!.Id;
    }

    private static async Task<HttpStatusCode> Status(HttpClient client, string url) => (await client.GetAsync(url)).StatusCode;

    private static Task<List<OfferDto>?> Offers(HttpClient client, int job) =>
        client.GetFromJsonAsync<List<OfferDto>>($"/api/jobs/{job}/offers", Json);

    [Fact]
    public async Task Offers_OwnerSeesAll_ContractorOnlyOwn_OtherClientNone()
    {
        var (ana, _) = await LoginAs("ana.horvat");
        var (petra, _) = await LoginAs("petra.maric");
        var (ivan, ivanId) = await LoginAs("ivan.babic");
        var (marko, markoId) = await LoginAs("marko.kovac");
        var (tomislav, _) = await LoginAs("tomislav.peric");
        var (admin, _) = await LoginAs("admin");
        var job = await NewJob(ana);
        await ivan.PostAsJsonAsync($"/api/jobs/{job}/offers", new { price = 48, note = "Ivan" });
        await marko.PostAsJsonAsync($"/api/jobs/{job}/offers", new { price = 55, note = "Marko" });

        Assert.Equal(2, (await Offers(ana, job))!.Count);
        Assert.Equal(2, (await Offers(admin, job))!.Count);
        Assert.Equal(ivanId, (await Offers(ivan, job))!.Single().ContractorId);
        Assert.Equal(markoId, (await Offers(marko, job))!.Single().ContractorId);
        Assert.Empty((await Offers(tomislav, job))!);

        Assert.Equal(HttpStatusCode.Forbidden, await Status(petra, $"/api/jobs/{job}/offers"));
        Assert.Equal(HttpStatusCode.Forbidden, await Status(petra, $"/api/jobs/{job}"));
        Assert.Equal(HttpStatusCode.Forbidden, await Status(petra, "/api/jobs"));
        Assert.Equal(HttpStatusCode.NotFound, await Status(ana, "/api/jobs/999999/offers"));
    }

    [Fact]
    public async Task ClosedJob_IsVisibleOnlyToInvolvedContractors()
    {
        var (ana, _) = await LoginAs("ana.horvat");
        var (ivan, _) = await LoginAs("ivan.babic");
        var (marko, _) = await LoginAs("marko.kovac");
        var (tomislav, _) = await LoginAs("tomislav.peric");
        var job = await NewJob(ana);
        await ivan.PostAsJsonAsync($"/api/jobs/{job}/offers", new { price = 48, note = "" });
        var withdrawn = await (await marko.PostAsJsonAsync($"/api/jobs/{job}/offers", new { price = 52, note = "" })).Content.ReadFromJsonAsync<OfferDto>(Json);
        await marko.PostAsync($"/api/offers/{withdrawn!.Id}/withdraw", null);
        Assert.Equal(HttpStatusCode.OK, await Status(tomislav, $"/api/jobs/{job}"));

        await ana.PostAsJsonAsync($"/api/jobs/{job}/cancel", new { reason = "" });
        Assert.Equal(HttpStatusCode.OK, await Status(ivan, $"/api/jobs/{job}"));
        Assert.Equal(HttpStatusCode.OK, await Status(marko, $"/api/jobs/{job}"));
        Assert.Equal(HttpStatusCode.Forbidden, await Status(tomislav, $"/api/jobs/{job}"));
    }

    [Fact]
    public async Task Conversations_StartWithAcceptedOffer_AndShowUnreadCountUntilThreadIsOpened()
    {
        var (petra, petraId) = await LoginAs("petra.maric");
        var (ivan, ivanId) = await LoginAs("ivan.babic");
        var (marko, _) = await LoginAs("marko.kovac");
        var job = await NewJob(petra);
        async Task<ConversationDto?> Find(HttpClient client) =>
            (await client.GetFromJsonAsync<PageDto<ConversationDto>>("/api/messages", Json))!.Items.SingleOrDefault(c => c.JobRequestId == job);

        foreach (var contractor in new[] { ivan, marko })
            await contractor.PostAsJsonAsync($"/api/jobs/{job}/offers", new { price = 48, note = "" });
        Assert.Null(await Find(petra)); // ponuda još nije prihvaćena
        await petra.PostAsync($"/api/offers/{(await Offers(petra, job))!.Single(o => o.ContractorId == ivanId).Id}/accept", null);

        // razgovor je odmah na vrhu popisa obje strane, i bez poruka
        foreach (var (client, withId) in new[] { (petra, ivanId), (ivan, petraId) })
        {
            var page = (await client.GetFromJsonAsync<PageDto<ConversationDto>>("/api/messages", Json))!;
            var started = page.Items[0];
            Assert.Equal((job, withId, 0, 0, false), (started.JobRequestId, started.WithUserId, started.LastMessageId, started.Unread, started.LastFromMe));
            Assert.Equal("Ponuda je prihvaćena, možete se dogovoriti", started.LastMessage);
        }

        foreach (var text in new[] { "Je li hitno?", "Mogu doći danas." })
            await ivan.PostAsJsonAsync($"/api/jobs/{job}/messages", new { recipientId = petraId, content = text });

        var unread = (await Find(petra))!;
        Assert.Equal(2, unread.Unread);
        Assert.Equal("Mogu doći danas.", unread.LastMessage);
        Assert.Equal("Ivan Babić", unread.WithName);
        Assert.False(unread.LastFromMe);
        Assert.Equal(0, (await Find(ivan))!.Unread);
        Assert.True((await Find(ivan))!.LastFromMe);
        Assert.Null(await Find(marko));

        await petra.GetAsync($"/api/jobs/{job}/messages?withUserId={ivanId}");
        Assert.Equal(0, (await Find(petra))!.Unread);
        Assert.Equal(HttpStatusCode.Unauthorized, await Status(_factory.CreateClient(), "/api/messages"));
    }

    [Fact]
    public async Task CompletedJob_WaitsForReviewUntilClientSendsIt()
    {
        var (ana, _) = await LoginAs("ana.horvat");
        var (ivan, _) = await LoginAs("ivan.babic");
        var job = await NewJob(ana);
        await ivan.PostAsJsonAsync($"/api/jobs/{job}/offers", new { price = 48, note = "" });
        await ana.PostAsync($"/api/offers/{(await Offers(ana, job))!.Single().Id}/accept", null);
        async Task<(bool Has, bool Can)> Review(HttpClient api)
        {
            var dto = (await api.GetFromJsonAsync<JobDto>($"/api/jobs/{job}", Json))!;
            return (dto.HasReview, dto.CanReview);
        }
        Assert.Equal((false, false), await Review(ana));
        await ana.PostAsync($"/api/jobs/{job}/complete", null);

        Assert.Equal((false, true), await Review(ana));
        Assert.Equal((false, false), await Review(ivan)); // majstora se ne podsjeća
        await ana.PostAsJsonAsync("/api/contractors/reviews", new { jobRequestId = job, rating = 5, comment = "" });
        Assert.Equal((true, false), await Review(ana));
    }

    [Fact]
    public async Task ClientCity_IsChosenAfterRegistration_AndRemembered()
    {
        var client = _factory.CreateClient();
        object Data(string email, string role) => new { email, password = "Lozinka123!", firstName = "A", lastName = "B", role };
        var contractor = await client.PostAsJsonAsync("/api/auth/register", Data($"g.{Guid.NewGuid():N}@primjer.hr", "Contractor"));
        Assert.Equal(HttpStatusCode.BadRequest, contractor.StatusCode);
        Assert.Contains("Odaberite grad.", await contractor.Content.ReadAsStringAsync());

        var email = $"g.{Guid.NewGuid():N}@primjer.hr";
        var auth = (await (await client.PostAsJsonAsync("/api/auth/register", Data(email, "Client"))).Content.ReadFromJsonAsync<AuthResponse>(Json))!;
        Assert.Equal("", auth.User.City);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PutAsJsonAsync("/api/auth/me/city", new { city = "Split" })).StatusCode);
        client.DefaultRequestHeaders.Authorization = new("Bearer", auth.Token);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PutAsJsonAsync("/api/auth/me/city", new { city = " " })).StatusCode);
        (await client.PutAsJsonAsync("/api/auth/me/city", new { city = " Split " })).EnsureSuccessStatusCode();

        var login = await _factory.CreateClient().PostAsJsonAsync("/api/auth/login", new { email, password = "Lozinka123!" });
        Assert.Equal("Split", (await login.Content.ReadFromJsonAsync<AuthResponse>(Json))!.User.City);
    }

    [Theory]
    [InlineData(99)]
    [InlineData(-1)]
    public async Task UnknownEnumValues_AreRejected(int value)
    {
        var register = await _factory.CreateClient().PostAsJsonAsync("/api/auth/register", new
        {
            email = $"u.{Guid.NewGuid():N}@primjer.hr", password = "Lozinka123!", firstName = "A", lastName = "B", city = "Zagreb", role = value
        });
        Assert.Equal(HttpStatusCode.BadRequest, register.StatusCode);

        var (ana, _) = await LoginAs("ana.horvat");
        var job = await ana.PostAsJsonAsync("/api/jobs", new { serviceCategoryId = 1, title = "X", description = "Y", city = "Z", urgency = value });
        Assert.Equal(HttpStatusCode.BadRequest, job.StatusCode);
        var payment = await ana.PostAsJsonAsync("/api/jobs",
            new { serviceCategoryId = 1, title = "X", description = "Y", city = "Z", urgency = "Urgent", paymentMethod = value });
        Assert.Equal(HttpStatusCode.BadRequest, payment.StatusCode);
        Assert.Contains("Nepostojeći način plaćanja.", await payment.Content.ReadAsStringAsync());
    }

    [Theory]
    [InlineData(-50)]
    [InlineData(99999999999)]
    public async Task PriceOutOfRange_IsRejected(long price)
    {
        var (tomislav, _) = await LoginAs("tomislav.peric");
        var res = await tomislav.PutAsJsonAsync("/api/contractors/me", new
        {
            bio = "", yearsOfExperience = 1, serviceArea = "Zagreb", services = new[] { new { categoryId = 1, priceFrom = price } }
        });
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        Assert.Contains("Okvirna cijena", await res.Content.ReadAsStringAsync());

        var item = await tomislav.PutAsJsonAsync("/api/contractors/me", new
        {
            bio = "", yearsOfExperience = 1, serviceArea = "Zagreb", services = new[] { new { categoryId = 1 } },
            priceList = new[] { new { categoryId = 1, name = "Sifon", unit = "Fixed", price } }
        });
        Assert.Equal(HttpStatusCode.BadRequest, item.StatusCode);

        var (ana, _) = await LoginAs("ana.horvat");
        var offer = await tomislav.PostAsJsonAsync($"/api/jobs/{await NewJob(ana)}/offers", new { price, note = "" });
        Assert.Equal(HttpStatusCode.BadRequest, offer.StatusCode);
    }

    [Fact]
    public async Task ValidationMessages_AreCroatian()
    {
        var (ana, _) = await LoginAs("ana.horvat");
        var (ivan, _) = await LoginAs("ivan.babic");
        static async Task<string> Text(HttpResponseMessage res)
        {
            Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
            var errors = (await res.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("errors");
            var text = string.Join(" ", errors.EnumerateObject().SelectMany(e => e.Value.EnumerateArray()).Select(e => e.GetString()));
            Assert.DoesNotContain("The ", text);
            return text;
        }

        var job = await NewJob(ana);
        Assert.Contains("između 1 i 100000 €", await Text(await ivan.PostAsJsonAsync($"/api/jobs/{job}/offers", new { price = 0, note = "" })));
        Assert.Contains("Polje „Napomena” je obavezno.", await Text(await ivan.PostAsJsonAsync($"/api/jobs/{job}/offers", new { price = 40 })));
        Assert.Contains("Polje „Naslov” je obavezno.", await Text(await ana.PostAsJsonAsync("/api/jobs",
            new { serviceCategoryId = 1, title = " ", description = "Y", city = "Z", urgency = "Urgent" })));
        var register = await Text(await _factory.CreateClient().PostAsJsonAsync("/api/auth/register",
            new { email = "nije-mail", password = "123", firstName = "A", lastName = "B", city = "Z", role = "Client" }));
        Assert.Contains("E-mail adresa nije ispravna.", register);
        Assert.Contains("Polje „Lozinka” mora imati najmanje 8 znakova.", register);
    }

    [Fact]
    public async Task Search_MarksJobsWithMyOffer_AndMyOffersHaveDescription()
    {
        var (ana, _) = await LoginAs("ana.horvat");
        var (ivan, _) = await LoginAs("ivan.babic");
        var (marko, _) = await LoginAs("marko.kovac");
        var job = await NewJob(ana);
        await ivan.PostAsJsonAsync($"/api/jobs/{job}/offers", new { price = 35.5, note = "" });

        async Task<bool> Marked(HttpClient client) =>
            (await client.GetFromJsonAsync<PageDto<JobDto>>("/api/jobs", Json))!.Items.Single(j => j.Id == job).HasMyOffer;
        Assert.True(await Marked(ivan));
        Assert.False(await Marked(marko));

        var mine = (await ivan.GetFromJsonAsync<List<MyOfferDto>>("/api/offers/mine", Json))!.Single(o => o.JobRequestId == job);
        Assert.Equal("Kapa na spoju", mine.JobDescription);
        Assert.Equal(35.5m, mine.Price);
        await ivan.PostAsync($"/api/offers/{mine.Id}/withdraw", null);
        Assert.False(await Marked(ivan)); // nakon povlačenja može poslati novu
    }

    [Fact]
    public async Task RevokedVerification_MovesFromApprovedToRevoked()
    {
        var (admin, _) = await LoginAs("admin");
        Task<List<VerificationDto>?> List(VerificationStatus status) =>
            admin.GetFromJsonAsync<List<VerificationDto>>($"/api/admin/verifications?status={status}", Json);

        var approved = (await List(VerificationStatus.Approved))!.First();
        await admin.PostAsync($"/api/admin/contractors/{approved.ContractorProfileId}/revoke-verification", null);
        Assert.DoesNotContain((await List(VerificationStatus.Approved))!, v => v.Id == approved.Id);
        Assert.Contains((await List(VerificationStatus.Revoked))!, v => v.Id == approved.Id);
    }
}
