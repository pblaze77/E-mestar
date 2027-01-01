# Mobilna aplikacija: uređivanje profila po cjelinama

Odobreno 1. 1. 2027.

## Svrha

Uređivanje profila bilo je jedna stranica visoka oko dva zaslona, s gumbom „Spremi” na samom dnu. Za promjenu jednog radnog dana trebalo je proći cijeli obrazac.

## Što se radi

- **Popis (`EditProfile` bez `section`):** O meni, Usluge, Dostupnost, Cjenik i Profilna slika, svaka sa sažetkom upisanog. Slika vodi u Postavke. Bez usluga „Cjenik” vodi na usluge, jer stavka cjenika pripada usluzi.
- **Cjelina (`EditProfile` sa `section`):** samo njezina polja i „Spremi” na dnu zaslona. Nakon spremanja vraća se odakle je otvorena.
- **Usluge:** cijena „od” je u istom redu kao usluga.

## Što se ne radi

API ostaje isti: šalje se cijeli profil, a neprikazane cjeline idu onako kako su učitane pri otvaranju. Web se ne mijenja.

## Pristupi

1. **Popis i zaseban zaslon za svaku cjelinu (odabrano):** kratki zasloni i jasno što se sprema.
2. **Kartice na vrhu obrasca:** sve ostaje na jednom zaslonu, ali nije jasno sprema li gumb jednu karticu ili sve.
