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

/// <summary>Slike u razgovoru: slanje, pristup, ograničenja i brisanje.</summary>
[Collection("api")]
public class MessagePhotoTests : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };
    private readonly ApiFactory _factory;

    public MessagePhotoTests(ApiFactory factory) => _factory = factory;

    private async Task<(HttpClient Api, int Id)> LoginAs(string name)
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
            serviceCategoryId = 1, title = "Pukla cijev", description = "Curi", city = "Zagreb", urgency = "Urgent"
        });
        return (await res.Content.ReadFromJsonAsync<JobDto>(Json))!.Id;
    }

    /// <summary>Poruke su moguće tek uz prihvaćenu ponudu.</summary>
    private static async Task Agree(HttpClient client, HttpClient contractor, int job)
    {
        var offer = await (await contractor.PostAsJsonAsync($"/api/jobs/{job}/offers", new { price = 40, note = "" })).Content.ReadFromJsonAsync<OfferDto>(Json);
        (await client.PostAsync($"/api/offers/{offer!.Id}/accept", null)).EnsureSuccessStatusCode();
    }

    private static Task<HttpResponseMessage> Send(HttpClient from, int job, int to, string? content, params byte[][] photos)
    {
        var body = new MultipartFormDataContent { { new StringContent(to.ToString()), "recipientId" } };
        if (content is not null) body.Add(new StringContent(content), "content");
        foreach (var photo in photos) body.Add(new ByteArrayContent(photo), "files", "slika.jpg");
        return from.PostAsync($"/api/jobs/{job}/messages/photos", body);
    }

    private static async Task<List<MessageDto>> Thread(HttpClient api, int job, int with) =>
        (await api.GetFromJsonAsync<PageDto<MessageDto>>($"/api/jobs/{job}/messages?withUserId={with}", Json))!.Items;

    private static async Task<string> Preview(HttpClient api, int job) =>
        (await api.GetFromJsonAsync<PageDto<ConversationDto>>("/api/messages", Json))!.Items.First(c => c.JobRequestId == job).LastMessage;

    [Fact]
    public async Task PhotosAreCleaned_AndOnlyParticipantsSeeThem()
    {
        var (petra, petraId) = await LoginAs("petra.maric");
        var (ivan, ivanId) = await LoginAs("ivan.babic");
        var job = await NewJob(petra);
        await Agree(petra, ivan, job);

        var dirty = TestJpeg.Build(extra: TestJpeg.Segment(0xE1, Encoding.ASCII.GetBytes("Exif\0\0GPS")));
        Assert.Equal(HttpStatusCode.Created, (await Send(ivan, job, petraId, " Je li ovaj ventil? ", dirty, TestJpeg.Build(16, 16))).StatusCode);

        var message = Assert.Single(await Thread(petra, job, ivanId));
        Assert.Equal("Je li ovaj ventil?", message.Content);
        Assert.Equal(2, message.PhotoIds.Count);
        Assert.Equal(TestJpeg.Build(), await petra.GetByteArrayAsync($"/api/messages/photos/{message.PhotoIds[0]}"));
        Assert.Equal(TestJpeg.Build(16, 16), await ivan.GetByteArrayAsync($"/api/messages/photos/{message.PhotoIds[1]}"));

        var url = $"/api/messages/photos/{message.PhotoIds[0]}";
        foreach (var other in new[] { "admin", "marko.kovac", "ana.horvat" })
            foreach (var address in new[] { url, $"{url}/small" })
                Assert.Equal(HttpStatusCode.Forbidden, (await (await LoginAs(other)).Api.GetAsync(address)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await petra.GetAsync($"{url}/small")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _factory.CreateClient().GetAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await petra.GetAsync("/api/messages/photos/999999")).StatusCode);
    }

    [Fact]
    public async Task WithoutText_ListShowsNumberOfPhotos()
    {
        var (petra, petraId) = await LoginAs("petra.maric");
        var (ivan, ivanId) = await LoginAs("ivan.babic");
        var job = await NewJob(petra);
        await Agree(petra, ivan, job);

        Assert.Equal(HttpStatusCode.Created, (await Send(ivan, job, petraId, null, TestJpeg.Build())).StatusCode);
        Assert.Equal("Slika", await Preview(petra, job));
        Assert.Equal(HttpStatusCode.Created, (await Send(petra, job, ivanId, " ", TestJpeg.Build(), TestJpeg.Build())).StatusCode);
        Assert.Equal("Slike (2)", await Preview(petra, job));
        Assert.Equal(HttpStatusCode.Created, (await Send(petra, job, ivanId, "Evo", TestJpeg.Build())).StatusCode);
        Assert.Equal("Evo", await Preview(ivan, job));
    }

    [Fact]
    public async Task InvalidMessage_IsRejected_AndNothingIsSaved()
    {
        var (petra, petraId) = await LoginAs("petra.maric");
        var (ivan, _) = await LoginAs("ivan.babic");
        var (_, markoId) = await LoginAs("marko.kovac");
        var job = await NewJob(petra);
        await Agree(petra, ivan, job);
        var ok = TestJpeg.Build();

        Assert.Equal(HttpStatusCode.BadRequest, (await Send(ivan, job, petraId, "Slike", ok, Encoding.ASCII.GetBytes("nije slika"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Send(ivan, job, petraId, "Slike", ok, ok, ok, ok)).StatusCode);
        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, (await Send(ivan, job, petraId, "Slike", new byte[PhotoService.MaxBytes + 1])).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Send(ivan, job, petraId, "  ")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Send(ivan, job, petraId, new string('a', 2001), ok)).StatusCode);
        // vrijede ista pravila kao za tekst
        Assert.Equal(HttpStatusCode.Forbidden, (await Send(petra, job, markoId, null, ok)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await Send(ivan, 999999, petraId, null, ok)).StatusCode);

        using var scope = _factory.Services.CreateScope();
        Assert.False(await scope.ServiceProvider.GetRequiredService<AppDbContext>().Messages.AnyAsync(m => m.JobRequestId == job));
    }

    [Fact]
    public async Task DeletingMessages_DeletesPhotos()
    {
        var (petra, petraId) = await LoginAs("petra.maric");
        var (ivan, ivanId) = await LoginAs("ivan.babic");
        var job = await NewJob(petra);
        await Agree(petra, ivan, job);
        await Send(ivan, job, petraId, null, TestJpeg.Build());
        var id = (await Thread(petra, job, ivanId)).Single().PhotoIds.Single();

        // istom naredbom poruke briše i brisanje računa
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.Messages.Where(m => m.JobRequestId == job).ExecuteDeleteAsync();
        Assert.False(await db.MessagePhotos.AnyAsync(p => p.Id == id));
    }
}
