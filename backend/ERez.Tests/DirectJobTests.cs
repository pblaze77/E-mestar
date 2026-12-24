using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using ERez.Api.Dtos;
using ERez.Api.Models;

namespace ERez.Tests;

/// <summary>Obavijest o novom poslu i zahtjev upućen samo jednom majstoru.</summary>
[Collection("api")]
public class DirectJobTests : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };
    private const string Split = "Split";
    private readonly ApiFactory _factory;

    public DirectJobTests(ApiFactory factory) => _factory = factory;

    private record Account(HttpClient Api, UserDto User, int ProfileId);

    private async Task<Account> Register(string role, string city = Split, int category = 1, bool confirm = true)
    {
        var email = $"posao.{Guid.NewGuid():N}@primjer.hr";
        var api = _factory.CreateClient();
        var res = await api.PostAsJsonAsync("/api/auth/register", new { email, password = "Lozinka123!", firstName = "Nova", lastName = "Osoba", city, role });
        var auth = (await res.Content.ReadFromJsonAsync<AuthResponse>(Json))!;
        api.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);
        if (!confirm) return new(api, auth.User, 0);
        await Ok(api.PostAsJsonAsync("/api/auth/me/email/confirm", new { code = _factory.Emails.Codes[email] }));
        if (role != "Contractor") return new(api, auth.User, 0);
        await Ok(api.PutAsJsonAsync("/api/contractors/me", new { bio = "", yearsOfExperience = 1, serviceArea = city, services = new[] { new { categoryId = category } } }));
        return new(api, auth.User, (await api.GetFromJsonAsync<ContractorProfileDto>("/api/contractors/me", Json))!.Id);
    }

    private static async Task<HttpResponseMessage> Ok(Task<HttpResponseMessage> call)
    {
        var res = await call;
        Assert.True(res.IsSuccessStatusCode, $"{res.StatusCode}: {await res.Content.ReadAsStringAsync()}");
        return res;
    }

    private static Task<HttpResponseMessage> Post(Account client, string title, int? contractorProfileId = null, int category = 1) => client.Api.PostAsJsonAsync("/api/jobs",
        new { serviceCategoryId = category, title, description = "Opis", city = Split, urgency = "Urgent", contractorProfileId });
    private static async Task<int> NewJob(Account client, string title, int? contractorProfileId = null) =>
        (await (await Ok(Post(client, title, contractorProfileId))).Content.ReadFromJsonAsync<JobDto>(Json))!.Id;
    private static async Task<HttpStatusCode> Status(Task<HttpResponseMessage> call) => (await call).StatusCode;
    private static async Task<List<JobDto>> Direct(Account c) => (await c.Api.GetFromJsonAsync<List<JobDto>>("/api/jobs/direct", Json))!;
    private static async Task<bool> Listed(Account c, int job) =>
        (await c.Api.GetFromJsonAsync<PageDto<JobDto>>("/api/jobs?take=50", Json))!.Items.Any(j => j.Id == job);

    /// <summary>Red šalje poruke redom, pa kad stigne zadnja poruka za svjedoka, prijašnje su već poslane.</summary>
    private async Task<List<string>> MailsTo(Account account, Account client, Account witness)
    {
        var marker = $"Oznaka {Guid.NewGuid():N}";
        await NewJob(client, marker, witness.ProfileId);
        for (var i = 0; i < 100 && !_factory.Emails.Messages.Any(m => m.Subject.Contains(marker)); i++) await Task.Delay(50);
        Assert.Contains(_factory.Emails.Messages, m => m.Subject.Contains(marker));
        return _factory.Emails.Messages.Where(m => m.To == account.User.Email && m.Subject.Contains(':')).Select(m => m.Subject).ToList();
    }

    [Fact]
    public async Task NewJob_IsMailedOnlyToMatchingContractorsWhoWantIt()
    {
        var client = await Register("Client");
        var (match, otherCity, otherService, muted, unconfirmed, witness) = (await Register("Contractor"), await Register("Contractor", "Zagreb"),
            await Register("Contractor", category: 2), await Register("Contractor"), await Register("Contractor", confirm: false), await Register("Contractor", "Zagreb"));
        Assert.True(match.User.JobEmails);
        var saved = await Ok(muted.Api.PutAsJsonAsync("/api/auth/me", new { firstName = "Nova", lastName = "Osoba", jobEmails = false }));
        Assert.False((await saved.Content.ReadFromJsonAsync<UserDto>(Json))!.JobEmails);
        saved = await Ok(muted.Api.PutAsJsonAsync("/api/auth/me", new { firstName = "Nova", lastName = "Osoba" }));
        Assert.False((await saved.Content.ReadFromJsonAsync<UserDto>(Json))!.JobEmails); // izostavljeno ostaje kako je bilo

        var title = $"Curi <b>cijev</b> {Guid.NewGuid():N}";
        await NewJob(client, title);
        Assert.Contains($"Novi posao: {title}", await MailsTo(match, client, witness));
        foreach (var other in new[] { otherCity, otherService, muted, unconfirmed })
            Assert.Empty(await MailsTo(other, client, witness));
        Assert.DoesNotContain("<b>cijev", _factory.Emails.Messages.First(m => m.To == match.User.Email && m.Subject.Contains(title)).Html);
    }

    [Fact]
    public async Task NewOffer_IsMailedToClient_UnlessTurnedOff()
    {
        var (client, contractor, witness) = (await Register("Client"), await Register("Contractor"), await Register("Contractor", "Zagreb"));
        var title = $"Curi <b>cijev</b> {Guid.NewGuid():N}";
        var visitAt = DateTime.UtcNow.Date.AddDays(3).AddHours(9);
        await Ok(contractor.Api.PostAsJsonAsync($"/api/jobs/{await NewJob(client, title)}/offers", new { price = 48.5, note = "", visitAt }));
        Assert.Equal(new[] { $"Nova ponuda: {title}" }, await MailsTo(client, client, witness));
        var mail = _factory.Emails.Messages.Single(m => m.To == client.User.Email && m.Subject.Contains(title));
        Assert.Contains("Nova Osoba vam šalje ponudu.", mail.Html);
        Assert.Contains("48,50", mail.Html);
        Assert.Contains("dolazak:", mail.Html);
        Assert.DoesNotContain("<b>cijev", mail.Html);

        await Ok(client.Api.PutAsJsonAsync("/api/auth/me", new { firstName = "Nova", lastName = "Osoba", jobEmails = false }));
        await Ok(contractor.Api.PostAsJsonAsync($"/api/jobs/{await NewJob(client, "Druga")}/offers", new { price = 40, note = "" }));
        Assert.Single(await MailsTo(client, client, witness));
    }

    [Fact]
    public async Task OpenJob_CanBeEditedByItsClientOnly()
    {
        var (client, stranger, contractor) = (await Register("Client"), await Register("Client"), await Register("Contractor"));
        var id = await NewJob(client, "Curi pipa");
        Task<HttpResponseMessage> Edit(Account who, string title, string description = "Novi opis", string urgency = "Flexible") =>
            who.Api.PutAsJsonAsync($"/api/jobs/{id}", new { title, description, urgency });

        Assert.Equal(HttpStatusCode.Forbidden, await Status(Edit(stranger, "Tuđe")));
        Assert.Equal(HttpStatusCode.Forbidden, await Status(Edit(contractor, "Tuđe")));
        Assert.Equal(HttpStatusCode.BadRequest, await Status(Edit(client, " ")));
        Assert.Equal(HttpStatusCode.BadRequest, await Status(Edit(client, "Naslov", "")));
        Assert.Equal(HttpStatusCode.NotFound, await Status(client.Api.PutAsJsonAsync("/api/jobs/999999", new { title = "A", description = "B", urgency = "Urgent" })));

        var offer = (await (await Ok(contractor.Api.PostAsJsonAsync($"/api/jobs/{id}/offers", new { price = 40, note = "" }))).Content.ReadFromJsonAsync<OfferDto>(Json))!;
        await Ok(Edit(client, " Curi bojler "));
        await Ok(Edit(client, "Curi bojler")); // bez promjene
        var job = (await contractor.Api.GetFromJsonAsync<JobDto>($"/api/jobs/{id}", Json))!;
        Assert.Equal(("Curi bojler", "Novi opis", Urgency.Flexible, 1), (job.Title, job.Description, job.Urgency, job.OfferCount));

        await Ok(client.Api.PostAsync($"/api/offers/{offer.Id}/accept", null));
        Assert.Equal(HttpStatusCode.Conflict, await Status(Edit(client, "Prekasno")));
    }

    [Fact]
    public async Task DirectJob_IsHiddenFromOthers_UntilClientPublishesIt()
    {
        var (client, chosen, other, witness) = (await Register("Client"), await Register("Contractor"), await Register("Contractor"), await Register("Contractor", "Zagreb"));
        Assert.Equal(HttpStatusCode.BadRequest, await Status(Post(client, "Struja", chosen.ProfileId, category: 2)));
        Assert.Equal(HttpStatusCode.NotFound, await Status(Post(client, "Nitko", 999999)));
        var title = $"Samo za tebe {Guid.NewGuid():N}";
        var job = await NewJob(client, title, chosen.ProfileId);

        var file = new ByteArrayContent(TestJpeg.Build());
        file.Headers.ContentType = new("image/jpeg");
        var photo = (await (await Ok(client.Api.PostAsync($"/api/jobs/{job}/photos", new MultipartFormDataContent { { file, "file", "kvar.jpg" } }))).Content.ReadFromJsonAsync<PhotoDto>(Json))!.Id;

        Assert.Contains($"Zahtjev samo za vas: {title}", await MailsTo(chosen, client, witness));
        Assert.Empty(await MailsTo(other, client, witness));
        Assert.True((await Direct(chosen)).Single(j => j.Id == job).IsDirect);
        Assert.Empty(await Direct(other));
        Assert.False(await Listed(chosen, job));
        Assert.False(await Listed(other, job));
        Assert.Equal(HttpStatusCode.OK, await Status(chosen.Api.GetAsync($"/api/photos/{photo}")));
        foreach (var url in new[] { $"/api/jobs/{job}", $"/api/jobs/{job}/offers", $"/api/photos/{photo}" })
            Assert.Equal(HttpStatusCode.Forbidden, await Status(other.Api.GetAsync(url)));
        Assert.Equal(HttpStatusCode.Forbidden, await Status(other.Api.PostAsJsonAsync($"/api/jobs/{job}/offers", new { price = 40, note = "" })));
        Assert.Equal(HttpStatusCode.Forbidden, await Status(other.Api.PostAsJsonAsync($"/api/jobs/{job}/messages", new { recipientId = client.User.Id, content = "Pozdrav" })));
        Assert.Equal(HttpStatusCode.Forbidden, await Status(other.Api.PostAsync($"/api/jobs/{job}/decline", null)));
        Assert.Equal(HttpStatusCode.Forbidden, await Status(other.Api.PostAsync($"/api/jobs/{job}/publish", null)));

        await Ok(chosen.Api.PostAsync($"/api/jobs/{job}/decline", null));
        Assert.Empty(await Direct(chosen));
        Assert.Equal(HttpStatusCode.Conflict, await Status(chosen.Api.PostAsJsonAsync($"/api/jobs/{job}/offers", new { price = 40, note = "" })));
        var declined = (await client.Api.GetFromJsonAsync<JobDto>($"/api/jobs/{job}", Json))!;
        Assert.Equal((true, true, "Nova Osoba"), (declined.IsDirect, declined.DirectDeclined, declined.DirectContractorName));
        Assert.False(await Listed(other, job));

        await Ok(client.Api.PostAsync($"/api/jobs/{job}/publish", null));
        Assert.Equal(HttpStatusCode.Conflict, await Status(client.Api.PostAsync($"/api/jobs/{job}/publish", null)));
        Assert.True(await Listed(other, job));
        Assert.Contains($"Novi posao: {title}", await MailsTo(other, client, witness));
        Assert.DoesNotContain($"Novi posao: {title}", await MailsTo(chosen, client, witness)); // već ga je odbio
        await Ok(other.Api.PostAsJsonAsync($"/api/jobs/{job}/offers", new { price = 40, note = "" }));
    }

    [Fact]
    public async Task DirectJob_CanBeAccepted_AndStaysPrivateWhenContractorDeletesAccount()
    {
        var (client, chosen, other) = (await Register("Client"), await Register("Contractor"), await Register("Contractor"));
        var active = await NewJob(client, "U izvršenju", chosen.ProfileId);
        var waiting = await NewJob(client, "Čeka", chosen.ProfileId);
        var offer = (await (await Ok(chosen.Api.PostAsJsonAsync($"/api/jobs/{active}/offers", new { price = 40, note = "" }))).Content.ReadFromJsonAsync<OfferDto>(Json))!;
        Assert.Equal(waiting, Assert.Single(await Direct(chosen)).Id);
        Assert.Equal(HttpStatusCode.Conflict, await Status(chosen.Api.PostAsync($"/api/jobs/{active}/decline", null)));
        await Ok(client.Api.PostAsync($"/api/offers/{offer.Id}/accept", null));

        await Ok(chosen.Api.DeleteAsync("/api/auth/me"));
        foreach (var id in new[] { active, waiting })
        {
            var job = (await client.Api.GetFromJsonAsync<JobDto>($"/api/jobs/{id}", Json))!;
            Assert.Equal((JobStatus.Open, true, true, null), (job.Status, job.IsDirect, job.DirectDeclined, job.DirectContractorName));
            Assert.Equal(HttpStatusCode.Forbidden, await Status(other.Api.GetAsync($"/api/jobs/{id}")));
        }
    }
}
