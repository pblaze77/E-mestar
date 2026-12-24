using System.Net;
using ERez.Api.Data;
using ERez.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Services;

/// <summary>
/// Javlja majstoru ishod provjere: obavijest u otvorenoj aplikaciji i e-mail.
/// Odluka administratora već je spremljena, pa je neuspjelo slanje ne poništava.
/// </summary>
public class VerificationNotifier
{
    private readonly AppDbContext _db;
    private readonly INotifier _notify;
    private readonly IEmailSender _emails;
    private readonly ILogger<VerificationNotifier> _log;

    public VerificationNotifier(AppDbContext db, INotifier notify, IEmailSender emails, ILogger<VerificationNotifier> log)
    {
        _db = db;
        _notify = notify;
        _emails = emails;
        _log = log;
    }

    public async Task ApprovedAsync(int requestId) => await SendAsync(await ByRequest(requestId),
        new(NotificationTypes.VerificationApproved, "Vaš profil je provjeren. Klijenti sada vide oznaku provjerenog majstora."),
        "Vaš profil je provjeren", "Vaš profil je provjeren.",
        "Klijenti uz vaše ime sada vide oznaku „Provjeren”, a u pretrazi se prikazujete među prvima.");

    public async Task RejectedAsync(int requestId, string reason) => await SendAsync(await ByRequest(requestId),
        new(NotificationTypes.VerificationRejected, $"Zahtjev za provjeru je odbijen: {reason}"),
        "Zahtjev za provjeru profila je odbijen", "Vaš zahtjev za provjeru profila je odbijen.",
        $"Razlog: {reason}", "Ispravite podatke i pošaljite novi zahtjev u aplikaciji, na stranici svojeg profila.");

    public async Task RevokedAsync(int contractorProfileId) => await SendAsync(
        await _db.ContractorProfiles.Where(p => p.Id == contractorProfileId).Select(p => p.User).FirstAsync(),
        new(NotificationTypes.VerificationRevoked, "Administrator je uklonio oznaku provjerenog majstora. Možete poslati novi zahtjev za provjeru."),
        "Oznaka provjerenog majstora je uklonjena", "Administrator je uklonio oznaku „Provjeren” s vašeg profila.",
        "Klijenti vas i dalje mogu pronaći. Za ponovnu provjeru pošaljite novi zahtjev u aplikaciji, na stranici svojeg profila.");

    private Task<User> ByRequest(int requestId) =>
        _db.VerificationRequests.Where(v => v.Id == requestId).Select(v => v.ContractorProfile.User).FirstAsync();

    private async Task SendAsync(User user, Notification notification, string subject, string title, params string[] paragraphs)
    {
        await _notify.SendAsync(user.Id, notification);
        try
        {
            var html = string.Concat(paragraphs.Select(p => $"<p style=\"font-size:15px;line-height:1.5;margin:0 0 12px\">{WebUtility.HtmlEncode(p)}</p>"));
            await _emails.SendAsync(user.Email, subject, string.Join("\n\n", paragraphs.Prepend(title)),
                EmailLayout.Html($"<p style=\"font-size:18px;font-weight:700;margin:0 0 12px\">{WebUtility.HtmlEncode(title)}</p>{html}"));
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "E-mail o ishodu provjere ({Type}) nije poslan (korisnik {UserId}).", notification.Type, user.Id);
        }
    }
}
