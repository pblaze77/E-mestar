using System.Net;
using System.Net.Mail;
using System.Net.Mime;
using System.Text;

namespace ERez.Api.Services;

public interface IEmailSender
{
    Task SendAsync(string to, string subject, string text, string html);
}

/// <summary>
/// Slanje preko SMTP poslužitelja (postavke Email:Host, Port, User, Password, From). Uz korisničko ime veza je
/// šifrirana (STARTTLS), a bez njega se šalje na testni poslužitelj iz razvojnog okruženja.
/// Poruke za izmišljene domene iz Email:TestDomains stižu na račun pošiljatelja; u produkciji se ta postavka ne koristi.
/// </summary>
public class SmtpEmailSender : IEmailSender
{
    private static readonly TimeSpan Timeout = TimeSpan.FromSeconds(15);
    private readonly IConfigurationSection _config;

    public SmtpEmailSender(IConfiguration config) => _config = config.GetSection("Email");

    public async Task SendAsync(string to, string subject, string text, string html)
    {
        var host = _config["Host"];
        if (string.IsNullOrWhiteSpace(host)) throw new InvalidOperationException("Email:Host nije postavljen.");
        var user = _config["User"];
        var authenticated = !string.IsNullOrWhiteSpace(user);

        (to, subject) = Route(to, subject, user, _config["TestDomains"]);
        using var message = new MailMessage
        {
            From = new MailAddress(First(_config["From"], user, "ne-odgovaraj@emestar.local"), "E Meštar", Encoding.UTF8),
            Subject = subject, SubjectEncoding = Encoding.UTF8,
            Body = text, BodyEncoding = Encoding.UTF8
        };
        message.To.Add(new MailAddress(to));
        message.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(html, Encoding.UTF8, MediaTypeNames.Text.Html));

        using var client = new SmtpClient(host, _config.GetValue("Port", 587)) { EnableSsl = authenticated };
        // Google lozinku za aplikaciju prikazuje s razmacima, koji nisu njezin dio.
        if (authenticated) client.Credentials = new NetworkCredential(user, _config["Password"]?.Replace(" ", ""));
        using var timeout = new CancellationTokenSource(Timeout);
        await client.SendMailAsync(message, timeout.Token);
    }

    /// <summary>Primatelj i naslov; izmišljena adresa dodaje se u naslov da se zna za koji je račun kod.</summary>
    public static (string To, string Subject) Route(string to, string subject, string? inbox, string? testDomains)
    {
        var domain = to[(to.LastIndexOf('@') + 1)..];
        var isTest = (testDomains ?? "").Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries)
            .Contains(domain, StringComparer.OrdinalIgnoreCase);
        return isTest && !string.IsNullOrWhiteSpace(inbox) ? (inbox, $"{subject} ({to})") : (to, subject);
    }

    private static string First(params string?[] values) => values.First(v => !string.IsNullOrWhiteSpace(v))!;
}
