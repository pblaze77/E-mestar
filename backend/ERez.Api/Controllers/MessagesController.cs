using ERez.Api.Data;
using ERez.Api.Dtos;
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

    public MessagesController(AppDbContext db, MarketplaceService market, INotifier notify)
    {
        _db = db;
        _market = market;
        _notify = notify;
    }

    /// <summary>
    /// Razgovori trenutnog korisnika, najnoviji prvi, s brojem nepročitanih poruka. Za nastavak popisa beforeId je
    /// oznaka zadnje poruke u zadnjem dohvaćenom razgovoru.
    /// </summary>
    [HttpGet("/api/messages")]
    public async Task<ActionResult<PageDto<ConversationDto>>> Conversations(
        [FromQuery] int? beforeId, [FromQuery] int take = Paging.DefaultSize)
    {
        var me = CurrentUserId;
        var mine = _db.Messages.Where(m => m.SenderId == me || m.RecipientId == me);
        var lastIds = mine
            .GroupBy(m => new { m.JobRequestId, OtherId = m.SenderId == me ? m.RecipientId : m.SenderId })
            .Select(g => g.Max(m => m.Id));
        var last = _db.Messages.Where(m => lastIds.Contains(m.Id));
        if (beforeId is not null)
        {
            var at = await mine.Where(m => m.Id == beforeId).Select(m => (DateTime?)m.SentAt).FirstOrDefaultAsync();
            if (at is null) return BadRequest(new { message = "Nepostojeći nastavak popisa." });
            last = last.Where(m => m.SentAt < at || (m.SentAt == at && m.Id < beforeId));
        }
        return await last.OrderByDescending(m => m.SentAt).ThenByDescending(m => m.Id)
            .Select(m => new { Message = m, m.JobRequest.Title, Other = m.SenderId == me ? m.Recipient : m.Sender })
            .Select(x => new ConversationDto(x.Message.JobRequestId, x.Title, x.Other.Id,
                x.Other.FirstName + " " + x.Other.LastName, x.Message.Id, x.Message.Content, x.Message.SenderId == me, x.Message.SentAt,
                _db.Messages.Count(u => u.JobRequestId == x.Message.JobRequestId && u.SenderId == x.Other.Id && u.RecipientId == me && !u.IsRead)))
            .ToPageAsync(take);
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
                m.Sender.FirstName + " " + m.Sender.LastName, m.RecipientId, m.Content, m.SentAt))
            .ToPageAsync(take);
        page.Items.Reverse();
        return page;
    }

    [HttpPost]
    public Task<IActionResult> Send(int jobId, SendMessageRequest req) => Run(async () =>
    {
        var m = await _market.SendMessageAsync(CurrentUserId, jobId, req);
        var sender = await _db.Users.FindAsync(CurrentUserId);
        var preview = m.Content.Length > 80 ? m.Content[..80] + "…" : m.Content;
        await _notify.SendAsync(m.RecipientId, new Notification(NotificationTypes.MessageReceived,
            $"{sender!.FirstName} {sender.LastName}: {preview}", jobId, CurrentUserId));
        return StatusCode(201, new { m.Id });
    });
}
