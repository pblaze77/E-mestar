using ERez.Api.Data;
using ERez.Api.Dtos;
using ERez.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Services;

/// <summary>Iznimka za kršenje poslovnih pravila; kontroler je pretvara u odgovarajući HTTP status.</summary>
public class BusinessRuleException : Exception
{
    public int StatusCode { get; }
    public BusinessRuleException(string message, int statusCode = 400) : base(message) => StatusCode = statusCode;
}

public class MarketplaceService
{
    private readonly AppDbContext _db;

    public MarketplaceService(AppDbContext db) => _db = db;

    public async Task<JobRequest> CreateJobAsync(int clientId, CreateJobRequest req)
    {
        var client = await _db.Users.FindAsync(clientId)
            ?? throw new BusinessRuleException("Korisnik ne postoji.", 404);
        if (client.Role != UserRole.Client)
            throw new BusinessRuleException("Samo klijent može objaviti zahtjev.", 403);
        if (!await _db.ServiceCategories.AnyAsync(c => c.Id == req.ServiceCategoryId))
            throw new BusinessRuleException("Nepostojeća vrsta usluge.");

        var job = new JobRequest
        {
            ClientId = clientId,
            ServiceCategoryId = req.ServiceCategoryId,
            Title = req.Title.Trim(),
            Description = req.Description.Trim(),
            City = req.City.Trim(),
            Urgency = req.Urgency,
            PaymentMethod = req.PaymentMethod
        };
        _db.JobRequests.Add(job);
        await _db.SaveChangesAsync();
        return job;
    }

    /// <summary>
    /// Provjerava smije li korisnik vidjeti zahtjev. Vide ga autor, administrator i majstori: svi dok je otvoren,
    /// a nakon toga samo oni koji su poslali ponudu ili poruku. Vraća true ako korisnik smije vidjeti i sve ponude.
    /// </summary>
    public async Task<bool> CheckJobAccessAsync(int userId, int jobId)
    {
        var job = await _db.JobRequests.Where(j => j.Id == jobId)
            .Select(j => new
            {
                j.ClientId, j.Status,
                Involved = j.Offers.Any(o => o.ContractorId == userId) || j.Messages.Any(m => m.SenderId == userId)
            })
            .FirstOrDefaultAsync()
            ?? throw new BusinessRuleException("Zahtjev ne postoji.", 404);
        var role = (await _db.Users.FindAsync(userId))?.Role;
        if (job.ClientId == userId || role == UserRole.Admin) return true;
        if (role == UserRole.Contractor && (job.Status == JobStatus.Open || job.Involved)) return false;
        throw new BusinessRuleException("Nemate pristup ovom zahtjevu.", 403);
    }

    public async Task<Offer> CreateOfferAsync(int contractorId, int jobId, CreateOfferRequest req)
    {
        var contractor = await _db.Users.FindAsync(contractorId)
            ?? throw new BusinessRuleException("Korisnik ne postoji.", 404);
        if (contractor.Role != UserRole.Contractor)
            throw new BusinessRuleException("Samo majstor može poslati ponudu.", 403);

        var job = await _db.JobRequests.FindAsync(jobId)
            ?? throw new BusinessRuleException("Zahtjev ne postoji.", 404);
        if (job.Status != JobStatus.Open)
            throw new BusinessRuleException("Zahtjev više ne prima ponude.", 409);
        var existing = await _db.Offers.FirstOrDefaultAsync(o => o.JobRequestId == jobId && o.ContractorId == contractorId);
        if (existing is not null && existing.Status != OfferStatus.Withdrawn)
            throw new BusinessRuleException("Već ste poslali ponudu za ovaj zahtjev.", 409);

        // Majstor koji je povukao ponudu može poslati novu; zapis se ponovno koristi jer je par (zahtjev, majstor) jedinstven.
        if (existing is not null)
        {
            existing.Price = req.Price;
            existing.Note = req.Note?.Trim() ?? string.Empty;
            existing.Status = OfferStatus.Pending;
            existing.CreatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync();
            return existing;
        }

        var offer = new Offer
        {
            JobRequestId = jobId,
            ContractorId = contractorId,
            Price = req.Price,
            Note = req.Note?.Trim() ?? string.Empty
        };
        _db.Offers.Add(offer);
        await _db.SaveChangesAsync();
        return offer;
    }

    /// <summary>Klijent prihvaća ponudu: ona postaje prihvaćena, ostale se odbijaju, a zahtjev prelazi u izvršenje.</summary>
    public async Task<Offer> AcceptOfferAsync(int clientId, int offerId)
    {
        var offer = await _db.Offers.Include(o => o.JobRequest).ThenInclude(j => j.Offers)
            .FirstOrDefaultAsync(o => o.Id == offerId)
            ?? throw new BusinessRuleException("Ponuda ne postoji.", 404);
        var job = offer.JobRequest;
        if (job.ClientId != clientId)
            throw new BusinessRuleException("Ponudu može prihvatiti samo autor zahtjeva.", 403);
        if (job.Status != JobStatus.Open || offer.Status != OfferStatus.Pending)
            throw new BusinessRuleException("Ponuda se više ne može prihvatiti.", 409);

        offer.Status = OfferStatus.Accepted;
        foreach (var other in job.Offers.Where(o => o.Id != offer.Id && o.Status == OfferStatus.Pending))
            other.Status = OfferStatus.Rejected;
        job.Status = JobStatus.InProgress;
        await _db.SaveChangesAsync();
        return offer;
    }

    public async Task CompleteJobAsync(int clientId, int jobId)
    {
        var job = await _db.JobRequests.FindAsync(jobId)
            ?? throw new BusinessRuleException("Zahtjev ne postoji.", 404);
        if (job.ClientId != clientId)
            throw new BusinessRuleException("Samo autor zahtjeva može ga označiti završenim.", 403);
        if (job.Status != JobStatus.InProgress)
            throw new BusinessRuleException("Završiti se može samo posao u izvršenju.", 409);
        job.Status = JobStatus.Completed;
        await _db.SaveChangesAsync();
    }

    /// <summary>
    /// Klijent otkazuje zahtjev koji je otvoren ili u izvršenju. Ponude na čekanju se odbijaju.
    /// Vraća majstore koje treba obavijestiti (sve koji su poslali ponudu koja nije povučena).
    /// </summary>
    public async Task<(JobRequest Job, List<int> NotifyContractorIds)> CancelJobAsync(int clientId, int jobId, string? reason)
    {
        var job = await _db.JobRequests.Include(j => j.Offers)
            .FirstOrDefaultAsync(j => j.Id == jobId)
            ?? throw new BusinessRuleException("Zahtjev ne postoji.", 404);
        if (job.ClientId != clientId)
            throw new BusinessRuleException("Zahtjev može otkazati samo njegov autor.", 403);
        if (job.Status is not (JobStatus.Open or JobStatus.InProgress))
            throw new BusinessRuleException("Otkazati se može samo otvoren zahtjev ili posao u izvršenju.", 409);

        var notify = job.Offers.Where(o => o.Status is OfferStatus.Pending or OfferStatus.Accepted)
            .Select(o => o.ContractorId).ToList();
        foreach (var o in job.Offers.Where(o => o.Status == OfferStatus.Pending))
            o.Status = OfferStatus.Rejected;
        job.Status = JobStatus.Cancelled;
        job.CancelledAt = DateTime.UtcNow;
        job.CancelReason = string.IsNullOrWhiteSpace(reason) ? null : reason.Trim();
        await _db.SaveChangesAsync();
        return (job, notify);
    }

    /// <summary>Majstor povlači svoju ponudu dok čeka odluku klijenta.</summary>
    public async Task<Offer> WithdrawOfferAsync(int contractorId, int offerId)
    {
        var offer = await _db.Offers.Include(o => o.JobRequest)
            .FirstOrDefaultAsync(o => o.Id == offerId)
            ?? throw new BusinessRuleException("Ponuda ne postoji.", 404);
        if (offer.ContractorId != contractorId)
            throw new BusinessRuleException("Ponudu može povući samo majstor koji ju je poslao.", 403);
        if (offer.Status != OfferStatus.Pending || offer.JobRequest.Status != JobStatus.Open)
            throw new BusinessRuleException("Povući se može samo ponuda koja čeka odluku klijenta.", 409);

        offer.Status = OfferStatus.Withdrawn;
        await _db.SaveChangesAsync();
        return offer;
    }

    /// <summary>Recenzija je dopuštena samo za završen posao i samo majstoru čija je ponuda prihvaćena.</summary>
    public async Task<Review> CreateReviewAsync(int clientId, CreateReviewRequest req)
    {
        var job = await _db.JobRequests.Include(j => j.Offers)
            .FirstOrDefaultAsync(j => j.Id == req.JobRequestId)
            ?? throw new BusinessRuleException("Zahtjev ne postoji.", 404);
        if (job.ClientId != clientId)
            throw new BusinessRuleException("Recenziju može ostaviti samo autor zahtjeva.", 403);
        if (job.Status != JobStatus.Completed)
            throw new BusinessRuleException("Recenzija je moguća tek nakon završetka posla.", 409);
        if (await _db.Reviews.AnyAsync(r => r.JobRequestId == job.Id))
            throw new BusinessRuleException("Za ovaj posao recenzija već postoji.", 409);

        var accepted = job.Offers.SingleOrDefault(o => o.Status == OfferStatus.Accepted)
            ?? throw new BusinessRuleException("Majstor više nema račun, pa ga nije moguće ocijeniti.", 409);
        var profile = await _db.ContractorProfiles.FirstOrDefaultAsync(p => p.UserId == accepted.ContractorId)
            ?? throw new BusinessRuleException("Majstor nema profil.", 404);

        var review = new Review
        {
            ContractorProfileId = profile.Id,
            ClientId = clientId,
            JobRequestId = job.Id,
            Rating = req.Rating,
            Comment = req.Comment?.Trim() ?? string.Empty
        };
        _db.Reviews.Add(review);
        await _db.SaveChangesAsync();
        return review;
    }

    /// <summary>
    /// Poruke razmjenjuju autor zahtjeva i majstor. Majstor koji je poslao ponudu može pisati uvijek, a bez ponude
    /// dok je zahtjev otvoren (npr. da pita za detalje prije nego što odredi cijenu). Klijent može pisati majstoru
    /// koji je poslao ponudu ili mu se prvi javio.
    /// </summary>
    public async Task<Message> SendMessageAsync(int senderId, int jobId, SendMessageRequest req)
    {
        var job = await _db.JobRequests.Include(j => j.Offers)
            .FirstOrDefaultAsync(j => j.Id == jobId)
            ?? throw new BusinessRuleException("Zahtjev ne postoji.", 404);

        bool senderIsClient = senderId == job.ClientId;
        if (!senderIsClient && req.RecipientId != job.ClientId)
            throw new BusinessRuleException("Poruku možete poslati samo autoru zahtjeva.", 403);

        int contractorId = senderIsClient ? req.RecipientId : senderId;
        if (job.Offers.All(o => o.ContractorId != contractorId))
        {
            bool known = senderIsClient
                ? await _db.Messages.AnyAsync(m => m.JobRequestId == jobId && m.SenderId == contractorId)
                : (await _db.Users.FindAsync(senderId))?.Role == UserRole.Contractor;
            if (!known)
                throw new BusinessRuleException(senderIsClient
                    ? "Pisati možete majstoru koji je poslao ponudu ili vam se prvi javio."
                    : "Na zahtjev se mogu javiti samo majstori.", 403);
            if (job.Status != JobStatus.Open)
                throw new BusinessRuleException("Zahtjev više nije otvoren, pa su poruke moguće samo uz poslanu ponudu.", 409);
        }

        var message = new Message
        {
            JobRequestId = jobId,
            SenderId = senderId,
            RecipientId = req.RecipientId,
            Content = req.Content.Trim()
        };
        _db.Messages.Add(message);
        await _db.SaveChangesAsync();
        return message;
    }
}
