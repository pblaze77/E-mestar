using System.ComponentModel.DataAnnotations;
using ERez.Api.Data;
using ERez.Api.Dtos;
using ERez.Api.Models;
using ERez.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Controllers;

[Authorize]
[Route("api/jobs/{jobId:int}/messages")]
public class MessagesController : ApiControllerBase
{
    private readonly AppDbContext _db;
    private readonly MarketplaceService _market;
    private readonly INotifier _notify;
    private readonly PhotoService _photos;

    public MessagesController(AppDbContext db, MarketplaceService market, INotifier notify, PhotoService photos)
    {
        _db = db;
        _market = market;
        _notify = notify;
        _photos = photos;
    }

    /// <summary>
    /// Razgovori trenutnog korisnika, najnoviji prvi, s brojem nepročitanih poruka. Razgovor o poslu u izvršenju
    /// je na popisu od prihvaćanja ponude, i dok još nema poruka.
    /// Popis je podijeljen na stranice: skip je broj preskočenih razgovora, a odgovor sadrži i ukupan broj.
    /// </summary>
    [HttpGet("/api/messages")]
    public async Task<PageDto<ConversationDto>> Conversations(
        [FromQuery] int skip = 0, [FromQuery] int take = Paging.DefaultSize)
    {
        var me = CurrentUserId;
        var mine = _db.Messages.Where(m => m.SenderId == me || m.RecipientId == me);
        var lastIds = mine
            .GroupBy(m => new { m.JobRequestId, OtherId = m.SenderId == me ? m.RecipientId : m.SenderId })
            .Select(g => g.Max(m => m.Id));
        var written = _db.Messages.Where(m => lastIds.Contains(m.Id))
            .Select(m => new { m.JobRequestId, OtherId = m.SenderId == me ? m.RecipientId : m.SenderId, MessageId = m.Id, At = m.SentAt });
        var started = _db.Offers
            .Where(o => o.Status == OfferStatus.Accepted && o.JobRequest.Status == JobStatus.InProgress
                && (o.ContractorId == me || o.JobRequest.ClientId == me)
                && !mine.Any(m => m.JobRequestId == o.JobRequestId && (m.SenderId == o.ContractorId || m.RecipientId == o.ContractorId)))
            .Select(o => new { o.JobRequestId, OtherId = o.ContractorId == me ? o.JobRequest.ClientId : o.ContractorId, MessageId = 0, At = o.AcceptedAt ?? o.CreatedAt });
        var all = written.Concat(started);
        var total = await all.CountAsync();
        var page = await (
            from c in all
            join j in _db.JobRequests on c.JobRequestId equals j.Id
            join other in _db.Users on c.OtherId equals other.Id
            join m in _db.Messages on c.MessageId equals m.Id into found
            from last in found.DefaultIfEmpty()
            orderby c.At descending, c.MessageId descending, c.JobRequestId descending
            select new ConversationDto(c.JobRequestId, j.Title, c.OtherId, other.FirstName + " " + other.LastName, c.MessageId,
                last == null ? "Ponuda je prihvaćena, možete se dogovoriti"
                    : last.Content != "" ? last.Content : last.Photos.Count == 1 ? "Slika" : "Slike (" + last.Photos.Count + ")",
                last != null && last.SenderId == me, c.At,
                _db.Messages.Count(u => u.JobRequestId == c.JobRequestId && u.SenderId == c.OtherId && u.RecipientId == me && !u.IsRead), other.PhotoId))
            .Skip(Math.Max(skip, 0)).ToPageAsync(take);
        return page with { Total = total };
    }

    /// <summary>Ukupan broj nepročitanih poruka u svim razgovorima.</summary>
    [HttpGet("/api/messages/unread")]
    public async Task<UnreadDto> Unread() =>
        new(await _db.Messages.CountAsync(m => m.RecipientId == CurrentUserId && !m.IsRead));

    /// <summary>
    /// Razgovor trenutnog korisnika s drugom stranom u okviru jednog zahtjeva. Vraća najnovije poruke, poredane od starije
    /// prema novijoj. Za starije poruke beforeId je oznaka najstarije dohvaćene.
    /// </summary>
    [HttpGet]
    public async Task<ActionResult<PageDto<MessageDto>>> Thread(
        int jobId, [FromQuery] int withUserId, [FromQuery] int? beforeId, [FromQuery] int take = Paging.DefaultSize)
    {
        var me = CurrentUserId;
        var unread = await _db.Messages
            .Where(m => m.JobRequestId == jobId && m.SenderId == withUserId && m.RecipientId == me && !m.IsRead)
            .ToListAsync();
        unread.ForEach(m => m.IsRead = true);
        await _db.SaveChangesAsync();

        var thread = _db.Messages.Where(m => m.JobRequestId == jobId &&
            ((m.SenderId == me && m.RecipientId == withUserId) || (m.SenderId == withUserId && m.RecipientId == me)));
        var older = thread;
        if (beforeId is not null)
        {
            var last = await thread.Where(m => m.Id == beforeId).Select(m => (DateTime?)m.SentAt).FirstOrDefaultAsync();
            if (last is null) return BadRequest(new { message = "Nepostojeći nastavak popisa." });
            older = thread.Where(m => m.SentAt < last || (m.SentAt == last && m.Id < beforeId));
        }
        var page = await older.OrderByDescending(m => m.SentAt).ThenByDescending(m => m.Id)
            .Select(m => new MessageDto(m.Id, m.JobRequestId, m.SenderId,
                m.Sender.FirstName + " " + m.Sender.LastName, m.RecipientId, m.Content, m.SentAt,
                m.Photos.OrderBy(p => p.Id).Select(p => p.Id).ToList()))
            .ToPageAsync(take);
        page.Items.Reverse();
        return page;
    }

    [HttpPost]
    public Task<IActionResult> Send(int jobId, SendMessageRequest req) => Run(() => SendAsync(jobId, req));

    /// <summary>Poruka s najviše tri slike, uz tekst ili bez njega. Ako je ijedna slika neispravna, ne sprema se ništa.</summary>
    [HttpPost("photos")]
    [RequestSizeLimit(PhotoService.MaxPhotos * PhotoService.MaxBytes + 64 * 1024)]
    public Task<IActionResult> SendPhotos(int jobId, [FromForm] int recipientId, [FromForm, MaxLength(2000)] string? content, List<IFormFile> files) => Run(async () =>
    {
        var photos = new List<byte[]>();
        foreach (var file in files)
        {
            using var buffer = new MemoryStream();
            await file.CopyToAsync(buffer);
            photos.Add(buffer.ToArray());
        }
        return await SendAsync(jobId, new SendMessageRequest(recipientId, content ?? ""), photos);
    });

    [HttpGet("/api/messages/photos/{id:int}")]
    public Task<IActionResult> Photo(int id) => ReadPhoto(id, small: false);

    /// <summary>Umanjena slika za prikaz u razgovoru.</summary>
    [HttpGet("/api/messages/photos/{id:int}/small")]
    public Task<IActionResult> SmallPhoto(int id) => ReadPhoto(id, small: true);

    private Task<IActionResult> ReadPhoto(int id, bool small) => Run(async () =>
    {
        var data = await _photos.GetFromMessageAsync(CurrentUserId, id, small);
        Response.Headers.CacheControl = "private, no-store";
        Response.Headers.XContentTypeOptions = "nosniff";
        return File(data, "image/jpeg");
    });

    private async Task<IActionResult> SendAsync(int jobId, SendMessageRequest req, IReadOnlyList<byte[]>? photos = null)
    {
        var m = await _market.SendMessageAsync(CurrentUserId, jobId, req, photos);
        var sender = await _db.Users.FindAsync(CurrentUserId);
        var preview = Preview(m);
        await _notify.SendAsync(m.RecipientId, new Notification(NotificationTypes.MessageReceived,
            $"{sender!.FirstName} {sender.LastName}: {preview}", jobId, CurrentUserId));
        return StatusCode(201, new { m.Id });
    }

    private static string Preview(Message m) =>
        m.Content == "" ? m.Photos.Count == 1 ? "Slika" : $"Slike ({m.Photos.Count})"
        : m.Content.Length > 80 ? m.Content[..80] + "…" : m.Content;
}
