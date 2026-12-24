using System.Net;
using ERez.Api.Data;
using ERez.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Services;

/// <summary>
/// Javlja majstorima novi posao, u otvorenoj aplikaciji i e-mailom (osim ako su ga isključili). Zahtjev upućen jednom
/// majstoru stiže samo njemu, a ostali svima koji nude tu uslugu i rade u tom mjestu.
/// </summary>
public class JobAnnouncer
{
    private readonly AppDbContext _db;
    private readonly INotifier _notify;
    private readonly EmailQueue _emails;

    public JobAnnouncer(AppDbContext db, INotifier notify, EmailQueue emails)
    {
        _db = db;
        _notify = notify;
        _emails = emails;
    }

    /// <param name="exceptId">Majstor kojem je isti zahtjev već bio upućen.</param>
    public async Task AnnounceAsync(int jobId, int? exceptId = null)
    {
        var job = await _db.JobRequests.AsNoTracking().Include(j => j.ServiceCategory).Include(j => j.Client).FirstAsync(j => j.Id == jobId);
        var city = job.City.ToLower();
        var recipients = await _db.Users
            .Where(u => u.Role == UserRole.Contractor && u.EmailConfirmed && u.Id != exceptId)
            .Where(u => job.IsDirect
                ? u.Id == job.DirectContractorId
                : u.ContractorProfile!.Services.Any(s => s.ServiceCategoryId == job.ServiceCategoryId)
                    && (u.ContractorProfile.ServiceArea.ToLower().Contains(city) || u.City.ToLower().Contains(city)))
            .Select(u => new { u.Id, u.Email, u.JobEmails }).ToListAsync();

        var title = string.Join(' ', job.Title.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)); // naslov ide i u zaglavlje poruke
        await _notify.SendAsync(recipients.Select(r => r.Id), new Notification(NotificationTypes.JobPosted, job.IsDirect
            ? $"{job.Client.FirstName} šalje zahtjev samo vama: „{title}”."
            : $"Novi posao, {job.City}: „{title}”.", job.Id));

        var intro = job.IsDirect ? $"{job.Client.FirstName} vam šalje zahtjev. Ne vide ga drugi majstori." : "Objavljen je novi posao za vašu uslugu.";
        var urgency = job.Urgency switch { Urgency.Urgent => "hitno", Urgency.ThisWeek => "ovaj tjedan", _ => "po dogovoru" };
        var details = $"{job.ServiceCategory.Name}, {job.City}, {urgency}";
        var action = "Otvorite „Poslovi” u aplikaciji E Meštar i pošaljite ponudu" + (job.IsDirect ? " ili odbijte zahtjev." : ".");
        const string off = "Ove poruke možete isključiti u postavkama aplikacije.";
        var html = EmailLayout.Html($"""
            <p style="font-size:15px;line-height:1.5;margin:0 0 12px">{WebUtility.HtmlEncode(intro)}</p>
            <p style="font-size:18px;font-weight:700;margin:0 0 4px">{WebUtility.HtmlEncode(title)}</p>
            <p style="font-size:15px;color:#5b6270;margin:0 0 16px">{WebUtility.HtmlEncode(details)}</p>
            <p style="font-size:15px;line-height:1.5;margin:0 0 16px">{action}</p>
            <p style="font-size:13px;color:#5b6270;margin:0">{off}</p>
            """);
        foreach (var r in recipients.Where(r => r.JobEmails))
            _emails.Add(r.Email, $"{(job.IsDirect ? "Zahtjev samo za vas" : "Novi posao")}: {title}", $"{intro}\n\n{title}\n{details}\n\n{action}\n\n{off}", html);
    }
}
