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
    private readonly JobAnnouncer _announcer;

    public JobsController(AppDbContext db, MarketplaceService market, INotifier notify, JobAnnouncer announcer)
    {
        _db = db;
        _market = market;
        _notify = notify;
        _announcer = announcer;
    }

    [AllowAnonymous]
    [HttpGet("categories")]
    public async Task<IEnumerable<CategoryDto>> Categories() =>
        await _db.ServiceCategories.OrderBy(c => c.Id).Select(c => new CategoryDto(c.Id, c.Name)).ToListAsync();

    /// <summary>
    /// Pretraga otvorenih zahtjeva prema vrsti usluge, lokaciji i tekstu (za majstore), najnoviji prvi.
    /// Popis je podijeljen na stranice: skip je broj preskočenih zahtjeva, a odgovor sadrži i ukupan broj.
    /// </summary>
    [Authorize(Roles = $"{nameof(UserRole.Contractor)},{nameof(UserRole.Admin)}")]
    [HttpGet("jobs")]
    public async Task<ActionResult<PageDto<JobDto>>> Search(
        [FromQuery] int? categoryId, [FromQuery] string? city, [FromQuery] string? q,
        [FromQuery] int skip = 0, [FromQuery] int take = Paging.DefaultSize)
    {
        var query = _db.JobRequests.Where(j => j.Status == JobStatus.Open);
        if (!User.IsInRole(nameof(UserRole.Admin))) query = query.Where(j => !j.IsDirect); // upućeni su na zasebnom popisu
        if (categoryId is not null) query = query.Where(j => j.ServiceCategoryId == categoryId);
        if (!string.IsNullOrWhiteSpace(city))
        {
            var place = LikePattern.Contains(city);
            query = query.Where(j => EF.Functions.ILike(j.City, place, LikePattern.Escape));
        }
        if (!string.IsNullOrWhiteSpace(q))
        {
            var text = LikePattern.Contains(q);
            query = query.Where(j => EF.Functions.ILike(j.Title, text, LikePattern.Escape) || EF.Functions.ILike(j.Description, text, LikePattern.Escape));
        }
        var total = await query.CountAsync();
        var page = query.OrderByDescending(j => j.CreatedAt).ThenByDescending(j => j.Id).Skip(Math.Max(skip, 0));
        return (await Project(page).ToPageAsync(take)) with { Total = total };
    }

    /// <summary>Zahtjevi upućeni samo trenutnom majstoru, koji čekaju njegovu ponudu ili odbijanje.</summary>
    [Authorize(Roles = nameof(UserRole.Contractor))]
    [HttpGet("jobs/direct")]
    public async Task<IEnumerable<JobDto>> Direct()
    {
        var me = CurrentUserId;
        return await Project(_db.JobRequests
            .Where(j => j.Status == JobStatus.Open && j.DirectContractorId == me && !j.DirectDeclined
                && !j.Offers.Any(o => o.ContractorId == me && o.Status != OfferStatus.Withdrawn))
            .OrderByDescending(j => j.CreatedAt)).ToListAsync();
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
    [RequireConfirmedEmail]
    [HttpPost("jobs")]
    public Task<IActionResult> Create(CreateJobRequest req) => Run(async () =>
    {
        var job = await _market.CreateJobAsync(CurrentUserId, req);
        await _announcer.AnnounceAsync(job.Id);
        var dto = await Project(_db.JobRequests.Where(j => j.Id == job.Id)).FirstAsync();
        return CreatedAtAction(nameof(Get), new { id = job.Id }, dto);
    });

    /// <summary>Majstor odbija zahtjev upućen samo njemu; klijent ga tada može objaviti svima.</summary>
    [Authorize(Roles = nameof(UserRole.Contractor))]
    [HttpPost("jobs/{id:int}/decline")]
    public Task<IActionResult> Decline(int id) => Run(async () =>
    {
        var job = await _market.DeclineJobAsync(CurrentUserId, id);
        await _notify.SendAsync(job.ClientId, new Notification(NotificationTypes.JobDeclined,
            $"Majstor ne može preuzeti „{job.Title}”. Zahtjev možete objaviti svima.", job.Id, CurrentUserId));
        return NoContent();
    });

    /// <summary>Zahtjev upućen jednom majstoru od sada vide svi.</summary>
    [Authorize(Roles = nameof(UserRole.Client))]
    [HttpPost("jobs/{id:int}/publish")]
    public Task<IActionResult> Publish(int id) => Run(async () =>
    {
        var (job, previous, waiting) = await _market.PublishJobAsync(CurrentUserId, id);
        if (previous is not null && waiting)
            await _notify.SendAsync(previous.Value, new Notification(NotificationTypes.JobPosted, $"Klijent je zahtjev „{job.Title}” objavio svim majstorima.", job.Id, CurrentUserId));
        await _announcer.AnnounceAsync(id, previous);
        return NoContent();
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

    /// <summary>Klijent mijenja otvoreni zahtjev; obavijest dobivaju majstori čija ponuda čeka i onaj kojem je zahtjev upućen.</summary>
    [Authorize(Roles = nameof(UserRole.Client))]
    [HttpPut("jobs/{id:int}")]
    public Task<IActionResult> Update(int id, UpdateJobRequest req) => Run(async () =>
    {
        var (job, changed) = await _market.UpdateJobAsync(CurrentUserId, id, req);
        if (!changed) return NoContent();
        var offered = job.Offers.Where(o => o.Status == OfferStatus.Pending).Select(o => o.ContractorId).ToList();
        await _notify.SendAsync(offered, new Notification(NotificationTypes.JobChanged,
            $"Klijent je promijenio zahtjev „{job.Title}”. Provjerite odgovara li vaša ponuda.", job.Id, CurrentUserId));
        // Tko još nije poslao ponudu, zahtjev ima na popisu poslova, kamo vodi obavijest JobPosted.
        if (job.DirectContractorId is { } direct && !job.DirectDeclined && !offered.Contains(direct))
            await _notify.SendAsync(direct, new Notification(NotificationTypes.JobPosted, $"Klijent je promijenio zahtjev „{job.Title}”.", job.Id, CurrentUserId));
        return NoContent();
    });

    /// <summary>Klijent upisuje ili mijenja adresu; majstor s prihvaćenom ponudom dobiva obavijest.</summary>
    [Authorize(Roles = nameof(UserRole.Client))]
    [HttpPut("jobs/{id:int}/address")]
    public Task<IActionResult> ChangeAddress(int id, ChangeAddressRequest req) => Run(async () =>
    {
        var (job, contractorId) = await _market.ChangeAddressAsync(CurrentUserId, id, req.Address);
        if (contractorId is not null)
            await _notify.SendAsync(contractorId.Value, new Notification(NotificationTypes.AddressChanged,
                $"Klijent je upisao novu adresu za „{job.Title}”.", job.Id, CurrentUserId));
        return NoContent();
    });

    /// <summary>Prijedlog novog termina; vrijedi tek kad ga druga strana potvrdi.</summary>
    [HttpPost("jobs/{id:int}/visit")]
    public Task<IActionResult> ProposeVisit(int id, VisitRequest req) => Run(async () =>
    {
        var (job, other) = await _market.ProposeVisitAsync(CurrentUserId, id, req.At!.Value);
        await _notify.SendAsync(other, new Notification(NotificationTypes.VisitProposed,
            $"Predložen je termin za „{job.Title}”: {Availability.FormatVisit(job.ProposedVisitAt!.Value)}.", job.Id, CurrentUserId));
        return NoContent();
    });

    [HttpPost("jobs/{id:int}/visit/confirm")]
    public Task<IActionResult> ConfirmVisit(int id, VisitRequest req) => Run(async () =>
    {
        var (job, other) = await _market.ConfirmVisitAsync(CurrentUserId, id, req.At!.Value);
        await _notify.SendAsync(other, new Notification(NotificationTypes.VisitConfirmed,
            $"Dogovoren je termin za „{job.Title}”: {Availability.FormatVisit(job.VisitAt!.Value)}.", job.Id, CurrentUserId));
        return NoContent();
    });

    /// <summary>Odbijanje tuđeg ili povlačenje vlastitog prijedloga termina.</summary>
    [HttpPost("jobs/{id:int}/visit/decline")]
    public Task<IActionResult> DeclineVisit(int id) => Run(async () =>
    {
        var (job, other, withdrawn) = await _market.DeclineVisitAsync(CurrentUserId, id);
        await _notify.SendAsync(other, new Notification(NotificationTypes.VisitDeclined,
            $"Prijedlog termina za „{job.Title}” je {(withdrawn ? "povučen" : "odbijen")}.", job.Id, CurrentUserId));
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
        if (job.DirectContractorId is { } direct && !job.DirectDeclined && !notify.Contains(direct))
            await _notify.SendAsync(direct, new Notification(NotificationTypes.JobPosted, $"Klijent je otkazao zahtjev „{job.Title}”.", job.Id, CurrentUserId));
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
                o.Id, o.JobRequestId, o.JobRequest.Title, o.JobRequest.Description,
                o.JobRequest.OtherService == null ? o.JobRequest.ServiceCategory.Name : o.JobRequest.ServiceCategory.Name + ": " + o.JobRequest.OtherService, o.JobRequest.City,
                o.JobRequest.PaymentMethod, o.JobRequest.Status, o.JobRequest.ClientId, o.JobRequest.Client.FirstName + " " + o.JobRequest.Client.LastName,
                o.Price, o.Note, o.Status, o.CreatedAt, o.JobRequest.CancelReason,
                o.JobRequest.Photos.OrderBy(p => p.Id).Select(p => p.Id).ToList(), o.VisitAt,
                o.Status == OfferStatus.Accepted && o.JobRequest.Status != JobStatus.Cancelled ? o.JobRequest.Address : null,
                o.Status == OfferStatus.Accepted ? o.JobRequest.VisitAt : null,
                o.Status == OfferStatus.Accepted ? o.JobRequest.ProposedVisitAt : null,
                o.JobRequest.VisitProposedByClient))
            .ToListAsync();

    [Authorize(Roles = nameof(UserRole.Contractor))]
    [HttpPost("jobs/{id:int}/offers")]
    public Task<IActionResult> CreateOffer(int id, CreateOfferRequest req) => Run(async () =>
    {
        var offer = await _market.CreateOfferAsync(CurrentUserId, id, req);
        var job = await _db.JobRequests.FindAsync(id);
        await _notify.SendAsync(job!.ClientId, new Notification(NotificationTypes.OfferReceived,
            $"Nova ponuda od {JobAnnouncer.FormatPrice(req.Price)} za „{job.Title}”.", job.Id, CurrentUserId));
        await _announcer.MailOfferAsync(offer.Id);
        var dto = await ProjectOffers(_db.Offers.Where(o => o.Id == offer.Id)).FirstAsync();
        return StatusCode(201, dto);
    });

    /// <summary>Majstor uređuje ponudu koja čeka odluku; klijent dobiva obavijest u aplikaciji, bez e-maila.</summary>
    [Authorize(Roles = nameof(UserRole.Contractor))]
    [HttpPut("offers/{offerId:int}")]
    public Task<IActionResult> UpdateOffer(int offerId, CreateOfferRequest req) => Run(async () =>
    {
        var (offer, changed) = await _market.UpdateOfferAsync(CurrentUserId, offerId, req);
        if (changed)
            await _notify.SendAsync(offer.JobRequest.ClientId, new Notification(NotificationTypes.OfferChanged,
                $"Majstor je promijenio ponudu za „{offer.JobRequest.Title}”: {JobAnnouncer.FormatPrice(offer.Price)}.", offer.JobRequestId, CurrentUserId));
        return NoContent();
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
    public Task<IActionResult> Accept(int offerId, AcceptOfferRequest? req) => Run(async () =>
    {
        var offer = await _market.AcceptOfferAsync(CurrentUserId, offerId, req?.SeenAt);
        var job = offer.JobRequest;
        await _notify.SendAsync(offer.ContractorId, new Notification(NotificationTypes.OfferAccepted,
            $"Vaša ponuda za „{job.Title}” je prihvaćena.", job.Id, CurrentUserId));
        var rejected = job.Offers.Where(o => o.Status == OfferStatus.Rejected).Select(o => o.ContractorId);
        await _notify.SendAsync(rejected, new Notification(NotificationTypes.OfferRejected,
            $"Klijent je za „{job.Title}” odabrao drugu ponudu.", job.Id, CurrentUserId));
        return NoContent();
    });

    /// <summary>Cijena po hrvatskom pravopisu: 35 € ili 35,50 €.</summary>
    private static IQueryable<OfferDto> ProjectOffers(IQueryable<Offer> q) => q.Select(o => new OfferDto(
        o.Id, o.JobRequestId, o.ContractorId,
        o.Contractor.FirstName + " " + o.Contractor.LastName,
        o.Contractor.ContractorProfile != null ? o.Contractor.ContractorProfile.Id : null,
        o.Price, o.Note, o.Status,
        o.Contractor.ContractorProfile!.Reviews.Where(r => !r.IsHidden).Select(r => (double?)r.Rating).Average(),
        o.Contractor.ContractorProfile!.Reviews.Count(r => !r.IsHidden),
        o.Contractor.ContractorProfile!.IsVerified,
        o.CreatedAt, o.Contractor.PhotoId, o.VisitAt, o.ChangedAt));

    private IQueryable<JobDto> Project(IQueryable<JobRequest> q) => q.Select(j => new JobDto(
        j.Id, j.Title, j.Description, j.City, j.Urgency, j.PaymentMethod, j.Status,
        j.ServiceCategoryId, j.OtherService == null ? j.ServiceCategory.Name : j.ServiceCategory.Name + ": " + j.OtherService, j.ClientId,
        j.Client.FirstName + " " + j.Client.LastName, j.CreatedAt,
        j.Offers.Count(o => o.Status != OfferStatus.Withdrawn), j.CancelReason,
        j.Photos.OrderBy(p => p.Id).Select(p => p.Id).ToList(),
        _db.Reviews.Any(r => r.JobRequestId == j.Id),
        j.Offers.Any(o => o.ContractorId == CurrentUserId && o.Status != OfferStatus.Withdrawn), j.Client.PhotoId,
        j.ClientId == CurrentUserId || (j.Status != JobStatus.Cancelled && j.Offers.Any(o => o.ContractorId == CurrentUserId && o.Status == OfferStatus.Accepted)) ? j.Address : null,
        j.ClientId == CurrentUserId || j.Offers.Any(o => o.ContractorId == CurrentUserId && o.Status == OfferStatus.Accepted) ? j.VisitAt : null,
        j.ClientId == CurrentUserId || j.Offers.Any(o => o.ContractorId == CurrentUserId && o.Status == OfferStatus.Accepted) ? j.ProposedVisitAt : null,
        j.VisitProposedByClient, j.IsDirect, j.DirectDeclined,
        j.DirectContractor != null ? j.DirectContractor.FirstName + " " + j.DirectContractor.LastName : null,
        _db.Reviews.Where(r => r.JobRequestId == j.Id && !r.IsHidden).Select(r => r.Reply).FirstOrDefault(),
        j.Status == JobStatus.Completed && j.ClientId == CurrentUserId && j.Offers.Any(o => o.Status == OfferStatus.Accepted) && !_db.Reviews.Any(r => r.JobRequestId == j.Id)));
}
