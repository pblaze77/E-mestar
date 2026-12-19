# Testiranje s korisnicima: plan i materijali

Materijali za provedbu testiranja upotrebljivosti. Rezultati se upisuju u [SUS_rezultati.xlsx](SUS_rezultati.xlsx).
Ovaj dokument je plan i radni materijal projekta, a ne tekst završnog rada.

## Cilj

Provjeriti mogu li klijenti i majstori bez upute obaviti glavne zadatke na platformi te izmjeriti
subjektivnu upotrebljivost standardnim upitnikom SUS (System Usability Scale, Brooke 1996).

## Sudionici

- Preporuka: 8 do 12 sudionika. Pet sudionika obično otkrije većinu problema u sučelju, ali za prosjek SUS rezultata
  korisno je imati više mjerenja.
- Barem dio sudionika neka bude iz ciljnih skupina: osobe koje su tražile majstora za popravak u kućanstvu i osobe
  koje takve poslove obavljaju.
- Sudionici se označavaju šiframa S01, S02 … Ime, e-mail ili broj telefona sudionika ne upisuju se nigdje.
  Pri registraciji u zadatku K1 sudionik koristi izmišljene podatke s popisa niže.

## Priprema prije svakog sudionika

1. Vratiti demo podatke u početno stanje (briše sve podatke u lokalnoj bazi):
   ```powershell
   docker compose down -v
   docker compose up --build -d
   ```
2. Otvoriti http://localhost:8080 u pregledniku (bez prijave) i zatvoriti ostale kartice.
3. Pripremiti PowerShell u mapi projekta za skriptu `posalji-ponude.ps1` (zadatak K4).
4. Pripremiti štopericu i tablicu za bilježenje (uspjeh, vrijeme, napomene).

Za test na mobitelu postupak je isti, uz pokrenutu mobilnu aplikaciju (`npx expo start` u mapi `mobile`).

## Tijek jednog testiranja (oko 25 minuta)

| Korak | Trajanje |
|---|---|
| Uvod i pristanak | 3 min |
| Zadaci K1–K6 (uloga klijenta) | 10 min |
| Zadaci M1–M4 (uloga majstora) | 7 min |
| Upitnik SUS | 3 min |
| Kratki razgovor | 2 min |

### Uvod (moderator čita)

> Hvala što sudjelujete. Testiramo aplikaciju, a ne vas, pa ne postoje pogrešni odgovori. Molim vas da tijekom rada
> naglas govorite što tražite i što očekujete. Ja vam neću pomagati osim ako zapnete, jer želimo vidjeti gdje je
> aplikacija nejasna. Mjerit ću vrijeme po zadatku. Vaše ime nigdje ne bilježim, rezultati se vode pod šifrom.
> Možete prekinuti u bilo kojem trenutku. Pristajete li?

Pristanak se bilježi kvačicom u stupcu „Pristanak” u listu *Sudionici*.

### Pravila za moderatora

- Zadatak se čita naglas i daje sudioniku na papiru. Ne pokazuje se gdje je što u sučelju.
- Vrijeme se mjeri od kraja čitanja zadatka do trenutka kad je ispunjen kriterij uspjeha.
- Ako sudionik zapne dulje od 2 minute ili zatraži pomoć, moderator daje jedan savjet. Takav zadatak ocjenjuje
  se s 0,5. Ako ni nakon savjeta ne uspije, zadatak je neuspješan (0) i prelazi se na sljedeći.
- Sve što sudionik kaže o zbunjujućim mjestima bilježi se u stupac napomena.

## Zadaci

Podaci za registraciju (izmišljeni): ime **Iva**, prezime **Test**, e-mail **s01@test.hr** (broj prema šifri sudionika),
grad **Zagreb**, lozinka **TestLozinka1!**

### Uloga klijenta

| Oznaka | Zadatak koji sudionik dobiva | Kriterij uspjeha |
|---|---|---|
| K1 | Otvorite novi račun kao klijent. | Prikazana je stranica „Moji zahtjevi”. |
| K2 | U kuhinji vam curi slavina. Objavite zahtjev za vodoinstalatera u Zagrebu, posao može pričekati nekoliko dana. | Zahtjev je objavljen s vrstom „Vodoinstalater” i hitnošću „Ovaj tjedan”. |
| K3 | U Splitu pronađite vodoinstalatera koji je provjeren i radi sljedećeg ponedjeljka. Koliko naplaćuje zamjenu kartuše slavine? | Sudionik promijeni grad u Split, koristi filtre, otvara profil Marka Kovača i kaže 35 €. |
| K4 | *(Moderator pokreće `posalji-ponude.ps1` i kaže:)* Stigle su ponude za vaš zahtjev. Je li neka od njih skuplja nego što je uobičajeno? Prihvatite onu koju smatrate boljom. | Sudionik prepozna da je ponuda od 70 € iznad uobičajenog raspona i prihvati jednu ponudu. |
| K5 | Pošaljite majstoru čiju ste ponudu prihvatili poruku s prijedlogom termina. | Poruka je poslana u razgovoru s tim majstorom. |
| K6 | Majstor je obavio posao. Zatvorite zahtjev i ocijenite majstora. | Zahtjev je završen i recenzija poslana. |

### Uloga majstora

Prije zadatka M1 moderator odjavljuje sudionika i daje mu podatke demo majstora: **ivan.babic@primjer.hr**, lozinka **Lozinka123!**

| Oznaka | Zadatak koji sudionik dobiva | Kriterij uspjeha |
|---|---|---|
| M1 | Prijavite se kao majstor i u svoj cjenik dodajte zamjenu sifona po cijeni od 30 € po komadu. | Stavka je spremljena i ostaje nakon osvježavanja stranice. |
| M2 | Idući tjedan ste na godišnjem odmoru. Postavite to u profilu, a označite i da primate hitne intervencije. | Spremljeni su datum nedostupnosti i oznaka hitnih intervencija. |
| M3 | U Zaprešiću netko treba montirati stropnu lampu. Pronađite taj posao i pošaljite ponudu. | Ponuda je poslana (sudionik mora promijeniti lokaciju u filtru). |
| M4 | Predomislili ste se. Povucite tu ponudu. | Ponuda ima status „Povučena”. |

## Upitnik SUS

Sudionik ispunjava upitnik odmah nakon zadataka, prije razgovora. Za svaku tvrdnju bira broj od
1 (uopće se ne slažem) do 5 (potpuno se slažem) i ne preskače tvrdnje. Ako ne zna, bira 3.

| | Tvrdnja | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|---|
| 1 | Mislim da bih ovaj sustav rado često koristio/la. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 2 | Sustav mi je bio nepotrebno složen. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 3 | Sustav je jednostavan za korištenje. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 4 | Mislim da bi mi za korištenje ovog sustava trebala pomoć tehnički stručne osobe. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 5 | Različite funkcije sustava dobro su povezane u cjelinu. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 6 | U sustavu ima previše nedosljednosti. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 7 | Pretpostavljam da bi većina ljudi vrlo brzo naučila koristiti ovaj sustav. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 8 | Sustav je vrlo nespretan za korištenje. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 9 | Dok sam koristio/la sustav, osjećao/la sam se vrlo sigurno. | ☐ | ☐ | ☐ | ☐ | ☐ |
| 10 | Morao/la sam naučiti puno stvari prije nego što sam mogao/la početi koristiti sustav. | ☐ | ☐ | ☐ | ☐ | ☐ |

Tvrdnje su prijevod izvornog upitnika (Brooke, 1996). Neparne tvrdnje su pozitivne, a parne negativne,
pa se boduju različito. Izračun radi tablica SUS_rezultati.xlsx.

## Kratki razgovor nakon upitnika

1. Što vam je bilo najteže ili najmanje jasno?
2. Biste li vjerovali ponudi majstora kojeg ne poznajete? Što vam je pomoglo da odlučite?
3. Što vam je nedostajalo?

Odgovori se bilježe ukratko u list *Sudionici*, stupac „Komentari”.

## Literatura za metodu

- Brooke, J. (1996). SUS: A „quick and dirty” usability scale. U: Jordan, P. W. i sur. (ur.), *Usability Evaluation in Industry*. Taylor & Francis, str. 189–194.
- Bangor, A., Kortum, P. i Miller, J. (2009). Determining what individual SUS scores mean: Adding an adjective rating scale. *Journal of Usability Studies*, 4(3), 114–123.
- Sauro, J. i Lewis, J. R. (2016). *Quantifying the User Experience*, 2. izd. Morgan Kaufmann (ljestvica ocjena A–F za SUS).
- Nielsen, J. i Landauer, T. K. (1993). A mathematical model of the finding of usability problems. *Proceedings of INTERCHI '93*, 206–213.
