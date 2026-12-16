<#
  Testiranje s korisnicima: nakon što sudionik objavi zahtjev (zadatak K2), moderator ovom skriptom
  šalje dvije ponude demo majstora. Sudionik ih vidi odmah, kao obavijest u stvarnom vremenu.

  Pokretanje (PowerShell, u mapi projekta):
    .\docs\testiranje\posalji-ponude.ps1
    .\docs\testiranje\posalji-ponude.ps1 -JobId 7          # određeni zahtjev
    .\docs\testiranje\posalji-ponude.ps1 -Api http://localhost:5080
#>
param(
    [int]$JobId = 0,
    [string]$Api = 'http://localhost:5080'
)
$ErrorActionPreference = 'Stop'

function Get-Token([string]$email) {
    $body = @{ email = $email; password = 'Lozinka123!' } | ConvertTo-Json
    (Invoke-RestMethod -Method Post "$Api/api/auth/login" -ContentType 'application/json' -Body $body -Headers @{ 'X-Client' = 'mobile' }).token
}

function Send-Offer([string]$token, [int]$job, [decimal]$price, [string]$note) {
    $body = [Text.Encoding]::UTF8.GetBytes((@{ price = $price; note = $note } | ConvertTo-Json))
    Invoke-RestMethod -Method Post "$Api/api/jobs/$job/offers" -ContentType 'application/json; charset=utf-8' -Body $body -Headers @{ Authorization = "Bearer $token" } | Out-Null
}

$marko = Get-Token 'marko.kovac@primjer.hr'
$ivan = Get-Token 'ivan.babic@primjer.hr'

if ($JobId -eq 0) {
    # najnoviji otvoreni zahtjev bez ponuda
    $jobs = Invoke-RestMethod "$Api/api/jobs" -Headers @{ Authorization = "Bearer $marko" }
    $newest = $jobs | Where-Object { $_.offerCount -eq 0 } | Sort-Object id -Descending | Select-Object -First 1
    if (-not $newest) { throw 'Nema otvorenog zahtjeva bez ponuda. Je li sudionik objavio zahtjev?' }
    $JobId = $newest.id
    Write-Host "Zahtjev $JobId`: $($newest.title) ($($newest.serviceCategory), $($newest.city))"
}

Send-Offer $marko $JobId 45 'Mogu doći sutra između 8 i 10 sati. U cijenu je uključen izlazak na teren.'
Start-Sleep -Seconds 3
Send-Offer $ivan $JobId 70 'Dolazim danas poslijepodne, materijal donosim sa sobom.'
Write-Host 'Poslane su dvije ponude (Marko Kovač 45 €, Ivan Babić 70 €).'
