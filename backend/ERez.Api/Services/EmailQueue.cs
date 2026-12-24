using System.Threading.Channels;

namespace ERez.Api.Services;

/// <summary>
/// Obavijesti koje se šalju u pozadini, jedna po jedna, pa klijent pri objavi zahtjeva ne čeka slanje svim majstorima.
/// Red je u memoriji: poruke koje čekaju pri gašenju poslužitelja se gube, a posao je i dalje na popisu.
/// </summary>
public class EmailQueue : BackgroundService
{
    private readonly Channel<(string To, string Subject, string Text, string Html)> _queue =
        Channel.CreateBounded<(string, string, string, string)>(new BoundedChannelOptions(1000) { FullMode = BoundedChannelFullMode.DropWrite });
    private readonly IEmailSender _sender;
    private readonly ILogger<EmailQueue> _log;

    public EmailQueue(IEmailSender sender, ILogger<EmailQueue> log)
    {
        _sender = sender;
        _log = log;
    }

    public void Add(string to, string subject, string text, string html) => _queue.Writer.TryWrite((to, subject, text, html));

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await foreach (var (to, subject, text, html) in _queue.Reader.ReadAllAsync(stoppingToken))
        {
            try { await _sender.SendAsync(to, subject, text, html); }
            catch (Exception ex) { _log.LogError(ex, "Obavijest e-mailom nije poslana."); }
        }
    }
}
