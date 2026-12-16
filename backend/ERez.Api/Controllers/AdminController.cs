using ERez.Api.Data;
using ERez.Api.Dtos;
using ERez.Api.Models;
using ERez.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Controllers;

/// <summary>Administratorske radnje: provjera majstora i moderiranje recenzija.</summary>
[Authorize(Roles = nameof(UserRole.Admin))]
[Route("api/admin")]
public class AdminController : ApiControllerBase
{
    private readonly AppDbContext _db;
    private readonly TrustService _trust;
    private readonly INotifier _notify;
    private readonly StatisticsService _statistics;

    public AdminController(AppDbContext db, TrustService trust, INotifier notify, StatisticsService statistics)
    {
        _db = db;
        _trust = trust;
        _notify = notify;
        _statistics = statistics;
    }

    /// <summary>Statistika zahtjeva objavljenih u zadnjih 7, 14 ili 30 dana.</summary>
    [HttpGet("statistics")]
    public Task<IActionResult> Statistics([FromQuery] int days = 30) =>
        Run(async () => Ok(await _statistics.GetAsync(days)));

    private async Task NotifyContractor(int requestId, string type, string text)
    {
        var userId = await _db.VerificationRequests.Where(v => v.Id == requestId)
            .Select(v => v.ContractorProfile.UserId).FirstAsync();
        await _notify.SendAsync(userId, new Notification(type, text));
    }

    /// <summary>Zahtjevi za provjeru; bez parametra status vraća one koji čekaju obradu.</summary>
    [HttpGet("verifications")]
    public async Task<IEnumerable<VerificationDto>> Verifications([FromQuery] VerificationStatus status = VerificationStatus.Pending)
    {
        var list = await VerificationQueries.All(_db)
            .Where(v => v.Status == status)
            .OrderBy(v => v.SubmittedAt)
            .ToListAsync();
        return list.Select(VerificationQueries.ToDto);
    }

    [HttpPost("verifications/{id:int}/approve")]
    public Task<IActionResult> Approve(int id) => Run(async () =>
    {
        await _trust.ApproveAsync(CurrentUserId, id);
        await NotifyContractor(id, NotificationTypes.VerificationApproved, "Vaš profil je provjeren. Klijenti sada vide oznaku provjerenog majstora.");
        return NoContent();
    });

    [HttpPost("verifications/{id:int}/reject")]
    public Task<IActionResult> Reject(int id, RejectVerificationRequest req) => Run(async () =>
    {
        await _trust.RejectAsync(CurrentUserId, id, req.Note);
        await NotifyContractor(id, NotificationTypes.VerificationRejected, $"Zahtjev za provjeru je odbijen: {req.Note.Trim()}");
        return NoContent();
    });

    [HttpPost("contractors/{profileId:int}/revoke-verification")]
    public Task<IActionResult> Revoke(int profileId) => Run(async () =>
    {
        await _trust.RevokeAsync(CurrentUserId, profileId);
        return NoContent();
    });

    /// <summary>Najnovije recenzije, uključujući skrivene, za moderiranje.</summary>
    [HttpGet("reviews")]
    public async Task<IEnumerable<AdminReviewDto>> Reviews([FromQuery] bool hiddenOnly = false) =>
        await _db.Reviews
            .Where(r => !hiddenOnly || r.IsHidden)
            .OrderByDescending(r => r.CreatedAt)
            .Take(200)
            .Select(r => new AdminReviewDto(
                r.Id, r.ContractorProfileId,
                r.ContractorProfile.User.FirstName + " " + r.ContractorProfile.User.LastName,
                r.Client.FirstName + " " + r.Client.LastName,
                r.JobRequest.Title, r.Rating, r.Comment, r.CreatedAt, r.IsHidden, r.HiddenReason))
            .ToListAsync();

    [HttpPost("reviews/{id:int}/hide")]
    public Task<IActionResult> Hide(int id, HideReviewRequest req) => Run(async () =>
    {
        await _trust.HideReviewAsync(CurrentUserId, id, req.Reason);
        return NoContent();
    });

    [HttpPost("reviews/{id:int}/show")]
    public Task<IActionResult> Show(int id) => Run(async () =>
    {
        await _trust.ShowReviewAsync(CurrentUserId, id);
        return NoContent();
    });
}

internal static class VerificationQueries
{
    public static IQueryable<VerificationRequest> All(AppDbContext db) =>
        db.VerificationRequests.Include(v => v.ContractorProfile).ThenInclude(p => p.User);

    public static VerificationDto ToDto(VerificationRequest v) => new(
        v.Id, v.ContractorProfileId,
        $"{v.ContractorProfile.User.FirstName} {v.ContractorProfile.User.LastName}",
        v.ContractorProfile.User.Email,
        v.BusinessType, v.BusinessName, v.Oib, v.Note, v.Status, v.SubmittedAt, v.ReviewedAt, v.AdminNote);
}
