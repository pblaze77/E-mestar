using System.ComponentModel.DataAnnotations;
using ERez.Api.Models;

namespace ERez.Api.Dtos;

/// <summary>Grad upisuje majstor; klijent ga može izostaviti i odabrati nakon registracije.</summary>
public record RegisterRequest(
    [Required, EmailAddress, MaxLength(200)] string Email,
    [Required, MinLength(8)] string Password,
    [Required, MaxLength(100)] string FirstName,
    [Required, MaxLength(100)] string LastName,
    [MaxLength(100)] string? City,
    [Required, EnumDataType(typeof(UserRole), ErrorMessage = "Nepostojeća uloga.")] UserRole Role,
    [RegularExpression(PhoneNumber.Pattern, ErrorMessage = PhoneNumber.Error)] string? Phone);

/// <summary>Broj telefona: 6 do 15 znamenki, uz početni + i uobičajene razmake ( ) / -.</summary>
public static class PhoneNumber
{
    public const string Pattern = @"\+?([ ()/\-]*[0-9]){6,15}";
    public const string Error = "Upišite ispravan broj telefona, npr. 091 234 5678.";
}

/// <summary>Osobni podaci računa; prazan telefon briše spremljeni broj, a izostavljeni grad i e-mail ostaju kakvi su bili. Novi e-mail vrijedi tek nakon potvrde.</summary>
public record UpdateAccountRequest(
    [Required, MaxLength(100)] string FirstName,
    [Required, MaxLength(100)] string LastName,
    [MaxLength(100)] string? City,
    [RegularExpression(PhoneNumber.Pattern, ErrorMessage = PhoneNumber.Error)] string? Phone,
    [EmailAddress, MaxLength(200)] string? Email = null,
    bool? JobEmails = null);

public record ChangeCityRequest([Required, MaxLength(100)] string City);

public record ConfirmEmailRequest([Required, RegularExpression("[0-9]{6}", ErrorMessage = "Kod ima šest znamenki.")] string Code);

public record ChangePasswordRequest([Required] string CurrentPassword, [Required, MinLength(8)] string NewPassword);

public record ForgotPasswordRequest([Required, EmailAddress, MaxLength(200)] string Email);

public record ResetPasswordRequest(
    [Required, EmailAddress, MaxLength(200)] string Email,
    [Required, RegularExpression("[0-9]{8}", ErrorMessage = "Kod ima osam znamenki.")] string Code,
    [Required, MinLength(8)] string NewPassword);

public record LoginRequest([Required, EmailAddress] string Email, [Required] string Password);

// Rasponi cijena zadani su kao double: Range(int, int) pretvara cijenu u Int32, pa prevelik broj završi iznimkom umjesto odgovorom 400.

/// <summary>
/// Token je kratkotrajni JWT. Web dobiva refresh token u HttpOnly kolačiću, a mobilna aplikacija
/// (zaglavlje X-Client: mobile) u polju RefreshToken jer kolačiće ne koristi.
/// </summary>
public record AuthResponse(string Token, UserDto User, DateTime ExpiresAt = default, string? RefreshToken = null);

public record RefreshRequest(string? RefreshToken);

/// <summary>Podaci prijavljenog korisnika; telefon vidi samo on.</summary>
public record UserDto(int Id, string Email, string FirstName, string LastName, string City, UserRole Role, string? Phone, Guid? PhotoId,
    bool EmailConfirmed, string? PendingEmail, bool JobEmails)
{
    public static UserDto From(User u) => new(u.Id, u.Email, u.FirstName, u.LastName, u.City, u.Role, u.Phone, u.PhotoId, u.EmailConfirmed, u.PendingEmail, u.JobEmails);
}

public record CategoryDto(int Id, string Name);

/// <summary>Dio popisa; HasMore kaže postoji li još zapisa nakon njega, a Total (gdje postoje brojevi stranica) koliko ih je ukupno.</summary>
public record PageDto<T>(List<T> Items, bool HasMore, int? Total = null);

/// <summary>Uz ContractorProfileId zahtjev vidi samo taj majstor.</summary>
public record CreateJobRequest(
    [Required] int ServiceCategoryId,
    [Required, MaxLength(150)] string Title,
    [Required, MaxLength(2000)] string Description,
    [Required, MaxLength(100)] string City,
    [EnumDataType(typeof(Urgency), ErrorMessage = "Nepostojeća hitnost.")] Urgency Urgency,
    [EnumDataType(typeof(PaymentMethod), ErrorMessage = "Nepostojeći način plaćanja.")] PaymentMethod PaymentMethod = PaymentMethod.Cash,
    [MaxLength(200)] string? Address = null,
    int? ContractorProfileId = null,
    [MaxLength(Models.ServiceCategory.OtherMaxLength)] string? OtherService = null);

/// <summary>Izmjena otvorenog zahtjeva. Vrsta usluge i grad se ne mijenjaju jer su prema njima majstori već obaviješteni.</summary>
public record UpdateJobRequest(
    [Required, MaxLength(150)] string Title,
    [Required, MaxLength(2000)] string Description,
    [EnumDataType(typeof(Urgency), ErrorMessage = "Nepostojeća hitnost.")] Urgency Urgency);

public record ChangeAddressRequest([Required, MaxLength(200)] string Address);

/// <summary>Termin dolaska: prijedlog novog ili potvrda onoga koji je korisnik vidio.</summary>
public record VisitRequest([Required] DateTimeOffset? At);

/// <summary>
/// Adresu i termin dobivaju samo klijent i majstor čija je ponuda prihvaćena; ostalima su prazni.
/// CanReview je istinit klijentu dok završen posao čeka njegovu ocjenu, a majstor još ima račun.
/// </summary>
public record JobDto(
    int Id, string Title, string Description, string City, Urgency Urgency, PaymentMethod PaymentMethod, JobStatus Status,
    int ServiceCategoryId, string ServiceCategory, int ClientId, string ClientName,
    DateTime CreatedAt, int OfferCount, string? CancelReason = null,
    List<int>? PhotoIds = null, bool HasReview = false, bool HasMyOffer = false, Guid? ClientPhotoId = null,
    string? Address = null, DateTime? VisitAt = null, DateTime? ProposedVisitAt = null, bool VisitProposedByClient = false,
    bool IsDirect = false, bool DirectDeclined = false, string? DirectContractorName = null,
    string? ReviewReply = null, bool CanReview = false);

public record PhotoDto(int Id);

public record DailyCountDto(DateOnly Date, int Jobs);
public record CategoryStatisticsDto(int CategoryId, string Category, int Jobs, int JobsWithOffer, int Offers, decimal? MedianPrice);

/// <summary>Pokazatelji za zahtjeve objavljene od From do To (uključivo).</summary>
public record StatisticsDto(
    DateOnly From, DateOnly To, int Jobs, int JobsWithOffer, int Offers, int CompletedJobs,
    double? AverageMinutesToFirstOffer, List<DailyCountDto> Daily, List<CategoryStatisticsDto> Categories);

public record CancelJobRequest([MaxLength(500)] string? Reason);

public record MyOfferDto(
    int Id, int JobRequestId, string JobTitle, string JobDescription, string ServiceCategory, string City, PaymentMethod PaymentMethod, JobStatus JobStatus,
    int ClientId, string ClientName, decimal Price, string Note, OfferStatus Status, DateTime CreatedAt,
    string? CancelReason, List<int> PhotoIds, DateTime? OfferedVisitAt,
    string? Address, DateTime? VisitAt, DateTime? ProposedVisitAt, bool VisitProposedByClient);

public record CreateOfferRequest(
    [Range(1d, 100000d, ErrorMessage = "Cijena mora biti između 1 i 100000 €.")] decimal Price, [MaxLength(1000)] string Note,
    DateTimeOffset? VisitAt = null);

public record OfferDto(
    int Id, int JobRequestId, int ContractorId, string ContractorName, int? ContractorProfileId,
    decimal Price, string Note, OfferStatus Status, double? ContractorRating, int ContractorReviewCount,
    bool ContractorVerified, DateTime CreatedAt, Guid? ContractorPhotoId, DateTime? VisitAt, DateTime? ChangedAt);

/// <summary>SeenAt je vrijeme ponude koju klijent vidi (ChangedAt, a ako je nema CreatedAt), da ne prihvati izmjenu koju nije vidio.</summary>
public record AcceptOfferRequest(DateTimeOffset? SeenAt);

public record SendMessageRequest([Required] int RecipientId, [Required, MaxLength(2000)] string Content);

public record MessageDto(int Id, int JobRequestId, int SenderId, string SenderName, int RecipientId, string Content, DateTime SentAt, List<int> PhotoIds);

/// <summary>
/// Jedan razgovor trenutnog korisnika: zahtjev, druga strana, zadnja poruka i broj nepročitanih.
/// Dok u razgovoru nema poruka, LastMessageId je 0, a LastMessage kaže da je ponuda prihvaćena.
/// </summary>
public record ConversationDto(
    int JobRequestId, string JobTitle, int WithUserId, string WithName,
    int LastMessageId, string LastMessage, bool LastFromMe, DateTime LastAt, int Unread, Guid? WithPhotoId);

public record UnreadDto(int Count);

/// <summary>Category uz „Ostalo” sadrži i upisanu uslugu („Ostalo: Bravar”), a OtherService samo nju, za uređivanje.</summary>
public record ContractorServiceDto(int CategoryId, string Category, decimal? PriceFrom, string? OtherService);

public record ReviewDto(int Id, string ClientName, int Rating, string Comment, DateTime CreatedAt, string? Reply, List<int> PhotoIds);

public record WorkPhotoDto(int Id, string Caption);

/// <summary>Prazan opis briše postojeći.</summary>
public record WorkCaptionRequest([MaxLength(WorkPhoto.CaptionMaxLength)] string? Caption);

public record ReviewReplyRequest([Required, MaxLength(1000)] string Text);

public record PriceListItemDto(int Id, int CategoryId, string Category, string Name, PriceUnit Unit, decimal Price);

/// <summary>WorkDays je bitovna maska (ponedjeljak = 1 ... nedjelja = 64).</summary>
public record ContractorProfileDto(
    int Id, int UserId, string FullName, string City, string Bio, int YearsOfExperience,
    string ServiceArea, bool IsVerified, double? AverageRating, int ReviewCount,
    List<ContractorServiceDto> Services, List<ReviewDto> Reviews,
    int WorkDays, bool AcceptsUrgent, DateOnly? UnavailableUntil, bool IsAvailableToday, DateOnly? NextAvailableDay,
    List<PriceListItemDto> PriceList, Guid? PhotoId, List<WorkPhotoDto> Works);

public record UpdateProfileRequest(
    [MaxLength(1000)] string Bio,
    [Range(0, 60)] int YearsOfExperience,
    [MaxLength(200)] string ServiceArea,
    List<ContractorServiceInput> Services,
    [Range(0, 127)] int WorkDays = (int)Models.WorkDays.Weekdays,
    bool AcceptsUrgent = false,
    DateOnly? UnavailableUntil = null,
    List<PriceListItemInput>? PriceList = null);

public record ContractorServiceInput(
    int CategoryId,
    [Range(0d, 100000d, ErrorMessage = "Okvirna cijena mora biti između 0 i 100000 €.")] decimal? PriceFrom,
    [MaxLength(Models.ServiceCategory.OtherMaxLength)] string? OtherService = null);

public record PriceListItemInput(
    [Required] int CategoryId,
    [Required, MaxLength(150)] string Name,
    [EnumDataType(typeof(PriceUnit), ErrorMessage = "Nepostojeća jedinica cijene.")] PriceUnit Unit,
    [Range(1d, 100000d, ErrorMessage = "Cijena stavke mora biti između 1 i 100000 €.")] decimal Price);

public record CreateReviewRequest([Required] int JobRequestId, [Range(1, 5)] int Rating, [MaxLength(1000)] string Comment);

/// <summary>Uobičajeni raspon cijena za vrstu usluge; CityOnly kaže je li izračunat samo iz ponuda u traženom mjestu.</summary>
public record PriceRangeDto(
    int CategoryId, string Category, string? City, bool CityOnly,
    int SampleSize, decimal Min, decimal Low, decimal Median, decimal High, decimal Max);

public record SubmitVerificationRequest(
    [EnumDataType(typeof(BusinessType), ErrorMessage = "Nepostojeći oblik poslovanja.")] BusinessType BusinessType,
    [Required, MaxLength(200)] string BusinessName,
    [Required, StringLength(11, MinimumLength = 11)] string Oib,
    [MaxLength(1000)] string? Note);

public record VerificationDto(
    int Id, int ContractorProfileId, string ContractorName, string ContractorEmail,
    BusinessType BusinessType, string BusinessName, string Oib, string? Note,
    VerificationStatus Status, DateTime SubmittedAt, DateTime? ReviewedAt, string? AdminNote);

public record RejectVerificationRequest([Required, MaxLength(1000)] string Note);

public record AdminReviewDto(
    int Id, int ContractorProfileId, string ContractorName, string ClientName, string JobTitle,
    int Rating, string Comment, DateTime CreatedAt, bool IsHidden, string? HiddenReason, string? Reply, List<int> PhotoIds);

public record HideReviewRequest([Required, MaxLength(500)] string Reason);
