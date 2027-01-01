using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using ERez.Api.Data;
using ERez.Api.Dtos;
using ERez.Api.Models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace ERez.Tests;

[Collection("api")]
public class AccountDeletionTests : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };
    private readonly ApiFactory _factory;

    public AccountDeletionTests(ApiFactory factory) => _factory = factory;

    private record Account(HttpClient Api, UserDto User, string? RefreshToken);

    private async Task<Account> Register(string role, string? email = null, bool confirm = true)
    {
        email ??= $"brisanje.{Guid.NewGuid():N}@primjer.hr";
        var api = _factory.CreateClient();
        api.DefaultRequestHeaders.Add("X-Client", "mobile");
        var res = await api.PostAsJsonAsync("/api/auth/register", new { email, password = "Lozinka123!", firstName = "Nova", lastName = "Osoba", city = "Split", role });
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var auth = (await res.Content.ReadFromJsonAsync<AuthResponse>(Json))!;
        api.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);
        if (confirm) await Ok(api.PostAsJsonAsync("/api/auth/me/email/confirm", new { code = _factory.Emails.Codes[email] }));
        return new(api, auth.User, auth.RefreshToken);
    }

    private static async Task<HttpResponseMessage> Ok(Task<HttpResponseMessage> call)
    {
        var res = await call;
        Assert.True(res.IsSuccessStatusCode, $"{res.StatusCode}: {await res.Content.ReadAsStringAsync()}");
        return res;
    }

    private static async Task<int> NewJob(Account client) => (await (await Ok(client.Api.PostAsJsonAsync("/api/jobs",
        new { serviceCategoryId = 1, title = "Curi", description = "Curi", city = "Split", urgency = "Urgent" }))).Content.ReadFromJsonAsync<JobDto>(Json))!.Id;

    private static async Task<int> Offer(Account contractor, int job) =>
        (await (await Ok(contractor.Api.PostAsJsonAsync($"/api/jobs/{job}/offers", new { price = 50, note = "" }))).Content.ReadFromJsonAsync<OfferDto>(Json))!.Id;

    private static Task Accept(Account client, int offer) => Ok(client.Api.PostAsync($"/api/offers/{offer}/accept", null));
    private static Task Write(Account from, int job, Account to) => Ok(from.Api.PostAsJsonAsync($"/api/jobs/{job}/messages", new { recipientId = to.User.Id, content = "Pozdrav" }));
    private static Task<HttpResponseMessage> Delete(Account a) => a.Api.DeleteAsync("/api/auth/me");

    private async Task<T> Db<T>(Func<AppDbContext, Task<T>> query)
    {
        using var scope = _factory.Services.CreateScope();
        return await query(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    [Fact]
    public async Task DeletedContractor_LeavesNothing_AndClientCanContinue()
    {
        var client = await Register("Client");
        var contractor = await Register("Contractor");
        var other = await Register("Contractor");

        var active = await NewJob(client);
        await Offer(other, active);
        await Accept(client, await Offer(contractor, active));
        await Ok(contractor.Api.PostAsJsonAsync($"/api/jobs/{active}/visit", new { at = DateTime.UtcNow.AddDays(2) }));
        await Ok(client.Api.PostAsJsonAsync($"/api/jobs/{active}/visit/confirm", new { at = (await client.Api.GetFromJsonAsync<JobDto>($"/api/jobs/{active}", Json))!.ProposedVisitAt }));
        await Ok(contractor.Api.PostAsJsonAsync($"/api/jobs/{active}/visit", new { at = DateTime.UtcNow.AddDays(3) }));
        await Write(client, active, contractor);
        await Write(contractor, active, client);
        var done = await NewJob(client);
        await Accept(client, await Offer(contractor, done));
        await Ok(client.Api.PostAsync($"/api/jobs/{done}/complete", null));
        await Ok(client.Api.PostAsJsonAsync("/api/contractors/reviews", new { jobRequestId = done, rating = 2, comment = "Loše" }));
        await Ok(contractor.Api.PostAsJsonAsync("/api/contractors/me/verification", new { businessType = "Craft", businessName = "Obrt", oib = "12345678901" }));

        Assert.Equal(HttpStatusCode.NoContent, (await Delete(contractor)).StatusCode);

        var id = contractor.User.Id;
        Assert.False(await Db(db => db.Users.AnyAsync(u => u.Id == id)));
        Assert.False(await Db(db => db.Offers.AnyAsync(o => o.ContractorId == id)));
        Assert.False(await Db(db => db.Messages.AnyAsync(m => m.SenderId == id || m.RecipientId == id)));
        Assert.False(await Db(db => db.ContractorProfiles.AnyAsync(p => p.UserId == id)));
        Assert.False(await Db(db => db.Reviews.AnyAsync(r => r.JobRequestId == done)));
        var mail = Assert.Single(_factory.Emails.Messages, m => m.To == contractor.User.Email && m.Subject.Contains("izbrisan"));
        Assert.Contains("možete se ponovno registrirati", mail.Text);

        // Posao u izvršenju ponovno prima ponude, a prije odbijena ponuda drugog majstora opet se može prihvatiti.
        var reopened = (await client.Api.GetFromJsonAsync<JobDto>($"/api/jobs/{active}", Json))!;
        Assert.Equal((JobStatus.Open, null, null), (reopened.Status, reopened.VisitAt, reopened.ProposedVisitAt));
        var offer = Assert.Single((await client.Api.GetFromJsonAsync<List<OfferDto>>($"/api/jobs/{active}/offers", Json))!);
        Assert.Equal(OfferStatus.Pending, offer.Status);
        await Accept(client, offer.Id);
        // Završen posao ostaje klijentu, ali se više nema koga ocijeniti.
        var closed = (await client.Api.GetFromJsonAsync<JobDto>($"/api/jobs/{done}", Json))!;
        Assert.Equal((JobStatus.Completed, false), (closed.Status, closed.CanReview));
        Assert.Equal(HttpStatusCode.Conflict, (await client.Api.PostAsJsonAsync("/api/contractors/reviews", new { jobRequestId = done, rating = 5, comment = "" })).StatusCode);

        // Stara sesija i lozinka više ne vrijede, a ista adresa može otvoriti prazan račun.
        var anon = _factory.CreateClient();
        anon.DefaultRequestHeaders.Add("X-Client", "mobile");
        Assert.Equal(HttpStatusCode.Unauthorized, (await anon.PostAsJsonAsync("/api/auth/login", new { email = contractor.User.Email, password = "Lozinka123!" })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anon.PostAsJsonAsync("/api/auth/refresh", new { refreshToken = contractor.RefreshToken })).StatusCode);
        var again = await Register("Contractor", contractor.User.Email);
        var profile = (await again.Api.GetFromJsonAsync<ContractorProfileDto>("/api/contractors/me", Json))!;
        Assert.Equal(0, profile.ReviewCount);
        Assert.False(profile.IsVerified);
        Assert.Empty((await again.Api.GetFromJsonAsync<List<MyOfferDto>>("/api/offers/mine", Json))!);
        Assert.Equal(HttpStatusCode.NoContent, (await again.Api.GetAsync("/api/contractors/me/verification")).StatusCode);
    }

    [Fact]
    public async Task DeletedClient_LeavesOnlyAnonymousReview()
    {
        var client = await Register("Client");
        var contractor = await Register("Contractor");
        var active = await NewJob(client);
        await Accept(client, await Offer(contractor, active));
        await Write(client, active, contractor);
        var done = await NewJob(client);
        await Accept(client, await Offer(contractor, done));
        await Ok(client.Api.PostAsync($"/api/jobs/{done}/complete", null));
        await Ok(client.Api.PostAsJsonAsync("/api/contractors/reviews", new { jobRequestId = done, rating = 4, comment = "Dobro" }));

        // Odgovor na recenziju: samo majstor o kojem je riječ, jedan po recenziji; ostaje i kad klijent izbriše račun.
        var reviewId = (await contractor.Api.GetFromJsonAsync<ContractorProfileDto>("/api/contractors/me", Json))!.Reviews.Single().Id;
        var reply = $"/api/contractors/reviews/{reviewId}/reply";
        Assert.Equal(HttpStatusCode.Forbidden, (await (await Register("Contractor")).Api.PutAsJsonAsync(reply, new { text = "Tuđe" })).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.Api.PutAsJsonAsync(reply, new { text = "Moje" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await contractor.Api.PutAsJsonAsync(reply, new { text = " " })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await contractor.Api.PutAsJsonAsync("/api/contractors/reviews/999999/reply", new { text = "Hvala" })).StatusCode);
        async Task<string?> SeenByClient() => (await client.Api.GetFromJsonAsync<JobDto>($"/api/jobs/{done}", Json))!.ReviewReply;
        await Ok(contractor.Api.PutAsJsonAsync(reply, new { text = " Hvala " }));
        Assert.Equal("Hvala", await SeenByClient());
        await Ok(contractor.Api.DeleteAsync(reply));
        Assert.Null(await SeenByClient());
        await Ok(contractor.Api.PutAsJsonAsync(reply, new { text = "Hvala lijepa" }));

        Assert.Equal(HttpStatusCode.NoContent, (await Delete(client)).StatusCode);

        var id = client.User.Id;
        Assert.False(await Db(db => db.Users.AnyAsync(u => u.Id == id)));
        Assert.False(await Db(db => db.JobRequests.AnyAsync(j => j.ClientId == id)));
        Assert.False(await Db(db => db.Messages.AnyAsync(m => m.SenderId == id || m.RecipientId == id)));
        // Ocjena ostaje majstoru, ali ništa u njoj ne vodi do izbrisanog klijenta.
        var profile = (await contractor.Api.GetFromJsonAsync<ContractorProfileDto>("/api/contractors/me", Json))!;
        Assert.Equal(4, profile.AverageRating);
        var review = Assert.Single(profile.Reviews);
        Assert.Equal(("Anonimni korisnik", "Dobro", "Hvala lijepa"), (review.ClientName, review.Comment, review.Reply));
        Assert.True(await Db(db => db.Reviews.AnyAsync(r => r.Id == review.Id && r.ClientId == null && r.JobRequestId == null)));
        var admin = _factory.CreateClient();
        var auth = (await (await admin.PostAsJsonAsync("/api/auth/login", new { email = "admin@primjer.hr", password = "Lozinka123!" })).Content.ReadFromJsonAsync<AuthResponse>(Json))!;
        admin.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);
        Assert.Equal("Anonimni korisnik", (await admin.GetFromJsonAsync<List<AdminReviewDto>>("/api/admin/reviews", Json))!.Single(r => r.Id == review.Id).ClientName);
        Assert.Empty((await contractor.Api.GetFromJsonAsync<List<MyOfferDto>>("/api/offers/mine", Json))!);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.Api.PostAsJsonAsync("/api/jobs",
            new { serviceCategoryId = 1, title = "Curi", description = "Curi", city = "Split", urgency = "Urgent" })).StatusCode); // stari token više ne vrijedi za objavu
        var again = await Register("Client", client.User.Email);
        Assert.Empty((await again.Api.GetFromJsonAsync<List<JobDto>>("/api/jobs/mine", Json))!);
    }

    [Fact]
    public async Task UnconfirmedAccount_CanBeDeleted_EvenWhenEmailFails()
    {
        var contractor = await Register("Contractor", confirm: false);
        _factory.Emails.Fails = true;
        try { Assert.Equal(HttpStatusCode.NoContent, (await Delete(contractor)).StatusCode); }
        finally { _factory.Emails.Fails = false; }
        Assert.False(await Db(db => db.Users.AnyAsync(u => u.Id == contractor.User.Id)));
    }

    [Fact]
    public async Task Admin_CannotDeleteOwnAccount()
    {
        var api = _factory.CreateClient();
        var auth = (await (await api.PostAsJsonAsync("/api/auth/login", new { email = "admin@primjer.hr", password = "Lozinka123!" })).Content.ReadFromJsonAsync<AuthResponse>(Json))!;
        api.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);
        Assert.Equal(HttpStatusCode.Forbidden, (await api.DeleteAsync("/api/auth/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _factory.CreateClient().DeleteAsync("/api/auth/me")).StatusCode);
    }
}
