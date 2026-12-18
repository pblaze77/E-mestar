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

    /// <summary>Svi razgovori trenutnog korisnika, najnoviji prvi, s brojem nepročitanih poruka.</summary>
    [HttpGet("/api/messages")]
    public async Task<IEnumerable<ConversationDto>> Conversations()
    {
        var me = CurrentUserId;
        var groups = await _db.Messages
            .Where(m => m.SenderId == me || m.RecipientId == me)
            .GroupBy(m => new { m.JobRequestId, OtherId = m.SenderId == me ? m.RecipientId : m.SenderId })
            .Select(g => new { LastId = g.Max(m => m.Id), Unread = g.Count(m => m.RecipientId == me && !m.IsRead) })
            .ToListAsync();
        var unread = groups.ToDictionary(g => g.LastId, g => g.Unread);
        var last = await _db.Messages.Where(m => unread.Keys.Contains(m.Id))
            .OrderByDescending(m => m.SentAt)
            .Select(m => new
            {
                m.Id, m.JobRequestId, m.JobRequest.Title, m.Content, m.SentAt, FromMe = m.SenderId == me,
                Other = m.SenderId == me ? m.Recipient : m.Sender
            })
            .ToListAsync();
        return last.Select(m => new ConversationDto(m.JobRequestId, m.Title, m.Other.Id,
            $"{m.Other.FirstName} {m.Other.LastName}", m.Content, m.FromMe, m.SentAt, unread[m.Id]));
    }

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
