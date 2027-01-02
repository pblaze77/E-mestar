using ERez.Api.Data;
using ERez.Api.Dtos;
using ERez.Api.Models;
using ERez.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Controllers;

[Authorize]
[Route("api/prices")]
public class PricesController : ApiControllerBase
{
    private readonly AppDbContext _db;

    public PricesController(AppDbContext db) => _db = db;

    /// <summary>
    /// Uobičajeni raspon cijena za vrstu usluge iz dosadašnjih ponuda na platformi.
    /// Ako u traženom mjestu nema dovoljno ponuda, raspon se računa za cijelu platformu (CityOnly = false).
    /// excludeJobId isključuje ponude za zahtjev koji se upravo uspoređuje. Bez dovoljno podataka vraća 204.
    /// </summary>
    [HttpGet("range")]
    public async Task<IActionResult> Range([FromQuery] int categoryId, [FromQuery] string? city, [FromQuery] int? excludeJobId)
    {
        var category = await _db.ServiceCategories.FindAsync(categoryId);
        if (category is null) return NotFound(new { message = "Nepostojeća vrsta usluge." });

        var offers = _db.Offers.Where(o => o.Status != OfferStatus.Withdrawn
                                           && o.JobRequest.ServiceCategoryId == categoryId
                                           && o.JobRequestId != excludeJobId);

        if (!string.IsNullOrWhiteSpace(city))
        {
            var place = LikePattern.Contains(city);
            var local = await offers.Where(o => EF.Functions.ILike(o.JobRequest.City, place, LikePattern.Escape))
                .Select(o => o.Price).ToListAsync();
            var localRange = PriceStatistics.Compute(local);
            if (localRange is not null) return Ok(ToDto(category, city.Trim(), true, localRange));
        }

        var all = PriceStatistics.Compute(await offers.Select(o => o.Price).ToListAsync());
        return all is null ? NoContent() : Ok(ToDto(category, null, false, all));
    }

    private static PriceRangeDto ToDto(ServiceCategory c, string? city, bool cityOnly, PriceRange r) =>
        new(c.Id, c.Name, city, cityOnly, r.SampleSize, r.Min, r.Low, r.Median, r.High, r.Max);
}
