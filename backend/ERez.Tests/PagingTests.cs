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

/// <summary>Popisi poslova, majstora i poruka vraćaju se u dijelovima, bez preskočenih i ponovljenih zapisa.</summary>
[Collection("api")]
public class PagingTests : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { Converters = { new JsonStringEnumConverter() } };
    private readonly ApiFactory _factory;

    public PagingTests(ApiFactory factory) => _factory = factory;

    private async Task<(HttpClient Http, int Id)> LoginAs(string name)
    {
        var client = _factory.CreateClient();
        var res = await client.PostAsJsonAsync("/api/auth/login", new { email = $"{name}@primjer.hr", password = "Lozinka123!" });
        var auth = await res.Content.ReadFromJsonAsync<AuthResponse>(Json);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth!.Token);
        return (client, auth.User.Id);
    }

    private async Task Save(Action<AppDbContext> change)
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        change(db);
        await db.SaveChangesAsync();
    }

    private static JobRequest Job(int clientId, string city, DateTime at, string title) => new()
    {
        ClientId = clientId, ServiceCategoryId = 1, Title = title, Description = "Opis", City = city, CreatedAt = at
    };

    private static Offer Accepted(JobRequest job, int contractorId)
    {
        job.Status = JobStatus.InProgress;
        return new() { JobRequest = job, ContractorId = contractorId, Price = 40, Status = OfferStatus.Accepted, CreatedAt = job.CreatedAt };
    }

    private static async Task<PageDto<T>> Page<T>(HttpClient client, string url) => (await client.GetFromJsonAsync<PageDto<T>>(url, Json))!;

    [Fact]
    public async Task Jobs_ArePagedInStableOrder_WithTotal()
    {
        var (marko, _) = await LoginAs("marko.kovac");
        var (_, anaId) = await LoginAs("ana.horvat");
        const string city = "Straničenje";
        var at = new DateTime(2026, 1, 1, 12, 0, 0, DateTimeKind.Utc);
        // po dva zahtjeva imaju isto vrijeme objave, pa o poretku odlučuje i oznaka
        await Save(db =>
        {
            db.JobRequests.AddRange(Enumerable.Range(0, 45).Select(i => Job(anaId, city, at.AddMinutes(i / 2), $"Posao {i}")));
            var closed = Job(anaId, city, at, "Zatvoren posao");
            closed.Status = JobStatus.Cancelled;
            db.JobRequests.Add(closed); // ne ulazi u ukupan broj
        });

        var url = $"/api/jobs?city={city}";
        var first = await Page<JobDto>(marko, url);
        var second = await Page<JobDto>(marko, $"{url}&skip=20");
        var third = await Page<JobDto>(marko, $"{url}&skip=40");
        Assert.Equal((20, true, 45), (first.Items.Count, first.HasMore, first.Total));
        Assert.Equal((20, true, 45), (second.Items.Count, second.HasMore, second.Total));
        Assert.Equal((5, false, 45), (third.Items.Count, third.HasMore, third.Total));

        var all = first.Items.Concat(second.Items).Concat(third.Items).ToList();
        Assert.Equal(45, all.Select(j => j.Id).Distinct().Count());
        Assert.Equal(all.OrderByDescending(j => j.CreatedAt).ThenByDescending(j => j.Id).Select(j => j.Id), all.Select(j => j.Id));

        var beyond = await Page<JobDto>(marko, $"{url}&skip=100");
        Assert.Equal((0, false, 45), (beyond.Items.Count, beyond.HasMore, beyond.Total));
        Assert.Equal(first.Items[0].Id, (await Page<JobDto>(marko, $"{url}&skip=-5")).Items[0].Id);
    }

    [Fact]
    public async Task Search_TreatsPercentUnderscoreAndBackslash_AsPlainText()
    {
        var (marko, _) = await LoginAs("marko.kovac");
        var (_, anaId) = await LoginAs("ana.horvat");
        const string city = "Znakovnik";
        await Save(db => db.JobRequests.AddRange(new[] { "Popust 50% na boju", "Oznaka a_b", @"Put C:\alat", "Oznaka axb", "Popust 500" }
            .Select(title => Job(anaId, city, DateTime.UtcNow, title))));

        async Task<string[]> Titles(string q, string place = city) =>
            (await Page<JobDto>(marko, $"/api/jobs?city={Uri.EscapeDataString(place)}&q={Uri.EscapeDataString(q)}")).Items.Select(j => j.Title).ToArray();

        Assert.Equal(new[] { "Popust 50% na boju" }, await Titles("%"));
        Assert.Equal(new[] { "Popust 50% na boju" }, await Titles("50%"));
        Assert.Equal(new[] { "Oznaka a_b" }, await Titles("A_B"));
        Assert.Equal(new[] { @"Put C:\alat" }, await Titles(@"\"));
        Assert.Empty(await Titles("", "Znak%"));
        Assert.Equal(0, (await Page<ContractorProfileDto>(marko, "/api/contractors?city=%25")).Total);
    }

    [Fact]
    public async Task Take_IsLimited_AndExactPageHasNoMore()
    {
        var (marko, _) = await LoginAs("marko.kovac");
        var (_, anaId) = await LoginAs("ana.horvat");
        const string city = "Ograničenje";
        var at = new DateTime(2026, 3, 1, 12, 0, 0, DateTimeKind.Utc);
        await Save(db => db.JobRequests.AddRange(Enumerable.Range(0, 60).Select(i => Job(anaId, city, at.AddMinutes(i), $"Posao {i}"))));

        var url = $"/api/jobs?city={city}";
        Assert.Equal(50, (await Page<JobDto>(marko, $"{url}&take=1000")).Items.Count);
        Assert.Single((await Page<JobDto>(marko, $"{url}&take=0")).Items);
        var first = await Page<JobDto>(marko, $"{url}&take=30");
        var second = await Page<JobDto>(marko, $"{url}&take=30&skip=30");
        Assert.Equal((30, true), (first.Items.Count, first.HasMore));
        Assert.Equal((30, false), (second.Items.Count, second.HasMore));
    }

    [Fact]
    public async Task Contractors_ArePagedInStableOrder_WithFilters()
    {
        const string city = "Majstorovo";
        await Save(db => db.Users.AddRange(Enumerable.Range(0, 25).Select(i => new User
        {
            Email = $"stranica{i}@test.hr", PasswordHash = "x", FirstName = "Majstor", LastName = $"{i}", City = city, Role = UserRole.Contractor, EmailConfirmed = true,
            ContractorProfile = new ContractorProfile
            {
                Bio = "", ServiceArea = city, IsVerified = i >= 20, WorkDays = i % 5 == 0 ? WorkDays.Sunday : WorkDays.Weekdays
            }
        })));
        var client = _factory.CreateClient(); // pretraga majstora je javna

        var url = $"/api/contractors?city={city}";
        var first = await Page<ContractorProfileDto>(client, url);
        var second = await Page<ContractorProfileDto>(client, $"{url}&skip=20");
        Assert.Equal((20, true, 25), (first.Items.Count, first.HasMore, first.Total));
        Assert.Equal((5, false, 25), (second.Items.Count, second.HasMore, second.Total));
        Assert.Equal(25, first.Items.Concat(second.Items).Select(p => p.Id).Distinct().Count());
        Assert.All(first.Items.Take(5), p => Assert.True(p.IsVerified));
        Assert.DoesNotContain(second.Items, p => p.IsVerified);

        // dostupnost se provjerava prije straničenja: 20.12.2026. je nedjelja
        var sunday = await Page<ContractorProfileDto>(client, $"{url}&availableOn=2026-12-20&take=3");
        var rest = await Page<ContractorProfileDto>(client, $"{url}&availableOn=2026-12-20&take=3&skip=3");
        Assert.Equal((3, true, 5), (sunday.Items.Count, sunday.HasMore, sunday.Total));
        Assert.Equal((2, false), (rest.Items.Count, rest.HasMore));
        Assert.Empty((await Page<ContractorProfileDto>(client, $"{url}&skip=100")).Items);
    }

    [Theory]
    [InlineData("marko kovač", "Marko Kovač")]
    [InlineData("KOVAC  mar", "Marko Kovač")] // bez kvačica, dio imena, obrnut red
    [InlineData("saric", "Goran Šarić")]
    [InlineData("marko babić", null)] // riječi iz imena dvaju majstora
    public async Task Contractors_AreFoundByName(string search, string? expected)
    {
        var found = await Page<ContractorProfileDto>(_factory.CreateClient(), $"/api/contractors?name={Uri.EscapeDataString(search)}");
        Assert.Equal(expected is null ? [] : [expected], found.Items.Select(p => p.FullName).ToArray());
        Assert.Equal(found.Items.Count, found.Total);
    }

    [Fact]
    public async Task Thread_StartsWithNewest_AndLoadsOlder()
    {
        var (ana, anaId) = await LoginAs("ana.horvat");
        var (marko, markoId) = await LoginAs("marko.kovac");
        var (_, ivanId) = await LoginAs("ivan.babic");
        var at = new DateTime(2026, 2, 1, 8, 0, 0, DateTimeKind.Utc);
        var job = Job(anaId, "Zagreb", at, "Dug razgovor");
        var foreign = new Message { JobRequest = job, SenderId = ivanId, RecipientId = anaId, Content = "Drugi razgovor", SentAt = at };
        await Save(db =>
        {
            db.JobRequests.Add(job);
            db.Offers.Add(Accepted(job, markoId));
            db.Messages.AddRange(Enumerable.Range(1, 45).Select(i => new Message
            {
                JobRequest = job, SenderId = i % 2 == 0 ? anaId : markoId, RecipientId = i % 2 == 0 ? markoId : anaId,
                Content = $"Poruka {i}", SentAt = at.AddMinutes(i)
            }));
            db.Messages.Add(foreign);
        });

        static IEnumerable<string> Texts(int from, int count) => Enumerable.Range(from, count).Select(i => $"Poruka {i}");
        var url = $"/api/jobs/{job.Id}/messages?withUserId={markoId}";
        var newest = await Page<MessageDto>(ana, url);
        Assert.Equal(Texts(26, 20), newest.Items.Select(m => m.Content));
        Assert.True(newest.HasMore);

        // nova poruka ne smije pomaknuti starije
        (await marko.PostAsJsonAsync($"/api/jobs/{job.Id}/messages", new { recipientId = anaId, content = "Nova" })).EnsureSuccessStatusCode();
        var older = await Page<MessageDto>(ana, $"{url}&beforeId={newest.Items[0].Id}");
        var oldest = await Page<MessageDto>(ana, $"{url}&beforeId={older.Items[0].Id}");
        Assert.Equal(Texts(6, 20), older.Items.Select(m => m.Content));
        Assert.Equal(Texts(1, 5), oldest.Items.Select(m => m.Content));
        Assert.False(oldest.HasMore);

        // oznaka poruke iz drugog razgovora nije valjan nastavak
        Assert.Equal(HttpStatusCode.BadRequest, (await ana.GetAsync($"{url}&beforeId={foreign.Id}")).StatusCode);
    }

    [Fact]
    public async Task Conversations_ArePaged_AndUnreadCountCoversAll()
    {
        var (marko, markoId) = await LoginAs("marko.kovac");
        var at = new DateTime(2026, 2, 1, 12, 0, 0, DateTimeKind.Utc);
        await Save(db =>
        {
            var hash = db.Users.Single(u => u.Email == "ana.horvat@primjer.hr").PasswordHash;
            db.Users.Add(new User { Email = "razgovori@primjer.hr", PasswordHash = hash, FirstName = "Rita", LastName = "Razgovor", City = "Split", Role = UserRole.Client });
        });
        var (rita, ritaId) = await LoginAs("razgovori");
        // 25 razgovora po dvije poruke; noviji razgovori imaju manji Id, a po dva imaju isto vrijeme
        await Save(db =>
        {
            for (var i = 0; i < 25; i++)
            {
                var job = Job(ritaId, "Razgovori", at, $"Razgovor {i}");
                db.Offers.Add(Accepted(job, markoId)); // razgovor s porukama ne smije se pojaviti dvaput
                db.Messages.Add(new Message { JobRequest = job, SenderId = ritaId, RecipientId = markoId, Content = "Pitanje", SentAt = at.AddHours(-i / 2).AddMinutes(-5) });
                db.SaveChanges();
                db.Messages.Add(new Message { JobRequest = job, SenderId = markoId, RecipientId = ritaId, Content = $"Odgovor {i}", SentAt = at.AddHours(-i / 2) });
                db.SaveChanges();
            }
        });

        var first = await Page<ConversationDto>(rita, "/api/messages");
        Assert.Equal((20, true, 25), (first.Items.Count, first.HasMore, first.Total));
        Assert.All(first.Items, c => Assert.Equal((1, markoId, false), (c.Unread, c.WithUserId, c.LastFromMe)));
        Assert.Equal(25, (await rita.GetFromJsonAsync<UnreadDto>("/api/messages/unread", Json))!.Count);

        var second = await Page<ConversationDto>(rita, "/api/messages?skip=20");
        Assert.Equal((5, false, 25), (second.Items.Count, second.HasMore, second.Total));
        var all = first.Items.Concat(second.Items).ToList();
        Assert.Equal(25, all.Select(c => c.JobRequestId).Distinct().Count());
        Assert.Equal(all.OrderByDescending(c => c.LastAt).ThenByDescending(c => c.LastMessageId).Select(c => c.JobRequestId), all.Select(c => c.JobRequestId));

        // nova poruka u zadnjem razgovoru premješta ga na vrh prve stranice, a ukupan broj ostaje isti
        var lastShown = second.Items[^1];
        Assert.Equal(HttpStatusCode.Created, (await rita.PostAsJsonAsync($"/api/jobs/{lastShown.JobRequestId}/messages",
            new { recipientId = markoId, content = "Još jedno pitanje" })).StatusCode);
        var fresh = await Page<ConversationDto>(rita, "/api/messages");
        Assert.Equal((lastShown.JobRequestId, 25), (fresh.Items[0].JobRequestId, fresh.Total));
    }
}
