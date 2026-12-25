# Mobilna aplikacija: prijava, registracija i prazni popisi

Odobreno 25. 12. 2026.

## Svrha

Prijava treba odmah pokazati da je riječ o majstorima, registracija ne smije biti jedan dugačak obrazac, a prazan popis treba reći što učiniti dalje.

## Što se radi

- **Prijava:** na vrhu je presjek kuće (`mobile/src/House.tsx`). Svaka soba nosi boje jedne usluge iz `icons.tsx`. Kuća se smanjuje na manjim zaslonima i sklanja kad se otvori tipkovnica.
- **Registracija u tri koraka:** uloga, ime i prezime (majstor bira i grad), e-mail i lozinka. Povratak vraća korak i čuva upisano. API i podaci ostaju isti.
- **Kod iz e-maila:** po jedno polje za znamenku, uz jedan stvarni unos ispod njih (potvrda e-maila i zaboravljena lozinka).
- **Prazni popisi:** crtež sobe, objašnjenje i, gdje ima smisla, gumb za idući korak.
- **Profil majstora:** „Uredi profil” je manji gumb.

## Što se ne mijenja

Web, popisi, kartice i donja traka. Plava je i dalje samo za ono što se dodiruje.

## Pristupi

1. **Kuća na prijavi (odabrano):** prepoznatljiva je i objašnjava čemu aplikacija služi, ali zauzima više mjesta.
2. **Red ikona usluga:** mirnije i niže, ali se slabije pamti.
