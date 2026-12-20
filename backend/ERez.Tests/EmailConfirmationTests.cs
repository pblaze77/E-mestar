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

[Collection("api")]
public class EmailConfirmationTests : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };
    private readonly ApiFactory _factory;

    public EmailConfirmationTests(ApiFactory factory) => _factory = factory;

    private static string NewEmail() => $"potvrda.{Guid.NewGuid():N}@primjer.hr";

    private async Task<(HttpClient Client, UserDto User)> Register(string role)
    {
        var client = _factory.CreateClient();
        var res = await client.PostAsJsonAsync("/api/auth/register", new
        {
            email = NewEmail(), password = "Lozinka123!", firstName = "Nova", lastName = "Osoba", city = "Split", role
        });
        var auth = (await res.Content.ReadFromJsonAsync<AuthResponse>(Json))!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);
        return (client, auth.User);
    }

    private static Task<HttpResponseMessage> Confirm(HttpClient c, string code) => c.PostAsJsonAsync("/api/auth/me/email/confirm", new { code });
    private static Task<HttpResponseMessage> SendCode(HttpClient c) => c.PostAsync("/api/auth/me/email/code", null);
    private static Task<HttpResponseMessage> ChangeEmail(HttpClient c, string email) => c.PutAsJsonAsync("/api/auth/me", new { firstName = "Nova", lastName = "Osoba", email });
    private static async Task<UserDto> Me(HttpClient c) => (await c.GetFromJsonAsync<UserDto>("/api/auth/me", Json))!;
    private static string Wrong(string code) => code == "000000" ? "000001" : "000000";
    private static Task<HttpResponseMessage> NewJob(HttpClient c) => c.PostAsJsonAsync("/api/jobs",
        new { serviceCategoryId = 1, title = "Curi", description = "Curi", city = "Split", urgency = "Urgent" });

    /// <summary>Kao da je zadnji kod poslan ranije.</summary>
    private async Task Age(int userId, TimeSpan by)
    {
        using var scope = _factory.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<AppDbContext>().EmailCodes.Where(c => c.UserId == userId)
            .ExecuteUpdateAsync(u => u.SetProperty(c => c.SentAt, c => c.SentAt - by));
    }

    [Fact]
    public async Task Client_CanPublishJob_OnlyAfterConfirming()
    {
        var (client, user) = await Register("Client");
        Assert.False(user.EmailConfirmed);
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/jobs/mine")).StatusCode);
        var blocked = await NewJob(client);
        Assert.Equal(HttpStatusCode.Forbidden, blocked.StatusCode);
        Assert.Contains("potvrdite svoju e-mail adresu", await blocked.Content.ReadAsStringAsync());

        var code = _factory.Emails.Codes[user.Email];
        Assert.Equal(HttpStatusCode.BadRequest, (await Confirm(client, Wrong(code))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Confirm(client, "12")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Confirm(client, code)).StatusCode);
        Assert.True((await Me(client)).EmailConfirmed);
        Assert.Equal(HttpStatusCode.Created, (await NewJob(client)).StatusCode); // vrijedi odmah, i sa starim tokenom
        Assert.Equal(HttpStatusCode.OK, (await Confirm(client, code)).StatusCode); // ponovljena potvrda nije greška
        Assert.Equal(HttpStatusCode.Conflict, (await SendCode(client)).StatusCode);
    }

    [Fact]
    public async Task Contractor_IsBlockedAndHidden_UntilConfirmed()
    {
        var (client, user) = await Register("Contractor");
        foreach (var url in new[] { "/api/jobs", "/api/contractors/me", "/api/messages", "/api/messages/unread", "/api/offers/mine" })
            Assert.Equal(HttpStatusCode.Forbidden, (await client.GetAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.PostAsJsonAsync("/api/jobs/1/offers", new { price = 40, note = "" })).StatusCode);

        async Task<bool> Listed() => (await _factory.CreateClient().GetFromJsonAsync<PageDto<ContractorProfileDto>>("/api/contractors?name=nova osoba&take=100", Json))!
            .Items.Any(p => p.UserId == user.Id);
        Assert.False(await Listed());

        (await Confirm(client, _factory.Emails.Codes[user.Email])).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.OK, (await client.GetAsync("/api/jobs")).StatusCode);
        Assert.True(await Listed());
    }

    [Fact]
    public async Task ChangedEmail_IsUsedOnlyAfterConfirmation()
    {
        var (client, user) = await Register("Client");
        (await Confirm(client, _factory.Emails.Codes[user.Email])).EnsureSuccessStatusCode();
        await Age(user.Id, EmailCodeService.Cooldown);

        Assert.Equal(HttpStatusCode.Conflict, (await ChangeEmail(client, "ana.horvat@primjer.hr")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await ChangeEmail(client, "nije-mail")).StatusCode);
        Assert.Null((await Me(client)).PendingEmail);

        var next = NewEmail();
        var pending = (await (await ChangeEmail(client, $" {next.ToUpperInvariant()} ")).Content.ReadFromJsonAsync<UserDto>(Json))!;
        Assert.Equal((user.Email, next, true), (pending.Email, pending.PendingEmail, pending.EmailConfirmed));
        Assert.Equal(HttpStatusCode.OK, (await Login(user.Email)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Login(next)).StatusCode);

        var changed = (await (await Confirm(client, _factory.Emails.Codes[next])).Content.ReadFromJsonAsync<UserDto>(Json))!;
        Assert.Equal((next, null, true), (changed.Email, changed.PendingEmail, changed.EmailConfirmed));
        Assert.Equal(HttpStatusCode.Unauthorized, (await Login(user.Email)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Login(next)).StatusCode);

        // odustajanje: kod za napuštenu adresu više ne vrijedi
        await Age(user.Id, EmailCodeService.Cooldown);
        var abandoned = NewEmail();
        (await ChangeEmail(client, abandoned)).EnsureSuccessStatusCode();
        (await client.DeleteAsync("/api/auth/me/email")).EnsureSuccessStatusCode();
        await Confirm(client, _factory.Emails.Codes[abandoned]);
        Assert.Equal((next, null), ((await Me(client)).Email, (await Me(client)).PendingEmail));
    }

    [Fact]
    public async Task AddressTakenMeanwhile_IsNotAssignedTwice()
    {
        var (first, a) = await Register("Client");
        var (second, b) = await Register("Client");
        await Age(a.Id, EmailCodeService.Cooldown);
        await Age(b.Id, EmailCodeService.Cooldown);
        var wanted = NewEmail();
        (await ChangeEmail(first, wanted)).EnsureSuccessStatusCode();
        var code = _factory.Emails.Codes[wanted];
        (await ChangeEmail(second, wanted)).EnsureSuccessStatusCode();
        (await Confirm(second, _factory.Emails.Codes[wanted])).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Conflict, (await Confirm(first, code)).StatusCode);
    }

    [Fact]
    public async Task Code_HasCooldown_Expiry_AndAttemptLimit()
    {
        var (client, user) = await Register("Client");
        Assert.Equal(HttpStatusCode.TooManyRequests, (await SendCode(client)).StatusCode);

        var old = _factory.Emails.Codes[user.Email];
        await Age(user.Id, EmailCodeService.Lifetime);
        Assert.Equal(HttpStatusCode.Conflict, (await Confirm(client, old)).StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await SendCode(client)).StatusCode);
        var code = _factory.Emails.Codes[user.Email];
        for (var i = 0; i < EmailCodeService.Limits(EmailCodePurpose.ConfirmEmail).MaxAttempts; i++)
            Assert.Equal(HttpStatusCode.BadRequest, (await Confirm(client, Wrong(code))).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await Confirm(client, code)).StatusCode);

        await Age(user.Id, EmailCodeService.Cooldown);
        (await SendCode(client)).EnsureSuccessStatusCode();
        (await Confirm(client, _factory.Emails.Codes[user.Email])).EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task WhenEmailCannotBeSent_AccountIsCreated_ButChangeIsNotSaved()
    {
        _factory.Emails.Fails = true;
        try
        {
            var (client, user) = await Register("Client");
            Assert.Equal(HttpStatusCode.ServiceUnavailable, (await SendCode(client)).StatusCode);
            Assert.Equal(HttpStatusCode.ServiceUnavailable, (await ChangeEmail(client, NewEmail())).StatusCode);
            Assert.Null((await Me(client)).PendingEmail);

            _factory.Emails.Fails = false;
            Assert.Equal(HttpStatusCode.OK, (await SendCode(client)).StatusCode); // neuspjelo slanje ne pokreće čekanje
            (await Confirm(client, _factory.Emails.Codes[user.Email])).EnsureSuccessStatusCode();
        }
        finally { _factory.Emails.Fails = false; }
    }

    private Task<HttpResponseMessage> Login(string email) =>
        _factory.CreateClient().PostAsJsonAsync("/api/auth/login", new { email, password = "Lozinka123!" });
}
