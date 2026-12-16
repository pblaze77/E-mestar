using System.Security.Claims;
using ERez.Api.Services;
using Microsoft.AspNetCore.Mvc;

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
    }
}
