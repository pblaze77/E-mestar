using System.Security.Claims;
using ERez.Api.Data;
using ERez.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Services;

/// <summary>Ruta traži potvrđen e-mail od svakog korisnika.</summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public class RequireConfirmedEmailAttribute : Attribute;

/// <summary>Ruta je dostupna i majstoru koji još nije potvrdio e-mail.</summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method)]
public class AllowUnconfirmedEmailAttribute : Attribute;

/// <summary>
/// Majstor bez potvrđenog e-maila može samo upravljati svojim računom, a klijentu su zatvorene samo rute
/// označene s RequireConfirmedEmail (objava zahtjeva).
/// </summary>
public class ConfirmedEmailFilter : IAsyncAuthorizationFilter
{
    /// <summary>Oznaka u pristupnom tokenu; jednom potvrđen račun ostaje potvrđen, pa se baza tada ne pita.</summary>
    public const string Claim = "email_confirmed";

    private readonly AppDbContext _db;

    public ConfirmedEmailFilter(AppDbContext db) => _db = db;

    public async Task OnAuthorizationAsync(AuthorizationFilterContext context)
    {
        var user = context.HttpContext.User;
        if (user.Identity?.IsAuthenticated != true || user.HasClaim(Claim, "true")) return;

        var route = context.ActionDescriptor.EndpointMetadata;
        var required = route.OfType<RequireConfirmedEmailAttribute>().Any()
            || (user.IsInRole(nameof(UserRole.Contractor)) && !route.OfType<AllowUnconfirmedEmailAttribute>().Any());
        if (!required) return;

        var id = int.Parse(user.FindFirstValue(ClaimTypes.NameIdentifier)!);
        if (await _db.Users.AnyAsync(u => u.Id == id && u.EmailConfirmed)) return;
        context.Result = new ObjectResult(new { message = "Prvo potvrdite svoju e-mail adresu." }) { StatusCode = StatusCodes.Status403Forbidden };
    }
}
