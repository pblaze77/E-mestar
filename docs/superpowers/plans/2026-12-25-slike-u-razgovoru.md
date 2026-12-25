# Slike u razgovoru: plan izvedbe

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Slanje slika u razgovoru iz mobilne aplikacije i njihov prikaz na mobitelu i webu.

**Architecture:** Nova tablica `MessagePhotos` uz `Messages`. Poruka sa slikama stiže jednim multipart zahtjevom i sprema se jednim `SaveChanges`. Postojeća JSON ruta za tekst ostaje ista.

**Tech Stack:** .NET 10, EF Core, PostgreSQL, React, Expo.

**Spec:** `docs/superpowers/specs/2026-12-25-slike-u-razgovoru-design.md`

## Global Constraints

- Najviše 3 slike po poruci, JPEG do 5 MB svaka, bez EXIF-a (`JpegSanitizer`). Tekst do 2000 znakova.
- Slike vide samo pošiljatelj i primatelj; administrator ne.
- Bez teksta se prikazuje „Slika” ili „Slike (N)”. Web nema gumb za slanje.

## Review Focus

- Jedna neispravna slika među ispravnima: ne sprema se ni poruka (test u zadatku 1).
- Poruka bez teksta i bez slika, ili samo s razmacima: 400 (zadatak 1).
- Tri velike slike kroz nginx: `client_max_body_size` mora biti 16m (zadatak 1).
- Fotografija kvara i slika poruke s istim Id-em: zaseban ključ predmemorije na webu (zadatak 2).
- Neuspjelo slanje s mobitela: tekst i slike ostaju na zaslonu (zadatak 3).

### Task 1: API

**Files:** `Models/Entities.cs`, `Data/AppDbContext.cs`, migracija `MessagePhotos`, `Dtos/Dtos.cs`, `Services/PhotoService.cs`, `Services/MarketplaceService.cs`, `Controllers/MessagesController.cs`, `frontend/nginx/snippets/app.conf`; test `ERez.Tests/MessagePhotoTests.cs`

**Produces:**
- `POST /api/jobs/{jobId}/messages/photos` (multipart: `recipientId`, `content`, `files`) → 201 `{ id }`
- `GET /api/messages/photos/{id}` → `image/jpeg`
- `MessageDto.PhotoIds: List<int>`
- `SendMessageAsync(int senderId, int jobId, SendMessageRequest req, IReadOnlyList<byte[]>? photos = null)`

- [ ] Testovi: slanje i čišćenje EXIF-a, pristup (druga strana 200; admin i drugi majstor 403; bez prijave 401), sažeci „Slika”/„Slike (2)”, neispravna, četvrta i prevelika slika, prazna poruka, brisanje računa briše slike
- [ ] `dotnet test` pada, izvedba, `dotnet test` prolazi

### Task 2: Web

**Files:** `api.ts`, `PhotoStrip.tsx`, `ChatPage.tsx`, CSS; test `e2e/tests/prihvatni.spec.ts`

- [ ] `PhotoStrip` dobiva `path` (zadano `/photos`) i `label` (zadano „Fotografija kvara”); ključ upita uključuje `path`
- [ ] Prihvatni test: slika poslana API-jem vidi se u razgovoru i uvećava, a gumba za slanje slika nema
- [ ] `tsc`, `eslint`

### Task 3: Mobitel

**Files:** `api.ts`, `photos.tsx`, `ChatScreen.tsx`, `icons.tsx`

- [ ] Gumb s kamerom → „Fotografiraj” / „Iz galerije”; pregled iznad polja; slanje jednim zahtjevom; slike u oblačiću
- [ ] `tsc`, provjera zaslona u web izvozu na 430 × 932

### Task 4: Dokumentacija i objava

- [ ] README, `docs/promjene.md`, `PRIMOPREDAJA.md`; svi testovi; pregled koda; commit, push, CI, `docker compose up -d --build`
