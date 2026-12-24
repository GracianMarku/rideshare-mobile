# RideShare — Java 12: Pranimi i sigurt i kërkesave

## Ndryshimet ndaj javëve 10 dhe 11

Në Java 12 është përmirësuar procesi i pranimit të kërkesave për udhëtim, duke ruajtur funksionalitetin ekzistues të javëve 10 dhe 11.

Janë ruajtur:
- `PATCH /api/kerkesat`
- Funksioni PostgreSQL `public.prano_kerkesen(bigint, text)`
- Sistemi ekzistues i njoftimeve.
- Rifreskimi automatik i të dhënave çdo 5 sekonda.

Funksioni i javës 11 tashmë përdorte bllokimin e rreshtave dhe zbritjen e vendeve me kusht. Në Java 12 janë shtuar kontrolle për sesionin, pronësinë e udhëtimit dhe rolin e shoferit.

Gjithashtu është shtuar trajtimi i pranimit të përsëritur dhe është përmirësuar leximi i të dhënave për të shmangur gjendjet kontradiktore gjatë përditësimeve.

## Rasti 1 — Verifikimi i sesionit dhe pronësisë

Në komponentin `aplikacioni/src/components/GjendjaUdhetimit.tsx`, butoni për pranimin e kërkesave shfaqet vetëm për shoferin. Megjithatë, ky kontroll në frontend nuk mjafton, sepse kërkesa mund të dërgohet drejtpërdrejt nga Browser Console.

Për këtë arsye, në `aplikacioni/src/app/api/kerkesat/route.ts`, serveri përdor `getServerSession(authOptions)` për të verifikuar sesionin e përdoruesit.

ID-ja e përdoruesit merret nga `token.sub`, ndërsa nga JSON pranohet vetëm `kerkesaId`.

Kontrollet përfshijnë:
- Sesionin dhe ID-në e vlefshme të përdoruesit.
- ID-në e kërkesës si varg shifrash që përfaqëson një BIGINT pozitiv.
- Pronësinë e udhëtimit.
- Rolin `shofer` në profilin e përdoruesit.

SQL përdor parametra për ID-në e kërkesës dhe ID-në e përdoruesit nga sesioni. Në rastet kur kërkesa nuk ekziston ose përdoruesi nuk ka autorizim, API kthen përgjigje 403.

Përgjigjet e pritshme:
- 401 — Sesion i pavlefshëm ose i munguar.
- 400 — JSON ose ID e pavlefshme.
- 403 — Përdoruesi nuk ka autorizim.

## Rasti 2 — Pranimi vetëm një herë (Idempotency)

Pranimi realizohet përmes funksionit PostgreSQL `public.prano_kerkesen(bigint, text)`.

Funksioni përdor bllokimin e rreshtit të kërkesës për të parandaluar ndryshimet e njëkohshme të statusit.

Vetëm kërkesat me status `ne_pritje` mund të pranohen. Nëse kërkesa është pranuar më parë, funksioni kthen rezultatin përkatës pa kryer ndryshime të tjera në databazë.

Pranimi i parë kthen:
- HTTP 200.
- `tashmePranuar = false`.

Pranimi i përsëritur kthen:
- HTTP 200.
- `tashmePranuar = true`.

Nëse nuk ka vende të lira ose statusi nuk lejon pranimin, API kthen HTTP 409.

Në rast gabimi gjatë transaksionit, ndryshimet anulohen dhe API kthen HTTP 500 pa ekspozuar detaje të brendshme.

Kufizimi unik mbi `(kerkesa_id, lloji)` siguron që njoftimi për të njëjtin lloj ngjarjeje të mos regjistrohet më shumë se një herë.

## Rasti 3 — Dy kërkesa për vendin e fundit (Concurrency)

Një nga problemet kryesore që trajtohet në Java 12 është situata kur dy shoferë ose kërkesa të ndryshme tentojnë të marrin të njëjtin vend të fundit në udhëtim.

Funksioni përdor `FOR NO KEY UPDATE` për të bllokuar rreshtin e udhëtimit dhe kërkesën gjatë transaksionit.

Kur dy kërkesa tentojnë të pranohen njëkohësisht:
1. Transaksioni i parë merr bllokimin.
2. Kontrollohet numri i vendeve të lira.
3. Nëse ka vende, zbritet një vend dhe kërkesa kalon në `pranuar`.
4. Transaksioni i dytë pret përfundimin e të parit.
5. Pas lirimit të bllokimit, kontrollohet përsëri numri i vendeve.
6. Nëse nuk ka më vende, kërkesa e dytë mbetet në `ne_pritje` dhe API kthen HTTP 409.

Kështu parandalohet pranimi i më shumë kërkesave sesa numri i vendeve të disponueshme.

Gjithashtu, kufizimi `CHECK (vende >= 0)` në databazë parandalon vlerat negative.

## Migrimi dhe përputhshmëria me javën 11

Migrimi `java-12.sql` ruan:
- Emrin e funksionit `prano_kerkesen`.
- Parametrat `p_kerkesa_id BIGINT` dhe `p_shofer_id TEXT`.
- Tipin e kthimit `TEXT`.

Funksioni përditësohet pa ndryshuar kontratën ekzistuese që përdor API-ja.

Migrimi përdor strukturën ekzistuese të databazës dhe kufizimet e njoftimeve. Njoftimi `kerkesa_pranuar` i dërgohet udhëtarit që ka krijuar kërkesën.

**Kujdes:** Migrimi nuk është ekzekutuar gjatë kontrollit statik të kodit. Duhet të ekzekutohet një herë në databazën përkatëse përpara përdorimit të versionit të ri.

## Rezultatet e verifikimit

### 1. Testet automatike

Në dosjen `aplikacioni` u ekzekutua komanda:

`npm test`

Rezultati:

- 4 teste të kaluara.
- 0 dështime.
- 0 teste të anashkaluara.

Testet mbulojnë:

| Testi | Rezultati |
|---|---|
| Sesioni dhe hyrjet e pavlefshme | Kaloi |
| Parametrat dhe përgjigjet e PATCH | Kaloi |
| Gabimi i lidhjes me databazën | Kaloi |
| Leximi i të dhënave me GET | Kaloi |

Testet e API-së përdorin përgjigje të simuluara të transportit HTTP të Neon. Prandaj, këto rezultate verifikojnë logjikën e API-së, jo ekzekutimin real të transaksioneve në PostgreSQL.

### 2. Testet e integrimit PostgreSQL

Skedari `tests/postgres.test.mjs` përmban 10 teste integrimi.

Ekzekutimi nuk u realizua për shkak të mungesës së lejes për Docker.

Për këtë arsye, testet e mëposhtme mbeten të paverifikuara përmes suitës automatike të PostgreSQL:
- Autorizimi sipas pronësisë dhe rolit.
- Pranimi i përsëritur.
- Konkurrenca për vendin e fundit.
- Uniciteti i njoftimeve.
- Rollback-u kur dështon ruajtja e njoftimit.

### 3. Testimet manuale — localhost dhe Neon PostgreSQL

Testimet manuale u realizuan përmes aplikacionit lokal `localhost:3000`, Browser Console dhe Neon SQL Editor.

#### Testi A — Pranimi i kërkesës

U përdor udhëtimi me ID `2` dhe u dërgua një kërkesë PATCH për pranimin e kërkesës me ID `8`.

Përgjigjja e API-së ishte HTTP 200 dhe statusi u ndryshua në `pranuar`.

Gjatë një thirrjeje të mëvonshme të së njëjtës kërkesë, API ktheu:

- HTTP 200.
- `success: true`.
- `tashmePranuar: true`.

Kjo konfirmoi sjelljen e pranimit të përsëritur në atë fazë të testimit.

#### Testi B — Dy kërkesa për një vend të lirë

Për testimin e konkurrencës u përdorën dy kërkesa të ndryshme për udhëtimin me ID `2`.

Nga Browser Console u ekzekutua një `Promise.all()` me dy kërkesa PATCH, për ID-të `7` dhe `8`.

Rezultatet reale:

| Kërkesa | HTTP | Rezultati |
|---|---:|---|
| #7 | 200 | U pranua |
| #8 | 409 | Nuk kishte vende të lira |

Kërkesa e dytë nuk u pranua sepse vendi i fundit ishte zënë nga kërkesa e parë.

#### Testi C — Verifikimi përfundimtar në Neon

Pas testimit, gjendja përfundimtare u kontrollua drejtpërdrejt në Neon SQL Editor.

**Tabela `udhetimet`:**

| ID | Vende |
|---:|---:|
| 2 | 0 |

**Tabela `kerkesat`:**

| ID | Udhëtari | Statusi |
|---:|---:|---|
| 7 | 358843834 | `pranuar` |
| 8 | 119700257 | `ne_pritje` |

Rezultatet konfirmojnë se:
- Vetëm një kërkesë u pranua për vendin e fundit.
- Kërkesa tjetër mbeti në pritje.
- Numri i vendeve të lira përfundoi në zero.
- Nuk u krijua numër negativ i vendeve.

Këto rezultate u verifikuan në databazën reale Neon dhe jo përmes një simulimi.

**Shënim mbi kronologjinë:** Testimi i pranimit të kërkesës #8 dhe testi i mëvonshëm i konkurrencës janë kryer në faza të ndryshme. Për gjendjen përfundimtare merret si referencë kontrolli i fundit në Neon.

### 4. Verifikimi i ndërfaqes

Gjatë testimit u kontrolluan edhe ndërfaqet e shoferit dhe udhëtarit.

U verifikua se:
- Shoferi mund të shohë kërkesat e udhëtarëve.
- Kërkesa e pranuar shfaqet me statusin përkatës.
- Udhëtari mund të shohë statusin e kërkesës së tij.
- Vendet e lira shfaqen si zero pas pranimit të kërkesës së fundit.
- Rifreskimi automatik përditëson të dhënat në ndërfaqe.

### 5. Verifikimi nga kolegu

- Kolegu: Për t'u plotësuar.
- Data: Për t'u plotësuar.
- Rezultati i verifikimit: Për t'u plotësuar.

## Ndihma nga AI

AI është përdorur si ndihmë gjatë analizimit të kodit, përmirësimit të funksionit PostgreSQL, kontrollit të logjikës së API-së dhe përgatitjes së testeve.

Implementimi dhe rezultatet janë kontrolluar përmes testeve automatike, aplikacionit lokal dhe databazës Neon.

Rezultatet që nuk janë ekzekutuar realisht janë shënuar si të paverifikuara.