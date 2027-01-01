using System.Security.Cryptography;
using System.Text;
using ERez.Api.Data;
using ERez.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Services;

public record AuthResult(User User, string AccessToken, DateTime ExpiresAt, string RefreshToken, DateTime RefreshExpiresAt);

/// <summary>
/// Prijava te izdavanje, rotacija i opoziv refresh tokena.
/// </summary>
public class AuthService
{
    public static readonly TimeSpan ConcurrentRefreshGrace = TimeSpan.FromSeconds(30);

    private readonly AppDbContext _db;
    private readonly ITokenService _tokens;
    private readonly TimeProvider _time;
    private readonly TimeSpan _refreshLifetime;

    public AuthService(AppDbContext db, ITokenService tokens, TimeProvider time, IConfiguration config)
    {
        _db = db;
        _tokens = tokens;
        _time = time;
        _refreshLifetime = TimeSpan.FromDays(config.GetValue("Auth:RefreshTokenDays", 14));
    }

    private DateTime Now => _time.GetUtcNow().UtcDateTime;

    public async Task<AuthResult> LoginAsync(string email, string password)
    {
        var normalized = email.Trim().ToLowerInvariant();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Email == normalized);
        if (user is null || !BCrypt.Net.BCrypt.Verify(password, user.PasswordHash))
            throw new BusinessRuleException("Neispravan e-mail ili lozinka.", 401);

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
    /// Zamjenjuje važeći refresh token novim. Ako stigne već zamijenjeni token, a njegova zamjena još nije
    /// iskorištena, odgovor s njom vjerojatno nije stigao (prekid veze), pa se izdaje nova. Ako je zamjena
    /// iskorištena, token je možda ukraden i opozivaju se svi tokeni tog korisnika.
    /// </summary>
    public async Task<AuthResult> RefreshAsync(string? rawToken)
    {
        if (string.IsNullOrWhiteSpace(rawToken))
            throw new BusinessRuleException("Sesija je istekla, prijavite se ponovno.", 401);

        var hash = Hash(rawToken);
        var stored = await _db.RefreshTokens.Include(t => t.User).FirstOrDefaultAsync(t => t.TokenHash == hash)
            ?? throw new BusinessRuleException("Sesija je istekla, prijavite se ponovno.", 401);

        if (stored.ExpiresAt <= Now)
            throw new BusinessRuleException("Sesija je istekla, prijavite se ponovno.", 401);

        var (raw, next) = NewRefreshToken(stored.UserId);
        if (stored.RevokedAt is { } revokedAt)
        {
            var recent = Now - revokedAt <= ConcurrentRefreshGrace;
            var unused = await UnusedReplacementsAsync(stored);
            if (unused.Count == 0)
            {
                if (recent && stored.ReplacedByHash is not null) throw new RecentlyRefreshedException();
                if (!recent) await RevokeAllAsync(stored.UserId);
                throw new BusinessRuleException("Sesija je istekla, prijavite se ponovno.", 401);
            }
            if (recent)
            {
                // Dvije kartice preglednika mogu istodobno poslati isti token, pa vrijede obje zamjene.
                unused[^1].ReplacedByHash = next.TokenHash;
            }
            else
            {
                // Neisporučena zamjena prestaje vrijediti. Javi li se ipak netko s njom, sesiju koriste dvojica i opoziva se.
                unused.ForEach(t => { t.RevokedAt = Now; t.ReplacedByHash = null; });
                stored.ReplacedByHash = next.TokenHash;
            }
        }
        else
        {
            stored.RevokedAt = Now;
            stored.ReplacedByHash = next.TokenHash;
        }
        _db.RefreshTokens.Add(next);
        await _db.SaveChangesAsync();

        var (access, expires) = _tokens.CreateToken(stored.User);
        return new AuthResult(stored.User, access, expires, raw, next.ExpiresAt);
    }

    /// <summary>Zamjene danog tokena; prazno ako ih nema ili je ijedna već iskorištena ili opozvana.</summary>
    private async Task<List<RefreshToken>> UnusedReplacementsAsync(RefreshToken token)
    {
        var chain = new List<RefreshToken>();
        for (var hash = token.ReplacedByHash; hash is not null; hash = chain[^1].ReplacedByHash)
        {
            var next = await _db.RefreshTokens.FirstOrDefaultAsync(t => t.TokenHash == hash);
            if (next is null || next.RevokedAt is not null) return [];
            chain.Add(next);
        }
        return chain;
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
}
