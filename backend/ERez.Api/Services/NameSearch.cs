namespace ERez.Api.Services;

/// <summary>Pretraga po imenu: ne razlikuje velika i mala slova ni č/ć/š/ž/đ, a riječi mogu biti bilo kojim redom.</summary>
public static class NameSearch
{
    private static readonly char[] Separators = [' ', '\t'];

    public static bool Matches(string fullName, string search)
    {
        var name = Simplify(fullName);
        return Simplify(search).Split(Separators, StringSplitOptions.RemoveEmptyEntries).All(name.Contains);
    }

    private static string Simplify(string text) => text.ToLowerInvariant()
        .Replace('č', 'c').Replace('ć', 'c').Replace('š', 's').Replace('ž', 'z').Replace('đ', 'd');
}
