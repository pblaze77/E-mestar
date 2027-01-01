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
[AllowUnconfirmedEmail]
[Route("api/auth")]
public class AuthController : ApiControllerBase
{
    public const string RefreshCookie = "erez_refresh";
    public const string RateLimitPolicy = "auth";

    private readonly AppDbContext _db;
    private readonly AuthService _auth;
    private readonly EmailConfirmationService _emails;
    private readonly PasswordService _passwords;

    public AuthController(AppDbContext db, AuthService auth, EmailConfirmationService emails, PasswordService passwords)
    {
        _passwords = passwords;
        _emails = emails;
        _db = db;
        _auth = auth;
    }

    private bool IsMobile => Request.Headers["X-Client"] == "mobile";

    [EnableRateLimiting(RateLimitPolicy)]
    [HttpPost("register")]
    public Task<IActionResult> Register(RegisterRequest req) => Run(async () =>
    {
        if (req.Role == UserRole.Admin)
            return BadRequest(new { message = "Administratorski račun nije moguće registrirati." });
        var city = req.City?.Trim() ?? "";
        if (city.Length == 0 && req.Role == UserRole.Contractor)
            return BadRequest(new { message = "Odaberite grad." });
        var email = EmailConfirmationService.Normalize(req.Email);
        if (await _db.Users.AnyAsync(u => u.Email == email))
            return Conflict(new { message = "Račun s tom e-mail adresom već postoji." });

        var user = new User
        {
            Email = email,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(req.Password),
            FirstName = req.FirstName.Trim(),
            LastName = req.LastName.Trim(),
            City = city,
            Phone = string.IsNullOrEmpty(req.Phone) ? null : req.Phone,
            Role = req.Role
        };
        if (user.Role == UserRole.Contractor)
            user.ContractorProfile = new ContractorProfile { ServiceArea = user.City };

        _db.Users.Add(user);
        await _db.SaveChangesAsync();
        await _emails.TrySendAsync(user);
        return Ok(Respond(await _auth.IssueAsync(user)));
    });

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
        catch (BusinessRuleException ex) when (ex is not RecentlyRefreshedException) // tada je u pregledniku već novi kolačić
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
    public Task<IActionResult> UpdateMe(UpdateAccountRequest req) => Run(async () =>
    {
        var user = await _db.Users.Include(u => u.ContractorProfile).FirstOrDefaultAsync(u => u.Id == CurrentUserId);
        if (user is null) return NotFound();
        user.FirstName = req.FirstName.Trim();
        user.LastName = req.LastName.Trim();
        if (!string.IsNullOrWhiteSpace(req.City)) SetCity(user, req.City);
        user.Phone = string.IsNullOrEmpty(req.Phone) ? null : req.Phone;
        if (req.JobEmails is { } jobEmails) user.JobEmails = jobEmails;
        if (!string.IsNullOrWhiteSpace(req.Email)) await _emails.RequestChangeAsync(user, req.Email);
        await _db.SaveChangesAsync();
        return Ok(UserDto.From(user));
    });

    /// <summary>Trajno briše račun klijenta ili majstora i sve njegove podatke te šalje potvrdu na e-mail.</summary>
    [Authorize(Roles = $"{nameof(UserRole.Client)},{nameof(UserRole.Contractor)}")]
    [HttpDelete("me")]
    public Task<IActionResult> DeleteMe([FromServices] AccountDeletionService deletion) => Run(async () =>
    {
        await deletion.DeleteAsync(CurrentUserId);
        Response.Cookies.Delete(RefreshCookie, CookieOptions(DateTimeOffset.UnixEpoch));
        Response.Headers["Clear-Site-Data"] = "\"cache\""; // i slike koje je preglednik zapamtio
        return NoContent();
    });

    /// <summary>Grad se pamti uz račun, pa vrijedi pri svakoj prijavi i na svim uređajima.</summary>
    [Authorize]
    [HttpPut("me/city")]
    public Task<IActionResult> ChangeCity(ChangeCityRequest req) => Run(async () =>
    {
        var user = await _db.Users.Include(u => u.ContractorProfile).FirstOrDefaultAsync(u => u.Id == CurrentUserId);
        if (user is null) return NotFound();
        SetCity(user, req.City);
        await _db.SaveChangesAsync();
        return Ok(UserDto.From(user));
    });

    private static void SetCity(User user, string value)
    {
        var city = value.Trim();
        // Područje rada koje je ostalo na gradu iz registracije prati promjenu grada; ručno upisano se ne dira.
        if (user.ContractorProfile is { } profile && profile.ServiceArea == user.City) profile.ServiceArea = city;
        user.City = city;
    }

    /// <summary>Nova lozinka uz trenutačnu. Odjavljuje sve uređaje, a ovaj dobiva novu sesiju.</summary>
    [Authorize]
    [EnableRateLimiting(RateLimitPolicy)]
    [HttpPut("me/password")]
    public Task<IActionResult> ChangePassword(ChangePasswordRequest req) => Run(async () =>
    {
        var user = await _db.Users.FindAsync(CurrentUserId);
        return user is null ? NotFound() : Ok(Respond(await _passwords.ChangeAsync(user, req.CurrentPassword, req.NewPassword)));
    });

    /// <summary>Šalje kod za novu lozinku. Odgovor je isti i kad račun s tom adresom ne postoji.</summary>
    [EnableRateLimiting(RateLimitPolicy)]
    [HttpPost("password/forgot")]
    public Task<IActionResult> ForgotPassword(ForgotPasswordRequest req) => Run(async () =>
    {
        await _passwords.RequestResetAsync(req.Email);
        return NoContent();
    });

    /// <summary>Postavlja novu lozinku kodom iz poruke i prijavljuje korisnika.</summary>
    [EnableRateLimiting(RateLimitPolicy)]
    [HttpPost("password/reset")]
    public Task<IActionResult> ResetPassword(ResetPasswordRequest req) => Run(async () =>
        Ok(Respond(await _passwords.ResetAsync(req.Email, req.Code, req.NewPassword))));

    /// <summary>Ponovno slanje koda na adresu koja čeka potvrdu.</summary>
    [Authorize]
    [HttpPost("me/email/code")]
    public Task<IActionResult> SendEmailCode() => WithUser(_emails.SendAsync);

    [Authorize]
    [HttpPost("me/email/confirm")]
    public Task<IActionResult> ConfirmEmail(ConfirmEmailRequest req) => WithUser(u => _emails.ConfirmAsync(u, req.Code));

    /// <summary>Odustajanje od promjene e-maila koja još nije potvrđena.</summary>
    [Authorize]
    [HttpDelete("me/email")]
    public Task<IActionResult> CancelEmailChange() => WithUser(_emails.CancelChangeAsync);

    private Task<IActionResult> WithUser(Func<User, Task> action) => Run(async () =>
    {
        var user = await _db.Users.FindAsync(CurrentUserId);
        if (user is null) return NotFound();
        await action(user);
        return Ok(UserDto.From(user));
    });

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
