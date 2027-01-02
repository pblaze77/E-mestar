# Prihvatni testovi

Svaki zahtjev iz prijave teme ima barem jedan scenarij koji se izvodi kroz web sučelje, u stvarnom pregledniku
(Playwright, Chromium) i nad cijelim sustavom u Dockeru. Kod testova je u [e2e/tests/prihvatni.spec.ts](../../e2e/tests/prihvatni.spec.ts).
Ovaj dokument je radni materijal projekta, a ne tekst završnog rada.

## Zahtjevi i kriteriji prihvaćanja

| Zahtjev | Test | Zadano | Kada | Tada |
|---|---|---|---|---|
| Z1 Registracija i autentikacija | PT-01 | Posjetitelj nema račun | registrira se kao klijent i odabere grad, odjavi se i ponovno prijavi, pa promijeni grad | vidi stranicu „Moji zahtjevi”; grad se pamti i ne bira ponovno |
| | PT-02 | Postoji račun | prijavi se pogrešnom lozinkom | dobiva poruku o pogrešci i ostaje odjavljen |
| Z2 Profil izvođača s opisom usluga i cjenikom | PT-03 | Novi majstor nema podataka u profilu | upiše opis, odabere uslugu i doda stavku cjenika | podaci ostaju spremljeni, a klijent ih vidi na javnom profilu i odande može otvoriti obrazac za zahtjev |
| Z3 Objava i pretraga zahtjeva prema vrsti usluge i lokaciji | PT-04 | Klijent je prijavljen | objavi zahtjev | zahtjev je na njegovu popisu i uz njega stoji uobičajeni raspon cijena |
| | PT-05 | Postoji zahtjev za električara u Zagrebu | majstor filtrira po usluzi i gradu | vidi zahtjev samo kad oba filtra odgovaraju |
| | PT-15 | Klijent ima fotografiju kvara s upisanom lokacijom | priloži je uz novi zahtjev | majstor je vidi prije slanja ponude, lokacija je uklonjena, a drugi klijent nema pristup |
| | PT-36 | Klijent je na profilu majstora | pošalje zahtjev samo tom majstoru, a majstor ga odbije | majstor odmah dobije obavijest, drugi majstor zahtjev vidi tek kad ga klijent objavi svima |
| | PT-37 | Majstor je u postavkama | isključi e-mail o novim poslovima i spremi | izbor ostaje zapamćen i nakon ponovnog otvaranja |
| | PT-38 | Klijent ima otvoren zahtjev | majstor pošalje ponudu, a klijent poslije isključi e-mail o ponudama | klijentu stiže e-mail s naslovom zahtjeva, a isključeni izbor ostaje zapamćen |
| | PT-39 | Klijent ima otvoren zahtjev s jednom ponudom | promijeni naslov, opis i hitnost | promjena se vidi odmah, a majstor koji je poslao ponudu dobiva obavijest |
| Z4 Slanje ponuda i komunikacija | PT-06 | Postoji otvoren zahtjev | majstor pošalje ponudu, a klijent je prihvati i poslije označi posao završenim | klijent uz ponudu vidi usporedbu s uobičajenom cijenom i potvrđuje prihvaćanje, a majstor vidi oznaku „Ponuda poslana” i poslije status „Prihvaćena” |
| | PT-07 | Ponuda je prihvaćena i majstor ima otvoren razgovor | klijent pošalje poruku | poruka se majstoru prikaže bez osvježavanja stranice, a razgovor počinje jednom sistemskom porukom o slanju broja telefona |
| | PT-08 | Zahtjev ima dvije ponude | jedan majstor povuče ponudu, a klijent otkaže zahtjev | povučena ponuda nestaje s popisa, zahtjev je otkazan |
| | PT-35 | Zahtjev ima adresu, a ponuda termin | klijent prihvati ponudu, majstor predloži drugi termin, a klijent ga potvrdi | majstor adresu vidi tek nakon prihvaćanja, a stari termin vrijedi do potvrde novog |
| | PT-61 | Majstor je poslao ponudu, a klijent je gleda bez žive veze | majstor promijeni cijenu i napomenu, a klijent prihvati staru cijenu | klijent dobiva obavijest; prihvaćanje je odbijeno uz objašnjenje i prikazuje se nova ponuda, koju tada može prihvatiti |
| | PT-17 | Majstor je poslao ponudu novom klijentu | klijent prihvati ponudu, a majstor mu piše | prije prihvaćanja nitko ne može pisati; poslije je razgovor odmah na popisu obje strane, s naslovom posla i cijenom, a klijent vidi nepročitanu poruku i odgovara |
| | PT-41 | Majstor je iz mobilne aplikacije poslao sliku bez teksta | klijent na webu otvori „Poruke” i razgovor | na popisu piše „Slika”, a u razgovoru se slika vidi i može uvećati; gumba za slanje slika nema |
| | PT-42 | Majstor i klijent odabiru uslugu „Ostalo” | majstor u profilu upiše „Bravar”, a klijent u zahtjevu „Zamjena brave” | profil pokazuje „Ostalo: Bravar”, a majstor uz posao vidi „Ostalo: Zamjena brave” |
| | PT-43 | Klijent ispunjava novi zahtjev u koracima | vrati se tipkom za natrag u pregledniku, dvaput brzo klikne „Dalje” i ponovno učita stranicu | upisano ostaje pri povratku, pregled se ne preskače, a nakon učitavanja kreće se od prvog koraka |
| | PT-44 | Aplikacija je pokrenuta | korisnik otvori stranicu za prijavu | preglednik dobiva ikonu aplikacije |
| | PT-45 | Klijent ima dva razgovora | na širokom zaslonu otvori jedan, počne pisati i prijeđe na drugi; zatim suzi prozor | popis ostaje uz razgovor, nedovršena poruka ne prelazi u drugi razgovor; na uskom zaslonu vidi se ili popis ili razgovor |
| | PT-46 | Novi majstor nema usluga | na „Poslovima” otvori „Odaberi usluge”, odabere uslugu, pogleda pregled, vrati se, spremi, a zatim doda cjenik, sliku i zahtjev za provjeru | popis „Dovršite profil” broji gotove stavke i ne može se sakriti, pregled ne briše nespremljeno, a popis nestaje tek kad je sve gotovo |
| | PT-47 | Klijent je prihvatio jednu od dvije ponude | otvori zahtjev | majstor, cijena, termin i „Označi kao završeno” su na vrhu, a odbijena ponuda je pod „Ostale ponude” |
| | PT-48 | Klijent ima 120 nepročitanih poruka | otvara web na širinama od 1280 do 360 px | izbornik je uvijek u jednom redu i piše „99+”; na uskom zaslonu je traka na dnu i ne prekriva sadržaj |
| | PT-49 | Klijent ima hitan i običan zahtjev | pogleda svoje zahtjeve, pa majstore, i odabere uslugu | samo hitan zahtjev ima oznaku „Hitno”; kartica majstora pokazuje najnižu cijenu, a uz odabranu uslugu cijenu za nju |
| | PT-50 | Novi klijent i novi majstor nemaju ničega | otvore svoje stranice, a klijent potraži majstora kojeg nema | vide objašnjenje i gumb za sljedeći korak, „Ukloni filtre” vraća popis; dok se popis učitava vide se obrisi, a ne „(0)” |
| | PT-51 | Klijent je na uskom zaslonu | dodirne sliku u zaglavlju i doda profilnu sliku | otvaraju se Postavke, a nova slika odmah je i u zaglavlju |
| | PT-62 | Majstor je na uskom zaslonu na „Terminima” | dodirne sliku u zaglavlju, s profila otvori Postavke i vraća se strelicama | traka na dnu ima četiri kartice, a strelice vode na profil pa natrag na „Termine”; na širokom zaslonu strelica nema |
| | PT-63 | Korisnik je u razgovoru | pošalje dvije poruke prije odgovora poslužitelja, a zatim jednu koja ne uspije | obje se vide odmah i stignu redom, a neuspjela se vraća u polje |
| | PT-64 | Klijent je otvorio popis zahtjeva | ponovno otvori stranicu, pa se odjavi | popis se vidi prije provjere prijave; odjava ga briše, a drugi račun ga ne vidi |
| | PT-65 | Posao ima fotografiju | majstor otvori popis poslova | popis učitava umanjenu fotografiju; aplikacija se šalje sažeta i po stranicama |
| Z5 Ocjenjivanje i recenzije | PT-09 | Posao je završen | klijent ostavi ocjenu i komentar | recenzija je na profilu majstora, a obrazac se više ne nudi |
| | PT-52 | Posao s dvije ponude je u izvršenju | klijent ga označi završenim i ocijeni tipkovnicom, bez komentara | ocjenjivanje je na vrhu, ništa nije unaprijed odabrano i bez ocjene se ne može poslati |
| | PT-40 | Klijent je ocijenio majstora | majstor otvori obavijest i odgovori na recenziju, a poslije odgovor izbriše | klijent vidi odgovor na svojem zahtjevu i na profilu majstora dok nije izbrisan |
| | PT-66 | Novi majstor nema slika radova | doda pet slika i opis, a poslije jednu obriše | klijent na profilu vidi prve četiri pa sve, s opisom u uvećanom prikazu; bez slika odjeljka nema |
| | PT-67 | Posao je završen | klijent uz ocjenu doda dvije slike, a administrator sakrije recenziju | slike su uz recenziju na profilu majstora, a nakon skrivanja više nisu dostupne |
| Z6 Dostupnost i provjera izvođača | PT-10 | Majstori imaju različite radne dane | klijent filtrira po danu, hitnosti i provjeri | vidi samo majstore koji odgovaraju |
| | PT-11 | Novi majstor nije provjeren | pošalje podatke obrta, a administrator ih odobri i poslije ukine oznaku | na profilu piše da je provjeren, a nakon ukidanja da je oznaka ukinuta |
| Z7 Sigurnost | PT-12 | Aplikacija je otvorena preko HTTPS-a | klijent se prijavi | refresh kolačić je Secure, HttpOnly i SameSite=Strict, a tokena nema u pohrani preglednika |
| | PT-13 | Korisnik nije prijavljen ili nema ulogu | otvori zaštićenu stranicu ili pozove API | preusmjeren je, a API vraća 401 |
| | PT-14 | Postoji račun | dvanaest puta upiše pogrešnu lozinku, pa ispravnu | račun se ne zaključava i prijava uspijeva |
| | PT-18 | Ana ima zahtjev s ponudom | drugi klijent otvori njegovu adresu, a drugi majstor zatraži ponude | klijent dobiva poruku da nema pristup, a majstor ne vidi tuđu ponudu |
| | PT-34 | Klijent ima račun | u postavkama izbriše račun i ponovno se registrira istom adresom | račun i podaci su izbrisani, a novi račun je prazan |
| | PT-19 | API vraća pogrešku | majstor otvori popis poslova | vidi poruku o pogrešci, a ne prazan popis |
| Prekidi veze i istodobne radnje (nije u prijavi teme) | PT-53 | Klijent uređuje jedan zahtjev | iz obavijesti otvori drugi | drugi se otvara bez teksta prvoga |
| | PT-54 | Veza uživo ili poslužitelj kratko ne rade | klijent otvori stranicu | ostaje prijavljen, vidi da nema veze, a sve se samo nastavi |
| | PT-55 | Ana je prijavljena u jednoj kartici | u drugoj se prijavi majstor, a Anina sesija istekne | i prva kartica prikazuje majstorov račun |
| | PT-56 | Klijent piše poruku, a majstor ponudu | klijent dvaput pritisne Enter; majstor odustane od jedne ponude i pošalje drugu | poslana je jedna poruka, cijena se ne prenosi, a potvrda stoji uz posao |
| | PT-57 | Zahtjev je upućen samo jednom majstoru | klijent ga otkaže | majstoru odmah nestaje s popisa i stiže obavijest |
| | PT-58 | Majstor upisuje ponudu za posao s tri fotografije | pregledava fotografije, a u međuvremenu stigne noviji posao | vidi sve fotografije, a otvoreni posao i upisana cijena ostaju; na uskom zaslonu posao zamjenjuje popis |
| | PT-59 | Jedan je zahtjev završen i nije ocijenjen, a drugi je otkazan | klijent otvori svoje zahtjeve i ocijeni majstora | podsjetnik stoji samo na završenom i nestaje nakon ocjene |
| | PT-60 | Majstor je na stranici ponuda | stigne novi posao i poruke, a majstor otvori obavijest | otvara se baš taj posao ili razgovor; za poruku u otvorenom razgovoru nema obavijesti |
| Dugi popisi (nije u prijavi teme) | PT-20 | Postoji 25 poslova s istim naslovom | majstor lista stranice, pa promijeni pretragu | na stranici je 12 poslova, najnoviji su prvi, a promjena pretrage vraća na prvu stranicu |
| | PT-21 | Razgovor ima 25 poruka | klijent ga otvori i odabere „Starije poruke” | prvo vidi 20 najnovijih, a nakon učitavanja starijih ostaje na istom mjestu u razgovoru |
| | PT-22 | Klijent ima 22 razgovora s nepročitanim porukama | otvori „Poruke”, pa drugu stranicu i zadnji razgovor, i vrati se; zatim stigne nova poruka | na stranici je 12 razgovora, najnoviji su prvi; broj nepročitanih od početka obuhvaća sve razgovore i smanji se nakon otvaranja; povratak otvara drugu stranicu, a razgovor s novom porukom dolazi na vrh prve |
| Dodatno (nije u prijavi teme) | PT-16 | Postoje zahtjevi i ponude iz različitih razdoblja | administrator otvori statistiku i promijeni razdoblje | brojke odgovaraju razdoblju i rastu nakon novog zahtjeva i ponude, a klijent nema pristup |
| | PT-24 | Postoje majstori u Zagrebu i Splitu | klijent odabere Zagreb, pa ga promijeni u Split; administrator otvori majstore | klijent vidi samo majstore iz odabranog grada, a administrator iz oba, uz filtar po gradu |
| | PT-25 | Obnova sesije pri otvaranju stranice odgovara sporo | korisnik se prijavi prije nego što odgovor stigne | ostaje prijavljen |
| | PT-26 | U Splitu je više od 12 majstora | klijent otvori drugu stranicu, pa profil majstora, i vrati se | opet je na drugoj stranici, a promjena grada vraća na prvu |
| | PT-27 | Klijent je odabrao Split | upiše ime majstora bez kvačica, zatim ime majstora iz Zagreba, pa promijeni grad | nađe majstora i bez kvačica; majstor iz Zagreba prikaže se tek nakon promjene grada |
| | PT-28 | Klijent je prijavljen | objavi zahtjev s plaćanjem gotovinom, a majstor pošalje ponudu | „Plaćanje: gotovina” piše klijentu na popisu i detaljima zahtjeva, a majstoru među poslovima i u njegovim ponudama |
| | PT-29 | Klijent i majstor su prijavljeni | u postavkama upišu neispravan, pa ispravan broj telefona, i obrišu ga | neispravan broj se ne sprema, a ispravan ostaje nakon ponovnog učitavanja |
| | PT-30 | Majstor iz Zagreba je prijavljen | promijeni ime, prezime i grad te doda pa ukloni profilnu sliku | klijent u Splitu nalazi ga pod novim imenom i vidi sliku, a nakon uklanjanja inicijale |
| | PT-31 | Novi klijent i majstor nisu potvrdili e-mail | klijent otvori novi zahtjev, a majstor poslove, i upišu kod iz poruke | klijent može razgledati, ali ne i poslati zahtjev; majstor ne može dalje; nakon koda oboje mogu |
| | PT-32 | Klijent je prijavljen | u postavkama promijeni grad, zatim e-mail i upiše kod | „Spremi” radi samo uz promjenu; nova adresa vrijedi tek nakon potvrde, i za prijavu |
| | PT-33 | Klijent je prijavljen na dva uređaja | na prvom promijeni lozinku u postavkama, a na drugom zaboravljenu postavi kodom iz e-maila | prvi uređaj ostaje prijavljen, drugi se odjavi, a nakon koda vrijedi samo zadnja lozinka |
| | PT-23 | Postoji račun | pri prijavi klikne ikonu oka u polju lozinke, nastavi tipkati i ponovno je sakrije | lozinka se prikaže i sakrije, ikona se mijenja, a upisano ostaje |

Hashiranje lozinki ne vidi se kroz sučelje. Lozinke se spremaju BCrypt algoritmom (`AuthController`, `AuthService`).
Mobilna aplikacija nije obuhvaćena ovim testovima.

## Pokretanje

Testovi stvaraju račune i zahtjeve u bazi, pa nakon njih treba vratiti demo podatke (`docker compose down -v`).
Potreban je Node.js.

```powershell
$env:AUTH_RATE_LIMIT = '1000'      # testovi se mogu prijaviti više od 100 puta u minuti
docker compose up --build -d
cd e2e
npm ci
npx playwright install chromium
npx playwright test
npx playwright show-report
```

Testovi se izvode i u GitHub Actions (posao `docker`), a izvještaj se sprema kao artefakt `prihvatni-testovi`.

## Zadnje izvođenje

2. siječnja 2027., lokalno u Dockeru: prolazi svih 67 scenarija.

Prvo izvođenje (16. prosinca 2026.) otkrilo je pogrešku u aplikaciji (PT-03). Stranica „Moj profil” prikazivala je obrazac prije nego što su
podaci stigli s poslužitelja. Kad su stigli, prebrisali su ono što je korisnik već upisao. Obrazac se sada prikazuje tek
nakon učitavanja, a kasnija osvježavanja ne diraju nespremljene izmjene.
