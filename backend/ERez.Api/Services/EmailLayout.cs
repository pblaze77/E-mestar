namespace ERez.Api.Services;

/// <summary>Zajednički izgled HTML poruka. Tekst koji je upisao korisnik pozivatelj mora prije umetanja kodirati.</summary>
public static class EmailLayout
{
    public static string Html(string content) => $"""
        <div style="font-family:Arial,sans-serif;max-width:440px;margin:0 auto;padding:24px;color:#14171f">
          <p style="font-size:20px;font-weight:700;color:#1d4ed8;margin:0 0 20px">E Meštar</p>
          {content}
        </div>
        """;
}
