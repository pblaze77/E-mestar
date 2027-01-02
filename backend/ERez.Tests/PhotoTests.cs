using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using ERez.Api.Data;
using ERez.Api.Dtos;
using ERez.Api.Models;
using ERez.Api.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using SkiaSharp;

namespace ERez.Tests;

/// <summary>Najmanji JPEG-ovi sastavljeni od segmenata, za provjeru čišćenja i pravila pristupa.</summary>
public static class TestJpeg
{
    public static byte[] Segment(byte marker, params byte[] payload)
    {
        var length = payload.Length + 2;
        return new byte[] { 0xFF, marker, (byte)(length >> 8), (byte)length }.Concat(payload).ToArray();
    }

    /// <summary>Prava slika sa šarenim uzorkom, koju je moguće i pročitati.</summary>
    public static byte[] Draw(int width, int height)
    {
        using var bitmap = new SKBitmap(width, height);
        for (var y = 0; y < height; y++)
            for (var x = 0; x < width; x++)
                bitmap.SetPixel(x, y, new SKColor((byte)(x * 7), (byte)(y * 5), (byte)(x * y)));
        using var image = SKImage.FromBitmap(bitmap);
        using var data = image.Encode(SKEncodedImageFormat.Jpeg, 85);
        return data.ToArray();
    }

    public static (int Width, int Height) Size(byte[] jpeg)
    {
        using var codec = SKCodec.Create(new MemoryStream(jpeg));
        return (codec.Info.Width, codec.Info.Height);
    }

    public static byte[] Build(int width = 8, int height = 8, byte[]? extra = null, byte[]? trailing = null) =>
        new byte[] { 0xFF, 0xD8 }
            .Concat(Segment(0xE0, Encoding.ASCII.GetBytes("JFIF\0").Concat(new byte[] { 1, 1, 0, 0, 1, 0, 1, 0, 0 }).ToArray()))
            .Concat(extra ?? Array.Empty<byte>())
            .Concat(Segment(0xC0, 8, (byte)(height >> 8), (byte)height, (byte)(width >> 8), (byte)width, 1, 1, 0x11, 0))
            .Concat(Segment(0xDA, 1, 1, 0, 0, 63, 0))
            .Concat(new byte[] { 0x12, 0xFF, 0x00, 0x34, 0xFF, 0xD0, 0x56 })
            .Concat(new byte[] { 0xFF, 0xD9 })
            .Concat(trailing ?? Array.Empty<byte>())
            .ToArray();
}

public class JpegSanitizerTests
{
    [Fact]
    public void ValidJpeg_WithoutMetadata_IsUnchanged()
    {
        var jpeg = TestJpeg.Build();
        Assert.Equal(jpeg, JpegSanitizer.Clean(jpeg));
    }

    [Fact]
    public void ExifXmpCommentAndTrailingData_AreRemoved()
    {
        var exif = TestJpeg.Segment(0xE1, Encoding.ASCII.GetBytes("Exif\0\0GPS 45.81 15.98"));
        var comment = TestJpeg.Segment(0xFE, Encoding.ASCII.GetBytes("Ilica 1"));
        var dirty = TestJpeg.Build(extra: exif.Concat(comment).ToArray(), trailing: Encoding.ASCII.GetBytes("video"));
        Assert.Equal(TestJpeg.Build(), JpegSanitizer.Clean(dirty));
    }

    [Fact]
    public void ColorProfile_IsKept()
    {
        var icc = TestJpeg.Segment(0xE2, Encoding.ASCII.GetBytes("ICC_PROFILE\0profil"));
        var jpeg = TestJpeg.Build(extra: icc);
        Assert.Equal(jpeg, JpegSanitizer.Clean(jpeg));
    }

    [Theory]
    [InlineData(0, 8)]
    [InlineData(5000, 8)]
    [InlineData(8, 5000)]
    public void InvalidDimensions_AreRejected(int width, int height) =>
        Assert.Null(JpegSanitizer.Clean(TestJpeg.Build(width, height)));

    [Fact]
    public void OtherContent_IsRejected()
    {
        Assert.Null(JpegSanitizer.Clean(Array.Empty<byte>()));
        Assert.Null(JpegSanitizer.Clean(Encoding.ASCII.GetBytes("<html><script>alert(1)</script></html>")));
        Assert.Null(JpegSanitizer.Clean(new byte[] { 0xFF, 0xD8, 0xFF, 0xD9 })); // bez slike
    }

    [Fact]
    public void EveryTruncation_IsRejected_WithoutException()
    {
        var jpeg = TestJpeg.Build();
        for (var i = 0; i < jpeg.Length; i++)
            Assert.Null(JpegSanitizer.Clean(jpeg[..i]));
    }
}

public class SmallPhotoTests
{
    [Theory]
    [InlineData(1600, 1200, 480, 360)]
    [InlineData(900, 1600, 360, 640)]
    public void LargePhoto_IsReduced_WithSameProportions(int width, int height, int smallWidth, int smallHeight)
    {
        var jpeg = TestJpeg.Draw(width, height);
        var small = SmallPhoto.Create(jpeg)!;
        Assert.Equal((smallWidth, smallHeight), TestJpeg.Size(small));
        Assert.True(small.Length < jpeg.Length / 4);
    }

    [Fact]
    public void SmallPhoto_KeepsItsSize_AndUnreadableGivesNull()
    {
        Assert.Equal((200, 100), TestJpeg.Size(SmallPhoto.Create(TestJpeg.Draw(200, 100))!));
        Assert.Null(SmallPhoto.Create(Encoding.ASCII.GetBytes("nije slika")));
    }
}

[Collection("api")]
public class PhotoApiTests : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };
    private readonly ApiFactory _factory;

    public PhotoApiTests(ApiFactory factory) => _factory = factory;

    private async Task<HttpClient> LoginAs(string name)
    {
        var client = _factory.CreateClient();
        var res = await client.PostAsJsonAsync("/api/auth/login", new { email = $"{name}@primjer.hr", password = "Lozinka123!" });
        var auth = await res.Content.ReadFromJsonAsync<AuthResponse>(Json);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth!.Token);
        return client;
    }

    [Fact]
    public async Task SmallPhoto_IsStoredOnFirstRead_AndFollowsPhotoAccess()
    {
        var petra = await LoginAs("petra.maric");
        var job = await NewJob(petra);
        var original = TestJpeg.Draw(1000, 800);
        var id = await PhotoId(await Upload(petra, job, original));

        var small = await petra.GetByteArrayAsync($"/api/photos/{id}/small");
        Assert.Equal((450, 360), TestJpeg.Size(small));
        Assert.Equal(small, await petra.GetByteArrayAsync($"/api/photos/{id}/small"));
        Assert.Equal((1000, 800), TestJpeg.Size(await petra.GetByteArrayAsync($"/api/photos/{id}")));
        using (var scope = _factory.Services.CreateScope())
            Assert.Equal(small, (await scope.ServiceProvider.GetRequiredService<AppDbContext>().JobPhotos.AsNoTracking().SingleAsync(p => p.Id == id)).Small);

        Assert.Equal(HttpStatusCode.Forbidden, (await (await LoginAs("ana.horvat")).GetAsync($"/api/photos/{id}/small")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _factory.CreateClient().GetAsync($"/api/photos/{id}/small")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await petra.GetAsync("/api/photos/999999/small")).StatusCode);
        // slika koju nije moguće umanjiti vraća se cijela
        var odd = await PhotoId(await Upload(petra, job, TestJpeg.Build()));
        Assert.Equal(HttpStatusCode.OK, (await petra.GetAsync($"/api/photos/{odd}/small")).StatusCode);
    }

    private static async Task<int> NewJob(HttpClient client)
    {
        var res = await client.PostAsJsonAsync("/api/jobs", new
        {
            serviceCategoryId = 1, title = "Pukla cijev", description = "Vidi sliku", city = "Zagreb", urgency = "Urgent"
        });
        return (await res.Content.ReadFromJsonAsync<JobDto>(Json))!.Id;
    }

    private static Task<HttpResponseMessage> Upload(HttpClient client, int jobId, byte[] data)
    {
        var file = new ByteArrayContent(data);
        file.Headers.ContentType = new MediaTypeHeaderValue("image/jpeg");
        return client.PostAsync($"/api/jobs/{jobId}/photos", new MultipartFormDataContent { { file, "file", "kvar.jpg" } });
    }

    private static async Task<int> PhotoId(HttpResponseMessage res) => (await res.Content.ReadFromJsonAsync<PhotoDto>(Json))!.Id;

    [Fact]
    public async Task Owner_AddsPhoto_ContractorSeesIt_OtherClientDoesNot()
    {
        var petra = await LoginAs("petra.maric");
        var job = await NewJob(petra);
        var upload = await Upload(petra, job, TestJpeg.Build(extra: TestJpeg.Segment(0xE1, Encoding.ASCII.GetBytes("Exif\0\0GPS"))));
        Assert.Equal(HttpStatusCode.Created, upload.StatusCode);
        var id = await PhotoId(upload);

        var ivan = await LoginAs("ivan.babic");
        var seen = (await ivan.GetFromJsonAsync<PageDto<JobDto>>("/api/jobs", Json))!.Items.Single(j => j.Id == job);
        Assert.Equal(new[] { id }, seen.PhotoIds!);
        var photo = await ivan.GetAsync($"/api/photos/{id}");
        Assert.Equal("image/jpeg", photo.Content.Headers.ContentType!.MediaType);
        Assert.Equal(TestJpeg.Build(), await photo.Content.ReadAsByteArrayAsync());

        Assert.Equal(HttpStatusCode.OK, (await petra.GetAsync($"/api/photos/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await (await LoginAs("admin")).GetAsync($"/api/photos/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await (await LoginAs("ana.horvat")).GetAsync($"/api/photos/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await _factory.CreateClient().GetAsync($"/api/photos/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await petra.GetAsync("/api/photos/999999")).StatusCode);
    }

    [Fact]
    public async Task Avatar_IsCleaned_ShownToOthers_ReplacedAndRemoved()
    {
        static Task<HttpResponseMessage> Send(HttpClient c, byte[] data) =>
            c.PostAsync("/api/avatars", new MultipartFormDataContent { { new ByteArrayContent(data), "file", "slika.jpg" } });

        var anyone = _factory.CreateClient();
        var ivan = await LoginAs("ivan.babic");
        Assert.Equal(HttpStatusCode.Unauthorized, (await Send(anyone, TestJpeg.Build())).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Send(ivan, Encoding.ASCII.GetBytes("nije slika"))).StatusCode);
        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, (await Send(ivan, new byte[PhotoService.MaxAvatarBytes + 1])).StatusCode);

        var res = await Send(ivan, TestJpeg.Build(extra: TestJpeg.Segment(0xE1, Encoding.ASCII.GetBytes("Exif\0\0GPS"))));
        var first = (await res.Content.ReadFromJsonAsync<UserDto>(Json))!.PhotoId;
        Assert.NotNull(first);
        Assert.Equal(TestJpeg.Build(), await anyone.GetByteArrayAsync($"/api/avatars/{first}"));

        // vidi se na popisu majstora, uz ponudu i u razgovoru
        var petra = await LoginAs("petra.maric");
        Assert.Equal(first, (await petra.GetFromJsonAsync<PageDto<ContractorProfileDto>>("/api/contractors?name=ivan babić", Json))!.Items.Single().PhotoId);
        var job = await NewJob(petra);
        await ivan.PostAsJsonAsync($"/api/jobs/{job}/offers", new { price = 40, note = "" });
        var offer = (await petra.GetFromJsonAsync<List<OfferDto>>($"/api/jobs/{job}/offers", Json))!.Single();
        Assert.Equal(first, offer.ContractorPhotoId);
        (await petra.PostAsync($"/api/offers/{offer.Id}/accept", null)).EnsureSuccessStatusCode();
        var ivanId = (await ivan.GetFromJsonAsync<UserDto>("/api/auth/me", Json))!.Id;
        await petra.PostAsJsonAsync($"/api/jobs/{job}/messages", new { recipientId = ivanId, content = "Dobar dan" });
        Assert.Equal(first, (await petra.GetFromJsonAsync<PageDto<ConversationDto>>("/api/messages", Json))!.Items.First(c => c.JobRequestId == job).WithPhotoId);

        // klijentova slika stiže majstoru uz zahtjev
        var client = (await (await Send(petra, TestJpeg.Build())).Content.ReadFromJsonAsync<UserDto>(Json))!.PhotoId;
        Assert.Equal(client, (await ivan.GetFromJsonAsync<JobDto>($"/api/jobs/{job}", Json))!.ClientPhotoId);

        var second = (await (await Send(ivan, TestJpeg.Build(16, 16))).Content.ReadFromJsonAsync<UserDto>(Json))!.PhotoId;
        Assert.NotEqual(first, second);
        Assert.Equal(HttpStatusCode.NotFound, (await anyone.GetAsync($"/api/avatars/{first}")).StatusCode);
        Assert.Equal(TestJpeg.Build(16, 16), await anyone.GetByteArrayAsync($"/api/avatars/{second}"));

        foreach (var c in new[] { ivan, petra }) // drugo brisanje ne smije biti greška
            for (var i = 0; i < 2; i++)
                Assert.Null((await (await c.DeleteAsync("/api/avatars")).Content.ReadFromJsonAsync<UserDto>(Json))!.PhotoId);
        Assert.Equal(HttpStatusCode.NotFound, (await anyone.GetAsync($"/api/avatars/{second}")).StatusCode);
    }

    [Fact]
    public async Task OnlyOwner_CanAddAndDelete()
    {
        var petra = await LoginAs("petra.maric");
        var ana = await LoginAs("ana.horvat");
        var job = await NewJob(petra);
        var id = await PhotoId(await Upload(petra, job, TestJpeg.Build()));

        Assert.Equal(HttpStatusCode.Forbidden, (await Upload(ana, job, TestJpeg.Build())).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await Upload(await LoginAs("ivan.babic"), job, TestJpeg.Build())).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await ana.DeleteAsync($"/api/photos/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await petra.DeleteAsync($"/api/photos/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await petra.DeleteAsync($"/api/photos/{id}")).StatusCode);
    }

    [Fact]
    public async Task InvalidFile_FourthPhoto_AndTooLarge_AreRejected()
    {
        var petra = await LoginAs("petra.maric");
        var job = await NewJob(petra);
        Assert.Equal(HttpStatusCode.BadRequest, (await Upload(petra, job, Encoding.ASCII.GetBytes("nije slika"))).StatusCode);
        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, (await Upload(petra, job, new byte[PhotoService.MaxBytes + 1])).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await Upload(petra, 999999, TestJpeg.Build())).StatusCode);

        for (var i = 0; i < PhotoService.MaxPhotos; i++)
            Assert.Equal(HttpStatusCode.Created, (await Upload(petra, job, TestJpeg.Build())).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await Upload(petra, job, TestJpeg.Build())).StatusCode);
    }

    [Fact]
    public async Task AfterCancel_PhotosAreLocked_AndOnlyContractorsWithOfferSeeThem()
    {
        var petra = await LoginAs("petra.maric");
        var ivan = await LoginAs("ivan.babic");
        var job = await NewJob(petra);
        var id = await PhotoId(await Upload(petra, job, TestJpeg.Build()));
        await ivan.PostAsJsonAsync($"/api/jobs/{job}/offers", new { price = 40, note = "" });
        await petra.PostAsJsonAsync($"/api/jobs/{job}/cancel", new { reason = "" });

        Assert.Equal(HttpStatusCode.Conflict, (await Upload(petra, job, TestJpeg.Build())).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await petra.DeleteAsync($"/api/photos/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await ivan.GetAsync($"/api/photos/{id}")).StatusCode);
        var marko = await LoginAs("marko.kovac");
        Assert.Equal(HttpStatusCode.Forbidden, (await marko.GetAsync($"/api/photos/{id}")).StatusCode);

        // stariji razgovori vođeni su i bez ponude; tko je pisao klijentu vidi zahtjev, pa i fotografije
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var users = await db.Users.Where(u => u.Email == "marko.kovac@primjer.hr" || u.Email == "petra.maric@primjer.hr").ToDictionaryAsync(u => u.Email, u => u.Id);
            db.Messages.Add(new Message { JobRequestId = job, SenderId = users["marko.kovac@primjer.hr"], RecipientId = users["petra.maric@primjer.hr"], Content = "Mogu doći sutra." });
            await db.SaveChangesAsync();
        }
        Assert.Equal(HttpStatusCode.OK, (await marko.GetAsync($"/api/photos/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await (await LoginAs("tomislav.peric")).GetAsync($"/api/photos/{id}")).StatusCode);
    }
}
