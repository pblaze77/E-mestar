# Web: izbornik i kartice

Odobreno 1. 1. 2027.

## Svrha

Na uskom zaslonu izbornik se lomio u 3 do 4 reda i uzimao oko četvrtinu ekrana, a s dvoznamenkastim brojem poruka lomio se i na širokom. Sve su kartice izgledale isto, a hitan zahtjev se klijentu nije isticao.

## Što se radi

- **Izbornik:** ispod 1024 px traka na dnu s ikonama i istim stavkama kao na mobitelu, a Postavke su ikona u zaglavlju. Iznad toga jedan red, bez uloge uz ime; broj poruka najviše „99+”. Poruke u dva stupca sada vrijede od 1024 px, da se ne sudare s trakom.
- **Kartice (`JobHead`):** ikona i boja usluge na zahtjevima, poslovima i ponudama; „Hitno” je oznaka desno na zahtjevima i poslovima.
- **Majstori:** cijena za odabranu uslugu, a bez odabira najniža; ocjena kao zvjezdice (`Rating`); usluge su ikona i tekst, ne plave oznake.

## Što se ne radi

API, baza i mobilna aplikacija ostaju isti.

## Pristupi za izbornik

1. **Isti izbornik, drugačije smješten CSS-om (odabrano):** poveznice i brojevi postoje samo jednom.
2. **Zasebna komponenta za uski zaslon:** dvostruke poveznice i dvostruko održavanje.
