namespace ERez.Api.Services;

/// <summary>OIB je bilo kojih 11 znamenki; kontrolna znamenka se namjerno ne provjerava.</summary>
public static class OibValidator
{
    public static bool IsValid(string? oib) => oib is { Length: 11 } && oib.All(char.IsAsciiDigit);
}
