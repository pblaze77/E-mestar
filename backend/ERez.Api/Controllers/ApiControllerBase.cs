using System.Security.Claims;
using ERez.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ERez.Api.Controllers;

[ApiController]
public abstract class ApiControllerBase : ControllerBase
{
    protected int CurrentUserId => int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    protected async Task<IActionResult> Run(Func<Task<IActionResult>> action)
    {
        try
        {
            return await action();
        }
        catch (BusinessRuleException ex)
        {
            return StatusCode(ex.StatusCode, new { message = ex.Message });
        }
        catch (DbUpdateConcurrencyException)
        {
            return Conflict(new { message = "U međuvremenu se nešto promijenilo. Pogledajte novo stanje i pokušajte ponovno." });
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation } db)
        {
            return Conflict(new { message = DuplicateMessage(db.ConstraintName) });
        }
    }

    /// <summary>Isti zahtjev poslan dvaput u istom trenutku prolazi provjere, a drugi zaustavi tek baza.</summary>
    private static string DuplicateMessage(string? index) => index switch
    {
        "IX_Offers_JobRequestId_ContractorId" => "Već ste poslali ponudu za ovaj zahtjev.",
        "IX_Reviews_JobRequestId" => "Za ovaj posao recenzija već postoji.",
        "IX_Users_Email" => "Račun s tom e-mail adresom već postoji.",
        _ => "To je već spremljeno."
    };
}
