using ERez.Api.Data;
using ERez.Api.Dtos;
using ERez.Api.Models;
using ERez.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Controllers;

/// <summary>
/// Registracija, prijava, obnova sesije i odjava.
/// Web aplikacija refresh token dobiva u HttpOnly kolačiću (JavaScript ga ne može pročitati),
/// a mobilna aplikacija šalje zaglavlje X-Client: mobile i token dobiva u tijelu odgovora.
/// </summary>
[Route("api/auth")]
public class AuthController : ApiControllerBase
{
    public const string RefreshCookie = "erez_refresh";
    public const string RateLimitPolicy = "auth";

    private readonly AppDbContext _db;
    private readonly AuthService _auth;

    public AuthController(AppDbContext db, AuthService auth)
    {
        _db = db;
        _auth = auth;
    }

    private bool IsMobile => Request.Headers["X-Client"] == "mobile";

    [EnableRateLimiting(RateLimitPolicy)]
    [HttpPost("register")]
    public async Task<ActionResult<AuthResponse>> Register(RegisterRequest req)
    {
        if (req.Role == UserRole.Admin)
            return BadRequest(new { message = "Administratorski račun nije moguće registrirati." });
        var email = req.Email.Trim().ToLowerInvariant();
        if (await _db.Users.AnyAsync(u => u.Email == email))
            return Conflict(new { message = "Račun s tom e-mail adresom već postoji." });

        var user = new User
        {
            Email = email,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(req.Password),
            FirstName = req.FirstName.Trim(),
            LastName = req.LastName.Trim(),
            City = req.City.Trim(),
            Phone = string.IsNullOrEmpty(req.Phone) ? null : req.Phone,
            Role = req.Role
        };
        if (user.Role == UserRole.Contractor)
            user.ContractorProfile = new ContractorProfile { ServiceArea = user.City };

        _db.Users.Add(user);
        await _db.SaveChangesAsync();
        return Ok(Respond(await _auth.IssueAsync(user)));
    }

    [EnableRateLimiting(RateLimitPolicy)]
    [HttpPost("login")]
    public Task<IActionResult> Login(LoginRequest req) => Run(async () =>
        Ok(Respond(await _auth.LoginAsync(req.Email, req.Password))));

    /// <summary>Novi pristupni token uz rotaciju refresh tokena (iz kolačića ili, za mobilnu aplikaciju, iz tijela).</summary>
    [HttpPost("refresh")]
    public Task<IActionResult> Refresh(RefreshRequest? req) => Run(async () =>
    {
        try
        {
            return Ok(Respond(await _auth.RefreshAsync(req?.RefreshToken ?? Request.Cookies[RefreshCookie])));
        }
        catch (BusinessRuleException)
        {
            Response.Cookies.Delete(RefreshCookie, CookieOptions(DateTimeOffset.UnixEpoch));
            throw;
        }
    });

    [HttpPost("logout")]
    public async Task<IActionResult> Logout(RefreshRequest? req)
    {
        await _auth.LogoutAsync(req?.RefreshToken ?? Request.Cookies[RefreshCookie]);
        Response.Cookies.Delete(RefreshCookie, CookieOptions(DateTimeOffset.UnixEpoch));
        return NoContent();
    }

    /// <summary>Odjava sa svih uređaja: opoziva sve refresh tokene trenutnog korisnika.</summary>
    [Authorize]
    [HttpPost("logout-all")]
    public async Task<IActionResult> LogoutAll()
    {
        await _auth.RevokeAllAsync(CurrentUserId);
        Response.Cookies.Delete(RefreshCookie, CookieOptions(DateTimeOffset.UnixEpoch));
        return NoContent();
    }

    [Authorize]
    [HttpGet("me")]
    public async Task<ActionResult<UserDto>> Me()
    {
        var user = await _db.Users.FindAsync(CurrentUserId);
        return user is null ? NotFound() : Ok(UserDto.From(user));
    }

    /// <summary>Promjena osobnih podataka trenutnog korisnika.</summary>
    [Authorize]
    [HttpPut("me")]
    public async Task<ActionResult<UserDto>> UpdateMe(UpdateAccountRequest req)
    {
        var user = await _db.Users.Include(u => u.ContractorProfile).FirstOrDefaultAsync(u => u.Id == CurrentUserId);
        if (user is null) return NotFound();
        user.FirstName = req.FirstName.Trim();
        user.LastName = req.LastName.Trim();
        if (!string.IsNullOrWhiteSpace(req.City))
        {
            var city = req.City.Trim();
            // Područje rada koje je ostalo na gradu iz registracije prati promjenu grada; ručno upisano se ne dira.
            if (user.ContractorProfile is { } profile && profile.ServiceArea == user.City) profile.ServiceArea = city;
            user.City = city;
        }
        user.Phone = string.IsNullOrEmpty(req.Phone) ? null : req.Phone;
        await _db.SaveChangesAsync();
        return Ok(UserDto.From(user));
    }

    private AuthResponse Respond(AuthResult r)
    {
        if (IsMobile) return new AuthResponse(r.AccessToken, UserDto.From(r.User), r.ExpiresAt, r.RefreshToken);
        Response.Cookies.Append(RefreshCookie, r.RefreshToken, CookieOptions(r.RefreshExpiresAt));
        return new AuthResponse(r.AccessToken, UserDto.From(r.User), r.ExpiresAt);
    }

    private CookieOptions CookieOptions(DateTimeOffset expires) => new()
    {
        HttpOnly = true,
        Secure = Request.IsHttps,
        SameSite = SameSiteMode.Strict,
        Path = "/api/auth",
        Expires = expires
    };
}
