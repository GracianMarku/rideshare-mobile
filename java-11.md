
# RideShare — Java 11: Njoftimet dhe angazhimi

## Çfarë shtova ndaj javës 10

Në javën 11 kam shtuar funksionalitetin e njoftimeve për udhëtarët. Kur shoferi pranon një kërkesë, krijohet automatikisht një njoftim në databazë për udhëtarin.

Kam ripërdorur autentikimin, kërkesat, funksionin e pranimit dhe polling-un nga java 10.

Kam shtuar listën e njoftimeve, numrin e njoftimeve të palexuara, toast-in për njoftimet e reja dhe mundësinë për të hapur kërkesën dhe për ta shënuar njoftimin si të lexuar.

## Përgatitja

Për testim kam krijuar udhëtime me të dhëna fiktive:

- test-java11 — kërkesa me ID 4.
- test-java11-2 — kërkesa me ID 5.
- test-java11-offline — kërkesa me ID 6.

Kam përdorur dy sesione të ndryshme. Në Chrome normal jam kyçur si udhëtar, ndërsa në Chrome Incognito si shofer.

### Prova 1: Rasti 1 · Përgjigjja bëhet njoftim

- Hapat dhe përgjigjja e shoferit: Udhëtari dërgoi kërkesën me ID 5 dhe shoferi e pranoi. Numri i vendeve të lira u zvogëlua nga 2 në 1.
- Çfarë prisja te udhëtari: Të merrte njoftimin automatikisht pa pasur nevojë për Refresh.
- ID-ja e njoftimit, numri i palexuar dhe çfarë pashë realisht: Në databazë u krijua njoftimi me ID 2, i lidhur me kërkesën 5.
- Cila kërkesë u hap dhe çfarë mbeti pas Refresh: U hap kërkesa me ID 5 dhe njoftimi u ruajt në databazë me datën e leximit.

Gjithashtu, kam testuar pranimin e përsëritur të kërkesës me ID 4. Në databazë mbeti vetëm një njoftim dhe numri i vendeve të lira mbeti 1.

### Prova 2: Rasti 2 · Hapja dhe shënimi si i lexuar

- ID-ja e njoftimit dhe cila kërkesë u hap realisht: Njoftimi me ID 2 ishte i lidhur me kërkesën me ID 5.
- Numri i palexuar para/pas konfirmimit nga serveri: Numri i palexuar kalon nga 1 në 0 pas hapjes dhe konfirmimit nga serveri.
- Çfarë mbeti në histori pas kthimit te lista dhe Refresh: Njoftimi mbetet në histori me statusin I lexuar. Në databazë ruhet fusha read_at.
- Nëse provova dështimin e shënimit: Nuk e provova këtë skenar shtesë.

### Prova 3: Rasti 3 · Rilidhja pa njoftime të dyfishta

- ID-ja e kërkesës tjetër, dritarja offline dhe hapat: Kam përdorur kërkesën me ID 6 në udhëtimin test-java11-offline. Në dritaren e udhëtarit kam aktivizuar Offline nga DevTools, ndërsa shoferi ka pranuar kërkesën.
- Çfarë prisja pas rilidhjes dhe pas dy leximeve të tjera: Prisja që pas rikthimit të internetit të shfaqej njoftimi i ri dhe të përditësohej gjendja pa Refresh dhe pa njoftime të dyfishta.
- Numri i rekordeve, ID-ja e njoftimit dhe alarmet që pashë realisht: Gjatë kohës offline nuk u shfaq njoftimi. Pas rikthimit online u shfaq njoftimi me ID 3 dhe toast-i vetëm një herë. Numri i vendeve u përditësua nga 2 në 1. Në databazë ekzistonte vetëm një rekord për kërkesën 6.

Pas hapjes së njoftimit, numri i palexuar kaloi nga 1 në 0. Njoftimi mbeti në histori edhe pas Refresh.

## Prova me një hyrje tjetër

Kam testuar funksionalitetin me disa udhëtime dhe kërkesa të ndryshme, duke përdorur dy sesione të ndara.

Nuk kam realizuar një provë të veçantë me një koleg.

## Ku gjendet kodi dhe çfarë mbetet

Skedarët kryesorë të implementimit janë:

- njoftimet.sql — krijimi i tabelës së njoftimeve dhe përditësimi i funksionit prano_kerkesen.
- aplikacioni/src/app/api/njoftimet/route.ts — leximi i njoftimeve dhe shënimi si të lexuara.
- aplikacioni/src/app/api/njoftimet/[id]/route.ts — marrja e detajeve të kërkesës së lidhur me njoftimin.
- aplikacioni/src/components/Njoftimet.tsx — lista e njoftimeve, numri i palexuar, polling, toast dhe hapja e kërkesës.
- aplikacioni/src/app/layout.tsx — integrimi i komponentit të njoftimeve në aplikacion.

GET /api/njoftimet lexon vetëm njoftimet e përdoruesit të autentikuar.

GET /api/njoftimet/[id] merr detajet e kërkesës së lidhur me njoftimin dhe kontrollon autorizimin.

PATCH /api/njoftimet përditëson fushën read_at vetëm për marrësin e njoftimit.

Për përditësimin automatik kam përdorur polling çdo 5 sekonda. Një kufizim është se njoftimi nuk shfaqet menjëherë, por duhet të presë deri në leximin e ardhshëm nga serveri. Gjithashtu, toast-i funksionon vetëm kur aplikacioni është i hapur.

## Zgjerime opsionale

Për bazën nuk kërkohet Web Push ose refuzim i kërkesës. Nëse i realizove, shëno çfarë provove; përndryshe ky seksion mund të mbetet kështu.

## Ndihma nga AI (Artificial Intelligence — inteligjencë artificiale)

Kam përdorur AI për ndihmë në krijimin e tabelës së njoftimeve, përditësimin e funksionit SQL, implementimin e API-ve dhe komponentit në React.

Kam testuar vetë funksionalitetet në dy sesione të ndryshme, kam kontrolluar rezultatet në databazën Neon dhe kam provuar ndërprerjen dhe rikthimin e lidhjes me internetin.

## Pas dorëzimit të parë — përditëso më vonë

Ky seksion mund të mbetet kështu në dorëzimin e parë. Pas përgjigjes, shto linkun e Issue-t, commit-in e kontrolluar dhe çfarë duhet korrigjuar. GREEN teknik nuk provon funksionimin. Java 11 është për feedback dhe progres, pa pikë shtesë laboratori.
