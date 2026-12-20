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
public class PasswordTests : IClassFixture<ApiFactory>
{
    private const string Old = "Lozinka123!", New = "NovaLozinka9";
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };
    private readonly ApiFactory _factory;

    public PasswordTests(ApiFactory factory) => _factory = factory;

    /// <summary>Kao mobilna aplikacija, da refresh token stigne u tijelu odgovora.</summary>
    private HttpClient Anonymous()
    {
        var c = _factory.CreateClient();
        c.DefaultRequestHeaders.Add("X-Client", "mobile");
        return c;
    }

    private async Task<(HttpClient Client, AuthResponse Auth)> Register(string role = "Client")
    {
        var client = Anonymous();
        var auth = await Read(await client.PostAsJsonAsync("/api/auth/register", new
        {
            email = $"lozinka.{Guid.NewGuid():N}@primjer.hr", password = Old, firstName = "Nova", lastName = "Osoba", city = "Split", role
        }));
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);
        return (client, auth);
    }

    private static async Task<AuthResponse> Read(HttpResponseMessage res)
    {
        res.EnsureSuccessStatusCode();
        return (await res.Content.ReadFromJsonAsync<AuthResponse>(Json))!;
    }

    private Task<HttpResponseMessage> Login(string email, string password) => Anonymous().PostAsJsonAsync("/api/auth/login", new { email, password });
    private Task<HttpResponseMessage> Refresh(string? refreshToken) => Anonymous().PostAsJsonAsync("/api/auth/refresh", new { refreshToken });
    private Task<HttpResponseMessage> Forgot(string email) => Anonymous().PostAsJsonAsync("/api/auth/password/forgot", new { email });
    private Task<HttpResponseMessage> Reset(string email, string code, string newPassword = New) =>
        Anonymous().PostAsJsonAsync("/api/auth/password/reset", new { email, code, newPassword });
    private static Task<HttpResponseMessage> Change(HttpClient c, string currentPassword, string newPassword) =>
        c.PutAsJsonAsync("/api/auth/me/password", new { currentPassword, newPassword });
    private static string Wrong(string code) => code == "00000000" ? "00000001" : "00000000";

    private async Task Age(int userId, TimeSpan by)
    {
        using var scope = _factory.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<AppDbContext>().EmailCodes.Where(c => c.UserId == userId)
            .ExecuteUpdateAsync(u => u.SetProperty(c => c.SentAt, c => c.SentAt - by));
    }

    [Fact]
    public async Task Change_RequiresCurrentPassword_AndValidNewOne()
    {
        var (client, auth) = await Register();
        var wrong = await Change(client, "kriva-lozinka", New);
        Assert.Equal(HttpStatusCode.BadRequest, wrong.StatusCode);
        Assert.Contains("Trenutačna lozinka nije ispravna", await wrong.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.BadRequest, (await Change(client, Old, "kratka")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Change(client, Old, Old)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Change(Anonymous(), Old, New)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Login(auth.User.Email, Old)).StatusCode);
    }

    [Fact]
    public async Task Change_SignsOutOtherDevices_ButNotThisOne()
    {
        var (client, auth) = await Register();
        var other = await Read(await Login(auth.User.Email, Old));

        var changed = await Read(await Change(client, Old, New));
        Assert.Equal(HttpStatusCode.Unauthorized, (await Login(auth.User.Email, Old)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Login(auth.User.Email, New)).StatusCode);

        // stari tokeni ne rade, a njihova ponovna uporaba ne gasi novu sesiju
        Assert.Equal(HttpStatusCode.Unauthorized, (await Refresh(other.RefreshToken)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Refresh(auth.RefreshToken)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Refresh(changed.RefreshToken)).StatusCode);
    }

    [Fact]
    public async Task Reset_SetsPassword_SignsIn_AndWorksOnce()
    {
        var (_, auth) = await Register("Contractor");
        var email = auth.User.Email;
        Assert.Equal(HttpStatusCode.NoContent, (await Forgot($" {email.ToUpperInvariant()} ")).StatusCode);
        var code = _factory.Emails.Codes[email];
        Assert.Equal(8, code.Length);
        Assert.Equal(HttpStatusCode.OK, (await Login(email, Old)).StatusCode); // sam zahtjev ništa ne mijenja

        Assert.Equal(HttpStatusCode.BadRequest, (await Reset(email, Wrong(code))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Reset(email, code, "kratka")).StatusCode);
        var reset = await Read(await Reset(email, code));
        Assert.True(reset.User.EmailConfirmed); // kod je stigao na tu adresu
        Assert.Equal(HttpStatusCode.OK, (await Refresh(reset.RefreshToken)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Refresh(auth.RefreshToken)).StatusCode);

        Assert.Equal(HttpStatusCode.Unauthorized, (await Login(email, Old)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Login(email, New)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await Reset(email, code, "TrecaLozinka9")).StatusCode);
    }

    [Fact]
    public async Task Forgot_DoesNotReveal_WhetherAccountExists()
    {
        var unknown = $"nema.{Guid.NewGuid():N}@primjer.hr";
        Assert.Equal(HttpStatusCode.NoContent, (await Forgot(unknown)).StatusCode);
        Assert.False(_factory.Emails.Codes.ContainsKey(unknown));
        Assert.Equal(HttpStatusCode.Conflict, (await Reset(unknown, "12345678")).StatusCode);

        var (_, auth) = await Register();
        Assert.Equal(HttpStatusCode.NoContent, (await Forgot(auth.User.Email)).StatusCode);
        var code = _factory.Emails.Codes[auth.User.Email];
        Assert.Equal(HttpStatusCode.NoContent, (await Forgot(auth.User.Email)).StatusCode); // prerano: odgovor je isti, a nova poruka ne ide
        Assert.Equal(code, _factory.Emails.Codes[auth.User.Email]);
    }

    [Fact]
    public async Task ResetCode_HasExpiry_AndAttemptLimit()
    {
        var (_, auth) = await Register();
        var email = auth.User.Email;
        await Forgot(email);
        var code = _factory.Emails.Codes[email];
        await Age(auth.User.Id, EmailCodeService.Lifetime);
        Assert.Equal(HttpStatusCode.Conflict, (await Reset(email, code)).StatusCode);

        await Forgot(email);
        code = _factory.Emails.Codes[email];
        for (var i = 0; i < EmailCodeService.Limits(EmailCodePurpose.ResetPassword).MaxAttempts; i++)
            Assert.Equal(HttpStatusCode.BadRequest, (await Reset(email, Wrong(code))).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await Reset(email, code)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Login(email, Old)).StatusCode);
    }

    [Fact]
    public async Task ConfirmationCode_AndResetCode_AreIndependent()
    {
        var (client, auth) = await Register();
        var confirm = _factory.Emails.Codes[auth.User.Email];
        await Forgot(auth.User.Email);
        var res = await client.PostAsJsonAsync("/api/auth/me/email/confirm", new { code = confirm });
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Reset(auth.User.Email, _factory.Emails.Codes[auth.User.Email])).StatusCode);
    }

    [Fact]
    public async Task ChangingPassword_CancelsResetCode()
    {
        var (client, auth) = await Register();
        await Forgot(auth.User.Email);
        (await Change(client, Old, New)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Conflict, (await Reset(auth.User.Email, _factory.Emails.Codes[auth.User.Email], "TrecaLozinka9")).StatusCode);
    }
}
