using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using ERez.Api.Dtos;

namespace ERez.Tests;

/// <summary>Uz „Ostalo” klijent i majstor upisuju o kojoj je usluzi riječ.</summary>
[Collection("api")]
public class OtherServiceTests : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };
    private readonly ApiFactory _factory;

    public OtherServiceTests(ApiFactory factory) => _factory = factory;

    private async Task<HttpClient> LoginAs(string name)
    {
        var client = _factory.CreateClient();
        var res = await client.PostAsJsonAsync("/api/auth/login", new { email = $"{name}@primjer.hr", password = "Lozinka123!" });
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", (await res.Content.ReadFromJsonAsync<AuthResponse>(Json))!.Token);
        return client;
    }

    private static Task<HttpResponseMessage> Post(HttpClient client, int category, string? other) => client.PostAsJsonAsync("/api/jobs", new
    {
        serviceCategoryId = category, title = "Zapinje brava", description = "Ključ se teško okreće", city = "Split", urgency = "ThisWeek", otherService = other
    });

    [Theory]
    [InlineData(6, "  Bravar  i ključar ", "Ostalo: Bravar i ključar")]
    [InlineData(6, "  ", "Ostalo")]
    [InlineData(6, null, "Ostalo")]
    [InlineData(1, "Bravar", "Vodoinstalater")]
    public async Task Job_ShowsOtherService_ToContractor(int category, string? other, string expected)
    {
        var res = await Post(await LoginAs("ana.horvat"), category, other);
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var id = (await res.Content.ReadFromJsonAsync<JobDto>(Json))!.Id;

        var ivan = await LoginAs("ivan.babic");
        Assert.Equal(expected, (await ivan.GetFromJsonAsync<JobDto>($"/api/jobs/{id}", Json))!.ServiceCategory);
        Assert.Equal(HttpStatusCode.Created, (await ivan.PostAsJsonAsync($"/api/jobs/{id}/offers", new { price = 40, note = "" })).StatusCode);
        Assert.Equal(expected, (await ivan.GetFromJsonAsync<List<MyOfferDto>>("/api/offers/mine", Json))!.Single(o => o.JobRequestId == id).ServiceCategory);
    }

    [Fact]
    public async Task TooLongOtherService_IsRejected() =>
        Assert.Equal(HttpStatusCode.BadRequest, (await Post(await LoginAs("ana.horvat"), 6, new string('a', 61))).StatusCode);

    [Fact]
    public async Task Contractor_SavesAndChangesOtherService()
    {
        var tomislav = await LoginAs("tomislav.peric");
        async Task<List<ContractorServiceDto>> Save(params object[] services)
        {
            var res = await tomislav.PutAsJsonAsync("/api/contractors/me", new { bio = "", yearsOfExperience = 3, serviceArea = "Split", services });
            Assert.Equal(HttpStatusCode.OK, res.StatusCode);
            return (await tomislav.GetFromJsonAsync<ContractorProfileDto>("/api/contractors/me", Json))!.Services;
        }

        var saved = await Save(new { categoryId = 1, priceFrom = 30, otherService = "ne vrijedi" }, new { categoryId = 6, priceFrom = 20, otherService = " Bravar " });
        Assert.Equal(new ContractorServiceDto(1, "Vodoinstalater", 30, null), saved[0]);
        Assert.Equal(new ContractorServiceDto(6, "Ostalo: Bravar", 20, "Bravar"), saved[1]);

        saved = await Save(new { categoryId = 6, priceFrom = 25, otherService = "Keramičar" });
        Assert.Equal(new ContractorServiceDto(6, "Ostalo: Keramičar", 25, "Keramičar"), Assert.Single(saved));
    }
}
