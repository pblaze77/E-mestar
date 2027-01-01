using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace ERez.Api.Services;

/// <summary>
/// Obavijest koja se korisniku šalje u stvarnom vremenu. Type određuje što klijent osvježava
/// (npr. OfferReceived osvježava ponude zahtjeva JobId), a Text je poruka za prikaz.
/// </summary>
public record Notification(string Type, string Text, int? JobId = null, int? FromUserId = null);

public static class NotificationTypes
{
    public const string JobPosted = "JobPosted";
    public const string JobChanged = "JobChanged";
    public const string JobDeclined = "JobDeclined";
    public const string OfferReceived = "OfferReceived";
    public const string OfferChanged = "OfferChanged";
    public const string OfferWithdrawn = "OfferWithdrawn";
    public const string OfferAccepted = "OfferAccepted";
    public const string OfferRejected = "OfferRejected";
    public const string JobCompleted = "JobCompleted";
    public const string JobCancelled = "JobCancelled";
    public const string AddressChanged = "AddressChanged";
    public const string VisitProposed = "VisitProposed";
    public const string VisitConfirmed = "VisitConfirmed";
    public const string VisitDeclined = "VisitDeclined";
    public const string MessageReceived = "MessageReceived";
    public const string ReviewReceived = "ReviewReceived";
    public const string ReviewReplied = "ReviewReplied";
    public const string VerificationApproved = "VerificationApproved";
    public const string VerificationRejected = "VerificationRejected";
    public const string VerificationRevoked = "VerificationRevoked";
}

/// <summary>
/// SignalR hub za obavijesti. Klijent se samo spaja i prima poruke "notify";
/// korisnik se prepoznaje po NameIdentifier tvrdnji iz JWT-a, pa svaki prima samo svoje obavijesti.
/// </summary>
[Authorize]
public class NotificationsHub : Hub
{
    public const string Path = "/hubs/notifications";
    public const string Method = "notify";
}

public interface INotifier
{
    Task SendAsync(int userId, Notification notification);
    Task SendAsync(IEnumerable<int> userIds, Notification notification);
}

public class SignalRNotifier : INotifier
{
    private readonly IHubContext<NotificationsHub> _hub;
    private readonly ILogger<SignalRNotifier> _log;

    public SignalRNotifier(IHubContext<NotificationsHub> hub, ILogger<SignalRNotifier> log)
    {
        _hub = hub;
        _log = log;
    }

    public Task SendAsync(int userId, Notification notification) => SendAsync(new[] { userId }, notification);

    public async Task SendAsync(IEnumerable<int> userIds, Notification notification)
    {
        var ids = userIds.Distinct().Select(id => id.ToString()).ToList();
        if (ids.Count == 0) return;
        try
        {
            await _hub.Clients.Users(ids).SendAsync(NotificationsHub.Method, notification);
        }
        catch (Exception ex)
        {
            // Obavijest je dodatak: neuspjelo slanje ne smije poništiti radnju koja je već spremljena.
            _log.LogWarning(ex, "Slanje obavijesti {Type} nije uspjelo", notification.Type);
        }
    }
}
