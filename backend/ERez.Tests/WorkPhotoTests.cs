using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using ERez.Api.Data;
using ERez.Api.Dtos;
using ERez.Api.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace ERez.Tests;

/// <summary>Slike radova na profilu majstora i slike završenog rada uz recenziju.</summary>
[Collection("api")]
public class WorkPhotoTests : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };
    private readonly ApiFactory _factory;

    public WorkPhotoTests(ApiFactory factory) => _factory = factory;

    private async Task<HttpClient> Register(string role)
    {
        var email = $"radovi.{Guid.NewGuid():N}@primjer.hr";
        var api = _factory.CreateClient();
        var res = await api.PostAsJsonAsync("/api/auth/register", new { email, password = "Lozinka123!", firstName = "Nova", lastName = "Osoba", city = "Split", role });
        var auth = (await res.Content.ReadFromJsonAsync<AuthResponse>(Json))!;
        api.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.Token);
        (await api.PostAsJsonAsync("/api/auth/me/email/confirm", new { code = _factory.Emails.Codes[email] })).EnsureSuccessStatusCode();
        return api;
    }

    private async Task<HttpClient> Admin()
    {
        var api = _factory.CreateClient();
        var auth = await (await api.PostAsJsonAsync("/api/auth/login", new { email = "admin@primjer.hr", password = "Lozinka123!" })).Content.ReadFromJsonAsync<AuthResponse>(Json);
        api.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth!.Token);
        return api;
    }

    private async Task<T> Db<T>(Func<AppDbContext, Task<T>> query)
    {
        using var scope = _factory.Services.CreateScope();
        return await query(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    private static byte[] WithLocation() => TestJpeg.Build(extra: TestJpeg.Segment(0xE1, Encoding.ASCII.GetBytes("Exif\0\0GPS")));

    private static Task<HttpResponseMessage> AddWork(HttpClient api, byte[] photo, string? caption = null)
    {
        var body = new MultipartFormDataContent { { new ByteArrayContent(photo), "file", "rad.jpg" } };
        if (caption is not null) body.Add(new StringContent(caption), "caption");
        return api.PostAsync("/api/contractors/me/works", body);
    }

    private static async Task<WorkPhotoDto> Work(HttpResponseMessage res)
    {
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        return (await res.Content.ReadFromJsonAsync<WorkPhotoDto>(Json))!;
    }

    private static async Task<ContractorProfileDto> Mine(HttpClient api) => (await api.GetFromJsonAsync<ContractorProfileDto>("/api/contractors/me", Json))!;

    private static async Task<int> CompletedJob(HttpClient client, HttpClient contractor)
    {
        var job = (await (await client.PostAsJsonAsync("/api/jobs", new { serviceCategoryId = 1, title = "Curi", description = "Curi", city = "Split", urgency = "Urgent" })).Content.ReadFromJsonAsync<JobDto>(Json))!.Id;
        var offer = (await (await contractor.PostAsJsonAsync($"/api/jobs/{job}/offers", new { price = 50, note = "" })).Content.ReadFromJsonAsync<OfferDto>(Json))!.Id;
        (await client.PostAsync($"/api/offers/{offer}/accept", null)).EnsureSuccessStatusCode();
        (await client.PostAsync($"/api/jobs/{job}/complete", null)).EnsureSuccessStatusCode();
        return job;
    }

    private static Task<HttpResponseMessage> Review(HttpClient client, int job, string rating, string? comment, params byte[][] photos)
    {
        var body = new MultipartFormDataContent { { new StringContent(job.ToString()), "jobRequestId" }, { new StringContent(rating), "rating" } };
        if (comment is not null) body.Add(new StringContent(comment), "comment");
        foreach (var photo in photos) body.Add(new ByteArrayContent(photo), "files", "rad.jpg");
        return client.PostAsync("/api/contractors/reviews/photos", body);
    }

    [Fact]
    public async Task Work_IsCleaned_AndEveryoneSeesIt_InOrderAdded()
    {
        var api = await Register("Contractor");
        Assert.Empty((await Mine(api)).Works);
        var first = await Work(await AddWork(api, WithLocation(), "  Nova slavina "));
        var second = await Work(await AddWork(api, TestJpeg.Draw(1000, 800)));
        Assert.Equal(("Nova slavina", ""), (first.Caption, second.Caption));

        var anyone = _factory.CreateClient();
        var id = (await Mine(api)).Id;
        Assert.Equal(new[] { first, second }, (await anyone.GetFromJsonAsync<ContractorProfileDto>($"/api/contractors/{id}", Json))!.Works);
        Assert.Equal(TestJpeg.Build(), await anyone.GetByteArrayAsync($"/api/works/{first.Id}"));
        Assert.Equal((450, 360), TestJpeg.Size(await anyone.GetByteArrayAsync($"/api/works/{second.Id}/small")));
        Assert.Equal(HttpStatusCode.NotFound, (await anyone.GetAsync("/api/works/999999")).StatusCode);
    }

    [Fact]
    public async Task OnlyOwner_ChangesCaptionAndDeletes()
    {
        var api = await Register("Contractor");
        var other = await Register("Contractor");
        var client = await Register("Client");
        var work = await Work(await AddWork(api, TestJpeg.Build()));
        var url = $"/api/contractors/me/works/{work.Id}";

        Assert.Equal(HttpStatusCode.NoContent, (await api.PutAsJsonAsync(url, new { caption = " Tuš kabina " })).StatusCode);
        Assert.Equal("Tuš kabina", Assert.Single((await Mine(api)).Works).Caption);
        Assert.Equal(HttpStatusCode.BadRequest, (await api.PutAsJsonAsync(url, new { caption = new string('a', 81) })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await api.PutAsJsonAsync(url, new { caption = "" })).StatusCode);

        Assert.Equal(HttpStatusCode.NotFound, (await other.PutAsJsonAsync(url, new { caption = "Tuđe" })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await other.DeleteAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await client.DeleteAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await AddWork(client, TestJpeg.Build())).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await AddWork(_factory.CreateClient(), TestJpeg.Build())).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await api.DeleteAsync(url)).StatusCode);
        Assert.Empty((await Mine(api)).Works);
        Assert.Equal(HttpStatusCode.NotFound, (await api.GetAsync($"/api/works/{work.Id}")).StatusCode);
    }

    [Fact]
    public async Task InvalidWork_AndThirteenth_AreRejected()
    {
        var api = await Register("Contractor");
        Assert.Equal(HttpStatusCode.BadRequest, (await AddWork(api, Encoding.ASCII.GetBytes("nije slika"))).StatusCode);
        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, (await AddWork(api, new byte[PhotoService.MaxBytes + 1])).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await AddWork(api, TestJpeg.Build(), new string('a', 81))).StatusCode);
        for (var i = 0; i < 12; i++) await Work(await AddWork(api, TestJpeg.Build()));
        Assert.Equal(HttpStatusCode.Conflict, (await AddWork(api, TestJpeg.Build())).StatusCode);
        Assert.Equal(12, (await Mine(api)).Works.Count);
    }

    [Fact]
    public async Task SavingProfile_KeepsWorks()
    {
        var api = await Register("Contractor");
        await Work(await AddWork(api, TestJpeg.Build(), "Bojler"));
        var res = await api.PutAsJsonAsync("/api/contractors/me", new { bio = "Opis", yearsOfExperience = 1, serviceArea = "Split", services = Array.Empty<object>(), workDays = 31, acceptsUrgent = false });
        Assert.Equal("Bojler", Assert.Single((await res.Content.ReadFromJsonAsync<ContractorProfileDto>(Json))!.Works).Caption);
    }

    [Fact]
    public async Task ReviewPhotos_ArePublic_UntilReviewIsHidden()
    {
        var contractor = await Register("Contractor");
        var client = await Register("Client");
        var job = await CompletedJob(client, contractor);
        Assert.Equal(HttpStatusCode.Created, (await Review(client, job, "5", " Odlično ", WithLocation(), TestJpeg.Draw(1000, 800))).StatusCode);

        var review = Assert.Single((await Mine(contractor)).Reviews);
        Assert.Equal(("Odlično", 5, 2), (review.Comment, review.Rating, review.PhotoIds.Count));
        var anyone = _factory.CreateClient();
        var url = $"/api/reviews/photos/{review.PhotoIds[0]}";
        Assert.Equal(TestJpeg.Build(), await anyone.GetByteArrayAsync(url));
        Assert.Equal((450, 360), TestJpeg.Size(await anyone.GetByteArrayAsync($"/api/reviews/photos/{review.PhotoIds[1]}/small")));

        var admin = await Admin();
        (await admin.PostAsJsonAsync($"/api/admin/reviews/{review.Id}/hide", new { reason = "Osobni podaci" })).EnsureSuccessStatusCode();
        foreach (var api in new[] { anyone, contractor, client })
            foreach (var address in new[] { url, $"{url}/small" })
                Assert.Equal(HttpStatusCode.NotFound, (await api.GetAsync(address)).StatusCode);
        // administrator ih i dalje vidi, da može odlučiti hoće li recenziju vratiti
        Assert.Equal(review.PhotoIds, (await admin.GetFromJsonAsync<List<AdminReviewDto>>("/api/admin/reviews", Json))!.Single(r => r.Id == review.Id).PhotoIds);
        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync(url)).StatusCode);

        (await admin.PostAsync($"/api/admin/reviews/{review.Id}/show", null)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.OK, (await anyone.GetAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await anyone.GetAsync("/api/reviews/photos/999999")).StatusCode);
    }

    [Fact]
    public async Task InvalidReview_IsRejected_AndNothingIsSaved()
    {
        var contractor = await Register("Contractor");
        var client = await Register("Client");
        var job = await CompletedJob(client, contractor);
        var ok = TestJpeg.Build();
        Assert.Equal(HttpStatusCode.BadRequest, (await Review(client, job, "5", "", ok, Encoding.ASCII.GetBytes("nije slika"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Review(client, job, "5", "", ok, ok, ok, ok)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Review(client, job, "6", "", ok)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Review(client, job, "5", new string('a', 1001), ok)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Review(await Register("Client"), job, "5", "", ok)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Review(contractor, job, "5", "", ok)).StatusCode);
        Assert.False(await Db(db => db.Reviews.AnyAsync(r => r.JobRequestId == job)));

        Assert.Equal(HttpStatusCode.Created, (await Review(client, job, "4", null, ok)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await Review(client, job, "4", null, ok)).StatusCode);
    }

    [Fact]
    public async Task DeletedAccount_TakesItsPhotos_ButReviewStays()
    {
        var contractor = await Register("Contractor");
        var client = await Register("Client");
        (await Review(client, await CompletedJob(client, contractor), "5", "Odlično", TestJpeg.Build())).EnsureSuccessStatusCode();
        var photo = Assert.Single(Assert.Single((await Mine(contractor)).Reviews).PhotoIds);
        var work = await Work(await AddWork(contractor, TestJpeg.Build()));

        (await client.DeleteAsync("/api/auth/me")).EnsureSuccessStatusCode();
        var review = Assert.Single((await Mine(contractor)).Reviews);
        Assert.Equal("Odlično", review.Comment);
        Assert.Empty(review.PhotoIds);
        Assert.False(await Db(db => db.ReviewPhotos.AnyAsync(p => p.Id == photo)));

        (await contractor.DeleteAsync("/api/auth/me")).EnsureSuccessStatusCode();
        Assert.False(await Db(db => db.WorkPhotos.AnyAsync(p => p.Id == work.Id)));
    }
}
