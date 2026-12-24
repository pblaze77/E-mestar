using ERez.Api.Models;

namespace ERez.Api.Services;

/// <summary>Pravila dostupnosti majstora: radni dani i razdoblje nedostupnosti.</summary>
public static class Availability
{
    private static readonly TimeZoneInfo Zone = FindZone();

    public static WorkDays ToFlag(DayOfWeek day) => day switch
    {
        DayOfWeek.Monday => WorkDays.Monday,
        DayOfWeek.Tuesday => WorkDays.Tuesday,
        DayOfWeek.Wednesday => WorkDays.Wednesday,
        DayOfWeek.Thursday => WorkDays.Thursday,
        DayOfWeek.Friday => WorkDays.Friday,
        DayOfWeek.Saturday => WorkDays.Saturday,
        _ => WorkDays.Sunday
    };

    /// <summary>Majstor je dostupan ako taj dan radi i ako datum nije unutar razdoblja nedostupnosti.</summary>
    public static bool IsAvailableOn(ContractorProfile p, DateOnly date) =>
        (p.UnavailableUntil is null || date > p.UnavailableUntil) && p.WorkDays.HasFlag(ToFlag(date.DayOfWeek));

    /// <summary>Prvi dan od zadanog datuma (uključivo) kada je majstor dostupan; null ako nema nijedan radni dan.</summary>
    public static DateOnly? NextAvailableDay(ContractorProfile p, DateOnly from)
    {
        if (p.WorkDays == WorkDays.None) return null;
        var start = p.UnavailableUntil is { } until && until >= from ? until.AddDays(1) : from;
        for (int i = 0; i < 7; i++)
        {
            var d = start.AddDays(i);
            if (IsAvailableOn(p, d)) return d;
        }
        return null;
    }

    /// <summary>Današnji datum po hrvatskom vremenu.</summary>
    public static DateOnly Today(DateTime? utcNow = null) =>
        DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(utcNow ?? DateTime.UtcNow, Zone));

    private static readonly string[] DayNames = { "ned", "pon", "uto", "sri", "čet", "pet", "sub" };

    /// <summary>Termin po hrvatskom vremenu, npr. „pon, 4. 1. u 09:30”.</summary>
    public static string FormatVisit(DateTime utc)
    {
        var d = TimeZoneInfo.ConvertTimeFromUtc(utc, Zone);
        return $"{DayNames[(int)d.DayOfWeek]}, {d.Day}. {d.Month}. u {d.Hour:00}:{d.Minute:00}";
    }

    private static TimeZoneInfo FindZone()
    {
        try { return TimeZoneInfo.FindSystemTimeZoneById("Europe/Zagreb"); }
        catch (TimeZoneNotFoundException) { return TimeZoneInfo.Utc; }
        catch (InvalidTimeZoneException) { return TimeZoneInfo.Utc; }
    }
}
