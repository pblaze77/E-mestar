using System.Security.Cryptography;
using System.Text;
using ERez.Api.Data;
using ERez.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Services;

public record AuthResult(User User, string AccessToken, DateTime ExpiresAt, string RefreshToken, DateTime RefreshExpiresAt);

/// <summary>
/// Prijava, zaključavanje računa nakon uzastopnih neuspjelih pokušaja te izdavanje,
/// rotacija i opoziv refresh tokena.
/// </summary>
public class AuthService
{
    public static readonly TimeSpan ConcurrentRefreshGrace = TimeSpan.FromSeconds(30);

    private readonly AppDbContext _db;
    private readonly ITokenService _tokens;
    private readonly TimeProvider _time;
    private readonly int _maxFailedLogins;
    private readonly TimeSpan _lockout;
    private readonly TimeSpan _refreshLifetime;

    public AuthService(AppDbContext db, ITokenService tokens, TimeProvider time, IConfiguration config)
    {
        _db = db;
        _tokens = tokens;
        _time = time;
        _maxFailedLogins = config.GetValue("Auth:MaxFailedLogins", 5);
        _lockout = TimeSpan.FromMinutes(config.GetValue("Auth:LockoutMinutes", 15));
        _refreshLifetime = TimeSpan.FromDays(config.GetValue("Auth:RefreshTokenDays", 14));
    }

    private DateTime Now => _time.GetUtcNow().UtcDateTime;

    public async Task<AuthResult> LoginAsync(string email, string password)
    {
        var normalized = email.Trim().ToLowerInvariant();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Email == normalized);
        if (user is null)
            throw new BusinessRuleException("Neispravan e-mail ili lozinka.", 401);

        if (user.LockoutUntil is { } until && until > Now)
            throw new BusinessRuleException(LockedMessage(until), 429);

        if (!BCrypt.Net.BCrypt.Verify(password, user.PasswordHash))
        {
            user.FailedLoginCount++;
            if (user.FailedLoginCount >= _maxFailedLogins)
            {
                user.FailedLoginCount = 0;
                user.LockoutUntil = Now + _lockout;
                await _db.SaveChangesAsync();
                throw new BusinessRuleException(LockedMessage(user.LockoutUntil.Value), 429);
            }
            await _db.SaveChangesAsync();
            throw new BusinessRuleException("Neispravan e-mail ili lozinka.", 401);
        }

        user.FailedLoginCount = 0;
        user.LockoutUntil = null;
        return await IssueAsync(user);
    }

    /// <summary>Izdaje pristupni JWT i novi refresh token (npr. nakon prijave ili registracije).</summary>
    public async Task<AuthResult> IssueAsync(User user)
    {
        var (raw, entity) = NewRefreshToken(user.Id);
        _db.RefreshTokens.Add(entity);
        await _db.SaveChangesAsync();
        var (access, expires) = _tokens.CreateToken(user);
        return new AuthResult(user, access, expires, raw, entity.ExpiresAt);
    }

    /// <summary>
    /// Zamjenjuje važeći refresh token novim. Ako netko pokuša iskoristiti već opozvani token,
    /// to znači da je token možda ukraden, pa se opozivaju svi tokeni tog korisnika.
    /// </summary>
    public async Task<AuthResult> RefreshAsync(string? rawToken)
    {
        if (string.IsNullOrWhiteSpace(rawToken))
            throw new BusinessRuleException("Sesija je istekla, prijavite se ponovno.", 401);

        var hash = Hash(rawToken);
        var stored = await _db.RefreshTokens.Include(t => t.User).FirstOrDefaultAsync(t => t.TokenHash == hash)
            ?? throw new BusinessRuleException("Sesija je istekla, prijavite se ponovno.", 401);

        if (stored.RevokedAt is { } revokedAt)
        {
            // Dvije kartice preglednika mogu istodobno poslati isti token; to nije krađa.
            // Tek ponovna uporaba nakon kratkog razdoblja smatra se zlouporabom.
            if (Now - revokedAt > ConcurrentRefreshGrace)
                await RevokeAllAsync(stored.UserId);
            throw new BusinessRuleException("Sesija je istekla, prijavite se ponovno.", 401);
        }
        if (stored.ExpiresAt <= Now)
            throw new BusinessRuleException("Sesija je istekla, prijavite se ponovno.", 401);

        var (raw, next) = NewRefreshToken(stored.UserId);
        stored.RevokedAt = Now;
        stored.ReplacedByHash = next.TokenHash;
        _db.RefreshTokens.Add(next);
        await _db.SaveChangesAsync();

        var (access, expires) = _tokens.CreateToken(stored.User);
        return new AuthResult(stored.User, access, expires, raw, next.ExpiresAt);
    }

    /// <summary>Odjava: opoziva predani refresh token. Nepostojeći ili već opozvani token se zanemaruje.</summary>
    public async Task LogoutAsync(string? rawToken)
    {
        if (string.IsNullOrWhiteSpace(rawToken)) return;
        var hash = Hash(rawToken);
        var stored = await _db.RefreshTokens.FirstOrDefaultAsync(t => t.TokenHash == hash);
        if (stored is null || stored.RevokedAt is not null) return;
        stored.RevokedAt = Now;
        await _db.SaveChangesAsync();
    }

    /// <summary>Opoziva sve aktivne refresh tokene korisnika (odjava sa svih uređaja).</summary>
    public async Task RevokeAllAsync(int userId)
    {
        var now = Now;
        var active = await _db.RefreshTokens.Where(t => t.UserId == userId && t.RevokedAt == null).ToListAsync();
        active.ForEach(t => t.RevokedAt = now);
        await _db.SaveChangesAsync();
    }

    private (string Raw, RefreshToken Entity) NewRefreshToken(int userId)
    {
        var raw = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32))
            .TrimEnd('=').Replace('+', '-').Replace('/', '_');
        return (raw, new RefreshToken
        {
            UserId = userId,
            TokenHash = Hash(raw),
            CreatedAt = Now,
            ExpiresAt = Now + _refreshLifetime
        });
    }

    public static string Hash(string raw) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));

    private string LockedMessage(DateTime until)
    {
        var minutes = Math.Max(1, (int)Math.Ceiling((until - Now).TotalMinutes));
        return $"Previše neuspjelih pokušaja prijave. Pokušajte ponovno za {minutes} min.";
    }
}
