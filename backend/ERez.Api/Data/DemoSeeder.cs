using ERez.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Data;

/// <summary>Puni bazu demonstracijskim podacima u razvojnom okruženju (lozinka svih računa: Lozinka123!).</summary>
public static class DemoSeeder
{
    public static async Task SeedAsync(AppDbContext db)
    {
        if (await db.Users.AnyAsync()) return;

        string hash = BCrypt.Net.BCrypt.HashPassword("Lozinka123!");
        User U(string email, string first, string last, string city, UserRole role) =>
            new() { Email = email, PasswordHash = hash, FirstName = first, LastName = last, City = city, Role = role, EmailConfirmed = true };

        var admin = U("admin@primjer.hr", "Admin", "ERez", "Zagreb", UserRole.Admin);
        var ana = U("ana.horvat@primjer.hr", "Ana", "Horvat", "Zaprešić", UserRole.Client);
        var petra = U("petra.maric@primjer.hr", "Petra", "Marić", "Zagreb", UserRole.Client);
        var marko = U("marko.kovac@primjer.hr", "Marko", "Kovač", "Split", UserRole.Contractor);
        var ivan = U("ivan.babic@primjer.hr", "Ivan", "Babić", "Split", UserRole.Contractor);
        var tomislav = U("tomislav.peric@primjer.hr", "Tomislav", "Perić", "Split", UserRole.Contractor);
        var hrvoje = U("hrvoje.novak@primjer.hr", "Hrvoje", "Novak", "Zagreb", UserRole.Contractor);
        var dario = U("dario.knezevic@primjer.hr", "Dario", "Knežević", "Zagreb", UserRole.Contractor);
        var goran = U("goran.saric@primjer.hr", "Goran", "Šarić", "Zagreb", UserRole.Contractor);

        marko.ContractorProfile = new ContractorProfile
        {
            Bio = "Popravci slavina, vodokotlića i odvoda, ugradnja sanitarija. Radim radnim danom i subotom prijepodne.",
            YearsOfExperience = 6, ServiceArea = "Split i okolica", IsVerified = true,
            WorkDays = WorkDays.Weekdays | WorkDays.Saturday, AcceptsUrgent = true,
            Services = { new() { ServiceCategoryId = 1, PriceFrom = 35 } },
            PriceList =
            {
                new() { ServiceCategoryId = 1, Name = "Izlazak na teren i pregled", Unit = PriceUnit.Fixed, Price = 20 },
                new() { ServiceCategoryId = 1, Name = "Zamjena kartuše slavine", Unit = PriceUnit.PerPiece, Price = 35 },
                new() { ServiceCategoryId = 1, Name = "Zamjena mehanizma vodokotlića", Unit = PriceUnit.PerPiece, Price = 45 },
                new() { ServiceCategoryId = 1, Name = "Odčepljivanje odvoda", Unit = PriceUnit.Fixed, Price = 50 },
                new() { ServiceCategoryId = 1, Name = "Ostali radovi", Unit = PriceUnit.PerHour, Price = 30 }
            }
        };
        ivan.ContractorProfile = new ContractorProfile
        {
            Bio = "Vodoinstalaterski i manji električarski radovi.",
            YearsOfExperience = 3, ServiceArea = "Split, Solin, Kaštela",
            WorkDays = WorkDays.Weekdays,
            Services = { new() { ServiceCategoryId = 1, PriceFrom = 40 }, new() { ServiceCategoryId = 2, PriceFrom = 45 } },
            PriceList =
            {
                new() { ServiceCategoryId = 2, Name = "Zamjena utičnice ili prekidača", Unit = PriceUnit.PerPiece, Price = 25 },
                new() { ServiceCategoryId = 2, Name = "Montaža rasvjetnog tijela", Unit = PriceUnit.PerPiece, Price = 40 },
                new() { ServiceCategoryId = 1, Name = "Vodoinstalaterski radovi", Unit = PriceUnit.PerHour, Price = 35 }
            }
        };
        tomislav.ContractorProfile = new ContractorProfile
        {
            Bio = "Montaža namještaja i sitni popravci u kućanstvu.",
            YearsOfExperience = 1, ServiceArea = "Split",
            WorkDays = WorkDays.Friday | WorkDays.Saturday | WorkDays.Sunday, AcceptsUrgent = true,
            Services = { new() { ServiceCategoryId = 5, PriceFrom = 25 }, new() { ServiceCategoryId = 1, PriceFrom = 40 } },
            PriceList =
            {
                new() { ServiceCategoryId = 5, Name = "Sastavljanje ormara", Unit = PriceUnit.PerPiece, Price = 40 },
                new() { ServiceCategoryId = 5, Name = "Sastavljanje kreveta", Unit = PriceUnit.PerPiece, Price = 30 },
                new() { ServiceCategoryId = 5, Name = "Montaža police na zid", Unit = PriceUnit.PerPiece, Price = 15 }
            }
        };

        hrvoje.ContractorProfile = new ContractorProfile
        {
            Bio = "Vodoinstalater za stanove i kuće: curenja, odvodi i zamjena sanitarija.",
            YearsOfExperience = 11, ServiceArea = "Zagreb i okolica",
            WorkDays = WorkDays.Weekdays, AcceptsUrgent = true,
            Services = { new() { ServiceCategoryId = 1, PriceFrom = 40 } },
            PriceList =
            {
                new() { ServiceCategoryId = 1, Name = "Zamjena kartuše slavine", Unit = PriceUnit.PerPiece, Price = 40 },
                new() { ServiceCategoryId = 1, Name = "Odčepljivanje odvoda", Unit = PriceUnit.Fixed, Price = 55 }
            }
        };
        dario.ContractorProfile = new ContractorProfile
        {
            Bio = "Električarski radovi u stanovima, od utičnica do razvodne kutije.",
            YearsOfExperience = 7, ServiceArea = "Zagreb", WorkDays = WorkDays.Weekdays,
            Services = { new() { ServiceCategoryId = 2, PriceFrom = 30 } },
            PriceList = { new() { ServiceCategoryId = 2, Name = "Zamjena utičnice ili prekidača", Unit = PriceUnit.PerPiece, Price = 30 } }
        };
        goran.ContractorProfile = new ContractorProfile
        {
            Bio = "Bojanje zidova i montaža namještaja.",
            YearsOfExperience = 4, ServiceArea = "Zagreb, Velika Gorica", WorkDays = WorkDays.Weekdays | WorkDays.Saturday,
            Services = { new() { ServiceCategoryId = 4, PriceFrom = 6 }, new() { ServiceCategoryId = 5, PriceFrom = 30 } },
            PriceList = { new() { ServiceCategoryId = 4, Name = "Bojanje zidova", Unit = PriceUnit.PerSquareMeter, Price = 6 } }
        };

        db.Users.AddRange(admin, ana, petra, marko, ivan, tomislav, hrvoje, dario, goran);
        await db.SaveChangesAsync();

        var now = DateTime.UtcNow;
        JobRequest Job(User client, int category, string title, string description, string city, Urgency urgency,
            DateTime createdAt, JobStatus status = JobStatus.Open) => new()
        {
            ClientId = client.Id, ServiceCategoryId = category, Title = title, Description = description,
            City = city, Urgency = urgency, CreatedAt = createdAt, Status = status
        };

        var tap = Job(ana, 1, "Curi slavina u kuhinji", "Slavina kapa i kad je zatvorena. Jednoručna, stara oko 10 godina.",
            "Zaprešić", Urgency.ThisWeek, now.AddHours(-2));
        var lamp = Job(ana, 2, "Montaža stropne lampe u dnevnom boravku", "Lampa je kupljena, treba je spojiti i montirati na strop.",
            "Zaprešić", Urgency.Flexible, now.AddDays(-1));
        var drain = Job(petra, 1, "Začepljen odvod u kupaonici", "Voda sporo otječe iz tuša već tjedan dana.",
            "Zaprešić", Urgency.Urgent, now.AddHours(-5));
        var wardrobe = Job(petra, 5, "Sastavljanje ormara", "Dvokrilni ormar iz trgovine namještaja, sve je u kutijama.",
            "Zagreb", Urgency.ThisWeek, now.AddDays(-20), JobStatus.Completed);

        // Raniji, završeni poslovi: iz njihovih ponuda računa se uobičajeni raspon cijena.
        var cistern = Job(petra, 1, "Vodokotlić stalno pušta vodu", "Nakon ispiranja voda curi u školjku.",
            "Zaprešić", Urgency.ThisWeek, now.AddDays(-45), JobStatus.Completed);
        var bathTap = Job(ana, 1, "Slavina u kupaonici teško se zatvara", "Ručica zapinje, treba zamijeniti kartušu.",
            "Zaprešić", Urgency.Flexible, now.AddDays(-60), JobStatus.Completed);
        var sink = Job(petra, 1, "Začepljen sudoper", "Voda ne otječe iz sudopera u kuhinji.",
            "Zagreb", Urgency.Urgent, now.AddDays(-30), JobStatus.Completed);
        var socket = Job(petra, 2, "Zamjena dvije utičnice", "Utičnice u spavaćoj sobi su olabavljene.",
            "Zagreb", Urgency.Flexible, now.AddDays(-35), JobStatus.Completed);
        var shelf = Job(ana, 5, "Montaža police za knjige", "Zidna polica, zid je od opeke.",
            "Zaprešić", Urgency.Flexible, now.AddDays(-25), JobStatus.Completed);

        db.JobRequests.AddRange(tap, lamp, drain, wardrobe, cistern, bathTap, sink, socket, shelf);
        await db.SaveChangesAsync();

        Offer O(JobRequest job, User contractor, decimal price, string note, OfferStatus status = OfferStatus.Pending) => new()
        {
            JobRequestId = job.Id, ContractorId = contractor.Id, Price = price, Note = note, Status = status,
            CreatedAt = job.CreatedAt.AddMinutes(30), AcceptedAt = status == OfferStatus.Accepted ? job.CreatedAt.AddMinutes(60) : null
        };

        db.Offers.AddRange(
            O(tap, marko, 45, "Zamjena kartuše i brtvi, materijal uključen. Mogu u srijedu poslijepodne."),
            O(tap, ivan, 50, "Pregled i popravak, po potrebi nova slavina uz doplatu."),
            O(tap, tomislav, 60, "Mogu doći već sutra."),
            O(wardrobe, tomislav, 40, "Sastavljanje i učvršćivanje za zid.", OfferStatus.Accepted),
            O(cistern, marko, 55, "Zamjena mehanizma, dolazim isti dan.", OfferStatus.Accepted),
            O(cistern, ivan, 65, "Novi mehanizam i brtve.", OfferStatus.Rejected),
            O(cistern, tomislav, 70, "Zamjena cijelog vodokotlića ako je potrebno.", OfferStatus.Rejected),
            O(bathTap, ivan, 40, "Zamjena kartuše.", OfferStatus.Accepted),
            O(bathTap, marko, 45, "Kartuša i brtve, materijal uključen.", OfferStatus.Rejected),
            O(sink, ivan, 50, "Odčepljivanje sifona i odvoda.", OfferStatus.Accepted),
            O(sink, marko, 60, "Odčepljivanje strojem.", OfferStatus.Rejected),
            O(socket, ivan, 45, "Zamjena obje utičnice s materijalom.", OfferStatus.Accepted),
            O(shelf, tomislav, 20, "Montaža s tiplama za opeku.", OfferStatus.Accepted));
        await db.SaveChangesAsync();

        Review R(User contractor, User client, JobRequest job, int rating, string comment, bool hidden = false, string? reason = null) => new()
        {
            ContractorProfileId = contractor.ContractorProfile!.Id, ClientId = client.Id, JobRequestId = job.Id,
            Rating = rating, Comment = comment, CreatedAt = job.CreatedAt.AddDays(2), IsHidden = hidden, HiddenReason = reason
        };

        db.Reviews.AddRange(
            R(tomislav, petra, wardrobe, 5, "Brzo i uredno, ormar čvrsto stoji."),
            R(marko, petra, cistern, 5, "Došao isti dan, sve objasnio i počistio za sobom."),
            R(ivan, ana, bathTap, 4, "Dobro odrađeno, malo je kasnio."),
            R(ivan, petra, sink, 5, "Odličan i pristupačan."),
            R(ivan, petra, socket, 4, "Sve radi, preporuka."),
            R(tomislav, ana, shelf, 1, "Za jeftiniju montažu javite se mom poznaniku na 091 000 0000."));

        // Marko je već provjeren, Ivanov zahtjev čeka administratora.
        db.VerificationRequests.AddRange(
            new VerificationRequest
            {
                ContractorProfileId = marko.ContractorProfile!.Id, BusinessType = BusinessType.Craft,
                BusinessName = "Vodoinstalaterski obrt Kovač", Oib = "12345678903",
                Status = VerificationStatus.Approved, SubmittedAt = now.AddDays(-90),
                ReviewedAt = now.AddDays(-89), ReviewedById = admin.Id
            },
            new VerificationRequest
            {
                ContractorProfileId = ivan.ContractorProfile!.Id, BusinessType = BusinessType.Craft,
                BusinessName = "Obrt za instalacije Babić", Oib = "98765432106",
                Note = "Obrtnica izdana 2023., Zagreb.", SubmittedAt = now.AddDays(-1)
            });

        db.Messages.AddRange(
            new Message { JobRequestId = cistern.Id, SenderId = marko.Id, RecipientId = petra.Id, SentAt = cistern.CreatedAt.AddMinutes(90), IsRead = true, Content = "Pozdrav! Dolazim danas oko 17 h, odgovara li?" },
            new Message { JobRequestId = cistern.Id, SenderId = petra.Id, RecipientId = marko.Id, SentAt = cistern.CreatedAt.AddMinutes(95), IsRead = true, Content = "Odgovara. Zvono je na drugom katu." },
            new Message { JobRequestId = cistern.Id, SenderId = marko.Id, RecipientId = petra.Id, SentAt = cistern.CreatedAt.AddMinutes(100), IsRead = true, Content = "U redu, vidimo se." });
        await db.SaveChangesAsync();
    }

    /// <summary>
    /// Stvara administratorski račun iz konfiguracije (Admin:Email, Admin:Password) ako još ne postoji.
    /// Administrator se ne može registrirati kroz aplikaciju.
    /// </summary>
    public static async Task EnsureAdminAsync(AppDbContext db, IConfiguration config)
    {
        var email = config["Admin:Email"]?.Trim().ToLowerInvariant();
        var password = config["Admin:Password"];
        if (string.IsNullOrEmpty(email) || string.IsNullOrEmpty(password)) return;
        if (await db.Users.AnyAsync(u => u.Email == email)) return;

        db.Users.Add(new User
        {
            Email = email, PasswordHash = BCrypt.Net.BCrypt.HashPassword(password),
            FirstName = "Administrator", LastName = "ERez", City = "Zagreb", Role = UserRole.Admin, EmailConfirmed = true
        });
        await db.SaveChangesAsync();
    }
}
