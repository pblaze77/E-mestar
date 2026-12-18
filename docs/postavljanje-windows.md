# Postavljanje i pokretanje na Windowsu

Vodič za rad na projektu ERez na računalu s Windowsom. Opis funkcija, demo računi i produkcijske postavke
nalaze se u [README.md](../README.md). Naredbe su za PowerShell i, ako nije drukčije navedeno, pokreću se iz mape `ERez`.

## Što treba instalirati

| Alat | Verzija | Za što |
|---|---|---|
| Docker Desktop | novija | baza, API i web |
| Node.js | 22 (kao u CI-ju) | web, mobilna aplikacija, prihvatni testovi |
| .NET SDK | 10 | backend testovi i pokretanje API-ja bez Dockera |

```powershell
winget install Docker.DockerDesktop
winget install OpenJS.NodeJS.22
winget install Microsoft.DotNet.SDK.10
```

Nakon instalacije potpuno zatvorite i ponovno otvorite VS Code, da terminali pronađu nove naredbe.

## Instalacija paketa

Svaka od tri mape ima svoje pakete:

```powershell
foreach ($d in 'frontend', 'mobile', 'e2e') { Push-Location $d; npm.cmd ci; Pop-Location }
```

`npm ci` instalira točno one verzije koje su zapisane u `package-lock.json`. Piše se `npm.cmd` jer PowerShell
može blokirati `npm` zbog pravila o izvršavanju skripti.

## Pokretanje aplikacije

Docker Desktop mora biti pokrenut.

```powershell
docker compose up --build -d --wait
```

| Adresa | Što je |
|---|---|
| https://localhost:8443 | web (certifikat je samopotpisan, pa upozorenje treba jednom prihvatiti) |
| http://localhost:8080 | web bez HTTPS-a |
| http://localhost:5080/swagger | API i Swagger |

| Naredba | Učinak |
|---|---|
| `docker compose stop` | gasi aplikaciju, podaci ostaju |
| `docker compose up -d` | ponovno je pali |
| `docker compose logs -f api` | prikazuje log API-ja |
| `docker compose down -v` | **briše bazu** i certifikate |

## Provjere prije commita

```powershell
cd frontend; npm.cmd run lint; npm.cmd run build; cd ..
cd mobile; npm.cmd run typecheck; cd ..
cd e2e; npm.cmd run typecheck; cd ..
```

### Backend testovi

Trebaju PostgreSQL na portu 5432. Koriste zasebnu bazu `erez_test`, pa razvojne podatke ne diraju.

```powershell
docker compose up -d --wait db
dotnet test ERez.sln
```

### Prihvatni testovi

Preglednik se instalira samo jednom:

```powershell
cd e2e
npx.cmd playwright install chromium
cd ..
```

Testovi se prijavljuju češće od dopuštenih 10 puta u minuti, pa aplikaciju treba pokrenuti s višom granicom.
**Testovi upisuju podatke u razvojnu bazu.**

```powershell
$env:AUTH_RATE_LIMIT = "1000"
docker compose up --build -d --wait
cd e2e
npx.cmd playwright test
cd ..
```

Povratak na uobičajenu granicu:

```powershell
Remove-Item Env:AUTH_RATE_LIMIT
docker compose up -d
```

## Česti problemi

| Poruka | Uzrok i rješenje |
|---|---|
| `File 'expo/tsconfig.base' not found` | Paketi nisu instalirani: `npm.cmd ci` u mapi `mobile`. Ako greška ostane, u VS Codeu otvorite neku `.ts` datoteku i pokrenite **TypeScript: Restart TS Server** (`Ctrl+Shift+P`). |
| `Cannot find name 'process'` ili `'Buffer'` u `e2e` | Paketi nisu instalirani: `npm.cmd ci` u mapi `e2e`. U `e2e/tsconfig.json` mora ostati `"types": ["node"]`. |
| `Cannot find name 'node:assert'`, `Duplicate identifier 'PropertyDecorator'` ili slična greška u datoteci iz `node_modules` | Nije greška projekta. Zatvorite tu datoteku. Ako greška ostane, pokrenite **TypeScript: Restart TS Server** (`Ctrl+Shift+P`). |
| `node` ili `npm` nije prepoznat | Node.js nije instaliran ili VS Code nije ponovno pokrenut nakon instalacije. |
| `failed to connect to the docker API` | Docker Desktop nije pokrenut. |
| Dio backend testova pada uz grešku `Npgsql` pri spajanju | Baza nije pokrenuta: `docker compose up -d --wait db`. |
| `libgssapi_krb5.so.2: cannot open shared object file` u logu API-ja | Može se zanemariti. Biblioteka služi za Kerberos, a aplikacija se na bazu prijavljuje lozinkom. |

Nemojte pokretati `npm audit fix --force`, jer može instalirati verzije koje nisu usklađene s Expom.
