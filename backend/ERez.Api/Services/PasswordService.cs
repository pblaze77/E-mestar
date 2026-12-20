using ERez.Api.Data;
using ERez.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Services;

/// <summary>
/// Promjena lozinke uz trenutačnu i postavljanje nove kodom iz e-maila.
/// Nova lozinka odjavljuje račun sa svih uređaja, a korisnik dobiva novu sesiju samo na ovom.
/// </summary>
public class PasswordService
{
    private readonly AppDbContext _db;
    private readonly AuthService _auth;
    private readonly EmailCodeService _codes;

    public PasswordService(AppDbContext db, AuthService auth, EmailCodeService codes)
    {
        _db = db;
        _auth = auth;
        _codes = codes;
    }

    public Task<AuthResult> ChangeAsync(User user, string current, string next)
    {
        // Ne 401: klijenti ga tumače kao isteklu sesiju.
        if (!BCrypt.Net.BCrypt.Verify(current, user.PasswordHash))
            throw new BusinessRuleException("Trenutačna lozinka nije ispravna.", 400);
        if (current == next)
            throw new BusinessRuleException("Nova lozinka mora biti različita od trenutačne.", 400);
        return SetAsync(user, next);
    }

    /// <summary>Šalje kod ako račun postoji. Ako ne postoji, pozivatelj to ne doznaje.</summary>
    public async Task RequestResetAsync(string email)
    {
        var user = await FindAsync(email);
        if (user is null) return;
        try { await _codes.SendAsync(user, EmailCodePurpose.ResetPassword, user.Email); }
        catch (BusinessRuleException ex) when (ex.StatusCode == 429) { /* kod je upravo poslan i još vrijedi */ }
    }

    public async Task<AuthResult> ResetAsync(string email, string code, string next)
    {
        var user = await FindAsync(email) ?? throw EmailCodeService.Expired();
        await _codes.UseAsync(user, EmailCodePurpose.ResetPassword, user.Email, code);
        user.EmailConfirmed = true; // kod je stigao na tu adresu, pa je ona njegova
        return await SetAsync(user, next);
    }

    private Task<User?> FindAsync(string email)
    {
        var normalized = EmailConfirmationService.Normalize(email);
        return _db.Users.FirstOrDefaultAsync(u => u.Email == normalized);
    }

    private async Task<AuthResult> SetAsync(User user, string password)
    {
        user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(password);
        _db.EmailCodes.RemoveRange(await _db.EmailCodes.Where(c => c.UserId == user.Id && c.Purpose == EmailCodePurpose.ResetPassword).ToListAsync());
        // Tokeni se brišu, a ne opozivaju: ponovna uporaba opozvanog tokena s drugog uređaja odjavila bi i novu sesiju.
        _db.RefreshTokens.RemoveRange(await _db.RefreshTokens.Where(t => t.UserId == user.Id).ToListAsync());
        return await _auth.IssueAsync(user); // sprema sve izmjene odjednom
    }
}
