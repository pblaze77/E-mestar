# Web: „Moj profil” i prihvaćen posao

Odobreno 1. 1. 2027.

## Svrha

Uređivanje i pregled profila bili su na istoj, vrlo dugoj stranici, a cjenik se na uskom zaslonu raspadao. Klijentu su nakon prihvaćanja termin i završetak posla bili sa strane, ispod manje važnih podataka.

## Što se radi

- **Moj profil:** kartice „Uređivanje” i „Pregled i recenzije”. Kartica je u adresi (`#pregled`), a obavijest o recenziji i dalje vodi na `#recenzije`. Obrazac ostaje učitan, pa pregled ne briše nespremljeno.
- **„Dovršite profil” (`ProfileSetup`):** ista pravila kao na mobitelu. Skrivanje se pamti u pregledniku (`localStorage`) za svaki račun, a moguće je tek uz barem jednu uslugu.
- **Obrazac:** cjeline O vama, Usluge, Dostupnost i Cjenik; cijena „od” vidi se samo uz odabranu uslugu.
- **Poslovi:** majstor bez usluga dobiva uputu s poveznicom na odabir.
- **Prihvaćen posao:** dok je posao u izvršenju, kartica dogovora je prva, a odbijene ponude su pod „Ostale ponude”.

## Što se ne radi

API, baza i mobilna aplikacija ostaju isti.

## Pristupi za pregled

1. **Kartice na istoj adresi (odabrano):** nespremljene izmjene ostaju.
2. **Zasebna stranica pregleda:** izmjene bi se pri prelasku izgubile.
