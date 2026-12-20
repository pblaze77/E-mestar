using ERez.Api.Services;

namespace ERez.Tests;

public class EmailRouteTests
{
    [Theory]
    [InlineData("iva@primjer.hr", "primjer.hr, test.hr", "ja@gmail.com", "ja@gmail.com", "Kod (iva@primjer.hr)")]
    [InlineData("iva@TEST.hr", "primjer.hr,test.hr", "ja@gmail.com", "ja@gmail.com", "Kod (iva@TEST.hr)")]
    [InlineData("iva@gmail.com", "primjer.hr", "ja@gmail.com", "iva@gmail.com", "Kod")]
    [InlineData("iva@nije-primjer.hr", "primjer.hr", "ja@gmail.com", "iva@nije-primjer.hr", "Kod")]
    [InlineData("iva@primjer.hr", "", "ja@gmail.com", "iva@primjer.hr", "Kod")]
    [InlineData("iva@primjer.hr", null, "ja@gmail.com", "iva@primjer.hr", "Kod")]
    [InlineData("iva@primjer.hr", "primjer.hr", "", "iva@primjer.hr", "Kod")]
    public void OnlyTestDomains_GoToSenderInbox(string to, string? domains, string inbox, string expectedTo, string expectedSubject) =>
        Assert.Equal((expectedTo, expectedSubject), SmtpEmailSender.Route(to, "Kod", inbox, domains));
}
