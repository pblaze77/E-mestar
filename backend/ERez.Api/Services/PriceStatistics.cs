namespace ERez.Api.Services;

/// <summary>Raspon cijena izračunat iz ranijih ponuda: najniža, donji kvartil, medijan, gornji kvartil, najviša.</summary>
public record PriceRange(int SampleSize, decimal Min, decimal Low, decimal Median, decimal High, decimal Max);

public enum PricePosition
{
    Below,
    Within,
    Above
}

public static class PriceStatistics
{
    /// <summary>Ispod ovog broja ponuda raspon se ne prikazuje jer ne bi bio pouzdan.</summary>
    public const int MinimumSample = 3;

    public static PriceRange? Compute(IEnumerable<decimal> prices)
    {
        var sorted = prices.Where(p => p > 0).OrderBy(p => p).ToArray();
        if (sorted.Length < MinimumSample) return null;
        return new PriceRange(
            sorted.Length,
            sorted[0],
            Percentile(sorted, 0.25m),
            Percentile(sorted, 0.5m),
            Percentile(sorted, 0.75m),
            sorted[^1]);
    }

    /// <summary>Gdje se cijena nalazi u odnosu na uobičajeni raspon (donji do gornji kvartil).</summary>
    public static PricePosition Classify(decimal price, PriceRange range) =>
        price < range.Low ? PricePosition.Below
        : price > range.High ? PricePosition.Above
        : PricePosition.Within;

    /// <summary>Percentil s linearnom interpolacijom između susjednih vrijednosti, zaokružen na cijeli euro.</summary>
    internal static decimal Percentile(decimal[] sorted, decimal p)
    {
        decimal pos = (sorted.Length - 1) * p;
        int lower = (int)Math.Floor(pos);
        int upper = (int)Math.Ceiling(pos);
        decimal value = sorted[lower] + (sorted[upper] - sorted[lower]) * (pos - lower);
        return Math.Round(value, 0, MidpointRounding.AwayFromZero);
    }
}
