# Novi zahtjev u koracima, kartice majstora i usluga „Ostalo”

Odobreno 1. 1. 2027.

## Svrha

Novi zahtjev na mobitelu bio je jedan dugačak obrazac, a kartica majstora nije pokazivala cijenu. Uz „Ostalo” druga strana nije znala o kojoj je usluzi riječ.

## Što se radi

- **Novi zahtjev (mobitel):** usluga, opis i slike, mjesto i vrijeme, pregled. Plaćanje se ne bira jer postoji samo gotovina. Zahtjev jednom majstoru ide istim koracima, a prvi se preskače ako majstor nudi jednu uslugu.
- **Kartica majstora (mobitel):** okvirna cijena za odabranu uslugu ili najniža od svih, broj recenzija i kvačica za provjerenog. Područje rada ostaje na profilu.
- **„Ostalo” (web i mobitel):** klijent u zahtjevu i majstor u profilu upisuju o kojoj je usluzi riječ, do 60 znakova. Aplikacije to traže, a u API-ju je neobavezno (`otherService`), pa stari zahtjevi i profili vrijede i dalje.

## Što se ne radi

Majstori se i dalje pronalaze i obavještavaju po kategoriji „Ostalo”, a ne po upisanom tekstu. Obrazac na webu ostaje na jednoj stranici.

## Pristupi za „Ostalo”

1. **Zaseban stupac uz kategoriju (odabrano):** kategorije, filtri i raspon cijena rade kao prije.
2. **Nove kategorije koje upisuju korisnici:** popis bi se punio sličnim i pogrešno napisanim uslugama.
