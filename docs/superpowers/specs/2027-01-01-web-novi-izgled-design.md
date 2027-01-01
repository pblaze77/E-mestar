# Web u novom izgledu: prijava, registracija i novi zahtjev

Odobreno 1. 1. 2027.

## Svrha

Web je zaostao za mobilnom aplikacijom: prijava i registracija bile su obične kartice, a novi zahtjev jedan dugačak obrazac. Isti korisnik sada na oba mjesta prolazi iste korake.

## Što se radi

- **Okvir s kućom (`AuthFrame`):** prijava, potvrda e-maila, zaboravljena lozinka i odabir grada. Na uskom zaslonu kuća je iznad obrasca.
- **Registracija:** uloga, ime (majstoru i grad), e-mail i lozinka. Crtež uz obrazac prati odabranu ulogu.
- **Novi zahtjev:** usluga, opis i slike, mjesto i vrijeme, pregled. Plaćanje se ne bira jer postoji samo gotovina; piše u pregledu. Ako majstor nudi jednu uslugu, zahtjev njemu počinje opisom.
- **Natrag u pregledniku (`useSteps`):** vraća jedan korak, a upisano ostaje. Nakon ponovnog učitavanja kreće se od prvog koraka.
- **Ikona:** slovo M od zidarskog metra na kartici preglednika, u zaglavlju i kao ikona mobilne aplikacije.

## Što se ne radi

API i baza ostaju isti, kao i ostale stranice weba. Upisano se ne sprema, pa ponovno učitavanje briše nedovršeni zahtjev.

## Pristupi za korake

1. **Korak u povijesti preglednika, na istoj adresi (odabrano):** natrag radi kako korisnik očekuje, a upisano ostaje u memoriji stranice.
2. **Zasebna adresa za svaki korak:** traži čuvanje upisanog izvan stranice i dopušta ulazak usred obrasca.
