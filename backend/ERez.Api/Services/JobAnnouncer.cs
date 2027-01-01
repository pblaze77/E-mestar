using System.Net;
using ERez.Api.Data;
using ERez.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Services;

/// <summary>
/// Šalje e-mail klijentu o novoj ponudi i javlja majstorima novi posao, u otvorenoj aplikaciji i e-mailom. E-mail svatko može isključiti. Zahtjev upućen jednom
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

        var title = OneLine(job.Title);
        await _notify.SendAsync(recipients.Select(r => r.Id), new Notification(NotificationTypes.JobPosted, job.IsDirect
            ? $"{job.Client.FirstName} šalje zahtjev samo vama: „{title}”."
            : $"Novi posao, {job.City}: „{title}”.", job.Id));

        var intro = job.IsDirect ? $"{job.Client.FirstName} vam šalje zahtjev. Ne vide ga drugi majstori." : "Objavljen je novi posao za vašu uslugu.";
        var urgency = job.Urgency switch { Urgency.Urgent => "hitno", Urgency.ThisWeek => "ovaj tjedan", _ => "po dogovoru" };
        var details = $"{job.OtherService ?? job.ServiceCategory.Name}, {job.City}, {urgency}";
        var action = "Otvorite „Poslovi” u aplikaciji E Meštar i pošaljite ponudu" + (job.IsDirect ? " ili odbijte zahtjev." : ".");
        foreach (var r in recipients.Where(r => r.JobEmails))
            Mail(r.Email, $"{(job.IsDirect ? "Zahtjev samo za vas" : "Novi posao")}: {title}", intro, title, details, action);
    }

    /// <summary>E-mail klijentu o novoj ponudi. Obavijest u aplikaciji šalje se odvojeno.</summary>
    public async Task MailOfferAsync(int offerId)
    {
        var offer = await _db.Offers.AsNoTracking().Include(o => o.Contractor).Include(o => o.JobRequest).ThenInclude(j => j.Client).FirstAsync(o => o.Id == offerId);
        var client = offer.JobRequest.Client;
        if (!client.JobEmails || !client.EmailConfirmed) return;
        var title = OneLine(offer.JobRequest.Title);
        var details = $"Cijena: {FormatPrice(offer.Price)}" + (offer.VisitAt is { } at ? $", dolazak: {Availability.FormatVisit(at)}" : "");
        Mail(client.Email, $"Nova ponuda: {title}", $"{offer.Contractor.FirstName} {offer.Contractor.LastName} vam šalje ponudu.", title, details,
            "Otvorite zahtjev u aplikaciji E Meštar da pogledate i prihvatite ponudu.");
    }

    public static string FormatPrice(decimal price) =>
        price.ToString(price % 1 == 0 ? "0" : "0.00", System.Globalization.CultureInfo.InvariantCulture).Replace('.', ',') + " €";

    /// <summary>Naslov ide i u zaglavlje poruke, pa ne smije imati prijelom retka.</summary>
    private static string OneLine(string title) => string.Join(' ', title.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));

    private void Mail(string to, string subject, string intro, string title, string details, string action)
    {
        const string off = "Ove poruke možete isključiti u postavkama aplikacije.";
        _emails.Add(to, subject, $"{intro}\n\n{title}\n{details}\n\n{action}\n\n{off}", EmailLayout.Html($"""
            <p style="font-size:15px;line-height:1.5;margin:0 0 12px">{WebUtility.HtmlEncode(intro)}</p>
            <p style="font-size:18px;font-weight:700;margin:0 0 4px">{WebUtility.HtmlEncode(title)}</p>
            <p style="font-size:15px;color:#5b6270;margin:0 0 16px">{WebUtility.HtmlEncode(details)}</p>
            <p style="font-size:15px;line-height:1.5;margin:0 0 16px">{action}</p>
            <p style="font-size:13px;color:#5b6270;margin:0">{off}</p>
            """));
    }
}
