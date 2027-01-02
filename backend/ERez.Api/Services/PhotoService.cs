using ERez.Api.Data;
using ERez.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Services;

/// <summary>Fotografije kvara uz zahtjev, slike radova i profilne slike: dodavanje, pregled i brisanje.</summary>
public class PhotoService
{
    public const int MaxPhotos = 3;
    public const int MaxWorks = 12;
    public const int MaxBytes = 5 * 1024 * 1024;
    /// <summary>Aplikacije šalju sliku 512 × 512, pa je i ovo dovoljno.</summary>
    public const int MaxAvatarBytes = 1024 * 1024;

    private readonly AppDbContext _db;

    public PhotoService(AppDbContext db) => _db = db;

    public async Task<JobPhoto> AddAsync(int clientId, int jobId, byte[] data)
    {
        await RequireOwnOpenJobAsync(clientId, jobId);
        if (await _db.JobPhotos.CountAsync(p => p.JobRequestId == jobId) >= MaxPhotos)
            throw new BusinessRuleException($"Uz zahtjev je moguće dodati najviše {MaxPhotos} fotografije.", 409);

        var photo = new JobPhoto { JobRequestId = jobId, Data = Clean(data) };
        _db.JobPhotos.Add(photo);
        await _db.SaveChangesAsync();
        return photo;
    }

    /// <summary>Provjerava fotografiju kvara ili sliku iz razgovora i vraća je bez metapodataka.</summary>
    public static byte[] Clean(byte[] data)
    {
        if (data.Length > MaxBytes)
            throw new BusinessRuleException("Fotografija je veća od 5 MB.", 413);
        return JpegSanitizer.Clean(data)
            ?? throw new BusinessRuleException("Datoteka nije ispravna JPEG fotografija.", 400);
    }

    /// <summary>Sliku iz razgovora vide samo pošiljatelj i primatelj, a ne i administrator.</summary>
    public async Task<byte[]> GetFromMessageAsync(int userId, int photoId, bool small = false)
    {
        var allowed = await _db.MessagePhotos.Where(p => p.Id == photoId)
            .Select(p => (bool?)(p.Message.SenderId == userId || p.Message.RecipientId == userId))
            .FirstOrDefaultAsync()
            ?? throw new BusinessRuleException("Slika nije pronađena.", 404);
        if (!allowed) throw new BusinessRuleException("Nemate pristup ovoj slici.", 403);

        return await ReadAsync(_db.MessagePhotos, photoId, small);
    }

    /// <summary>
    /// Fotografiju vide vlasnik zahtjeva i administrator, a majstor dok je zahtjev otvoren
    /// ili ako je na njega poslao ponudu ili poruku (isto kao i sam zahtjev). Drugi klijenti je ne vide.
    /// </summary>
    public async Task<byte[]> GetAsync(int userId, UserRole role, int photoId, bool small = false)
    {
        var allowed = await _db.JobPhotos.Where(p => p.Id == photoId)
            .Select(p => (bool?)(role == UserRole.Admin
                || p.JobRequest.ClientId == userId
                || (role == UserRole.Contractor
                    && ((p.JobRequest.Status == JobStatus.Open && (!p.JobRequest.IsDirect || p.JobRequest.DirectContractorId == userId))
                        || p.JobRequest.Offers.Any(o => o.ContractorId == userId)
                        || p.JobRequest.Messages.Any(m => m.SenderId == userId)))))
            .FirstOrDefaultAsync()
            ?? throw new BusinessRuleException("Fotografija nije pronađena.", 404);
        if (!allowed) throw new BusinessRuleException("Nemate pristup ovoj fotografiji.", 403);

        return await ReadAsync(_db.JobPhotos, photoId, small);
    }

    public async Task<WorkPhoto> AddWorkAsync(int contractorId, byte[] data, string? caption)
    {
        var profileId = await _db.ContractorProfiles.Where(p => p.UserId == contractorId).Select(p => (int?)p.Id).FirstOrDefaultAsync()
            ?? throw new BusinessRuleException("Profil majstora ne postoji.", 404);
        if (await _db.WorkPhotos.CountAsync(w => w.ContractorProfileId == profileId) >= MaxWorks)
            throw new BusinessRuleException($"Na profilu može biti najviše {MaxWorks} slika radova.", 409);

        var work = new WorkPhoto { ContractorProfileId = profileId, Data = Clean(data), Caption = caption?.Trim() ?? "" };
        _db.WorkPhotos.Add(work);
        await _db.SaveChangesAsync();
        return work;
    }

    public async Task ChangeCaptionAsync(int contractorId, int workId, string? caption)
    {
        var text = caption?.Trim() ?? "";
        if (await OwnWork(contractorId, workId).ExecuteUpdateAsync(s => s.SetProperty(w => w.Caption, text)) == 0) throw WorkNotFound();
    }

    public async Task DeleteWorkAsync(int contractorId, int workId)
    {
        if (await OwnWork(contractorId, workId).ExecuteDeleteAsync() == 0) throw WorkNotFound();
    }

    private IQueryable<WorkPhoto> OwnWork(int contractorId, int workId) =>
        _db.WorkPhotos.Where(w => w.Id == workId && w.ContractorProfile.UserId == contractorId);

    private static BusinessRuleException WorkNotFound() => new("Slika nije pronađena.", 404);

    /// <summary>Slike radova javne su kao i profil.</summary>
    public async Task<byte[]> GetWorkAsync(int workId, bool small = false)
    {
        if (!await _db.WorkPhotos.AnyAsync(w => w.Id == workId)) throw WorkNotFound();
        return await ReadAsync(_db.WorkPhotos, workId, small);
    }

    /// <summary>Slike uz recenziju javne su dok je ona vidljiva; uz skrivenu ih vidi samo administrator.</summary>
    public async Task<byte[]> GetFromReviewAsync(bool isAdmin, int photoId, bool small = false)
    {
        if (!await _db.ReviewPhotos.AnyAsync(p => p.Id == photoId && (isAdmin || !p.Review.IsHidden)))
            throw new BusinessRuleException("Slika nije pronađena.", 404);
        return await ReadAsync(_db.ReviewPhotos, photoId, small);
    }

    /// <summary>Mala inačica sprema se pri prvom traženju, pa je imaju i fotografije dodane prije nego što je uvedena.</summary>
    private static async Task<byte[]> ReadAsync<T>(IQueryable<T> photos, int id, bool small) where T : class, IStoredPhoto
    {
        var photo = photos.Where(p => p.Id == id);
        if (small && await photo.Select(p => p.Small).FirstOrDefaultAsync() is { } ready) return ready;
        var data = await photo.Select(p => p.Data).FirstAsync();
        if (!small || SmallPhoto.Create(data) is not { } made) return data;
        await photo.ExecuteUpdateAsync(s => s.SetProperty(p => p.Small, made));
        return made;
    }

    public async Task DeleteAsync(int clientId, int photoId)
    {
        var photo = await _db.JobPhotos.FindAsync(photoId)
            ?? throw new BusinessRuleException("Fotografija nije pronađena.", 404);
        await RequireOwnOpenJobAsync(clientId, photo.JobRequestId);
        _db.JobPhotos.Remove(photo);
        await _db.SaveChangesAsync();
    }

    /// <summary>Postavlja ili mijenja profilnu sliku; nova slika dobiva novu adresu, a stara prestaje vrijediti.</summary>
    public async Task<User> SetAvatarAsync(int userId, byte[] data)
    {
        if (data.Length > MaxAvatarBytes)
            throw new BusinessRuleException("Profilna slika je veća od 1 MB.", 413);
        var clean = JpegSanitizer.Clean(data)
            ?? throw new BusinessRuleException("Datoteka nije ispravna JPEG fotografija.", 400);

        var user = await RequireUserWithPhotoAsync(userId);
        user.Photo ??= new UserPhoto();
        user.Photo.Data = clean;
        user.PhotoId = Guid.NewGuid();
        await _db.SaveChangesAsync();
        return user;
    }

    public async Task<User> RemoveAvatarAsync(int userId)
    {
        var user = await RequireUserWithPhotoAsync(userId);
        user.Photo = null;
        user.PhotoId = null;
        await _db.SaveChangesAsync();
        return user;
    }

    public async Task<byte[]> GetAvatarAsync(Guid photoId) =>
        await _db.Users.Where(u => u.PhotoId == photoId).Select(u => u.Photo!.Data).FirstOrDefaultAsync()
            ?? throw new BusinessRuleException("Slika nije pronađena.", 404);

    private async Task<User> RequireUserWithPhotoAsync(int userId) =>
        await _db.Users.Include(u => u.Photo).FirstOrDefaultAsync(u => u.Id == userId)
            ?? throw new BusinessRuleException("Korisnik nije pronađen.", 404);

    private async Task RequireOwnOpenJobAsync(int clientId, int jobId)
    {
        var job = await _db.JobRequests.FindAsync(jobId)
            ?? throw new BusinessRuleException("Zahtjev nije pronađen.", 404);
        if (job.ClientId != clientId)
            throw new BusinessRuleException("Fotografije može mijenjati samo vlasnik zahtjeva.", 403);
        if (job.Status != JobStatus.Open)
            throw new BusinessRuleException("Fotografije se mogu mijenjati samo dok je zahtjev otvoren.", 409);
    }
}
