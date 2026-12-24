using ERez.Api.Data;
using ERez.Api.Dtos;
using ERez.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Services;

/// <summary>
/// Pravila povjerenja: majstor traži provjeru profila, administrator je odobrava ili odbija
/// i može sakriti neprimjerenu recenziju.
/// </summary>
public class TrustService
{
    private readonly AppDbContext _db;

    public TrustService(AppDbContext db) => _db = db;

    public async Task<VerificationRequest> SubmitAsync(int contractorUserId, SubmitVerificationRequest req)
    {
        var profile = await _db.ContractorProfiles
            .Include(p => p.VerificationRequests)
            .FirstOrDefaultAsync(p => p.UserId == contractorUserId)
            ?? throw new BusinessRuleException("Provjeru može zatražiti samo majstor.", 403);

        if (profile.IsVerified)
            throw new BusinessRuleException("Profil je već provjeren.", 409);
        if (profile.VerificationRequests.Any(v => v.Status == VerificationStatus.Pending))
            throw new BusinessRuleException("Zahtjev za provjeru već čeka obradu.", 409);

        var oib = req.Oib.Trim();
        if (!OibValidator.IsValid(oib))
            throw new BusinessRuleException("OIB mora imati točno 11 znamenki.");

        var request = new VerificationRequest
        {
            ContractorProfileId = profile.Id,
            BusinessType = req.BusinessType,
            BusinessName = req.BusinessName.Trim(),
            Oib = oib,
            Note = string.IsNullOrWhiteSpace(req.Note) ? null : req.Note.Trim()
        };
        _db.VerificationRequests.Add(request);
        await _db.SaveChangesAsync();
        return request;
    }

    public async Task ApproveAsync(int adminId, int requestId)
    {
        var request = await PendingRequest(adminId, requestId);
        request.Status = VerificationStatus.Approved;
        request.ReviewedById = adminId;
        request.ReviewedAt = DateTime.UtcNow;
        request.ContractorProfile.IsVerified = true;
        await _db.SaveChangesAsync();
    }

    public async Task RejectAsync(int adminId, int requestId, string note)
    {
        if (string.IsNullOrWhiteSpace(note))
            throw new BusinessRuleException("Uz odbijanje treba navesti razlog.");
        var request = await PendingRequest(adminId, requestId);
        request.Status = VerificationStatus.Rejected;
        request.ReviewedById = adminId;
        request.ReviewedAt = DateTime.UtcNow;
        request.AdminNote = note.Trim();
        await _db.SaveChangesAsync();
    }

    /// <summary>Administrator ukida oznaku provjere, npr. ako se pokaže da podaci više ne vrijede. Vraća false ako oznake već nema.</summary>
    public async Task<bool> RevokeAsync(int adminId, int contractorProfileId)
    {
        await RequireAdmin(adminId);
        var profile = await _db.ContractorProfiles.Include(p => p.VerificationRequests)
            .FirstOrDefaultAsync(p => p.Id == contractorProfileId)
            ?? throw new BusinessRuleException("Profil ne postoji.", 404);
        var wasVerified = profile.IsVerified;
        profile.IsVerified = false;
        foreach (var v in profile.VerificationRequests.Where(v => v.Status == VerificationStatus.Approved))
            v.Status = VerificationStatus.Revoked;
        await _db.SaveChangesAsync();
        return wasVerified;
    }

    public async Task HideReviewAsync(int adminId, int reviewId, string reason)
    {
        await RequireAdmin(adminId);
        if (string.IsNullOrWhiteSpace(reason))
            throw new BusinessRuleException("Uz skrivanje recenzije treba navesti razlog.");
        var review = await _db.Reviews.FindAsync(reviewId)
            ?? throw new BusinessRuleException("Recenzija ne postoji.", 404);
        review.IsHidden = true;
        review.HiddenReason = reason.Trim();
        await _db.SaveChangesAsync();
    }

    public async Task ShowReviewAsync(int adminId, int reviewId)
    {
        await RequireAdmin(adminId);
        var review = await _db.Reviews.FindAsync(reviewId)
            ?? throw new BusinessRuleException("Recenzija ne postoji.", 404);
        review.IsHidden = false;
        review.HiddenReason = null;
        await _db.SaveChangesAsync();
    }

    private async Task<VerificationRequest> PendingRequest(int adminId, int requestId)
    {
        await RequireAdmin(adminId);
        var request = await _db.VerificationRequests.Include(v => v.ContractorProfile)
            .FirstOrDefaultAsync(v => v.Id == requestId)
            ?? throw new BusinessRuleException("Zahtjev za provjeru ne postoji.", 404);
        if (request.Status != VerificationStatus.Pending)
            throw new BusinessRuleException("Zahtjev je već obrađen.", 409);
        return request;
    }

    private async Task RequireAdmin(int userId)
    {
        var user = await _db.Users.FindAsync(userId);
        if (user?.Role != UserRole.Admin)
            throw new BusinessRuleException("Radnju može obaviti samo administrator.", 403);
    }
}
