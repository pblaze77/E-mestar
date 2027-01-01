# Web: poruke u dva stupca i raspored termina

Odobreno 1. 1. 2027.

## Svrha

Razgovor je skrivao popis, pa je za svaki sljedeći trebalo natrag. Na stranici „Moji termini” datum i sat pisali su dvaput, a većina širine bila je prazna.

## Što se radi

- **Poruke (od 900 px širine):** popis lijevo, otvoreni razgovor desno, do dna prozora. `/poruke` ne otvara razgovor sam, jer se otvaranjem poruke označavaju pročitanima. Prelazak na drugi razgovor briše nedovršenu poruku, da ne ode krivoj osobi.
- **Poruke na uskom zaslonu:** kao i prije, popis ili razgovor. Adrese ostaju iste.
- **Termini:** dan lijevo, poslovi u redovima desno, s ikonom usluge. `VisitBox` u rasporedu ne prikazuje dan i sat; kod klijenta ih prikazuje i dalje.

## Što se ne radi

API, baza i mobilna aplikacija ostaju isti.

## Pristupi za poruke

1. **Razgovor kao podstranica popisa (odabrano):** popis ostaje učitan, a adrese i povratak u pregledniku rade kao prije.
2. **Popis ponovljen na stranici razgovora:** manje promjena, ali se pri svakom otvaranju gubi mjesto na popisu.
