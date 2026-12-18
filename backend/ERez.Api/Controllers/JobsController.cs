using ERez.Api.Data;
using ERez.Api.Dtos;
using ERez.Api.Models;
using ERez.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Controllers;

[Authorize]
[Route("api")]
public class JobsController : ApiControllerBase
{
    private readonly AppDbContext _db;
    private readonly MarketplaceService _market;
    private readonly INotifier _notify;

    public JobsController(AppDbContext db, MarketplaceService market, INotifier notify)
    {
        _db = db;
        _market = market;
        _notify = notify;
    }

    [AllowAnonymous]
    [HttpGet("categories")]
    public async Task<IEnumerable<CategoryDto>> Categories() =>
        await _db.ServiceCategories.OrderBy(c => c.Id).Select(c => new CategoryDto(c.Id, c.Name)).ToListAsync();

    /// <summary>
    /// Pretraga otvorenih zahtjeva prema vrsti usluge, lokaciji i tekstu (za majstore), najnoviji prvi.
    /// Za sljedeći dio popisa beforeId je oznaka zadnjeg dohvaćenog zahtjeva, pa novi zahtjevi ne pomiču popis.
    /// </summary>
    [Authorize(Roles = $"{nameof(UserRole.Contractor)},{nameof(UserRole.Admin)}")]
    [HttpGet("jobs")]
    public async Task<ActionResult<PageDto<JobDto>>> Search(
        [FromQuery] int? categoryId, [FromQuery] string? city, [FromQuery] string? q,
        [FromQuery] int? beforeId, [FromQuery] int take = Paging.DefaultSize)
    {
        var query = _db.JobRequests.Where(j => j.Status == JobStatus.Open);
        if (categoryId is not null) query = query.Where(j => j.ServiceCategoryId == categoryId);
        if (!string.IsNullOrWhiteSpace(city)) query = query.Where(j => EF.Functions.ILike(j.City, $"%{city.Trim()}%"));
        if (!string.IsNullOrWhiteSpace(q))
            query = query.Where(j => EF.Functions.ILike(j.Title, $"%{q.Trim()}%") || EF.Functions.ILike(j.Description, $"%{q.Trim()}%"));
        if (beforeId is not null)
        {
            // zahtjev u međuvremenu možda više nije otvoren, ali i dalje određuje mjesto na popisu
            var last = await _db.JobRequests.Where(j => j.Id == beforeId).Select(j => (DateTime?)j.CreatedAt).FirstOrDefaultAsync();
            if (last is null) return BadRequest(new { message = "Nepostojeći nastavak popisa." });
            query = query.Where(j => j.CreatedAt < last || (j.CreatedAt == last && j.Id < beforeId));
        }
        return await Project(query.OrderByDescending(j => j.CreatedAt).ThenByDescending(j => j.Id)).ToPageAsync(take);
    }

    [HttpGet("jobs/mine")]
    public async Task<IEnumerable<JobDto>> Mine() =>
        await Project(_db.JobRequests.Where(j => j.ClientId == CurrentUserId).OrderByDescending(j => j.CreatedAt)).ToListAsync();

    [HttpGet("jobs/{id:int}")]
    public Task<IActionResult> Get(int id) => Run(async () =>
    {
        await _market.CheckJobAccessAsync(CurrentUserId, id);
        return Ok(await Project(_db.JobRequests.Where(j => j.Id == id)).FirstAsync());
    });

    [Authorize(Roles = nameof(UserRole.Client))]
    [HttpPost("jobs")]
    public Task<IActionResult> Create(CreateJobRequest req) => Run(async () =>
    {
        var job = await _market.CreateJobAsync(CurrentUserId, req);
        var dto = await Project(_db.JobRequests.Where(j => j.Id == job.Id)).FirstAsync();
        return CreatedAtAction(nameof(Get), new { id = job.Id }, dto);
    });

    [Authorize(Roles = nameof(UserRole.Client))]
    [HttpPost("jobs/{id:int}/complete")]
    public Task<IActionResult> Complete(int id) => Run(async () =>
    {
        await _market.CompleteJobAsync(CurrentUserId, id);
        var job = await _db.JobRequests.Include(j => j.Offers).FirstAsync(j => j.Id == id);
        var contractor = job.Offers.FirstOrDefault(o => o.Status == OfferStatus.Accepted)?.ContractorId;
        if (contractor is not null)
            await _notify.SendAsync(contractor.Value, new Notification(NotificationTypes.JobCompleted,
                $"Klijent je posao „{job.Title}” označio završenim.", job.Id, CurrentUserId));
        return NoContent();
    });

    /// <summary>Klijent otkazuje zahtjev; majstori koji su poslali ponudu dobivaju obavijest.</summary>
    [Authorize(Roles = nameof(UserRole.Client))]
    [HttpPost("jobs/{id:int}/cancel")]
    public Task<IActionResult> Cancel(int id, CancelJobRequest? req) => Run(async () =>
    {
        var (job, notify) = await _market.CancelJobAsync(CurrentUserId, id, req?.Reason);
        await _notify.SendAsync(notify, new Notification(NotificationTypes.JobCancelled,
            $"Klijent je otkazao zahtjev „{job.Title}”.", job.Id, CurrentUserId));
        return NoContent();
    });

    /// <summary>Ponude na zahtjev: autor i administrator vide sve, a majstor samo svoju.</summary>
    [HttpGet("jobs/{id:int}/offers")]
    public Task<IActionResult> Offers(int id) => Run(async () =>
    {
        var seesAll = await _market.CheckJobAccessAsync(CurrentUserId, id);
        var me = CurrentUserId;
        return Ok(await ProjectOffers(_db.Offers
            .Where(o => o.JobRequestId == id && o.Status != OfferStatus.Withdrawn && (seesAll || o.ContractorId == me))
            .OrderBy(o => o.Price)).ToListAsync());
    });

    /// <summary>Ponude trenutnog majstora s podacima o zahtjevu.</summary>
    [Authorize(Roles = nameof(UserRole.Contractor))]
    [HttpGet("offers/mine")]
    public async Task<IEnumerable<MyOfferDto>> MyOffers() =>
        await _db.Offers.Where(o => o.ContractorId == CurrentUserId)
            .OrderByDescending(o => o.CreatedAt)
            .Select(o => new MyOfferDto(
                o.Id, o.JobRequestId, o.JobRequest.Title, o.JobRequest.Description, o.JobRequest.ServiceCategory.Name, o.JobRequest.City,
                o.JobRequest.Status, o.JobRequest.ClientId, o.JobRequest.Client.FirstName + " " + o.JobRequest.Client.LastName,
                o.Price, o.Note, o.Status, o.CreatedAt, o.JobRequest.CancelReason,
                o.JobRequest.Photos.OrderBy(p => p.Id).Select(p => p.Id).ToList()))
            .ToListAsync();

    [Authorize(Roles = nameof(UserRole.Contractor))]
    [HttpPost("jobs/{id:int}/offers")]
    public Task<IActionResult> CreateOffer(int id, CreateOfferRequest req) => Run(async () =>
    {
        var offer = await _market.CreateOfferAsync(CurrentUserId, id, req);
        var job = await _db.JobRequests.FindAsync(id);
        await _notify.SendAsync(job!.ClientId, new Notification(NotificationTypes.OfferReceived,
            $"Nova ponuda od {FormatPrice(req.Price)} za „{job.Title}”.", job.Id, CurrentUserId));
        var dto = await ProjectOffers(_db.Offers.Where(o => o.Id == offer.Id)).FirstAsync();
        return StatusCode(201, dto);
    });

    [Authorize(Roles = nameof(UserRole.Contractor))]
    [HttpPost("offers/{offerId:int}/withdraw")]
    public Task<IActionResult> Withdraw(int offerId) => Run(async () =>
    {
        var offer = await _market.WithdrawOfferAsync(CurrentUserId, offerId);
        await _notify.SendAsync(offer.JobRequest.ClientId, new Notification(NotificationTypes.OfferWithdrawn,
            $"Majstor je povukao ponudu za „{offer.JobRequest.Title}”.", offer.JobRequestId, CurrentUserId));
        return NoContent();
    });

    [Authorize(Roles = nameof(UserRole.Client))]
    [HttpPost("offers/{offerId:int}/accept")]
    public Task<IActionResult> Accept(int offerId) => Run(async () =>
    {
        var offer = await _market.AcceptOfferAsync(CurrentUserId, offerId);
        var job = offer.JobRequest;
        await _notify.SendAsync(offer.ContractorId, new Notification(NotificationTypes.OfferAccepted,
            $"Vaša ponuda za „{job.Title}” je prihvaćena.", job.Id, CurrentUserId));
        var rejected = job.Offers.Where(o => o.Status == OfferStatus.Rejected).Select(o => o.ContractorId);
        await _notify.SendAsync(rejected, new Notification(NotificationTypes.OfferRejected,
            $"Klijent je za „{job.Title}” odabrao drugu ponudu.", job.Id, CurrentUserId));
        return NoContent();
    });

    /// <summary>Cijena po hrvatskom pravopisu: 35 € ili 35,50 €.</summary>
    private static string FormatPrice(decimal price) =>
        price.ToString(price % 1 == 0 ? "0" : "0.00", System.Globalization.CultureInfo.InvariantCulture).Replace('.', ',') + " €";

    private static IQueryable<OfferDto> ProjectOffers(IQueryable<Offer> q) => q.Select(o => new OfferDto(
        o.Id, o.JobRequestId, o.ContractorId,
        o.Contractor.FirstName + " " + o.Contractor.LastName,
        o.Contractor.ContractorProfile != null ? o.Contractor.ContractorProfile.Id : null,
        o.Price, o.Note, o.Status,
        o.Contractor.ContractorProfile!.Reviews.Where(r => !r.IsHidden).Select(r => (double?)r.Rating).Average(),
        o.Contractor.ContractorProfile!.Reviews.Count(r => !r.IsHidden),
        o.Contractor.ContractorProfile!.IsVerified,
        o.CreatedAt));

    private IQueryable<JobDto> Project(IQueryable<JobRequest> q) => q.Select(j => new JobDto(
        j.Id, j.Title, j.Description, j.City, j.Urgency, j.Status,
        j.ServiceCategoryId, j.ServiceCategory.Name, j.ClientId,
        j.Client.FirstName + " " + j.Client.LastName, j.CreatedAt,
        j.Offers.Count(o => o.Status != OfferStatus.Withdrawn), j.CancelReason,
        j.Photos.OrderBy(p => p.Id).Select(p => p.Id).ToList(),
        _db.Reviews.Any(r => r.JobRequestId == j.Id),
        j.Offers.Any(o => o.ContractorId == CurrentUserId && o.Status != OfferStatus.Withdrawn)));
}
