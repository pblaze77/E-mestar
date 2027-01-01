# Prazne stranice, učitavanje i slika u zaglavlju

Odobreno 1. 1. 2027.

## Svrha

Novi korisnik na webu je umjesto sadržaja vidio jednu rečenicu, bez sljedećeg koraka. Tijekom učitavanja pisalo je „Učitavanje…” i „Aktivni (0)”, pa je izgledalo kao da nema ničega, a stranica je poskočila kad su podaci stigli.

## Što se radi

- **Prazne stranice (`EmptyPage`, web):** crtež sobe, naslov, objašnjenje i gumb, s istim tekstovima kao `EmptyScreen` na mobitelu. Bez razgovora „Poruke” nemaju dva stupca.
- **Učitavanje (`Skeleton`, web i mobitel):** obrisi u rasporedu stranice, tek nakon 150 ms. Trepere samo ako korisnik nije isključio animacije. Čitač zaslona dobiva „Učitavanje”.
- **Broj na karticama** („Aktivni (3)”) piše tek kad popis stigne.
- **Slika u zaglavlju (web, do 1023 px):** zamjenjuje ikonu Postavki i vodi na istu stranicu.

## Što se ne radi

Manji prazni dijelovi unutar stranice (npr. „Još nema recenzija.”) ostaju tekst. Na mobitelu otvoreni zahtjev, razgovor i administracija zadržavaju kružić, kao i povlačenje popisa. API i baza ostaju isti.
