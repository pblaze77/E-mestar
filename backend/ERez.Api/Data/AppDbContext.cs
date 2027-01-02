using ERez.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<User> Users => Set<User>();
    public DbSet<EmailCode> EmailCodes => Set<EmailCode>();
    public DbSet<UserPhoto> UserPhotos => Set<UserPhoto>();
    public DbSet<ServiceCategory> ServiceCategories => Set<ServiceCategory>();
    public DbSet<ContractorProfile> ContractorProfiles => Set<ContractorProfile>();
    public DbSet<ContractorService> ContractorServices => Set<ContractorService>();
    public DbSet<JobRequest> JobRequests => Set<JobRequest>();
    public DbSet<JobPhoto> JobPhotos => Set<JobPhoto>();
    public DbSet<Offer> Offers => Set<Offer>();
    public DbSet<Message> Messages => Set<Message>();
    public DbSet<MessagePhoto> MessagePhotos => Set<MessagePhoto>();
    public DbSet<Review> Reviews => Set<Review>();
    public DbSet<ReviewPhoto> ReviewPhotos => Set<ReviewPhoto>();
    public DbSet<WorkPhoto> WorkPhotos => Set<WorkPhoto>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<PriceListItem> PriceListItems => Set<PriceListItem>();
    public DbSet<VerificationRequest> VerificationRequests => Set<VerificationRequest>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<User>(e =>
        {
            e.HasIndex(u => u.Email).IsUnique();
            e.HasIndex(u => u.PhotoId).IsUnique();
            e.Property(u => u.Email).HasMaxLength(200);
            e.Property(u => u.PendingEmail).HasMaxLength(200);
            e.Property(u => u.FirstName).HasMaxLength(100);
            e.Property(u => u.LastName).HasMaxLength(100);
            e.Property(u => u.City).HasMaxLength(100);
            e.Property(u => u.Role).HasConversion<string>().HasMaxLength(20);
        });

        b.Entity<EmailCode>(e =>
        {
            e.HasKey(c => new { c.UserId, c.Purpose });
            e.HasOne(c => c.User).WithMany()
                .HasForeignKey(c => c.UserId).OnDelete(DeleteBehavior.Cascade);
            e.Property(c => c.Email).HasMaxLength(200);
            e.Property(c => c.CodeHash).HasMaxLength(100);
        });

        b.Entity<UserPhoto>(e =>
        {
            e.HasKey(p => p.UserId);
            e.HasOne(p => p.User).WithOne(u => u.Photo)
                .HasForeignKey<UserPhoto>(p => p.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<RefreshToken>(e =>
        {
            e.HasOne(t => t.User).WithMany(u => u.RefreshTokens)
                .HasForeignKey(t => t.UserId).OnDelete(DeleteBehavior.Cascade);
            e.Property(t => t.TokenHash).HasMaxLength(64);
            e.Property(t => t.ReplacedByHash).HasMaxLength(64);
            e.HasIndex(t => t.TokenHash).IsUnique();
        });

        b.Entity<ServiceCategory>(e =>
        {
            e.HasIndex(c => c.Name).IsUnique();
            e.Property(c => c.Name).HasMaxLength(100);
        });

        b.Entity<ContractorProfile>(e =>
        {
            e.HasOne(p => p.User).WithOne(u => u.ContractorProfile)
                .HasForeignKey<ContractorProfile>(p => p.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            e.Property(p => p.Bio).HasMaxLength(1000);
            e.Property(p => p.ServiceArea).HasMaxLength(200);        });

        b.Entity<PriceListItem>(e =>
        {
            e.HasOne(i => i.ContractorProfile).WithMany(p => p.PriceList)
                .HasForeignKey(i => i.ContractorProfileId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(i => i.ServiceCategory).WithMany()
                .HasForeignKey(i => i.ServiceCategoryId).OnDelete(DeleteBehavior.Restrict);
            e.Property(i => i.Name).HasMaxLength(150);
            e.Property(i => i.Unit).HasConversion<string>().HasMaxLength(20);
            e.Property(i => i.Price).HasPrecision(10, 2);
            e.ToTable(t => t.HasCheckConstraint("CK_PriceListItem_Price", "\"Price\" > 0"));
        });

        b.Entity<VerificationRequest>(e =>
        {
            e.HasOne(v => v.ContractorProfile).WithMany(p => p.VerificationRequests)
                .HasForeignKey(v => v.ContractorProfileId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(v => v.ReviewedBy).WithMany()
                .HasForeignKey(v => v.ReviewedById).OnDelete(DeleteBehavior.SetNull);
            e.Property(v => v.BusinessType).HasConversion<string>().HasMaxLength(20);
            e.Property(v => v.Status).HasConversion<string>().HasMaxLength(20);
            e.Property(v => v.BusinessName).HasMaxLength(200);
            e.Property(v => v.Oib).HasMaxLength(11).IsFixedLength();
            e.Property(v => v.Note).HasMaxLength(1000);
            e.Property(v => v.AdminNote).HasMaxLength(1000);
            e.HasIndex(v => v.Status);
        });

        b.Entity<ContractorService>(e =>
        {
            e.HasKey(s => new { s.ContractorProfileId, s.ServiceCategoryId });
            e.Property(s => s.PriceFrom).HasPrecision(10, 2);
            e.Property(s => s.OtherService).HasMaxLength(ServiceCategory.OtherMaxLength);
        });

        b.Entity<JobRequest>(e =>
        {
            e.HasOne(j => j.Client).WithMany(u => u.JobRequests)
                .HasForeignKey(j => j.ClientId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(j => j.ServiceCategory).WithMany()
                .HasForeignKey(j => j.ServiceCategoryId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(j => j.DirectContractor).WithMany()
                .HasForeignKey(j => j.DirectContractorId).OnDelete(DeleteBehavior.SetNull);
            e.Property(j => j.Title).HasMaxLength(150);
            e.Property(j => j.OtherService).HasMaxLength(ServiceCategory.OtherMaxLength);
            e.Property(j => j.Description).HasMaxLength(2000);
            e.Property(j => j.City).HasMaxLength(100);
            e.Property(j => j.CancelReason).HasMaxLength(500);
            e.Property(j => j.Address).HasMaxLength(200);
            // Promjena uspijeva samo ako je status još onaj koji je pročitan, pa od dviju istodobnih radnji prolazi jedna.
            e.Property(j => j.Status).HasConversion<string>().HasMaxLength(20).IsConcurrencyToken();
            e.Property(j => j.Urgency).HasConversion<string>().HasMaxLength(20);
            e.Property(j => j.PaymentMethod).HasConversion<string>().HasMaxLength(20);
            e.HasIndex(j => new { j.Status, j.ServiceCategoryId, j.City });
        });

        b.Entity<JobPhoto>(e => e.HasOne(p => p.JobRequest).WithMany(j => j.Photos)
            .HasForeignKey(p => p.JobRequestId).OnDelete(DeleteBehavior.Cascade));

        b.Entity<Offer>(e =>
        {
            e.HasOne(o => o.JobRequest).WithMany(j => j.Offers)
                .HasForeignKey(o => o.JobRequestId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(o => o.Contractor).WithMany(u => u.Offers)
                .HasForeignKey(o => o.ContractorId).OnDelete(DeleteBehavior.Restrict);
            e.Property(o => o.Price).HasPrecision(10, 2);
            e.Property(o => o.Note).HasMaxLength(1000);
            e.Property(o => o.Status).HasConversion<string>().HasMaxLength(20).IsConcurrencyToken();
            // Ponuda uređena u trenutku prihvaćanja ne može se prihvatiti neviđena.
            e.Property(o => o.ChangedAt).IsConcurrencyToken();
            e.HasIndex(o => new { o.JobRequestId, o.ContractorId }).IsUnique();
        });

        b.Entity<Message>(e =>
        {
            e.HasOne(m => m.JobRequest).WithMany(j => j.Messages)
                .HasForeignKey(m => m.JobRequestId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(m => m.Sender).WithMany()
                .HasForeignKey(m => m.SenderId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(m => m.Recipient).WithMany()
                .HasForeignKey(m => m.RecipientId).OnDelete(DeleteBehavior.Restrict);
            e.Property(m => m.Content).HasMaxLength(2000);
        });

        b.Entity<MessagePhoto>(e => e.HasOne(p => p.Message).WithMany(m => m.Photos)
            .HasForeignKey(p => p.MessageId).OnDelete(DeleteBehavior.Cascade));

        b.Entity<Review>(e =>
        {
            e.HasOne(r => r.ContractorProfile).WithMany(p => p.Reviews)
                .HasForeignKey(r => r.ContractorProfileId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(r => r.Client).WithMany()
                .HasForeignKey(r => r.ClientId).OnDelete(DeleteBehavior.SetNull);
            e.HasOne(r => r.JobRequest).WithMany()
                .HasForeignKey(r => r.JobRequestId).OnDelete(DeleteBehavior.SetNull);
            e.HasIndex(r => r.JobRequestId).IsUnique();
            e.Property(r => r.Comment).HasMaxLength(1000);
            e.Property(r => r.Reply).HasMaxLength(1000);
            e.Property(r => r.HiddenReason).HasMaxLength(500);
            e.ToTable(t => t.HasCheckConstraint("CK_Review_Rating", "\"Rating\" BETWEEN 1 AND 5"));
        });

        b.Entity<ReviewPhoto>(e => e.HasOne(p => p.Review).WithMany(r => r.Photos)
            .HasForeignKey(p => p.ReviewId).OnDelete(DeleteBehavior.Cascade));

        b.Entity<WorkPhoto>(e =>
        {
            e.HasOne(p => p.ContractorProfile).WithMany(c => c.Works)
                .HasForeignKey(p => p.ContractorProfileId).OnDelete(DeleteBehavior.Cascade);
            e.Property(p => p.Caption).HasMaxLength(WorkPhoto.CaptionMaxLength);
        });

        b.Entity<ServiceCategory>().HasData(
            new ServiceCategory { Id = 1, Name = "Vodoinstalater" },
            new ServiceCategory { Id = 2, Name = "Električar" },
            new ServiceCategory { Id = 3, Name = "Stolar" },
            new ServiceCategory { Id = 4, Name = "Ličilac" },
            new ServiceCategory { Id = 5, Name = "Montaža namještaja" },
            new ServiceCategory { Id = 6, Name = "Ostalo" });
    }
}
