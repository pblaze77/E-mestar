# Sažetak promjena

Stanje: 2. siječnja 2027.

Projekt je prebačen s .NET 8 na .NET 10, a web aplikacija na Vite 8 i React Router 7. Nova su dva
ponašanja: dugi se popisi učitavaju u dijelovima, a mobilna aplikacija sama obnavlja istekli token pri prikazu
fotografija. Svi testovi prolaze.

## Verzije

| Dio | Prije | Sada |
|---|---|---|
| .NET (API, testovi, Docker, CI) | 8 | 10 |
| ASP.NET Core i EF Core paketi | 8.0.11 | 10.0.16 |
| Npgsql za EF Core | 8.0.11 | 10.0.4 |
| Swashbuckle (Swagger) | 6.6.2 | 10.3.1 |
| xUnit | 2.4.2 | 2.9.3 |
| Vite | 5 | 8 |
| React Router | 6 | 7 |
| `@vitejs/plugin-react` | 4 | 6 |
| ESLint (web) | 9 | 10 |
| TypeScript (web) | 5.6 | 6.0 |

## Backend

- Zahtjev ima način plaćanja (`paymentMethod`), zasad samo `Cash` (gotovina). Migracija ga upisuje i na postojeće zahtjeve.
- Demo majstori Marko, Ivan i Tomislav sada su u Splitu, a u Zagrebu su tri nova: Hrvoje Novak, Dario Knežević i Goran Šarić.
- `Program.cs` je prilagođen novim verzijama: postavke Swaggera i popis mreža kojima API vjeruje iza proxyja.
- Paket `Microsoft.Bcl.Cryptography` izričito je postavljen na 10.0.16 zbog sigurnosne ispravke (GHSA-jhxf-6qff-p2jg).
- U dva testna razreda ispravljene su samo oznake za vrijednosti koje mogu biti `null`. Što testovi provjeravaju nije mijenjano.
- Shema u `launchSettings.json` učitava se preko HTTPS-a, pa VS Code više ne prikazuje upozorenje.

- Popis poslova, popis majstora, popis razgovora i poruke u razgovoru vraćaju se po 20 stavki. Odgovor tih ruta više nije obična lista, nego `{ items, hasMore }`, pa stariju mobilnu aplikaciju treba ponovno učitati.
- Nova ruta `GET /api/messages/unread` vraća ukupan broj nepročitanih poruka, i za razgovore koji još nisu učitani.

- Od dviju istodobnih radnji nad istim zahtjevom ili ponudom prolazi jedna, a druga dobiva 409 s objašnjenjem. Status zahtjeva i ponude je zato oznaka istodobnosti (bez migracije).
- Izgubljen odgovor pri obnovi sesije više ne odjavljuje korisnika; pravila su u README-u.
- Majstor kojem je zahtjev upućen dobiva obavijest i kad ga klijent otkaže, objavi svima ili izbriše račun.
- Nova ruta `PUT /api/offers/{id}` uređuje ponudu koja čeka odluku, a prihvaćanje prima `seenAt`, da klijent ne prihvati cijenu koju nije vidio. Migracija `OfferChanges` dodaje vrijeme izmjene i prihvaćanja ponude.
- Poruke su moguće samo uz prihvaćenu ponudu, za obje strane. Posao u izvršenju je među razgovorima i dok nema poruka.
- Zahtjev ima polje `canReview`: istinito je klijentu dok završen posao čeka ocjenu, a majstor još ima račun.
- Prošli datum nedostupnosti više se ne vraća, pa ne stoji na profilu i ne sprječava spremanje.
- Znakovi `%`, `_` i `\` u pretrazi poslova i mjesta traže se doslovno. Prije su vrijedili kao zamjenski znakovi, pa je `%` vraćao sve.
- Majstor koji je klijentu pisao, a nije poslao ponudu, i nakon zatvaranja zahtjeva vidi njegove fotografije, kao i sam zahtjev.
- Fotografije imaju umanjenu inačicu (kraća strana 360 px) na `/api/photos/{id}/small` i `/api/messages/photos/{id}/small`. Izrađuje je paket SkiaSharp pri prvom traženju, pa vrijedi i za stare fotografije. Migracija `SmallPhotos` dodaje joj stupac.
- Majstor na profilu ima do 12 slika prijašnjih radova s kratkim opisom, a klijent uz recenziju može dodati do 3 slike završenog rada (web i mobilna aplikacija). Nove su rute u README-u, a tablice dodaje migracija `WorkAndReviewPhotos`.

## Web aplikacija

- „Poslovi” na širokom zaslonu imaju popis lijevo, a odabrani posao s fotografijama i obrascem za ponudu desno (`JobPane.tsx`). Otvoreni posao je u adresi (`?posao=`), a na uskom zaslonu zamjenjuje popis. Pomiče se samo stranica, a posao ostaje vidljiv uz popis.
- Kad poslužitelj ne odgovara, prikazuje se „Nema veze s poslužiteljem” umjesto prijave, a stranica se sama otvori kad se veza vrati. Obavijesti uživo spajaju se dok ne uspiju.
- Majstor na kartici ponude ima „Uredi ponudu” i „Povuci ponudu”, a klijent vidi kada je ponuda promijenjena (web i mobilna aplikacija).
- Gumb za poruke pojavljuje se tek uz prihvaćenu ponudu. U razgovoru ispod imena uvijek stoje naslov posla i cijena (web i mobilna aplikacija).
- Majstor svoj profil otvara klikom na ime u zaglavlju, a na uskom zaslonu na sliku, pa „Profil” više nije u izborniku. Na uskom zaslonu profil ima strelicu za povratak i „Postavke” gore desno, kao u mobilnoj aplikaciji.
- Prijava drugog računa u drugoj kartici vidi se i u prvoj, a započeta radnja prijašnjeg korisnika ne izvršava se pod novim računom.
- Upisano u jedan zahtjev ili ponudu ne prelazi na drugi, a dvostruki Enter šalje jednu poruku.
- Majstor na „Poslovima” bira Zagreb ili Split umjesto upisivanja mjesta (web i mobilna aplikacija).
- Potvrda o poslanoj ponudi stoji uz taj posao (web i mobilna aplikacija).
- Prijava, registracija i novi zahtjev imaju isti izgled i korake kao mobilna aplikacija. Tipka za natrag u pregledniku vraća jedan korak, a upisano ostaje.
- Web i mobilna aplikacija imaju vlastitu ikonu: slovo M od zidarskog metra.
- Uz uslugu „Ostalo” klijent i majstor upisuju o kojoj je usluzi riječ, a druga strana to vidi (web i mobilna aplikacija).
- Klijent uz zahtjev upisuje adresu, a majstor uz ponudu dan i sat dolaska (web i mobilna aplikacija). Adresu vidi samo majstor čija je ponuda prihvaćena. Obje strane mogu predložiti drugi termin, koji vrijedi kad ga druga strana prihvati.
- Majstor dobiva obavijest i e-mail kad se objavi posao za njegovu uslugu u njegovu gradu. E-mail može isključiti u postavkama.
- Majstor može javno odgovoriti na svaku recenziju, jednim odgovorom koji poslije može urediti ili izbrisati. O novoj recenziji dobiva obavijest u aplikaciji, a klijent o odgovoru.
- Klijent može urediti naslov, opis i hitnost otvorenog zahtjeva, i izravno s popisa (ikona olovke). Majstori koji su već poslali ponudu dobivaju obavijest.
- Klijent dobiva e-mail kad mu majstor pošalje ponudu, s cijenom i terminom dolaska. Može ga isključiti u postavkama.
- Klijent s profila majstora može poslati zahtjev samo njemu. Ako ga majstor odbije, klijent ga jednim dodirom objavljuje svima.
- Majstor na novoj stranici „Moji termini” vidi dogovorene poslove po danima, s adresom koja otvara kartu. U mobilnoj aplikaciji to je nova kartica u donjoj traci.
- Klijent nakon registracije bira grad (Zagreb ili Split), koji se pamti uz račun i vrijedi pri svakoj sljedećoj prijavi. Prema njemu vidi majstore i objavljuje zahtjeve, a mijenja ga u gornjoj traci. Administrator vidi majstore iz oba grada, uz filtar.
- Ispravljena je greška zbog koje je korisnik koji se prijavi odmah nakon otvaranja stranice mogao biti vraćen na prijavu.
- Polje za lozinku pri prijavi i registraciji ima ikonu oka kojom se lozinka prikazuje i skriva.
- Svaki razgovor počinje sistemskom porukom da se broj telefona šalje na vlastitu odgovornost (web i mobilna aplikacija).
- Uz ponude više nema izbora između cijene i ocjene. Ponude su poredane od najniže cijene.
- Klijent i majstor u novim „Postavkama” mijenjaju ime, prezime, broj telefona, grad i e-mail (web i mobilna aplikacija). „Spremi” je dostupan tek kad se nešto promijeni. Broj ne vide drugi korisnici. U mobilnoj aplikaciji tamo je i odjava majstora.
- E-mail se potvrđuje kodom iz poruke, nakon registracije i pri svakoj promjeni. Bez potvrde klijent ne može slati zahtjeve, a majstor ne može koristiti aplikaciju.
- Lozinka se mijenja u postavkama, a zaboravljena postavlja kodom iz e-maila (web i mobilna aplikacija). Nova lozinka odjavljuje ostale uređaje.
- Pogrešne lozinke više ne zaključavaju račun.
- U postavkama se dodaje i profilna slika. Vidi se na popisu majstora, profilu, uz ponude i u razgovorima, a bez nje stoje inicijali.
- U novom zahtjevu bira se način plaćanja (zasad samo gotovina). Vide ga klijent na svojem zahtjevu i majstor uz posao i ponudu (web i mobilna aplikacija).
- Majstora se može potražiti po imenu, i bez kvačica (web i mobilna aplikacija).
- Poslovi, majstori i razgovori podijeljeni su na stranice s brojevima, a iznad popisa piše ukupan broj. Povratak s profila majstora ili iz razgovora otvara istu stranicu.
- U razgovoru postoji gumb „Starije poruke”. Razgovor se otvara na najnovijim porukama.
- ESLint je nadograđen s verzije 9 na 10, zajedno s dodacima. Lint više ne prikazuje ni greške ni upozorenja.
- Hookovi i pomoćne funkcije premješteni su iz datoteka s komponentama u `useAuth.ts`, `useRealtimeConnected.ts` i `prices.ts`.
- Prikaz fotografija i obrazac „Moj profil” uređeni su prema novim pravilima za React. Za korisnika rade isto kao prije.

- Pri registraciji se vrsta računa bira karticama „Trebam majstora” i „Ja sam majstor” (web i mobilna aplikacija).
- Sve tekstualne poveznice izgledaju isto (podebljane, podcrtane tek pod mišem) i imaju veću površinu za dodir, najmanje 36 px. Postavke su u sredini stranice, a tablica u statistici stane na zaslon širok 360 px.
- Na širokom zaslonu popis poruka i otvoreni razgovor stoje jedan do drugoga. „Moji termini” su raspored u redovima: dan je lijevo, a sat, usluga i adresa uz svaki posao, pa se datum više ne ponavlja.
- „Moj profil” ima kartice „Uređivanje” i „Pregled i recenzije”, obrazac podijeljen u cjeline i popis „Dovršite profil” kao na mobitelu. Majstor bez usluga na „Poslovima” dobiva uputu da ih odabere.
- Kad je ponuda prihvaćena, klijent na vrhu stranice zahtjeva vidi majstora, cijenu, termin i „Označi kao završeno”.
- Ispod 1024 px izbornik je traka s ikonama na dnu, kao u mobilnoj aplikaciji, a na širem zaslonu uvijek je u jednom redu (broj poruka piše se najviše kao „99+”).
- Kartice zahtjeva, poslova i ponuda imaju ikonu usluge, a zahtjevi i poslovi istaknutu oznaku „Hitno”. Kartica majstora pokazuje cijenu „od” i ocjenu u zvjezdicama.
- Uz ime u zaglavlju stoji profilna slika umjesto zelene točkice; na uskom zaslonu slika klijenta vodi u Postavke, a majstora na njegov profil.
- Prazne stranice imaju crtež, objašnjenje i gumb za sljedeći korak, kao na mobitelu. Dok se sadržaj učitava, na webu i na popisima u mobilnoj aplikaciji vide se sivi obrisi umjesto teksta ili kružića.
- Čim je posao označen završenim, na vrhu se pojavi ocjenjivanje s pet zvjezdica (web i mobilna aplikacija). Ocjena više nije unaprijed odabrana, a komentar nije obavezan.
- Pretraga na „Poslovima” šalje upit nakon kratke stanke u pisanju, a ne za svako slovo.
- Nginx datoteke aplikacije šalje sažete (gzip), a preglednik ih trajno čuva jer im se naziv mijenja sa sadržajem. Kod stranice učitava se kad zatreba, a ostale stranice iz izbornika dohvaćaju se u pozadini.
- Popisi i sličice učitavaju male fotografije, a cijela se dohvaća pri otvaranju (web i mobilna aplikacija).
- Poslana poruka vidi se odmah uz „Šalje se…”. Poruke se šalju redom, a neuspjela se vraća u polje (web i mobilna aplikacija).
- Zadnji viđeni popisi vide se odmah pri otvaranju, dok novi podaci stižu u pozadini; odjava ih briše (web i mobilna aplikacija, `cache.ts`).

## Mobilna aplikacija

- Profil majstora otvara se dodirom na sliku gore desno, sa svake kartice, pa donja traka ima četiri kartice umjesto pet. Profil ima strelicu za povratak, a „Postavke” su na njemu gore desno.
- „Poslovi” su popis jednako visokih redaka s malom fotografijom. „Pošalji ponudu” otvara obrazac preko popisa (`OfferSheet.tsx`), a dodir na redak cijeli posao (`JobScreen.tsx`).
- Fotografije se preko cijelog zaslona listaju povlačenjem, i kod klijenta i u razgovoru.
- Grad se na popisima poslova (majstor) i majstora (administrator), u novom zahtjevu, registraciji i postavkama bira iz popisa koji se otvara s dna zaslona, pa ostaje pregledan i kad gradova bude više. Gradovi su u `src/city.ts`, a na webu u `frontend/src/city.ts`.
- Dvostruki dodir na „Dalje” više ne objavljuje zahtjev bez provjere.
- Otvaranje bez veze čuva prijavu i samo nastavlja kad se veza vrati. Obavijest nestaje s odjavom.
- „Poslovi” prate grad iz postavki, a „Ponude” se osvježe odmah nakon slanja. Cijena s više od dvije decimale (npr. „1.200”) se ne prihvaća.
- Kad je ponuda prihvaćena, klijent na vrhu zaslona vidi majstora, cijenu, termin i „Označi kao završeno”, kao na webu.
- Uređivanje profila majstora podijeljeno je na cjeline: O meni, Usluge, Dostupnost i Cjenik. Popis pokazuje što je upisano, a svaka se cjelina uređuje i sprema na svojem zaslonu. „Dovršite profil” i „Poslovi” otvaraju odmah pravu cjelinu.
- Novi majstor na profilu ima popis „Dovršite profil” (usluge, cjenik, slika, provjera) s oznakom što je gotovo. Popis se ne može sakriti, nego ostaje dok sve nije gotovo (web i mobilna aplikacija); provjera je gotova čim je zahtjev poslan. Dodir otvara mjesto gdje se stavka ispunjava. Dok ne odabere usluge, na to ga upućuju i „Poslovi”.
- Novi zahtjev podijeljen je u četiri koraka: usluga, opis i slike, mjesto i vrijeme te pregled prije objave.
- Kartica majstora pokazuje okvirnu cijenu i broj recenzija, a niža je pa ih na zaslon stane više.
- Prijava ima novi izgled s presjekom kuće, a registracija je podijeljena u tri koraka: uloga, ime, e-mail i lozinka. Povratak na prethodni korak čuva upisano.
- Kod iz e-maila upisuje se u zasebna polja za svaku znamenku. Prazni popisi objašnjavaju što će se ondje pojaviti i nude idući korak.
- U razgovoru se uz poruku mogu poslati do tri slike, iz kamere ili galerije. Vide ih samo sudionici razgovora, a web ih prikazuje bez mogućnosti slanja.
- Administrator se može prijaviti i u mobilnoj aplikaciji: obrađuje zahtjeve za provjeru, skriva recenzije, gleda statistiku i pretražuje majstore iz oba grada.
- Klijent i majstor mogu u postavkama trajno izbrisati račun, uz potvrdu i e-mail o brisanju (web i mobilna aplikacija). Recenzije izbrisanog klijenta ostaju majstoru kao „Anonimni korisnik”.
- Majstor o odobrenju, odbijanju i ukidanju provjere dobiva i e-mail (web i mobilna aplikacija), a o ukidanju sada i obavijest u aplikaciji.
- Majstor i u mobilnoj aplikaciji uređuje opis, područje rada, usluge, cjenik i dostupnost te šalje zahtjev za provjeru profila i prati njegovo stanje.
- Klijent i majstor mogu otvoriti račun i u mobilnoj aplikaciji, s istim podacima kao na webu. Nakon registracije upisuju kod iz poruke, a klijent to može i odgoditi.
- Majstori, poslovi i razgovori i ovdje su podijeljeni na stranice s brojevima.
- Klijent i ovdje nakon registracije bira grad, koji se pamti, a mijenja ga dodirom na naziv grada u zaglavlju.
- Novi izgled: donja traka ima ikone, broj nepročitanih poruka stoji na ikoni, a „Novi zahtjev” je istaknut.
- Svaka vrsta usluge ima svoju ikonu i boju (`src/icons.tsx`). Plava boja označava ono što se može dodirnuti, a ne vrstu usluge ili status.
- Broj ponuda na popisu zahtjeva i cijena ponude su uočljiviji. „Otkaži zahtjev” premješten je na dno zaslona.
- Klijent odjavu ima na zaslonu „Moj račun”, a majstor u „Postavkama” na svom profilu.
- Razgovor prikazuje datume, a popis razgovora je bez kartica.
- Prihvaćanje i slanje ponude potvrđuje kratka vibracija (paket `expo-haptics`).
- Polje za lozinku pri prijavi ima ikonu oka kao i web. Ikona je crtana paketom `react-native-svg`.
- Poslovi, majstori, razgovori i starije poruke učitavaju se sami pri pomicanju popisa.
- Ako je token istekao dok je zaslon bio otvoren, aplikacija ga obnavlja i ponovno učitava fotografiju. Prije bi se prikazalo „Nije dostupna”.
- Kružić za osvježavanje prikazuje se samo kad korisnik povuče popis. Prije se palio i pri osvježavanju u pozadini, pa je pri promjeni zaslona znao ostati upaljen. Popis koji je bio povučen pri povratku na zaslon dobiva novi kružić i vraća se na vrh.
- Expo je na verziji 58.1.4. Paket `minimatch`, koji koristi Expov alat `@expo/fingerprint`, u `package.json` je (pod `overrides`) postavljen na 11.0.8 ili noviji, jer Expo još povlači verziju s dvije poznate ranjivosti. Kad Expo prijeđe na ispravljenu verziju, taj unos treba ukloniti. Iz istog je razloga `css-select`, koji koristi `react-native-svg`, postavljen na verziju 7, koja povlači ispravljene `css-what` i `domutils`.
- Dodir na obavijest otvara zahtjev, posao, razgovor ili karticu na koju se odnosi, a × je samo zatvara. Za poruku u već otvorenom razgovoru obavijest se ne prikazuje (i na webu).
- Na završenom zahtjevu piše „Ocijenite majstora” dok klijent ne pošalje ocjenu, a uz „Završeni” stoji narančasta točka (web i mobilna aplikacija).

## CI i Docker

- GitHub akcije su na novijim verzijama: `checkout` 7, `setup-node` 7, `setup-dotnet` 6 i `upload-artifact` 7.
- Upute za produkciju koriste zaseban naziv projekta (`-p erez-prod`), pa se produkcijski kontejneri i baza ne miješaju s razvojnima.

## Provjereno

| Provjera | Rezultat |
|---|---|
| Backend testovi | 173 od 173 |
| Prihvatni testovi (Playwright) | 42 od 42 |
| Web: lint i build | bez grešaka i upozorenja |
| Mobilna aplikacija: provjera tipova | bez grešaka |
| CI na GitHubu | sva četiri posla prolaze |

Obnova tokena za fotografije nema vlastiti automatski test i nije isprobana na mobitelu. Na mobitelu još nije isprobano ni
učitavanje popisa u dijelovima.

## Commitovi

| Commit | Datum | Opis |
|---|---|---|
| `f177a1d` | 16. 12. 2026. | Prvi commit: ERez na .NET 10 |
| `aec4d68` | 16. 12. 2026. | Web: nadogradnja na Vite 8 i React Router 7 |
| `b1ad00f` | 16. 12. 2026. | Mobilna aplikacija: obnova tokena pri učitavanju fotografija |
| `f4cf501` | 16. 12. 2026. | CI: novije verzije GitHub akcija |
| `e9b0e87` | 16. 12. 2026. | API: HTTPS adresa sheme u launchSettings.json |
