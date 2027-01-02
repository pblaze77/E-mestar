using System.ComponentModel.DataAnnotations;
using ERez.Api.Data;
using ERez.Api.Dtos;
using ERez.Api.Models;
using ERez.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Controllers;

[Route("api/contractors")]
public class ContractorsController : ApiControllerBase
{
    private readonly AppDbContext _db;
    private readonly MarketplaceService _market;
    private readonly ProfileService _profiles;
    private readonly TrustService _trust;
    private readonly INotifier _notify;

    public ContractorsController(AppDbContext db, MarketplaceService market, ProfileService profiles, TrustService trust, INotifier notify)
    {
        _notify = notify;
        _db = db;
        _market = market;
        _profiles = profiles;
        _trust = trust;
    }

    /// <summary>
    /// Pretraga majstora prema imenu, vrsti usluge, lokaciji i dostupnosti.
    /// availableOn vraća samo majstore koji rade tog dana, urgent samo one koji primaju hitne intervencije,
    /// verifiedOnly samo provjerene profile. Majstori koji nisu potvrdili e-mail ne prikazuju se. Provjereni i bolje ocijenjeni su prvi; skip je broj preskočenih.
    /// </summary>
    [HttpGet]
    public async Task<PageDto<ContractorProfileDto>> Search(
        [FromQuery] int? categoryId, [FromQuery] string? city, [FromQuery] string? name,
        [FromQuery] DateOnly? availableOn, [FromQuery] bool urgent = false, [FromQuery] bool verifiedOnly = false,
        [FromQuery] int skip = 0, [FromQuery] int take = Paging.DefaultSize)
    {
        IQueryable<ContractorProfile> q = _db.ContractorProfiles.Where(p => p.User.EmailConfirmed);
        if (categoryId is not null) q = q.Where(p => p.Services.Any(s => s.ServiceCategoryId == categoryId));
        if (!string.IsNullOrWhiteSpace(city))
        {
            var place = LikePattern.Contains(city);
            q = q.Where(p => EF.Functions.ILike(p.ServiceArea, place, LikePattern.Escape) || EF.Functions.ILike(p.User.City, place, LikePattern.Escape));
        }
        if (urgent) q = q.Where(p => p.AcceptsUrgent);
        if (verifiedOnly) q = q.Where(p => p.IsVerified);

        // Poredak i dostupnost računaju se iz osnovnih podataka, a cijeli profili dohvaćaju se samo za traženi dio popisa.
        var found = await q.AsNoTracking()
            .Select(p => new { Profile = p, FullName = p.User.FirstName + " " + p.User.LastName, Rating = p.Reviews.Where(r => !r.IsHidden).Average(r => (double?)r.Rating) ?? 0 })
            .ToListAsync();
        if (!string.IsNullOrWhiteSpace(name)) found = found.Where(x => NameSearch.Matches(x.FullName, name)).ToList();
        if (availableOn is { } day) found = found.Where(x => Availability.IsAvailableOn(x.Profile, day)).ToList();

        var size = Paging.Size(take);
        var start = Math.Max(skip, 0);
        var ids = found.OrderByDescending(x => x.Profile.IsVerified).ThenByDescending(x => Math.Round(x.Rating, 1)).ThenBy(x => x.Profile.Id)
            .Skip(start).Take(size).Select(x => x.Profile.Id).ToList();

        var today = Availability.Today();
        var page = (await ToDtosAsync(await Profiles().Where(p => ids.Contains(p.Id)).ToListAsync(), today)).ToDictionary(p => p.Id);
        return new(ids.Where(page.ContainsKey).Select(id => page[id]).ToList(), found.Count - start > size, found.Count);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<ContractorProfileDto>> Get(int id)
    {
        var p = await Profiles().FirstOrDefaultAsync(x => x.Id == id);
        return p is null ? NotFound() : Ok(await ToDtoAsync(p, Availability.Today()));
    }

    [Authorize(Roles = nameof(UserRole.Contractor))]
    [HttpGet("me")]
    public async Task<ActionResult<ContractorProfileDto>> GetMine()
    {
        var p = await Profiles().FirstOrDefaultAsync(x => x.UserId == CurrentUserId);
        return p is null ? NotFound() : Ok(await ToDtoAsync(p, Availability.Today()));
    }

    [Authorize(Roles = nameof(UserRole.Contractor))]
    [HttpPut("me")]
    public Task<IActionResult> UpdateMine(UpdateProfileRequest req) => Run(async () =>
    {
        var today = Availability.Today();
        var p = await _profiles.UpdateAsync(CurrentUserId, req, today);
        var fresh = await Profiles().FirstAsync(x => x.Id == p.Id);
        return Ok(await ToDtoAsync(fresh, today));
    });

    /// <summary>Zadnji zahtjev za provjeru trenutnog majstora (ili 204 ako ga nema).</summary>
    [Authorize(Roles = nameof(UserRole.Contractor))]
    [HttpGet("me/verification")]
    public async Task<IActionResult> MyVerification()
    {
        var v = await VerificationQueries.All(_db)
            .Where(x => x.ContractorProfile.UserId == CurrentUserId)
            .OrderByDescending(x => x.SubmittedAt)
            .FirstOrDefaultAsync();
        return v is null ? NoContent() : Ok(VerificationQueries.ToDto(v));
    }

    [Authorize(Roles = nameof(UserRole.Contractor))]
    [HttpPost("me/verification")]
    public Task<IActionResult> RequestVerification(SubmitVerificationRequest req) => Run(async () =>
    {
        var v = await _trust.SubmitAsync(CurrentUserId, req);
        var fresh = await VerificationQueries.All(_db).FirstAsync(x => x.Id == v.Id);
        return StatusCode(201, VerificationQueries.ToDto(fresh));
    });

    [Authorize(Roles = nameof(UserRole.Client))]
    [HttpPost("reviews")]
    public Task<IActionResult> Review(CreateReviewRequest req) => Run(() => ReviewAsync(req));

    /// <summary>Recenzija s najviše tri slike završenog rada. Ako je ijedna slika neispravna, ne sprema se ništa.</summary>
    [Authorize(Roles = nameof(UserRole.Client))]
    [HttpPost("reviews/photos")]
    [RequestSizeLimit(PhotoService.MaxPhotos * PhotoService.MaxBytes + 64 * 1024)]
    public Task<IActionResult> ReviewWithPhotos([FromForm] int jobRequestId, [FromForm, Range(1, 5)] int rating, [FromForm, MaxLength(1000)] string? comment, List<IFormFile> files) => Run(async () =>
    {
        var photos = new List<byte[]>();
        foreach (var file in files)
        {
            using var buffer = new MemoryStream();
            await file.CopyToAsync(buffer);
            photos.Add(buffer.ToArray());
        }
        return await ReviewAsync(new CreateReviewRequest(jobRequestId, rating, comment ?? ""), photos);
    });

    private async Task<IActionResult> ReviewAsync(CreateReviewRequest req, IReadOnlyList<byte[]>? photos = null)
    {
        var r = await _market.CreateReviewAsync(CurrentUserId, req, photos);
        var contractorId = await _db.ContractorProfiles.Where(p => p.Id == r.ContractorProfileId).Select(p => p.UserId).FirstAsync();
        await _notify.SendAsync(contractorId, new Notification(NotificationTypes.ReviewReceived,
            $"Nova recenzija: ocjena {r.Rating} od 5. Možete odgovoriti na svojem profilu.", r.JobRequestId, CurrentUserId));
        return StatusCode(201, new { r.Id });
    }

    /// <summary>Javni odgovor majstora na recenziju; ponovni upis mijenja postojeći.</summary>
    [Authorize(Roles = nameof(UserRole.Contractor))]
    [RequireConfirmedEmail]
    [HttpPut("reviews/{id:int}/reply")]
    public Task<IActionResult> Reply(int id, ReviewReplyRequest req) => Run(async () =>
    {
        var (review, first) = await _market.ReplyToReviewAsync(CurrentUserId, id, req.Text);
        if (first && review is { ClientId: { } clientId, JobRequest: { } job })
            await _notify.SendAsync(clientId, new Notification(NotificationTypes.ReviewReplied,
                $"Majstor je odgovorio na vašu recenziju za „{job.Title}”.", job.Id, CurrentUserId));
        return NoContent();
    });

    [Authorize(Roles = nameof(UserRole.Contractor))]
    [RequireConfirmedEmail]
    [HttpDelete("reviews/{id:int}/reply")]
    public Task<IActionResult> DeleteReply(int id) => Run(async () =>
    {
        await _market.ReplyToReviewAsync(CurrentUserId, id, null);
        return NoContent();
    });

    private IQueryable<ContractorProfile> Profiles() => _db.ContractorProfiles
        .Include(p => p.User)
        .Include(p => p.Services).ThenInclude(s => s.ServiceCategory)
        .Include(p => p.PriceList).ThenInclude(i => i.ServiceCategory)
        .Include(p => p.Reviews.Where(r => !r.IsHidden)).ThenInclude(r => r.Client)
        .AsSplitQuery();

    private async Task<ContractorProfileDto> ToDtoAsync(ContractorProfile p, DateOnly today) => (await ToDtosAsync([p], today))[0];

    /// <summary>Uz profile dohvaća i oznake njihovih slika, ali ne i same slike.</summary>
    private async Task<List<ContractorProfileDto>> ToDtosAsync(List<ContractorProfile> profiles, DateOnly today)
    {
        var ids = profiles.Select(p => p.Id).ToList();
        var works = (await _db.WorkPhotos.Where(w => ids.Contains(w.ContractorProfileId)).OrderBy(w => w.Id)
            .Select(w => new { w.ContractorProfileId, Dto = new WorkPhotoDto(w.Id, w.Caption) }).ToListAsync())
            .ToLookup(w => w.ContractorProfileId, w => w.Dto);
        var photos = (await _db.ReviewPhotos.Where(p => ids.Contains(p.Review.ContractorProfileId) && !p.Review.IsHidden).OrderBy(p => p.Id)
            .Select(p => new { p.ReviewId, p.Id }).ToListAsync())
            .ToLookup(p => p.ReviewId, p => p.Id);
        return profiles.Select(p => ToDto(p, today, works[p.Id].ToList(), photos)).ToList();
    }

    private static ContractorProfileDto ToDto(ContractorProfile p, DateOnly today, List<WorkPhotoDto> works, ILookup<int, int> reviewPhotos)
    {
        var reviews = p.Reviews.Where(r => !r.IsHidden).ToList();
        return new(
            p.Id, p.UserId, $"{p.User.FirstName} {p.User.LastName}", p.User.City, p.Bio,
            p.YearsOfExperience, p.ServiceArea, p.IsVerified,
            reviews.Count == 0 ? null : Math.Round(reviews.Average(r => r.Rating), 1),
            reviews.Count,
            p.Services.OrderBy(s => s.ServiceCategoryId)
                .Select(s => new ContractorServiceDto(s.ServiceCategoryId,
                    s.OtherService == null ? s.ServiceCategory.Name : s.ServiceCategory.Name + ": " + s.OtherService, s.PriceFrom, s.OtherService)).ToList(),
            reviews.OrderByDescending(r => r.CreatedAt)
                .Select(r => new ReviewDto(r.Id, r.Client is null ? Models.Review.AnonymousAuthor : $"{r.Client.FirstName} {r.Client.LastName[..1]}.", r.Rating, r.Comment, r.CreatedAt, r.Reply, reviewPhotos[r.Id].ToList()))
                .ToList(),
            (int)p.WorkDays, p.AcceptsUrgent, p.UnavailableUntil >= today ? p.UnavailableUntil : null, // istekli datum više ne znači ništa
            Availability.IsAvailableOn(p, today), Availability.NextAvailableDay(p, today),
            p.PriceList.OrderBy(i => i.ServiceCategoryId).ThenBy(i => i.Price)
                .Select(i => new PriceListItemDto(i.Id, i.ServiceCategoryId, i.ServiceCategory.Name, i.Name, i.Unit, i.Price))
                .ToList(),
            p.User.PhotoId, works);
    }
}
