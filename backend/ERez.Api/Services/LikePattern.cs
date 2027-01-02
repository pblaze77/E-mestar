namespace ERez.Api.Services;

/// <summary>Uzorak za ILIKE koji traži upisani tekst bilo gdje u polju.</summary>
public static class LikePattern
{
    public const string Escape = "\\";

    /// <summary>Znakovi %, _ i \ u upisu traže se doslovno, a ne kao zamjenski znakovi.</summary>
    public static string Contains(string text) =>
        $"%{text.Trim().Replace(Escape, Escape + Escape).Replace("%", Escape + "%").Replace("_", Escape + "_")}%";
}
