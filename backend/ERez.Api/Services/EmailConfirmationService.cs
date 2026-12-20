using System.Net.Mail;
using ERez.Api.Data;
using ERez.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Services;

/// <summary>
/// Potvrda e-maila kodom iz poruke, pri registraciji i pri svakoj promjeni adrese.
/// </summary>
public class EmailConfirmationService
{
    private readonly AppDbContext _db;
    private readonly EmailCodeService _codes;

    public EmailConfirmationService(AppDbContext db, EmailCodeService codes)
    {
        _db = db;
        _codes = codes;
    }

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

        await _codes.SendAsync(user, EmailCodePurpose.ConfirmEmail, user.PendingEmail ?? user.Email);
    }

    public async Task ConfirmAsync(User user, string code)
    {
        if (user.EmailConfirmed && user.PendingEmail is null) return; // potvrđeno na drugom uređaju

        var email = user.PendingEmail ?? user.Email;
        await _codes.UseAsync(user, EmailCodePurpose.ConfirmEmail, email, code);
        if (await _db.Users.AnyAsync(u => u.Email == email && u.Id != user.Id)) throw Taken();
        user.Email = email;
        user.EmailConfirmed = true;
        user.PendingEmail = null;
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
