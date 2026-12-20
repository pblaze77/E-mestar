using System.Net.Mail;
using System.Security.Cryptography;
using ERez.Api.Data;
using ERez.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Services;

/// <summary>
/// Potvrda e-maila šesteroznamenkastim kodom, pri registraciji i pri svakoj promjeni adrese.
/// Kod, a ne poveznica, jer radi jednako u web i mobilnoj aplikaciji.
/// </summary>
public class EmailConfirmationService
{
    public const int MaxAttempts = 10;
    public static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(30);
    /// <summary>Najmanji razmak između dvije poruke, da se tuđi sandučić ne može zatrpati.</summary>
    public static readonly TimeSpan Cooldown = TimeSpan.FromSeconds(30);

    private readonly AppDbContext _db;
    private readonly IEmailSender _sender;
    private readonly TimeProvider _time;
    private readonly ILogger<EmailConfirmationService> _log;

    public EmailConfirmationService(AppDbContext db, IEmailSender sender, TimeProvider time, ILogger<EmailConfirmationService> log)
    {
        _db = db;
        _sender = sender;
        _time = time;
        _log = log;
    }

    private DateTime Now => _time.GetUtcNow().UtcDateTime;

    /// <summary>Adresa malim slovima; baca iznimku ako na nju nije moguće poslati poruku.</summary>
    public static string Normalize(string email)
    {
        var address = email.Trim().ToLowerInvariant();
        return MailAddress.TryCreate(address, out var parsed) && parsed.Address == address
            ? address : throw new BusinessRuleException("E-mail adresa nije ispravna.", 400);
    }

    /// <summary>Nakon registracije: račun postoji i ako poruka ne ode, a kod se može zatražiti ponovno.</summary>
    public async Task TrySendAsync(User user)
    {
        try { await SendAsync(user); }
        catch (BusinessRuleException) { /* razlog je već zapisan */ }
    }

    /// <summary>Započinje promjenu adrese. Izmjene se spremaju tek kad je poruka poslana.</summary>
    public async Task RequestChangeAsync(User user, string newEmail)
    {
        var email = Normalize(newEmail);
        if (email == user.Email || email == user.PendingEmail) return;
        if (await _db.Users.AnyAsync(u => u.Email == email)) throw Taken();
        user.PendingEmail = email;
        await SendAsync(user);
    }

    /// <summary>Šalje novi kod na adresu koja čeka potvrdu; prijašnji kod prestaje vrijediti.</summary>
    public async Task SendAsync(User user)
    {
        if (user.EmailConfirmed && user.PendingEmail is null)
            throw new BusinessRuleException("E-mail je već potvrđen.", 409);

        var stored = await _db.EmailCodes.FindAsync(user.Id);
        if (stored is not null && stored.SentAt + Cooldown - Now is { } wait && wait > TimeSpan.Zero)
            throw new BusinessRuleException($"Kod je upravo poslan. Novi možete zatražiti za {Math.Ceiling(wait.TotalSeconds)} s.", 429);

        var to = user.PendingEmail ?? user.Email;
        var code = RandomNumberGenerator.GetInt32(1_000_000).ToString("D6");
        var minutes = (int)Lifetime.TotalMinutes;
        try
        {
            await _sender.SendAsync(to, $"{code} je vaš kod za E Meštar",
                $"Kod za potvrdu e-maila: {code}\n\nUpišite ga u aplikaciju E Meštar. Vrijedi {minutes} minuta.\n\nAko ga niste zatražili, zanemarite ovu poruku.",
                $"""
                <div style="font-family:Arial,sans-serif;max-width:440px;margin:0 auto;padding:24px;color:#14171f">
                  <p style="font-size:20px;font-weight:700;color:#1d4ed8;margin:0 0 20px">E Meštar</p>
                  <p style="font-size:16px;margin:0 0 12px">Kod za potvrdu e-maila:</p>
                  <p style="font-size:34px;font-weight:700;letter-spacing:6px;background:#e8eefc;border-radius:12px;padding:16px;text-align:center;margin:0 0 16px">{code}</p>
                  <p style="font-size:15px;line-height:1.5;margin:0 0 12px">Upišite ga u aplikaciju. Vrijedi {minutes} minuta.</p>
                  <p style="font-size:13px;color:#5b6270;margin:0">Ako ga niste zatražili, zanemarite ovu poruku.</p>
                </div>
                """);
        }
        catch (Exception ex)
        {
            _log.LogError(ex, "Kod za potvrdu e-maila nije poslan (korisnik {UserId}).", user.Id);
            throw new BusinessRuleException("Poruku trenutačno nije moguće poslati. Pokušajte ponovno malo kasnije.", 503);
        }

        if (stored is null) _db.EmailCodes.Add(stored = new EmailCode { UserId = user.Id });
        stored.Email = to;
        stored.CodeHash = BCrypt.Net.BCrypt.HashPassword(code);
        stored.SentAt = Now;
        stored.Attempts = 0;
        await _db.SaveChangesAsync();
    }

    public async Task ConfirmAsync(User user, string code)
    {
        if (user.EmailConfirmed && user.PendingEmail is null) return; // potvrđeno na drugom uređaju

        var stored = await _db.EmailCodes.FindAsync(user.Id);
        if (stored is null || stored.SentAt + Lifetime <= Now || stored.Email != (user.PendingEmail ?? user.Email))
            throw new BusinessRuleException("Kod više ne vrijedi. Zatražite novi.", 409);
        // Pokušaj se broji u samoj bazi prije provjere, pa ni istodobni zahtjevi ne mogu preskočiti granicu.
        if (await _db.EmailCodes.Where(c => c.UserId == user.Id && c.Attempts < MaxAttempts)
                .ExecuteUpdateAsync(u => u.SetProperty(c => c.Attempts, c => c.Attempts + 1)) == 0)
            throw new BusinessRuleException("Previše pogrešnih pokušaja za ovaj kod. Zatražite novi.", 409);
        if (!BCrypt.Net.BCrypt.Verify(code, stored.CodeHash))
            throw new BusinessRuleException("Kod nije ispravan.", 400);

        if (await _db.Users.AnyAsync(u => u.Email == stored.Email && u.Id != user.Id)) throw Taken();
        user.Email = stored.Email;
        user.EmailConfirmed = true;
        user.PendingEmail = null;
        _db.EmailCodes.Remove(stored);
        try { await _db.SaveChangesAsync(); }
        catch (DbUpdateException) { throw Taken(); } // adresu je u istom trenutku uzeo drugi račun
    }

    /// <summary>Odustajanje od promjene: ostaje dosadašnja adresa.</summary>
    public async Task CancelChangeAsync(User user)
    {
        if (user.PendingEmail is null) return;
        user.PendingEmail = null;
        await _db.SaveChangesAsync();
    }

    private static BusinessRuleException Taken() => new("Račun s tom e-mail adresom već postoji.", 409);
}
