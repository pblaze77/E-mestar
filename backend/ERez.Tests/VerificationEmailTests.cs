using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using ERez.Api.Dtos;

namespace ERez.Tests;

/// <summary>Ishod provjere majstoru stiže i e-mailom, jer obavijest u aplikaciji vidi samo dok je otvorena.</summary>
[Collection("api")]
public class VerificationEmailTests : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };
    private readonly ApiFactory _factory;

    public VerificationEmailTests(ApiFactory factory) => _factory = factory;

    private async Task<HttpClient> LoginAs(string email)
    {
        var client = _factory.CreateClient();
        var res = await client.PostAsJsonAsync("/api/auth/login", new { email, password = "Lozinka123!" });
        var auth = (await res.Content.ReadFromJsonAsync<AuthResponse>(Json))!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);
        return client;
    }

    private static async Task<VerificationDto> Submit(HttpClient contractor)
    {
        var res = await contractor.PostAsJsonAsync("/api/contractors/me/verification", new { businessType = "Craft", businessName = "Obrt", oib = "12345678901" });
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        return (await res.Content.ReadFromJsonAsync<VerificationDto>(Json))!;
    }

    private List<(string To, string Subject, string Text, string Html)> MailsTo(string email) => _factory.Emails.Messages.Where(m => m.To == email).ToList();

    [Fact]
    public async Task EveryOutcome_IsEmailedToContractor()
    {
        const string email = "dario.knezevic@primjer.hr";
        var contractor = await LoginAs(email);
        var admin = await LoginAs("admin@primjer.hr");

        var first = await Submit(contractor);
        await admin.PostAsJsonAsync($"/api/admin/verifications/{first.Id}/reject", new { note = "Obrt <b>nije</b> u registru & OIB" });
        var rejected = Assert.Single(MailsTo(email));
        Assert.Contains("odbijen", rejected.Subject);
        Assert.Contains("Obrt <b>nije</b> u registru & OIB", rejected.Text);
        Assert.Contains("Obrt &lt;b&gt;nije&lt;/b&gt; u registru &amp; OIB", rejected.Html);
        Assert.Contains("novi zahtjev", rejected.Text);

        var second = await Submit(contractor);
        await admin.PostAsync($"/api/admin/verifications/{second.Id}/approve", null);
        Assert.Equal(2, MailsTo(email).Count);
        Assert.Contains("provjeren", MailsTo(email)[1].Subject);

        var revoke = $"/api/admin/contractors/{second.ContractorProfileId}/revoke-verification";
        await admin.PostAsync(revoke, null);
        Assert.Equal(HttpStatusCode.NoContent, (await admin.PostAsync(revoke, null)).StatusCode); // ponovljeno ukidanje ne šalje novu poruku
        Assert.Equal(3, MailsTo(email).Count);
        Assert.Contains("uklonjena", MailsTo(email)[2].Subject);
        Assert.Contains("novi zahtjev", MailsTo(email)[2].Text);
    }

    [Fact]
    public async Task FailedEmail_DoesNotUndoDecision()
    {
        var contractor = await LoginAs("goran.saric@primjer.hr");
        var admin = await LoginAs("admin@primjer.hr");
        var request = await Submit(contractor);
        _factory.Emails.Fails = true;
        try
        {
            Assert.Equal(HttpStatusCode.NoContent, (await admin.PostAsync($"/api/admin/verifications/{request.Id}/approve", null)).StatusCode);
        }
        finally { _factory.Emails.Fails = false; }
        Assert.True((await contractor.GetFromJsonAsync<ContractorProfileDto>("/api/contractors/me", Json))!.IsVerified);
    }
}
