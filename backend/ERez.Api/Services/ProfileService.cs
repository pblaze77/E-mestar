using ERez.Api.Data;
using ERez.Api.Dtos;
using ERez.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Services;

/// <summary>Uređivanje profila majstora: opis, usluge, dostupnost i cjenik.</summary>
public class ProfileService
{
    public const int MaxPriceListItems = 40;

    private readonly AppDbContext _db;

    public ProfileService(AppDbContext db) => _db = db;

    public async Task<ContractorProfile> UpdateAsync(int contractorUserId, UpdateProfileRequest req, DateOnly today)
    {
        var p = await _db.ContractorProfiles
            .Include(x => x.Services)
            .Include(x => x.PriceList)
            .FirstOrDefaultAsync(x => x.UserId == contractorUserId)
            ?? throw new BusinessRuleException("Profil majstora ne postoji.", 404);

        var serviceIds = req.Services.Select(s => s.CategoryId).Distinct().ToHashSet();
        var known = await _db.ServiceCategories.Where(c => serviceIds.Contains(c.Id)).Select(c => c.Id).ToListAsync();
        if (known.Count != serviceIds.Count)
            throw new BusinessRuleException("Odabrana je nepostojeća vrsta usluge.");

        if (req.UnavailableUntil is { } until && until < today)
            throw new BusinessRuleException("Datum nedostupnosti ne može biti u prošlosti.");

        var priceList = req.PriceList;
        if (priceList is not null)
        {
            if (priceList.Count > MaxPriceListItems)
                throw new BusinessRuleException($"Cjenik može imati najviše {MaxPriceListItems} stavki.");
            if (priceList.Any(i => !serviceIds.Contains(i.CategoryId)))
                throw new BusinessRuleException("Stavka cjenika mora pripadati jednoj od usluga koje nudite.");
            if (priceList.Any(i => string.IsNullOrWhiteSpace(i.Name)))
                throw new BusinessRuleException("Svaka stavka cjenika mora imati naziv.");
            if (priceList.Any(i => i.Price <= 0))
                throw new BusinessRuleException("Cijena stavke mora biti veća od nule.");
        }

        p.Bio = req.Bio.Trim();
        p.YearsOfExperience = req.YearsOfExperience;
        p.ServiceArea = req.ServiceArea.Trim();
        p.WorkDays = (WorkDays)req.WorkDays & (WorkDays)127;
        p.AcceptsUrgent = req.AcceptsUrgent;
        p.UnavailableUntil = req.UnavailableUntil;

        // Postojeće usluge mijenjaju se na mjestu jer je ključ (profil, kategorija) složen;
        // brisanje i ponovno dodavanje istog ključa EF ne bi mogao pratiti.
        var wanted = req.Services.DistinctBy(s => s.CategoryId).ToDictionary(s => s.CategoryId);
        p.Services.RemoveAll(s => !wanted.ContainsKey(s.ServiceCategoryId));
        foreach (var (categoryId, service) in wanted)
        {
            var existing = p.Services.FirstOrDefault(s => s.ServiceCategoryId == categoryId);
            if (existing is null)
                p.Services.Add(existing = new ContractorService { ServiceCategoryId = categoryId });
            existing.PriceFrom = service.PriceFrom;
            existing.OtherService = ServiceCategory.CleanOther(categoryId, service.OtherService);
        }

        if (priceList is not null)
        {
            p.PriceList.Clear();
            foreach (var i in priceList)
                p.PriceList.Add(new PriceListItem
                {
                    ServiceCategoryId = i.CategoryId,
                    Name = i.Name.Trim(),
                    Unit = i.Unit,
                    Price = i.Price
                });
        }

        await _db.SaveChangesAsync();
        return p;
    }
}
