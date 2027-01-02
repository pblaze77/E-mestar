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

/// <summary>Token je upravo zamijenjen i zamjena se već koristi: kasni samo ovaj zahtjev, a sesija i dalje vrijedi.</summary>
public class RecentlyRefreshedException : BusinessRuleException
{
    public RecentlyRefreshedException() : base("Sesija je istekla, prijavite se ponovno.", 401) { }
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

        int? directId = null;
        if (req.ContractorProfileId is { } profileId)
        {
            var target = await _db.ContractorProfiles.Where(p => p.Id == profileId && p.User.EmailConfirmed)
                .Select(p => new { p.UserId, Offers = p.Services.Any(s => s.ServiceCategoryId == req.ServiceCategoryId) }).FirstOrDefaultAsync()
                ?? throw new BusinessRuleException("Majstor više nije dostupan.", 404);
            if (!target.Offers) throw new BusinessRuleException("Majstor ne nudi tu uslugu.");
            directId = target.UserId;
        }

        var job = new JobRequest
        {
            IsDirect = directId is not null,
            DirectContractorId = directId,
            ClientId = clientId,
            ServiceCategoryId = req.ServiceCategoryId,
            OtherService = ServiceCategory.CleanOther(req.ServiceCategoryId, req.OtherService),
            Title = req.Title.Trim(),
            Description = req.Description.Trim(),
            City = req.City.Trim(),
            Urgency = req.Urgency,
            PaymentMethod = req.PaymentMethod,
            Address = string.IsNullOrWhiteSpace(req.Address) ? null : req.Address.Trim()
        };
        _db.JobRequests.Add(job);
        await _db.SaveChangesAsync();
        return job;
    }

    /// <summary>
    /// Provjerava smije li korisnik vidjeti zahtjev; onaj upućen jednom majstoru ostali majstori ne vide.
    /// Vide ga autor, administrator i majstori: svi dok je otvoren,
    /// a nakon toga samo oni koji su poslali ponudu ili poruku. Vraća true ako korisnik smije vidjeti i sve ponude.
    /// </summary>
    public async Task<bool> CheckJobAccessAsync(int userId, int jobId)
    {
        var job = await _db.JobRequests.Where(j => j.Id == jobId)
            .Select(j => new
            {
                j.ClientId, j.Status, Hidden = j.IsDirect && j.DirectContractorId != userId,
                Involved = j.Offers.Any(o => o.ContractorId == userId) || j.Messages.Any(m => m.SenderId == userId)
            })
            .FirstOrDefaultAsync()
            ?? throw new BusinessRuleException("Zahtjev ne postoji.", 404);
        var role = (await _db.Users.FindAsync(userId))?.Role;
        if (job.ClientId == userId || role == UserRole.Admin) return true;
        if (role == UserRole.Contractor && ((job.Status == JobStatus.Open && !job.Hidden) || job.Involved)) return false;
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
        if (job.IsDirect && job.DirectContractorId != contractorId)
            throw new BusinessRuleException("Nemate pristup ovom zahtjevu.", 403);
        if (job.DirectDeclined)
            throw new BusinessRuleException("Ovaj ste zahtjev odbili.", 409);
        var existing = await _db.Offers.FirstOrDefaultAsync(o => o.JobRequestId == jobId && o.ContractorId == contractorId);
        if (existing is not null && existing.Status != OfferStatus.Withdrawn)
            throw new BusinessRuleException("Već ste poslali ponudu za ovaj zahtjev.", 409);

        DateTime? visitAt = req.VisitAt is { } at ? CheckVisitTime(at) : null;
        // Ponuda se sprema samo ako je zahtjev i u trenutku spremanja otvoren (v. IsConcurrencyToken).
        _db.Entry(job).Property(j => j.Status).IsModified = true;

        // Majstor koji je povukao ponudu može poslati novu; zapis se ponovno koristi jer je par (zahtjev, majstor) jedinstven.
        if (existing is not null)
        {
            existing.Price = req.Price;
            existing.Note = req.Note?.Trim() ?? string.Empty;
            existing.VisitAt = visitAt;
            existing.Status = OfferStatus.Pending;
            existing.CreatedAt = DateTime.UtcNow;
            existing.ChangedAt = null;
            await _db.SaveChangesAsync();
            return existing;
        }

        var offer = new Offer
        {
            JobRequestId = jobId,
            ContractorId = contractorId,
            Price = req.Price,
            Note = req.Note?.Trim() ?? string.Empty,
            VisitAt = visitAt
        };
        _db.Offers.Add(offer);
        await _db.SaveChangesAsync();
        return offer;
    }

    /// <summary>Majstor uređuje ponudu dok čeka odluku klijenta. Vraća false ako ništa nije promijenjeno, pa klijenta ne treba obavještavati.</summary>
    public async Task<(Offer Offer, bool Changed)> UpdateOfferAsync(int contractorId, int offerId, CreateOfferRequest req)
    {
        var offer = await _db.Offers.Include(o => o.JobRequest)
            .FirstOrDefaultAsync(o => o.Id == offerId)
            ?? throw new BusinessRuleException("Ponuda ne postoji.", 404);
        if (offer.ContractorId != contractorId)
            throw new BusinessRuleException("Ponudu može urediti samo majstor koji ju je poslao.", 403);
        if (offer.Status != OfferStatus.Pending || offer.JobRequest.Status != JobStatus.Open)
            throw new BusinessRuleException("Urediti se može samo ponuda koja čeka odluku klijenta.", 409);

        offer.Price = req.Price;
        offer.Note = req.Note?.Trim() ?? string.Empty;
        offer.VisitAt = req.VisitAt is { } at ? CheckVisitTime(at) : null;
        if (!_db.ChangeTracker.HasChanges()) return (offer, false);

        var now = DateTime.UtcNow;
        offer.ChangedAt = now.AddTicks(-(now.Ticks % TimeSpan.TicksPerMicrosecond)); // baza čuva mikrosekunde
        // Klijent može otkazati ili dodijeliti zahtjev u istom trenutku; tada se izmjena ne sprema.
        _db.Entry(offer.JobRequest).Property(j => j.Status).IsModified = true;
        await _db.SaveChangesAsync();
        return (offer, true);
    }

    /// <summary>Majstor odbija zahtjev koji je upućen samo njemu.</summary>
    public async Task<JobRequest> DeclineJobAsync(int contractorId, int jobId)
    {
        var job = await _db.JobRequests.Include(j => j.Offers).FirstOrDefaultAsync(j => j.Id == jobId)
            ?? throw new BusinessRuleException("Zahtjev ne postoji.", 404);
        if (!job.IsDirect || job.DirectContractorId != contractorId)
            throw new BusinessRuleException("Zahtjev nije upućen vama.", 403);
        if (job.Status != JobStatus.Open || job.DirectDeclined)
            throw new BusinessRuleException("Zahtjev više ne čeka vaš odgovor.", 409);
        if (job.Offers.Any(o => o.ContractorId == contractorId && o.Status == OfferStatus.Pending))
            throw new BusinessRuleException("Već ste poslali ponudu. Prvo je povucite.", 409);
        job.DirectDeclined = true;
        await _db.SaveChangesAsync();
        return job;
    }

    /// <summary>Klijent zahtjev upućen jednom majstoru objavljuje svima. Vraća majstora kojem je bio upućen i je li ga još imao na popisu.</summary>
    public async Task<(JobRequest Job, int? Previous, bool Waiting)> PublishJobAsync(int clientId, int jobId)
    {
        var job = await _db.JobRequests.FindAsync(jobId)
            ?? throw new BusinessRuleException("Zahtjev ne postoji.", 404);
        if (job.ClientId != clientId)
            throw new BusinessRuleException("Zahtjev može objaviti samo njegov autor.", 403);
        if (job.Status != JobStatus.Open || !job.IsDirect)
            throw new BusinessRuleException("Zahtjev je već objavljen svima ili više nije otvoren.", 409);
        var (previous, waiting) = (job.DirectContractorId, !job.DirectDeclined);
        job.IsDirect = job.DirectDeclined = false;
        job.DirectContractorId = null;
        await _db.SaveChangesAsync();
        return (job, previous, waiting);
    }

    /// <summary>
    /// Klijent prihvaća ponudu: ona postaje prihvaćena, ostale se odbijaju, a zahtjev prelazi u izvršenje.
    /// Dolazak iz ponude postaje dogovoreni termin, osim ako je u međuvremenu prošao.
    /// Ako je majstor uredio ponudu nakon verzije koju klijent vidi (seenAt), klijent prvo treba vidjeti novu.
    /// </summary>
    public async Task<Offer> AcceptOfferAsync(int clientId, int offerId, DateTimeOffset? seenAt = null)
    {
        var offer = await _db.Offers.Include(o => o.JobRequest).ThenInclude(j => j.Offers)
            .FirstOrDefaultAsync(o => o.Id == offerId)
            ?? throw new BusinessRuleException("Ponuda ne postoji.", 404);
        var job = offer.JobRequest;
        if (job.ClientId != clientId)
            throw new BusinessRuleException("Ponudu može prihvatiti samo autor zahtjeva.", 403);
        if (job.Status != JobStatus.Open || offer.Status != OfferStatus.Pending)
            throw new BusinessRuleException("Ponuda se više ne može prihvatiti.", 409);
        // Bez seenAt (stariji klijent) prihvatiti se može samo ponuda koja nije uređivana.
        if (seenAt is null ? offer.ChangedAt is not null : seenAt.Value.UtcDateTime != (offer.ChangedAt ?? offer.CreatedAt))
            throw new BusinessRuleException("Majstor je u međuvremenu promijenio ponudu. Pogledajte novu cijenu i termin pa je prihvatite ako odgovara.", 409);

        offer.Status = OfferStatus.Accepted;
        offer.AcceptedAt = DateTime.UtcNow;
        foreach (var other in job.Offers.Where(o => o.Id != offer.Id && o.Status == OfferStatus.Pending))
            other.Status = OfferStatus.Rejected;
        job.Status = JobStatus.InProgress;
        job.VisitAt = offer.VisitAt > DateTime.UtcNow ? offer.VisitAt : null;
        job.ProposedVisitAt = null;
        await _db.SaveChangesAsync();
        return offer;
    }

    /// <summary>Klijent mijenja otvoreni zahtjev. Vraća false ako ništa nije promijenjeno, pa majstore ne treba obavještavati.</summary>
    public async Task<(JobRequest Job, bool Changed)> UpdateJobAsync(int clientId, int jobId, UpdateJobRequest req)
    {
        var job = await _db.JobRequests.Include(j => j.Offers).FirstOrDefaultAsync(j => j.Id == jobId)
            ?? throw new BusinessRuleException("Zahtjev ne postoji.", 404);
        if (job.ClientId != clientId)
            throw new BusinessRuleException("Zahtjev može promijeniti samo njegov autor.", 403);
        if (job.Status != JobStatus.Open)
            throw new BusinessRuleException("Zahtjev više nije otvoren, pa se ne može mijenjati.", 409);
        job.Title = req.Title.Trim();
        job.Description = req.Description.Trim();
        job.Urgency = req.Urgency;
        return (job, await _db.SaveChangesAsync() > 0);
    }

    /// <summary>Klijent upisuje ili mijenja adresu. Vraća majstora kojeg treba obavijestiti, ako je posao u izvršenju.</summary>
    public async Task<(JobRequest Job, int? ContractorId)> ChangeAddressAsync(int clientId, int jobId, string address)
    {
        var job = await _db.JobRequests.Include(j => j.Offers).FirstOrDefaultAsync(j => j.Id == jobId)
            ?? throw new BusinessRuleException("Zahtjev ne postoji.", 404);
        if (job.ClientId != clientId)
            throw new BusinessRuleException("Adresu može promijeniti samo autor zahtjeva.", 403);
        if (job.Status is not (JobStatus.Open or JobStatus.InProgress))
            throw new BusinessRuleException("Zahtjev je zatvoren, pa se adresa više ne može mijenjati.", 409);
        job.Address = address.Trim();
        await _db.SaveChangesAsync();
        return (job, job.Offers.FirstOrDefault(o => o.Status == OfferStatus.Accepted)?.ContractorId);
    }

    /// <summary>Klijent ili majstor predlaže termin; stari vrijedi dok druga strana ne potvrdi novi. Vraća i koga obavijestiti.</summary>
    public async Task<(JobRequest Job, int OtherId)> ProposeVisitAsync(int userId, int jobId, DateTimeOffset at)
    {
        var (job, byClient, otherId) = await VisitPartiesAsync(userId, jobId);
        var time = CheckVisitTime(at);
        if (time == job.VisitAt)
            throw new BusinessRuleException("Taj je termin već dogovoren.", 409);
        job.ProposedVisitAt = time;
        job.VisitProposedByClient = byClient;
        await _db.SaveChangesAsync();
        return (job, otherId);
    }

    /// <summary>Druga strana potvrđuje prijedlog. Šalje termin koji je vidjela, da ne potvrdi prijedlog koji se u međuvremenu promijenio.</summary>
    public async Task<(JobRequest Job, int OtherId)> ConfirmVisitAsync(int userId, int jobId, DateTimeOffset at)
    {
        var (job, byClient, otherId) = await VisitPartiesAsync(userId, jobId);
        if (job.ProposedVisitAt is null || job.VisitProposedByClient == byClient || job.ProposedVisitAt != at.UtcDateTime)
            throw new BusinessRuleException("Prijedlog termina se promijenio. Pogledajte novi.", 409);
        job.VisitAt = CheckVisitTime(at);
        job.ProposedVisitAt = null;
        await _db.SaveChangesAsync();
        return (job, otherId);
    }

    /// <summary>Druga strana odbija prijedlog ili ga predlagatelj povlači; dogovoreni termin ostaje kakav je bio.</summary>
    public async Task<(JobRequest Job, int OtherId, bool Withdrawn)> DeclineVisitAsync(int userId, int jobId)
    {
        var (job, byClient, otherId) = await VisitPartiesAsync(userId, jobId);
        if (job.ProposedVisitAt is null)
            throw new BusinessRuleException("Nema prijedloga termina koji čeka odgovor.", 409);
        job.ProposedVisitAt = null;
        await _db.SaveChangesAsync();
        return (job, otherId, job.VisitProposedByClient == byClient);
    }

    /// <summary>O terminu se dogovaraju samo klijent i majstor čija je ponuda prihvaćena, dok je posao u izvršenju.</summary>
    private async Task<(JobRequest Job, bool ByClient, int OtherId)> VisitPartiesAsync(int userId, int jobId)
    {
        var job = await _db.JobRequests.Include(j => j.Offers).FirstOrDefaultAsync(j => j.Id == jobId)
            ?? throw new BusinessRuleException("Zahtjev ne postoji.", 404);
        var contractorId = job.Offers.FirstOrDefault(o => o.Status == OfferStatus.Accepted)?.ContractorId;
        if (userId != job.ClientId && userId != contractorId)
            throw new BusinessRuleException("Nemate pristup ovom zahtjevu.", 403);
        if (job.Status != JobStatus.InProgress || contractorId is null)
            throw new BusinessRuleException("Termin se dogovara samo za posao u izvršenju.", 409);
        return userId == job.ClientId ? (job, true, contractorId.Value) : (job, false, job.ClientId);
    }

    /// <summary>Termin mora biti u budućnosti i unutar godine dana; sprema se u UTC-u, bez sekundi.</summary>
    private static DateTime CheckVisitTime(DateTimeOffset at)
    {
        var time = at.UtcDateTime;
        time = time.AddTicks(-(time.Ticks % TimeSpan.TicksPerMinute));
        if (time <= DateTime.UtcNow) throw new BusinessRuleException("Termin mora biti u budućnosti.");
        if (time > DateTime.UtcNow.AddYears(1)) throw new BusinessRuleException("Termin može biti najviše godinu dana unaprijed.");
        return time;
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
    public async Task<Review> CreateReviewAsync(int clientId, CreateReviewRequest req, IReadOnlyList<byte[]>? photos = null)
    {
        photos ??= Array.Empty<byte[]>();
        if (photos.Count > PhotoService.MaxPhotos)
            throw new BusinessRuleException($"Uz recenziju je moguće dodati najviše {PhotoService.MaxPhotos} slike.");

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
            Comment = req.Comment?.Trim() ?? string.Empty,
            Photos = photos.Select(p => new ReviewPhoto { Data = PhotoService.Clean(p) }).ToList()
        };
        _db.Reviews.Add(review);
        await _db.SaveChangesAsync();
        return review;
    }

    /// <summary>Majstor upisuje, mijenja ili (uz null) briše odgovor na recenziju svojeg rada. First je true kad odgovora prije nije bilo.</summary>
    public async Task<(Review Review, bool First)> ReplyToReviewAsync(int contractorId, int reviewId, string? text)
    {
        var review = await _db.Reviews.Include(r => r.ContractorProfile).Include(r => r.JobRequest).FirstOrDefaultAsync(r => r.Id == reviewId && !r.IsHidden)
            ?? throw new BusinessRuleException("Recenzija ne postoji ili je skrivena.", 404);
        if (review.ContractorProfile.UserId != contractorId)
            throw new BusinessRuleException("Odgovoriti može samo majstor na kojeg se recenzija odnosi.", 403);
        var first = review.Reply is null && text is not null;
        review.Reply = text?.Trim();
        await _db.SaveChangesAsync();
        return (review, first);
    }

    /// <summary>
    /// Poruke razmjenjuju autor zahtjeva i majstor čiju je ponudu prihvatio, i nakon završetka posla.
    /// Prije prihvaćanja ne može pisati nitko. Poruka sa slikama može biti bez teksta.
    /// </summary>
    public async Task<Message> SendMessageAsync(int senderId, int jobId, SendMessageRequest req, IReadOnlyList<byte[]>? photos = null)
    {
        photos ??= Array.Empty<byte[]>();
        if (photos.Count > PhotoService.MaxPhotos)
            throw new BusinessRuleException($"Uz poruku je moguće poslati najviše {PhotoService.MaxPhotos} slike.");
        if (photos.Count == 0 && string.IsNullOrWhiteSpace(req.Content))
            throw new BusinessRuleException("Poruka je prazna.");

        var job = await _db.JobRequests.Include(j => j.Offers)
            .FirstOrDefaultAsync(j => j.Id == jobId)
            ?? throw new BusinessRuleException("Zahtjev ne postoji.", 404);

        bool senderIsClient = senderId == job.ClientId;
        if (!senderIsClient && req.RecipientId != job.ClientId)
            throw new BusinessRuleException("Poruku možete poslati samo autoru zahtjeva.", 403);

        int contractorId = senderIsClient ? req.RecipientId : senderId;
        var offer = job.Offers.FirstOrDefault(o => o.ContractorId == contractorId);
        if (offer?.Status != OfferStatus.Accepted)
            throw new BusinessRuleException("Poruke su moguće tek kad klijent prihvati ponudu.", offer is null ? 403 : 409);

        var message = new Message
        {
            JobRequestId = jobId,
            SenderId = senderId,
            RecipientId = req.RecipientId,
            Content = req.Content.Trim(),
            Photos = photos.Select(p => new MessagePhoto { Data = PhotoService.Clean(p) }).ToList()
        };
        _db.Messages.Add(message);
        await _db.SaveChangesAsync();
        return message;
    }
}
