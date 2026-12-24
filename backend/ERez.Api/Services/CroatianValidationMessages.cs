using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Mvc.ModelBinding.Metadata;

namespace ERez.Api.Services;

/// <summary>
/// Hrvatske poruke za provjeru unosa. Vrijede za atribute koji nemaju vlastitu poruku,
/// uključujući Required koji ASP.NET Core sam dodaje poljima koja ne smiju biti null.
/// </summary>
public class CroatianValidationMessages : IValidationMetadataProvider
{
    private static readonly Dictionary<string, string> Names = new()
    {
        ["Email"] = "E-mail", ["Password"] = "Lozinka", ["CurrentPassword"] = "Trenutačna lozinka", ["NewPassword"] = "Nova lozinka", ["Code"] = "Kod",
        ["FirstName"] = "Ime", ["LastName"] = "Prezime", ["City"] = "Mjesto",
        ["Title"] = "Naslov", ["Address"] = "Adresa", ["At"] = "Termin", ["Description"] = "Opis", ["Note"] = "Napomena", ["Reason"] = "Razlog", ["Content"] = "Poruka",
        ["Name"] = "Naziv stavke", ["BusinessName"] = "Naziv obrta ili tvrtke", ["Oib"] = "OIB", ["Comment"] = "Komentar",
        ["Rating"] = "Ocjena", ["Bio"] = "Opis", ["YearsOfExperience"] = "Godine iskustva", ["ServiceArea"] = "Područje rada",
        ["Services"] = "Usluge", ["WorkDays"] = "Radni dani"
    };

    public void CreateValidationMetadata(ValidationMetadataProviderContext context)
    {
        var name = context.Key.Name is { } key && Names.TryGetValue(key, out var known) ? $"„{known}”" : null;
        foreach (var attribute in context.ValidationMetadata.ValidatorMetadata.OfType<ValidationAttribute>())
        {
            // EmailAddressAttribute unaprijed ima englesku poruku, pa se za njega ne provjerava je li zadana.
            if (attribute is EmailAddressAttribute) attribute.ErrorMessage = "E-mail adresa nije ispravna.";
            else if (attribute.ErrorMessage is null) attribute.ErrorMessage = MessageFor(attribute, name);
        }
    }

    private static string MessageFor(ValidationAttribute attribute, string? name)
    {
        var field = name is null ? "Polje" : $"Polje {name}";
        return attribute switch
        {
            RequiredAttribute => $"{field} je obavezno.",
            MinLengthAttribute a => $"{field} mora imati najmanje {a.Length} znakova.",
            MaxLengthAttribute a => $"{field} može imati najviše {a.Length} znakova.",
            StringLengthAttribute a when a.MinimumLength == a.MaximumLength => $"{field} mora imati točno {a.MaximumLength} znakova.",
            StringLengthAttribute a => $"{field} može imati najviše {a.MaximumLength} znakova.",
            RangeAttribute a => $"{field} mora biti između {a.Minimum} i {a.Maximum}.",
            _ => $"{field} nije ispravno."
        };
    }
}
