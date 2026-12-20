using System.Security.Cryptography;
using ERez.Api.Data;
using ERez.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Services;

/// <summary>
/// Jednokratni kodovi koji se šalju e-mailom. Kod, a ne poveznica, jer radi jednako u web i mobilnoj aplikaciji.
/// </summary>
public class EmailCodeService
{
    public static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(30);
    /// <summary>Najmanji razmak između dvije poruke, da se tuđi sandučić ne može zatrpati.</summary>
    public static readonly TimeSpan Cooldown = TimeSpan.FromSeconds(30);

    private readonly AppDbContext _db;
    private readonly IEmailSender _sender;
    private readonly TimeProvider _time;
    private readonly ILogger<EmailCodeService> _log;

    public EmailCodeService(AppDbContext db, IEmailSender sender, TimeProvider time, ILogger<EmailCodeService> log)
    {
        _db = db;
        _sender = sender;
        _time = time;
        _log = log;
    }

    private DateTime Now => _time.GetUtcNow().UtcDateTime;

    /// <summary>
    /// Pogođen kod za novu lozinku znači preuzet račun, a novi se može tražiti bez prijave. Zato je dulji i dopušta manje pokušaja.
    /// </summary>
    public static (int Digits, int MaxAttempts) Limits(EmailCodePurpose purpose) =>
        purpose == EmailCodePurpose.ResetPassword ? (8, 5) : (6, 10);

    /// <summary>Šalje novi kod; prijašnji kod iste namjene prestaje vrijediti.</summary>
    public async Task SendAsync(User user, EmailCodePurpose purpose, string to)
    {
        var stored = await _db.EmailCodes.FindAsync(user.Id, purpose);
        if (stored is not null && stored.SentAt + Cooldown - Now is { } wait && wait > TimeSpan.Zero)
            throw new BusinessRuleException($"Kod je upravo poslan. Novi možete zatražiti za {Math.Ceiling(wait.TotalSeconds)} s.", 429);

        var digits = Limits(purpose).Digits;
        var code = RandomNumberGenerator.GetInt32((int)Math.Pow(10, digits)).ToString("D" + digits);
        var minutes = (int)Lifetime.TotalMinutes;
        var (title, ignore) = purpose == EmailCodePurpose.ResetPassword
            ? ("Kod za novu lozinku:", "Ako ga niste zatražili, zanemarite ovu poruku. Vaša lozinka ostaje ista.")
            : ("Kod za potvrdu e-maila:", "Ako ga niste zatražili, zanemarite ovu poruku.");
        try
        {
            await _sender.SendAsync(to, $"{code} je vaš kod za E Meštar",
                $"{title} {code}\n\nUpišite ga u aplikaciju E Meštar. Vrijedi {minutes} minuta.\n\n{ignore}",
                $"""
                <div style="font-family:Arial,sans-serif;max-width:440px;margin:0 auto;padding:24px;color:#14171f">
                  <p style="font-size:20px;font-weight:700;color:#1d4ed8;margin:0 0 20px">E Meštar</p>
                  <p style="font-size:16px;margin:0 0 12px">{title}</p>
                  <p style="font-size:34px;font-weight:700;letter-spacing:6px;background:#e8eefc;border-radius:12px;padding:16px;text-align:center;margin:0 0 16px">{code}</p>
                  <p style="font-size:15px;line-height:1.5;margin:0 0 12px">Upišite ga u aplikaciju. Vrijedi {minutes} minuta.</p>
                  <p style="font-size:13px;color:#5b6270;margin:0">{ignore}</p>
                </div>
                """);
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "Kod ({Purpose}) nije poslan (korisnik {UserId}).", purpose, user.Id);
            throw new BusinessRuleException("Poruku trenutačno nije moguće poslati. Pokušajte ponovno malo kasnije.", 503);
        }

        if (stored is null) _db.EmailCodes.Add(stored = new EmailCode { UserId = user.Id, Purpose = purpose });
        stored.Email = to;
        stored.CodeHash = BCrypt.Net.BCrypt.HashPassword(code);
        stored.SentAt = Now;
        stored.Attempts = 0;
        await _db.SaveChangesAsync();
    }

    /// <summary>Provjerava kod poslan na zadanu adresu. Iskorišteni kod briše se zajedno s izmjenama koje pozivatelj sprema.</summary>
    public async Task UseAsync(User user, EmailCodePurpose purpose, string email, string code)
    {
        var stored = await _db.EmailCodes.FindAsync(user.Id, purpose);
        if (stored is null || stored.SentAt + Lifetime <= Now || stored.Email != email) throw Expired();
        // Pokušaj se broji u samoj bazi prije provjere, pa ni istodobni zahtjevi ne mogu preskočiti granicu.
        var max = Limits(purpose).MaxAttempts;
        if (await _db.EmailCodes.Where(c => c.UserId == user.Id && c.Purpose == purpose && c.Attempts < max)
                .ExecuteUpdateAsync(u => u.SetProperty(c => c.Attempts, c => c.Attempts + 1)) == 0)
            throw new BusinessRuleException("Previše pogrešnih pokušaja za ovaj kod. Zatražite novi.", 409);
        if (!BCrypt.Net.BCrypt.Verify(code, stored.CodeHash))
            throw new BusinessRuleException("Kod nije ispravan.", 400);
        _db.EmailCodes.Remove(stored);
    }

    public static BusinessRuleException Expired() => new("Kod više ne vrijedi. Zatražite novi.", 409);
}
