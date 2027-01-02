namespace ERez.Api.Models;

public enum UserRole
{
    Client = 0,
    Contractor = 1,
    Admin = 2
}

public enum JobStatus
{
    Open = 0,
    InProgress = 1,
    Completed = 2,
    Cancelled = 3
}

public enum OfferStatus
{
    Pending = 0,
    Accepted = 1,
    Rejected = 2,
    Withdrawn = 3
}

public enum Urgency
{
    Urgent = 0,
    ThisWeek = 1,
    Flexible = 2
}

/// <summary>Kako klijent plaća majstoru; zasad samo gotovinom.</summary>
public enum PaymentMethod
{
    Cash = 0
}

/// <summary>Radni dani majstora kao bitovna maska (ponedjeljak = 1, nedjelja = 64).</summary>
[Flags]
public enum WorkDays
{
    None = 0,
    Monday = 1,
    Tuesday = 2,
    Wednesday = 4,
    Thursday = 8,
    Friday = 16,
    Saturday = 32,
    Sunday = 64,
    Weekdays = Monday | Tuesday | Wednesday | Thursday | Friday
}

/// <summary>Jedinica u kojoj je izražena cijena stavke cjenika.</summary>
public enum PriceUnit
{
    Fixed = 0,
    PerHour = 1,
    PerSquareMeter = 2,
    PerPiece = 3
}

public enum VerificationStatus
{
    Pending = 0,
    Approved = 1,
    Rejected = 2,
    /// <summary>Odobrena provjera koju je administrator poslije ukinuo.</summary>
    Revoked = 3
}

public enum BusinessType
{
    Craft = 0,
    Company = 1,
    Other = 2
}

public class User
{
    public int Id { get; set; }
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public string? Phone { get; set; }
    /// <summary>Adresa profilne slike; mijenja se sa svakom novom slikom, a null znači da slike nema.</summary>
    public Guid? PhotoId { get; set; }
    public UserPhoto? Photo { get; set; }
    public string City { get; set; } = string.Empty;
    public UserRole Role { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    /// <summary>Je li korisnik kodom iz poruke potvrdio da je adresa njegova.</summary>
    public bool EmailConfirmed { get; set; }
    /// <summary>Nova adresa koja čeka potvrdu; do tada vrijedi stara.</summary>
    public string? PendingEmail { get; set; }
    /// <summary>Želi li majstor e-mail o novim poslovima, a klijent o novim ponudama.</summary>
    public bool JobEmails { get; set; } = true;
    public List<RefreshToken> RefreshTokens { get; set; } = new();

    public ContractorProfile? ContractorProfile { get; set; }
    public List<JobRequest> JobRequests { get; set; } = new();
    public List<Offer> Offers { get; set; } = new();
}

/// <summary>
/// Dugotrajni token za obnovu kratkotrajnog JWT-a. U bazi se čuva samo SHA-256 sažetak,
/// a pri svakoj obnovi stari se opoziva i zamjenjuje novim (rotacija).
/// </summary>
public class RefreshToken
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public User User { get; set; } = null!;
    public string TokenHash { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime ExpiresAt { get; set; }
    public DateTime? RevokedAt { get; set; }
    public string? ReplacedByHash { get; set; }

    public bool IsActive(DateTime now) => RevokedAt is null && ExpiresAt > now;
}

public class ServiceCategory
{
    /// <summary>„Ostalo”: uz njega klijent i majstor upisuju o kojoj je usluzi riječ.</summary>
    public const int OtherId = 6;
    public const int OtherMaxLength = 60;

    /// <summary>Upisani naziv usluge; vrijedi samo uz „Ostalo”.</summary>
    public static string? CleanOther(int categoryId, string? text) =>
        categoryId != OtherId || string.IsNullOrWhiteSpace(text) ? null : string.Join(' ', text.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));

    public int Id { get; set; }
    public string Name { get; set; } = string.Empty;

    public List<ContractorService> ContractorServices { get; set; } = new();
}

public class ContractorProfile
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public User User { get; set; } = null!;
    public string Bio { get; set; } = string.Empty;
    public int YearsOfExperience { get; set; }
    public string ServiceArea { get; set; } = string.Empty;
    public bool IsVerified { get; set; }

    /// <summary>Dani u tjednu kada majstor radi.</summary>
    public WorkDays WorkDays { get; set; } = WorkDays.Weekdays;
    /// <summary>Prima li majstor hitne intervencije (isti ili sljedeći dan).</summary>
    public bool AcceptsUrgent { get; set; }
    /// <summary>Ako je postavljeno, majstor nije dostupan do tog datuma (godišnji odmor, popunjen raspored).</summary>
    public DateOnly? UnavailableUntil { get; set; }

    public List<ContractorService> Services { get; set; } = new();
    public List<PriceListItem> PriceList { get; set; } = new();
    public List<Review> Reviews { get; set; } = new();
    public List<WorkPhoto> Works { get; set; } = new();
    public List<VerificationRequest> VerificationRequests { get; set; } = new();
}

/// <summary>Stavka javnog cjenika majstora, npr. "Zamjena kartuše slavine, 35 € po komadu".</summary>
public class PriceListItem
{
    public int Id { get; set; }
    public int ContractorProfileId { get; set; }
    public ContractorProfile ContractorProfile { get; set; } = null!;
    public int ServiceCategoryId { get; set; }
    public ServiceCategory ServiceCategory { get; set; } = null!;
    public string Name { get; set; } = string.Empty;
    public PriceUnit Unit { get; set; }
    public decimal Price { get; set; }
}

/// <summary>Zahtjev majstora za provjeru profila; obrađuje ga administrator.</summary>
public class VerificationRequest
{
    public int Id { get; set; }
    public int ContractorProfileId { get; set; }
    public ContractorProfile ContractorProfile { get; set; } = null!;
    public BusinessType BusinessType { get; set; }
    public string BusinessName { get; set; } = string.Empty;
    public string Oib { get; set; } = string.Empty;
    public string? Note { get; set; }
    public VerificationStatus Status { get; set; } = VerificationStatus.Pending;
    public DateTime SubmittedAt { get; set; } = DateTime.UtcNow;
    public int? ReviewedById { get; set; }
    public User? ReviewedBy { get; set; }
    public DateTime? ReviewedAt { get; set; }
    public string? AdminNote { get; set; }
}

public class ContractorService
{
    public int ContractorProfileId { get; set; }
    public ContractorProfile ContractorProfile { get; set; } = null!;
    public int ServiceCategoryId { get; set; }
    public ServiceCategory ServiceCategory { get; set; } = null!;
    public decimal? PriceFrom { get; set; }
    /// <summary>Uz „Ostalo”: što majstor radi, npr. „Bravar”.</summary>
    public string? OtherService { get; set; }
}

public class JobRequest
{
    public int Id { get; set; }
    public int ClientId { get; set; }
    public User Client { get; set; } = null!;
    public int ServiceCategoryId { get; set; }
    public ServiceCategory ServiceCategory { get; set; } = null!;
    /// <summary>Uz „Ostalo”: što klijentu treba, npr. „Bravar”.</summary>
    public string? OtherService { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
    public string City { get; set; } = string.Empty;
    public Urgency Urgency { get; set; }
    public PaymentMethod PaymentMethod { get; set; } = PaymentMethod.Cash;
    public JobStatus Status { get; set; } = JobStatus.Open;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    /// <summary>Ulica i kućni broj; osim klijenta vidi je samo majstor čija je ponuda prihvaćena.</summary>
    public string? Address { get; set; }
    /// <summary>Dogovoreni dolazak majstora (UTC).</summary>
    public DateTime? VisitAt { get; set; }
    /// <summary>Prijedlog novog termina koji čeka odgovor druge strane; do tada vrijedi VisitAt.</summary>
    public DateTime? ProposedVisitAt { get; set; }
    public bool VisitProposedByClient { get; set; }
    /// <summary>Zahtjev upućen jednom majstoru: dok ga klijent ne objavi svima, ostali majstori ga ne vide.</summary>
    public bool IsDirect { get; set; }
    /// <summary>Majstor kojem je upućen; null ako je u međuvremenu izbrisao račun.</summary>
    public int? DirectContractorId { get; set; }
    public User? DirectContractor { get; set; }
    public bool DirectDeclined { get; set; }
    public DateTime? CancelledAt { get; set; }
    public string? CancelReason { get; set; }

    public List<Offer> Offers { get; set; } = new();
    public List<Message> Messages { get; set; } = new();
    public List<JobPhoto> Photos { get; set; } = new();
}

public enum EmailCodePurpose
{
    ConfirmEmail = 0,
    ResetPassword = 1
}

/// <summary>Zadnji kod poslan e-mailom; korisnik za svaku namjenu ima najviše jedan.</summary>
public class EmailCode
{
    public int UserId { get; set; }
    public EmailCodePurpose Purpose { get; set; }
    public User User { get; set; } = null!;
    /// <summary>Adresa na koju je kod poslan.</summary>
    public string Email { get; set; } = string.Empty;
    public string CodeHash { get; set; } = string.Empty;
    public DateTime SentAt { get; set; }
    public int Attempts { get; set; }
}

/// <summary>Profilna slika (JPEG bez metapodataka); u zasebnoj tablici da se ne učitava uz svakog korisnika.</summary>
public class UserPhoto
{
    public int UserId { get; set; }
    public User User { get; set; } = null!;
    public byte[] Data { get; set; } = Array.Empty<byte>();
}

/// <summary>Spremljena fotografija i njezina mala inačica, koja nastaje kad se prvi put zatraži.</summary>
public interface IStoredPhoto
{
    int Id { get; }
    byte[] Data { get; }
    byte[]? Small { get; }
}

/// <summary>Fotografija kvara (JPEG bez metapodataka), spremljena u bazi uz zahtjev.</summary>
public class JobPhoto : IStoredPhoto
{
    public int Id { get; set; }
    public int JobRequestId { get; set; }
    public JobRequest JobRequest { get; set; } = null!;
    public byte[] Data { get; set; } = Array.Empty<byte>();
    public byte[]? Small { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class Offer
{
    public int Id { get; set; }
    public int JobRequestId { get; set; }
    public JobRequest JobRequest { get; set; } = null!;
    public int ContractorId { get; set; }
    public User Contractor { get; set; } = null!;
    public decimal Price { get; set; }
    public string Note { get; set; } = string.Empty;
    /// <summary>Dolazak koji majstor nudi uz ponudu (UTC); prihvaćanjem ponude postaje dogovoreni termin.</summary>
    public DateTime? VisitAt { get; set; }
    public OfferStatus Status { get; set; } = OfferStatus.Pending;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    /// <summary>Kad je majstor zadnji put uredio poslanu ponudu; null ako je nije mijenjao.</summary>
    public DateTime? ChangedAt { get; set; }
    /// <summary>Kad je klijent prihvatio ponudu; null i za ponude prihvaćene prije nego što se to bilježilo.</summary>
    public DateTime? AcceptedAt { get; set; }
}

public class Message
{
    public int Id { get; set; }
    public int JobRequestId { get; set; }
    public JobRequest JobRequest { get; set; } = null!;
    public int SenderId { get; set; }
    public User Sender { get; set; } = null!;
    public int RecipientId { get; set; }
    public User Recipient { get; set; } = null!;
    public string Content { get; set; } = string.Empty;
    public DateTime SentAt { get; set; } = DateTime.UtcNow;
    public bool IsRead { get; set; }
    public List<MessagePhoto> Photos { get; set; } = new();
}

/// <summary>Slika poslana u razgovoru (JPEG bez metapodataka); nestaje zajedno s porukom.</summary>
public class MessagePhoto : IStoredPhoto
{
    public int Id { get; set; }
    public int MessageId { get; set; }
    public Message Message { get; set; } = null!;
    public byte[] Data { get; set; } = Array.Empty<byte>();
    public byte[]? Small { get; set; }
}

public class Review
{
    /// <summary>Potpis recenzije čiji je autor izbrisao račun.</summary>
    public const string AnonymousAuthor = "Anonimni korisnik";

    public int Id { get; set; }
    public int ContractorProfileId { get; set; }
    public ContractorProfile ContractorProfile { get; set; } = null!;
    /// <summary>Autor i posao; null nakon što klijent izbriše račun, a recenzija ostaje majstoru.</summary>
    public int? ClientId { get; set; }
    public User? Client { get; set; }
    public int? JobRequestId { get; set; }
    public JobRequest? JobRequest { get; set; }
    public int Rating { get; set; }
    public string Comment { get; set; } = string.Empty;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    /// <summary>Javni odgovor majstora; najviše jedan, a skriva se zajedno s recenzijom.</summary>
    public string? Reply { get; set; }

    /// <summary>Administrator može sakriti neprimjerenu recenziju; skrivena se ne prikazuje i ne ulazi u prosjek ocjene.</summary>
    public bool IsHidden { get; set; }
    public string? HiddenReason { get; set; }
    public List<ReviewPhoto> Photos { get; set; } = new();
}

/// <summary>Slika završenog rada koju je uz recenziju dodao klijent; skriva se i briše zajedno s njom.</summary>
public class ReviewPhoto : IStoredPhoto
{
    public int Id { get; set; }
    public int ReviewId { get; set; }
    public Review Review { get; set; } = null!;
    public byte[] Data { get; set; } = Array.Empty<byte>();
    public byte[]? Small { get; set; }
}

/// <summary>Slika prijašnjeg rada na javnom profilu majstora, s kratkim opisom koji može biti prazan.</summary>
public class WorkPhoto : IStoredPhoto
{
    public const int CaptionMaxLength = 80;

    public int Id { get; set; }
    public int ContractorProfileId { get; set; }
    public ContractorProfile ContractorProfile { get; set; } = null!;
    public string Caption { get; set; } = string.Empty;
    public byte[] Data { get; set; } = Array.Empty<byte>();
    public byte[]? Small { get; set; }
}
