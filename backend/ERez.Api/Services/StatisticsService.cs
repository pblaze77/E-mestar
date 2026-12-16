using ERez.Api.Data;
using ERez.Api.Dtos;
using ERez.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace ERez.Api.Services;

/// <summary>
/// Statistika za administratora. Svi pokazatelji odnose se na istu skupinu: zahtjeve objavljene u
/// odabranom razdoblju i ponude poslane na njih. Povučene ponude se ne broje. Dan se računa po
/// zagrebačkom vremenu, a razdoblje uključuje današnji dan.
/// </summary>
public class StatisticsService
{
    private static readonly int[] AllowedDays = { 7, 14, 30 };
    private static readonly TimeZoneInfo Zagreb = TimeZoneInfo.FindSystemTimeZoneById("Europe/Zagreb");

    private readonly AppDbContext _db;
    private readonly TimeProvider _time;

    public StatisticsService(AppDbContext db, TimeProvider time)
    {
        _db = db;
        _time = time;
    }

    public async Task<StatisticsDto> GetAsync(int days)
    {
        if (!AllowedDays.Contains(days))
            throw new BusinessRuleException("Razdoblje može biti 7, 14 ili 30 dana.");

        var now = _time.GetUtcNow().UtcDateTime;
        var to = LocalDate(now);
        var from = to.AddDays(1 - days);
        var fromUtc = TimeZoneInfo.ConvertTimeToUtc(from.ToDateTime(TimeOnly.MinValue), Zagreb);

        var jobs = await _db.JobRequests
            .Where(j => j.CreatedAt >= fromUtc && j.CreatedAt <= now)
            .Select(j => new
            {
                j.ServiceCategoryId,
                j.CreatedAt,
                j.Status,
                Offers = j.Offers.Where(o => o.Status != OfferStatus.Withdrawn)
                    .Select(o => new { o.Price, o.CreatedAt }).ToList()
            })
            .ToListAsync();
        var categories = await _db.ServiceCategories.OrderBy(c => c.Id).ToListAsync();

        var waits = jobs.Where(j => j.Offers.Count > 0)
            .Select(j => (j.Offers.Min(o => o.CreatedAt) - j.CreatedAt).TotalMinutes)
            .ToList();
        var perDay = jobs.GroupBy(j => LocalDate(j.CreatedAt)).ToDictionary(g => g.Key, g => g.Count());

        return new StatisticsDto(
            from, to,
            jobs.Count,
            waits.Count,
            jobs.Sum(j => j.Offers.Count),
            jobs.Count(j => j.Status == JobStatus.Completed),
            waits.Count > 0 ? waits.Average() : null,
            Enumerable.Range(0, days).Select(i => from.AddDays(i))
                .Select(d => new DailyCountDto(d, perDay.GetValueOrDefault(d))).ToList(),
            categories.Select(c =>
            {
                var own = jobs.Where(j => j.ServiceCategoryId == c.Id).ToList();
                var prices = own.SelectMany(j => j.Offers).Select(o => o.Price).ToList();
                return new CategoryStatisticsDto(c.Id, c.Name, own.Count, own.Count(j => j.Offers.Count > 0),
                    prices.Count, PriceStatistics.Compute(prices)?.Median);
            }).OrderByDescending(c => c.Jobs).ToList());
    }

    private static DateOnly LocalDate(DateTime utc) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utc, DateTimeKind.Utc), Zagreb));
}
