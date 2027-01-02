using ERez.Api.Data;
using ERez.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Services;

/// <summary>
/// Trajno brisanje računa klijenta ili majstora s njegovim podacima, pa se ista adresa može registrirati ispočetka.
/// Drugoj strani posao ne smije ostati zaglavljen, pa se poslovi u izvršenju ponovno otvaraju.
/// </summary>
public class AccountDeletionService
{
    private readonly AppDbContext _db;
    private readonly INotifier _notify;
    private readonly IEmailSender _emails;
    private readonly ILogger<AccountDeletionService> _log;

    public AccountDeletionService(AppDbContext db, INotifier notify, IEmailSender emails, ILogger<AccountDeletionService> log)
    {
        _db = db;
        _notify = notify;
        _emails = emails;
        _log = log;
    }

    public async Task DeleteAsync(int userId)
    {
        await using var transaction = await _db.Database.BeginTransactionAsync();
        // Zaključan redak ne dopušta da istodobno nastane nova ponuda ili poruka vezana uz ovaj račun.
        var user = await _db.Users.FromSqlInterpolated($"""SELECT * FROM "Users" WHERE "Id" = {userId} FOR UPDATE""").AsNoTracking().FirstOrDefaultAsync()
            ?? throw new BusinessRuleException("Korisnik ne postoji.", 404);
        if (user.Role == UserRole.Admin)
            throw new BusinessRuleException("Administratorski račun nije moguće izbrisati.", 403);

        var active = _db.Offers.Where(o => o.Status == OfferStatus.Pending || o.Status == OfferStatus.Accepted);
        List<(int UserId, Notification Notification)> notices;
        if (user.Role == UserRole.Client)
        {
            var affected = await active
                .Where(o => o.JobRequest.ClientId == userId && (o.JobRequest.Status == JobStatus.Open || o.JobRequest.Status == JobStatus.InProgress))
                .Select(o => new { o.ContractorId, o.JobRequestId, o.JobRequest.Title }).ToListAsync();
            notices = affected.Select(o => (o.ContractorId, new Notification(NotificationTypes.JobCancelled,
                $"Klijent je izbrisao račun, pa je zahtjev „{o.Title}” uklonjen.", o.JobRequestId))).ToList();

            // Majstor kojem je zahtjev upućen ima ga na popisu i prije nego što pošalje ponudu.
            var answered = affected.Select(o => o.JobRequestId).ToList();
            var direct = await _db.JobRequests.Where(j => j.ClientId == userId && j.DirectContractorId != null && j.Status == JobStatus.Open && !j.DirectDeclined && !answered.Contains(j.Id))
                .Select(j => new { ContractorId = j.DirectContractorId!.Value, j.Id, j.Title }).ToListAsync();
            notices.AddRange(direct.Select(j => (j.ContractorId, new Notification(NotificationTypes.JobPosted,
                $"Klijent je izbrisao račun, pa je zahtjev „{j.Title}” uklonjen.", j.Id))));
        }
        else
        {
            var affected = await active
                .Where(o => o.ContractorId == userId && (o.JobRequest.Status == JobStatus.Open || o.JobRequest.Status == JobStatus.InProgress))
                .Select(o => new { o.JobRequest.ClientId, o.JobRequestId, o.JobRequest.Title, Accepted = o.Status == OfferStatus.Accepted }).ToListAsync();
            notices = affected.Select(o => (o.ClientId, new Notification(NotificationTypes.OfferWithdrawn, o.Accepted
                ? $"Majstor je izbrisao račun. Zahtjev „{o.Title}” ponovno je otvoren za ponude."
                : $"Majstor je izbrisao račun, pa je njegova ponuda za „{o.Title}” uklonjena.", o.JobRequestId))).ToList();

            // Zahtjevi upućeni samo njemu ne smiju time postati vidljivi svima; klijent odlučuje hoće li ih objaviti.
            var answered = affected.Select(o => o.JobRequestId).ToList();
            var direct = await _db.JobRequests.Where(j => j.DirectContractorId == userId && j.Status == JobStatus.Open && !j.DirectDeclined && !answered.Contains(j.Id))
                .Select(j => new { j.ClientId, j.Id, j.Title }).ToListAsync();
            notices.AddRange(direct.Select(j => (j.ClientId, new Notification(NotificationTypes.JobDeclined,
                $"Majstor je izbrisao račun. Zahtjev „{j.Title}” možete objaviti svima.", j.Id))));
            await _db.JobRequests.Where(j => j.DirectContractorId == userId).ExecuteUpdateAsync(u => u.SetProperty(j => j.DirectDeclined, true));

            var reopened = affected.Where(o => o.Accepted).Select(o => o.JobRequestId).ToList();
            await _db.JobRequests.Where(j => reopened.Contains(j.Id)).ExecuteUpdateAsync(u => u
                .SetProperty(j => j.Status, JobStatus.Open)
                .SetProperty(j => j.VisitAt, (DateTime?)null).SetProperty(j => j.ProposedVisitAt, (DateTime?)null));
            // Ostale ponude odbijene su samo zato što je prihvaćena ova.
            await _db.Offers.Where(o => reopened.Contains(o.JobRequestId) && o.Status == OfferStatus.Rejected)
                .ExecuteUpdateAsync(u => u.SetProperty(o => o.Status, OfferStatus.Pending));
        }

        // Ove veze baza ne briše sama; ostalo (zahtjevi, fotografije, profil, sesije, kodovi) nestaje zajedno s korisnikom.
        // Recenzije koje je klijent napisao ostaju majstorima, ali bez veze s njim i s poslom te bez slika, koje mogu prikazivati njegov dom.
        await _db.ReviewPhotos.Where(p => p.Review.ClientId == userId).ExecuteDeleteAsync();
        await _db.Messages.Where(m => m.SenderId == userId || m.RecipientId == userId).ExecuteDeleteAsync();
        await _db.Offers.Where(o => o.ContractorId == userId).ExecuteDeleteAsync();
        await _db.Users.Where(u => u.Id == userId).ExecuteDeleteAsync();
        await transaction.CommitAsync();

        foreach (var (recipient, notification) in notices) await _notify.SendAsync(recipient, notification);
        await SendEmailAsync(user);
    }

    /// <summary>Račun je već izbrisan, pa neuspjelo slanje ništa ne poništava.</summary>
    private async Task SendEmailAsync(User user)
    {
        const string title = "Vaš račun je izbrisan.";
        var details = "Izbrisali smo vaš profil i sve podatke vezane uz njega. To se ne može poništiti."
            + (user.Role == UserRole.Client ? $" Recenzije koje ste napisali ostaju majstorima bez vaših slika, potpisane kao „{Review.AnonymousAuthor}”." : "");
        const string again = "Ako se predomislite, možete se ponovno registrirati istom e-mail adresom. Počinjete ispočetka, s praznim računom.";
        try
        {
            await _emails.SendAsync(user.Email, "Vaš E Meštar račun je izbrisan", $"{title}\n\n{details}\n\n{again}", EmailLayout.Html($"""
                <p style="font-size:18px;font-weight:700;margin:0 0 12px">{title}</p>
                <p style="font-size:15px;line-height:1.5;margin:0 0 12px">{details}</p>
                <p style="font-size:15px;line-height:1.5;margin:0 0 12px">{again}</p>
                """));
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "Potvrda o brisanju računa nije poslana (korisnik {UserId}).", user.Id);
        }
    }
}
