# Slike u razgovoru

Odobreno 25. 12. 2026.

## Svrha

Klijent i majstor u razgovoru mogu poslati i sliku, npr. da majstor bolje procijeni kvar bez dolaska. Dosad je slike mogao dodati samo klijent, uz otvoreni zahtjev.

## Što se radi

- Slike se šalju samo iz mobilne aplikacije: gumb lijevo od polja za pisanje nudi „Fotografiraj” i „Iz galerije”.
- Odabrane slike prvo stoje iznad polja za pisanje i mogu se ukloniti. Šalju se tek na „Pošalji”.
- Jedna poruka ima najviše tri slike, a tekst uz njih nije obavezan.
- Poruka i slike šalju se u jednom zahtjevu. Ako slanje ne uspije, ništa se ne sprema, a odabrano ostaje na zaslonu.
- Dodir na sliku otvara uvećani prikaz.
- Web prikazuje primljene i poslane slike, uz uvećanje, ali nema gumb za slanje.
- Slike vide samo pošiljatelj i primatelj poruke, a ne administrator ni drugi majstori.
- Slati ih može svatko tko u tom razgovoru smije pisati.
- Na popisu razgovora i u obavijesti poruka bez teksta piše kao „Slika” ili „Slike (2)”.

## Što se ne radi

Slanje s weba, brisanje poslanih poruka i slika, druge vrste datoteka.

## Ograničenja

JPEG do 5 MB po slici, bez EXIF podataka, kao i fotografije kvara. Slike nestaju zajedno s porukom, dakle i s brisanjem računa.

## Pristupi

1. **Slike u bazi, poruka i slike u jednom zahtjevu (odabrano).** Isti način kao kod fotografija kvara: ulaze u sigurnosnu kopiju i ne može ostati poruka bez slike.
2. **Poruka pa slike zasebnim zahtjevima.** Kao kod objave zahtjeva, ali pri prekidu veze ostaje prazna ili nepotpuna poruka.
3. **Zasebna pohrana datoteka.** Rasterećuje bazu, ali traži još jedan servis i zasebnu sigurnosnu kopiju.

## Prepušteno izvedbi

Nazivi ruta i tablice, veličina sličica u oblačiću.
