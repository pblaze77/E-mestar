# ERez

Web platforma koja povezuje klijente kojima trebaju manji kućanski popravci s majstorima.

- **Backend:** ASP.NET Core 10 Web API, Entity Framework Core, PostgreSQL, JWT autentikacija s ulogama (klijent, majstor)
- **Frontend:** React 18 + TypeScript (Vite), React Router, TanStack Query
- **Mobilna aplikacija:** React Native (Expo SDK 58), React Navigation, isti REST API
- **Testovi:** xUnit (jedinični testovi poslovnih pravila i integracijski testovi API-ja), Coverlet za pokrivenost
- **Pokretanje:** Docker Compose (PostgreSQL, API, Nginx s frontendom)

## Pokretanje kroz Docker

```bash
docker compose up --build
```

- web aplikacija: http://localhost:8080 ili https://localhost:8443
- API i Swagger: http://localhost:5080/swagger

Instalacija alata, provjere i česti problemi na Windowsu opisani su u [docs/postavljanje-windows.md](docs/postavljanje-windows.md).

Za HTTPS u razvoju Nginx pri prvom pokretanju sam stvara samopotpisani certifikat (sprema se u Docker volumen `certs`).
Preglednik zato prikaže upozorenje, koje treba jednom prihvatiti. Ako se aplikaciji pristupa s drugog uređaja,
njegova adresa dodaje se u certifikat varijablom `CERT_HOSTS` (npr. `CERT_HOSTS=192.168.1.9`), uz `docker compose down -v`.

U razvojnom načinu baza se puni demo podacima. Lozinka svih demo računa je `Lozinka123!`:

| Račun | Uloga |
|---|---|
| admin@primjer.hr | administrator (provjera majstora, recenzije, statistika) |
| ana.horvat@primjer.hr | klijent |
| petra.maric@primjer.hr | klijent |
| marko.kovac@primjer.hr | majstor |
| ivan.babic@primjer.hr | majstor |
| tomislav.peric@primjer.hr | majstor |

Demo podaci upisuju se samo u praznu bazu. Ako je baza nastala sa starijom verzijom, obrišite je i pokrenite ponovno
(briše sve podatke u lokalnoj bazi):

```bash
docker compose down -v
docker compose up --build
```

U produkciji se administrator stvara iz varijabli `Admin__Email` i `Admin__Password`; kroz registraciju to nije moguće.

## Produkcija (HTTPS)

```bash
docker compose -p erez-prod -f docker-compose.yml -f docker-compose.prod.yml up --build -d
```

Datoteka `docker-compose.prod.yml` traži varijable `DB_PASSWORD`, `JWT_KEY` (barem 32 znaka), `ADMIN_EMAIL`,
`ADMIN_PASSWORD` i `CERTS_DIR` (mapa s `fullchain.pem` i `privkey.pem`, npr. iz Let's Encrypta). Postavlja sljedeće:

- Nginx sluša na portovima 80 i 443. HTTP samo preusmjerava na HTTPS (osim putanje `/.well-known/acme-challenge/`
  za obnovu certifikata).
- Šalje se zaglavlje HSTS, pa preglednik stranicu dalje otvara samo preko HTTPS-a.
- Dopušteni su TLS 1.2 i 1.3.
- Baza i API nisu dostupni izvana, nego samo kroz Nginx.
- Demo podaci se ne upisuju, a Swagger je isključen.
- Bez certifikata Nginx se ne pokreće. API se ne pokreće sa zadanim ili prekratkim JWT ključem.

Refresh kolačić preko HTTPS-a dobiva oznaku `Secure`. Mobilna aplikacija u produkciji koristi
`EXPO_PUBLIC_API_URL=https://vasa-domena.hr`.

## Kontinuirana integracija

Radni tok `.github/workflows/ci.yml` pokreće se na svaki push i pull request:

| Posao | Što provjerava |
|---|---|
| backend | build, provjera da je za svaku promjenu modela napravljena migracija, svi testovi nad PostgreSQL-om, izvještaj o pokrivenosti (sažetak na stranici izvođenja, HTML kao artefakt) |
| web | ESLint, TypeScript i Vite build |
| mobile | TypeScript i Android bundle (Expo) |
| docker | gradi i pokreće cijeli sustav te provjerava HTTP, HTTPS, sigurnosna zaglavlja i prijavu, a zatim izvodi prihvatne testove |

Dependabot (`.github/dependabot.yml`) jednom mjesečno otvara pull requestove s novim verzijama paketa. Pakete čiju verziju
određuje Expo ne dira, nego se oni nadograđuju naredbom `npx expo install --fix` u mapi `mobile`.

## Funkcije povjerenja i transparentnosti cijena

- **Dostupnost majstora:** radni dani, primanje hitnih intervencija i razdoblje nedostupnosti. Pretraga majstora filtrira po danu (`availableOn`), hitnosti (`urgent`) i provjerenim profilima (`verifiedOnly`).
- **Cjenik:** majstor objavljuje stavke (naziv, jedinica, cijena) za usluge koje nudi.
- **Uobičajeni raspon cijena:** `GET /api/prices/range` računa medijan i kvartile iz dosadašnjih ponuda za istu vrstu posla u istom mjestu (ili na cijeloj platformi ako u mjestu nema barem 3 ponude). Klijent uz svaku ponudu vidi je li ispod, unutar ili iznad uobičajenog raspona.
- **Provjera majstora:** majstor šalje naziv obrta ili tvrtke i OIB (bilo kojih 11 znamenki; kontrolna znamenka se ne provjerava), a administrator zahtjev odobrava ili odbija s obrazloženjem. Odobrenu oznaku može poslije ukinuti, a majstor tada može poslati novi zahtjev. Odobrenje, odbijanje (s razlogom) i ukidanje majstoru stižu kao obavijest u otvorenoj aplikaciji i e-mailom.
- **Odgovor na recenziju:** majstor na svojem profilu može objaviti jedan javni odgovor na svaku recenziju, urediti ga i izbrisati (`PUT` i `DELETE /api/contractors/reviews/{id}/reply`). Vidi se ispod recenzije i na klijentovu zahtjevu, a skriva se zajedno s recenzijom.
- **Moderiranje recenzija:** administrator može sakriti recenziju uz razlog; skrivena recenzija ne ulazi u prosječnu ocjenu.

## Tijek posla i obavijesti

- **Uređivanje zahtjeva:** dok je zahtjev otvoren, klijent može promijeniti naslov, opis i hitnost (`PUT /api/jobs/{id}`). Obavijest u aplikaciji dobivaju majstori čija ponuda čeka i majstor kojem je zahtjev upućen. Vrsta usluge i grad ne mijenjaju se jer su prema njima majstori već obaviješteni.
- **Adresa:** klijent uz zahtjev upisuje ulicu i kućni broj, a dok je zahtjev otvoren ili u izvršenju može ih promijeniti (`PUT /api/jobs/{id}/address`). Osim njega adresu vidi samo majstor čija je ponuda prihvaćena; ostali vide grad. Nakon otkazivanja više je ne vidi ni on.
- **Obavijest o novom poslu:** kad klijent objavi zahtjev, majstori koji nude tu uslugu i rade u tom gradu dobivaju obavijest u otvorenoj aplikaciji i e-mail. E-mail mogu isključiti u postavkama (`jobEmails`). Poruke se šalju u pozadini, a red čekanja je u memoriji, pa se neposlane gube ako se API ponovno pokrene.
- **E-mail o ponudi:** klijentu uz obavijest u aplikaciji stiže i e-mail s majstorom, cijenom i terminom dolaska. Isključuje ga istom postavkom (`jobEmails`).
- **Zahtjev jednom majstoru:** s profila majstora klijent šalje zahtjev koji vidi samo on (`contractorProfileId` pri objavi). Majstor ga vidi na vrhu stranice „Poslovi” (`GET /api/jobs/direct`), šalje ponudu ili ga odbija (`POST /api/jobs/{id}/decline`), a klijent ga u svakom trenutku može objaviti svima (`/publish`).
- **Usluga „Ostalo”:** klijent u zahtjevu i majstor u profilu upisuju o čemu je riječ (`otherService`, do 60 znakova), pa se prikazuje npr. „Ostalo: Bravar”. Pretraga i obavijesti i dalje idu po kategoriji „Ostalo”.
- **Termin:** majstor uz ponudu navodi kada može doći (`visitAt`), a prihvaćanjem ponude to postaje dogovoreni termin. Dok je posao u izvršenju, obje strane mogu predložiti drugi (`POST /api/jobs/{id}/visit`), a stari vrijedi dok druga strana ne potvrdi novi (`/visit/confirm`) ili ga ne odbije (`/visit/decline`). Majstor sve dogovorene poslove vidi po danima na stranici „Moji termini”. Aplikacije traže adresu i termin, a u API-ju su neobavezni.
- **Otkazivanje zahtjeva:** klijent može otkazati otvoren zahtjev ili zahtjev u izvršenju (`POST /api/jobs/{id}/cancel`, razlog nije obavezan). Ponude koje čekaju odluku odbijaju se, a majstori dobivaju obavijest.
- **Povlačenje ponude:** majstor može povući ponudu dok klijent nije odlučio (`POST /api/offers/{id}/withdraw`). Na istom zahtjevu poslije može poslati novu. Sve svoje ponude vidi na stranici „Moje ponude” (`GET /api/offers/mine`).
- **Uređivanje ponude:** dok klijent nije odlučio, majstor može promijeniti cijenu, termin i napomenu (`PUT /api/offers/{id}`). Klijent dobiva obavijest u aplikaciji, a uz ponudu piše kada je promijenjena. Pri prihvaćanju se šalje vrijeme ponude koju klijent vidi (`seenAt`), pa se izmjena koju nije vidio ne može prihvatiti (409).
- **Poruke:** klijent i majstor mogu pisati tek nakon prihvaćene ponude, i kad je posao završen. Razgovor je od prihvaćanja na popisu obje strane, i dok nema poruka, a iznad poruka uvijek stoje naslov posla i cijena. Stari razgovori bez prihvaćene ponude mogu se samo čitati. Stranica „Poruke” (`GET /api/messages`) prikazuje razgovore, najnovije prve, s brojem nepročitanih poruka u svakom. Ukupan broj nepročitanih vraća `GET /api/messages/unread`.
- **Pristup zahtjevu i ponudama:** zahtjev vide njegov autor, administrator i majstori: svi dok je otvoren, a poslije samo oni koji su poslali ponudu ili poruku. Sve ponude vide autor i administrator, a majstor samo svoju. Drugi klijenti nemaju pristup.
- **Obavijesti u stvarnom vremenu:** SignalR hub `/hubs/notifications` šalje obavijesti o novom poslu, odbijenom zahtjevu, novoj ponudi, prihvaćenoj ili odbijenoj ponudi, otkazanom ili završenom poslu, promjeni adrese, prijedlogu i potvrdi termina, novoj poruci i ishodu provjere profila. Web i mobilna aplikacija tada osvježavaju pogođene podatke, a iz obavijesti se otvara ono na što se odnosi. Nginx prosljeđuje `/hubs/` s WebSocket zaglavljima.

## Fotografije kvara

- Klijent uz zahtjev može dodati do 3 fotografije, pri objavi ili kasnije dok je zahtjev otvoren (`POST /api/jobs/{id}/photos`, `DELETE /api/photos/{id}`). Majstor ih vidi u popisu poslova prije slanja ponude.
- Web i mobilna aplikacija prije slanja smanjuju sliku na najviše 1600 px i pretvaraju je u JPEG. Mobilna aplikacija može otvoriti kameru ili galeriju.
- API prima samo JPEG do 5 MB i 4096 x 4096 px. Provjerava strukturu datoteke, a ne naziv ili zaglavlje, i uklanja EXIF, XMP i komentare (`JpegSanitizer`), jer fotografije s mobitela mogu sadržavati GPS lokaciju.
- Fotografija se ne može otvoriti bez prijave. Vide je vlasnik zahtjeva, administrator i majstori: svi dok je zahtjev otvoren, a nakon toga samo oni koji su poslali ponudu ili poruku. Popisi učitavaju umanjenu inačicu (`/api/photos/{id}/small`), koju poslužitelj izradi i spremi pri prvom traženju.
- Zadnji viđeni popisi (poslovi, zahtjevi, ponude, razgovori, majstori) pamte se u pregledniku odnosno na mobitelu najviše jedan dan, da se pri otvaranju vide odmah. Među njima su i adrese dogovorenih poslova. Sadržaj razgovora, profili i fotografije se ne pamte, a odjava briše sve.
- Slike se čuvaju u PostgreSQL-u (tablica `JobPhotos`, stupac `bytea`), pa ih obuhvaća sigurnosna kopija baze i brišu se zajedno sa zahtjevom.

## Slike radova i slike uz recenziju

- Majstor na profil može dodati do 12 slika prijašnjih radova (`POST /api/contractors/me/works`), svaku s opisom do 80 znakova koji nije obavezan (`PUT` i `DELETE /api/contractors/me/works/{id}`). Klijent ih vidi ispod opisa majstora, a bez slika odjeljka nema.
- Klijent uz ocjenu može dodati do 3 slike završenog rada (`POST /api/contractors/reviews/photos`). Recenzija i slike šalju se jednim zahtjevom: ako je ijedna slika neispravna, ne sprema se ništa. Poslije se ne mogu dodati ni mijenjati, a majstor ih ne može obrisati.
- Ove su slike javne kao i profil, pa se čitaju bez prijave (`GET /api/works/{id}`, `GET /api/reviews/photos/{id}`, uz `/small` za umanjene). Slike skrivene recenzije vidi samo administrator.
- Ograničenja i uklanjanje lokacije isti su kao kod fotografija kvara. Čuvaju se u tablicama `WorkPhotos` i `ReviewPhotos`.
- Kad klijent izbriše račun, njegove se slike uz recenzije brišu, jer mogu prikazivati njegov dom. Ocjena i komentar ostaju.

## Slike u razgovoru

- Iz mobilne aplikacije uz poruku se mogu poslati najviše 3 slike, s tekstom ili bez njega (`POST /api/jobs/{id}/messages/photos`). Web ih samo prikazuje.
- Poruka i slike šalju se jednim zahtjevom: ako je ijedna slika neispravna, ne sprema se ništa. Ograničenja i uklanjanje lokacije isti su kao kod fotografija kvara.
- Sliku (`GET /api/messages/photos/{id}`) vide samo pošiljatelj i primatelj, a ne i administrator. Čuva se u tablici `MessagePhotos` i briše zajedno s porukom.
- Poruka bez teksta na popisu razgovora i u obavijesti piše kao „Slika” ili „Slike (2)”.

## Statistika za administratora

Stranica „Statistika” (`GET /api/admin/statistics?days=7|14|30`) prikazuje broj zahtjeva, ponuda i završenih poslova, udio zahtjeva
koji su dobili ponudu, prosječno vrijeme do prve ponude, graf zahtjeva po danima i pregled po vrsti usluge s medijanom cijene.

- Svi pokazatelji odnose se na zahtjeve objavljene u odabranom razdoblju i ponude poslane na njih. Dan se računa po zagrebačkom vremenu.
- Povučene ponude se ne broje. Ako majstor povuče ponudu i pošalje novu, računa se vrijeme nove ponude.
- Medijan cijene prikazuje se kad za uslugu postoje barem tri ponude.

## Potvrda e-maila

Nakon registracije i pri svakoj promjeni adrese korisnik dobiva kod od šest znamenki koji upisuje u aplikaciju. Kod vrijedi
30 minuta i dopušta 10 pokušaja, a novi se može zatražiti nakon 30 sekundi. Nova adresa zamjenjuje staru tek kad je potvrđena.

- Klijent bez potvrđenog e-maila ne može objaviti zahtjev. Majstor ne može ništa osim upravljati svojim računom i ne prikazuje se na popisu majstora.
- Bez dodatnih postavki poruke ne izlaze s računala, nego ih prima testni sandučić na http://localhost:8025.
- Za stvarno slanje kopirajte `.env.primjer` u `.env`, upišite podatke Gmail računa i pokrenite `docker compose up -d`.
- Za testiranje s izmišljenim adresama navedite njihove domene u `EMAIL_TEST_DOMAINS` (npr. `primjer.hr,test.hr`). Kodovi za njih tada stižu na račun pošiljatelja, s adresom u naslovu. U produkciji je to uvijek isključeno.

## Brisanje računa

Klijent i majstor u postavkama mogu trajno izbrisati račun (`DELETE /api/auth/me`), uz potvrdu. Potvrda o brisanju stiže e-mailom, a ista adresa može se odmah ponovno registrirati, s praznim računom.

- Brišu se profil, slike, zahtjevi, ponude, razgovori, recenzije o majstoru, zahtjevi za provjeru i sesije. Razgovori nestaju i drugoj strani.
- Kad se izbriše majstor, njegov posao u izvršenju ponovno se otvara, a ponude koje su zbog njega bile odbijene vraćaju se na čekanje. Klijent dobiva obavijest.
- Kad se izbriše klijent, recenzije koje je napisao ostaju majstorima s potpisom „Anonimni korisnik”, bez njegovih slika i bez veze s njim i s poslom. Majstori s aktivnom ponudom dobivaju obavijest.
- Administratorski račun ne može se izbrisati.

## Lozinka

Korisnik u postavkama mijenja lozinku uz trenutačnu, a zaboravljenu postavlja kodom koji stiže na njegov e-mail (web i mobilna aplikacija).

- Kod za novu lozinku ima osam znamenki, vrijedi 30 minuta i dopušta 5 pokušaja. Stroži je od koda za potvrdu e-maila jer pogođen kod znači preuzet račun.
- Odgovor na zahtjev za kod isti je i kad račun s tom adresom ne postoji.
- Nova lozinka odjavljuje sve ostale uređaje. Njihov pristupni token vrijedi još najviše 15 minuta.

## Sigurnost prijave

- Pristupni JWT vrijedi 15 minuta (`Jwt:AccessTokenMinutes`). Refresh token vrijedi 14 dana i mijenja se pri svakoj obnovi (rotacija). U bazi se čuva samo njegov SHA-256 sažetak. Ako netko ponovno upotrijebi već zamijenjeni token, a njegova je zamjena već iskorištena, opozivaju se sve sesije tog korisnika. Ako zamjena još nije iskorištena, odgovor vjerojatno nije stigao zbog prekida veze, pa se izdaje nova, a stara prestaje vrijediti. Javi li se poslije netko i s njom, opozivaju se sve sesije.
- Web aplikacija refresh token dobiva u HttpOnly kolačiću `erez_refresh` (SameSite=Strict, putanja `/api/auth`), a pristupni token drži samo u memoriji. Mobilna aplikacija šalje zaglavlje `X-Client: mobile`, token dobiva u tijelu odgovora i sprema ga u SecureStore.
- Pogrešne lozinke ne zaključavaju račun. Protiv programa koji pogađaju lozinke prijava i registracija ograničene su na 100 zahtjeva u minuti po IP adresi (`RateLimiting:AuthPerMinute`).
- `POST /api/auth/logout` opoziva trenutnu sesiju, a `POST /api/auth/logout-all` sve sesije korisnika.
- Izvan razvojnog načina API se ne pokreće ako `Jwt:Key` nije postavljen na vlastiti ključ od barem 32 znaka.

## Mobilna aplikacija

```bash
cd mobile
npm install
copy .env.example .env      # upišite IP adresu računala
npx expo start
```

Aplikaciju otvorite u Expo Go na mobitelu (skeniranjem QR koda). Mobitel i računalo moraju biti na istoj mreži,
a Windows vatrozid mora propustiti port 5080. Mobilna aplikacija pokriva registraciju, klijenta (zahtjevi s fotografijama, ponude s rasponom cijena,
pretraga majstora, poruke sa slikama) i majstora (poslovi u blizini, slanje ponude, uređivanje opisa, usluga, cjenika i dostupnosti,
zahtjev za provjeru profila, popis onoga što profilu nedostaje) i administratora (provjere majstora, recenzije, statistika, popis majstora).

## Lokalni razvoj

```bash
docker compose up -d db
cd backend/ERez.Api && dotnet run --urls http://localhost:5080
cd frontend && npm install && npm run dev   # http://localhost:5173
```

## Straničenje

Popis poslova, popis majstora, popis razgovora i poruke u razgovoru API vraća u dijelovima, u obliku `{ items, hasMore }`.
Poslovi, majstori i razgovori imaju i `total` (ukupan broj), prema kojem se prikazuju brojevi stranica: 12 stavki na webu, 10 na mobitelu.
Zadano je 20 stavki, a parametrom `take` može se zatražiti najviše 50.

| Ruta | Parametar za sljedeći dio |
|---|---|
| `GET /api/jobs` | `skip`: broj preskočenih poslova |
| `GET /api/jobs/{id}/messages?withUserId=…` | `beforeId`: Id najstarije prikazane poruke (prvo stižu najnovije) |
| `GET /api/messages` | `skip`: broj preskočenih razgovora |
| `GET /api/contractors` | `skip`: broj preskočenih majstora |

## Testovi i pokrivenost

Integracijski testovi koriste zasebnu bazu `erez_test` na istom PostgreSQL poslužitelju.

```bash
cd backend/ERez.Tests
dotnet test --collect:"XPlat Code Coverage" -- DataCollectionRunSettings.DataCollectors.DataCollector.Configuration.ExcludeByFile="**/Migrations/*.cs"
reportgenerator -reports:"TestResults/*/coverage.cobertura.xml" -targetdir:coverage -reporttypes:Html
```

Bez automatski generiranih migracija pokrivenost je 96,8 % linija i 84,0 % grananja (119 testova).

Prihvatni testovi (Playwright, 29 scenarija) opisani su u [docs/testiranje/prihvatni-testovi.md](docs/testiranje/prihvatni-testovi.md),
a plan testiranja s korisnicima i upitnik SUS u [docs/testiranje/testiranje-s-korisnicima.md](docs/testiranje/testiranje-s-korisnicima.md).

## Struktura

```
backend/ERez.Api       kontroleri, servis poslovnih pravila, EF Core model i migracije
backend/ERez.Tests     xUnit testovi
frontend               React aplikacija
mobile                 React Native (Expo) aplikacija
frontend/nginx         Nginx konfiguracija (HTTP/HTTPS, proxy za API i SignalR)
docker-compose.yml     baza, API i web (razvoj)
docker-compose.prod.yml produkcijske postavke
.github/workflows      CI
e2e                    prihvatni testovi (Playwright)
docs/testiranje        kriteriji prihvaćanja, plan testiranja s korisnicima, tablica za SUS
```
