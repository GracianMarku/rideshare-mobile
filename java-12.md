# RideShare — Java 12 · Pranimi i sigurt i kërkesave

## Ndryshimet ndaj javëve 10 dhe 11

Kam ruajtur `PATCH /api/kerkesat`, funksionin `public.prano_kerkesen(bigint, text)`, njoftimet dhe rifreskimin çdo 5 sekonda. Funksioni i javës 11 bllokonte kërkesën dhe zbriste një vend me kusht. Migrimi `java-12.sql` kontrollon edhe rolin në profil dhe bllokon udhëtimin që në kontrollin e pronësisë. Tani përgjigjja dallon edhe përsëritjen. GET lexon vendet dhe kërkesat e dukshme në një komandë, që një pranim mes dy leximeve të mos japë gjendje kontradiktore.

## Rasti 1 — Sesioni dhe pronësia

Fshehja e butonit te `aplikacioni/src/components/GjendjaUdhetimit.tsx` ndihmon përdoruesin, por kushdo mund të dërgojë PATCH nga Console. Te `aplikacioni/src/app/api/kerkesat/route.ts`, serveri merr sesionin me `getServerSession(authOptions)`. Konfigurimi në `aplikacioni/src/lib/auth.ts` e merr ID-në nga `token.sub`. Pa një ID të vlefshme GitHub përgjigjja është 401.

Nga JSON përdoret vetëm `kerkesaId`, varg shifrash që përfaqëson një BIGINT pozitiv pa zero në fillim. JSON i dëmtuar ose ID e pavlefshme kthen 400. SQL merr si parametra vetëm këtë ID dhe ID-në e sesionit. Baza kontrollon që `udhetimet.shofer_id` përputhet me sesionin dhe që `profilet.roli = 'shofer'`. Bllokimi FOR SHARE mbron rolin gjatë vendimit. Për kërkesë të panjohur ose pa leje përgjigjja është e njëjta 403, që të mos zbulohet ekzistenca e kërkesës.

## Rasti 2 — Pranimi vetëm një herë

Klienti HTTP `neon()` në `aplikacioni/src/lib/db.ts` ekzekuton një SELECT të parametrizuar. Thirrja e funksionit PL/pgSQL kryhet brenda transaksionit të komandës. Bllokimi i rreshtit të kërkesës mbron kontrollin e statusit. Vetëm `ne_pritje` mund të kalojë në `pranuar`. Nëse zbritet një vend por ndryshimi i statusit dështon, funksioni ngre gabim. Një gabim në transaksion anulon edhe zbritjen edhe ndryshimin e statusit. API kthen 500 pa detaje të brendshme.

Pranimi i parë kthen 200 me `tashmePranuar=false`. Përsëritja ruan përgjigjen 200 të javës 10 me `tashmePranuar=true` dhe del para çdo shkrimi. Skema e tanishme lejon vetëm dy statuset e mësipërme. Çdo status tjetër, përfshirë refuzimin ose anulimin nëse shtohen më vonë, do të kthejë 409. Kufizimi unik mbi `(kerkesa_id, lloji)` ruan një njoftim për pranimin.

## Rasti 3 — Dy kërkesa për vendin e fundit

`FOR NO KEY UPDATE OF u, k` bllokon udhëtimin dhe kërkesën deri në fund të transaksionit. Edhe kur ID-të e kërkesave ndryshojnë, rreshti i udhëtimit është i përbashkët. Në izolimin standard READ COMMITTED, transaksioni i dytë pret të parin. Fituesi zbret vendet nga 1 në 0, pranon kërkesën dhe njofton udhëtarin. Pas pritjes, kushti `vende > 0` nuk plotësohet. Komanda nuk ndryshon asnjë rresht dhe funksioni del me `nuk_ka_vende` (409). Kërkesa tjetër mbetet në pritje. Skema ka edhe `CHECK (vende >= 0)`.

GET përdor `private, no-store`. Pas rifreskimit shoferi sheh të dyja kërkesat dhe secili udhëtar sheh vetëm të vetën. Të gjithë duhet të shohin 0 vende.

## Migrimi dhe përputhshmëria me javën 11

Krahasimi i skedarëve SQL konfirmon se `java-12.sql` ruan emrin e funksionit, parametrat `p_kerkesa_id BIGINT` dhe `p_shofer_id TEXT`, si dhe tipin e kthimit `TEXT`. Skema ekzistuese përmban kolonat e nevojshme dhe kufizimin unik që përdor `ON CONFLICT`. Njoftimi `kerkesa_pranuar` i dërgohet udhëtarit të identifikuar nga kërkesa. Migrimi zëvendëson vetëm funksionin. Përputhshmëria u kontrollua duke lexuar kodin SQL. Migrimi nuk u ekzekutua gjatë këtij verifikimi.

- Në bazën e provës ku është instaluar java 11, ekzekuto vetëm `java-12.sql` në Neon SQL Editor. Mos i ekzekuto përsëri versionet e vjetra të funksionit.
- Në një bazë prove bosh, rendi është `aplikacioni/schema.sql`, `aplikacioni/schema-java05.sql`, `kerkesat.sql`, `njoftimet.sql`, `java-12.sql`. Përdor vetëm të dhëna fiktive.

## Rezultatet e verifikimit

### Testet automatike të ekzekutuara

Në dosjen `aplikacioni`, komanda `npm test` me Node.js 24 përfundoi me **4 teste të kaluara, 0 dështime dhe 0 të anashkaluara**. Skedari `tests/acceptance.test.mjs` thërret funksionet reale të API-së. Skedarët `tests/route.mjs` dhe `tests/session.mjs` mundësojnë izolimin e sesionit. Përgjigjet e transportit HTTP të Neon u simuluan.

| Testi | Rezultati i vëzhguar |
| --- | --- |
| Sesioni dhe hyrjet e pavlefshme | Sesioni i munguar ose i pavlefshëm dha 401. JSON i dëmtuar dhe ID-të e pavlefshme dhanë 400. Nuk u dërgua SQL. |
| Parametrat dhe përgjigjet e PATCH | U dërguan vetëm ID-ja e kërkesës dhe ajo e sesionit. Rezultatet e simuluara të funksionit u kthyen në 200, 403, 409 ose 500 sipas rastit. |
| Gabimi i lidhjes me bazën | API ktheu 500 me mesazh të përgjithshëm pa zbuluar hollësi të brendshme. |
| Leximi me GET | ID-të e kërkesave mbetën vargje teksti. Përgjigjja për udhëtarin nuk përmbante fushën `udhetar_id`. |

### Testet e bazës së të dhënave — të paekzekutuara

Paketa e veçantë `tests/postgres.test.mjs` përmban 10 teste integrimi. Ekzekutimi u bllokua nga mungesa e lejes për Docker. Këto teste nuk përfshihen në katër rezultatet e mësipërme. Mbeten të paverifikuara në PostgreSQL autorizimi sipas profilit dhe pronësisë, pranimi i përsëritur, gara për vendin e fundit, njoftimi unik dhe anulimi i ndryshimeve kur dështon ruajtja e njoftimit. Përshkrimet e tre rasteve më sipër shpjegojnë sjelljen e pritur sipas kodit.

## Provat manuale — ende të paverifikuara

Përdor një bazë Neon të izoluar dhe llogari prove. Nise aplikacionin me `npm run dev` te `aplikacioni`. Hape aplikacionin në sesione të ndara për pronarin, një shofer tjetër dhe dy udhëtarë. Kontrollo rolet dhe pronësinë para provës.

Për secilin rast shëno ID-të reale të provës, orën, kodet HTTP dhe trupat JSON nga Network, gjendjen para/pas në bazë dhe pamjet pas rifreskimit. Fshih cookies, tokenët dhe të dhënat personale. Sjelljet e përshkruara më sipër janë pritshmëritë.

1. Dërgo të njëjtën kërkesë PATCH pa sesion, si udhëtar dhe si shofer tjetër. Provo edhe një ID të pavlefshme. Verifiko që nuk ka ndryshime.
   - ID dhe gjendja para/pas — [plotëso]
   - Përgjigjet reale dhe pamjet — [plotëso]
2. Si pronar, prano një kërkesë në një udhëtim me dy vende dhe ridërgo të njëjtën PATCH. Verifiko vendet dhe numrin e njoftimeve.
   - ID dhe gjendja para/pas — [plotëso]
   - Përgjigjet reale dhe pamjet — [plotëso]
3. Në një udhëtim tjetër me një vend krijo dy kërkesa në pritje. Në Console të shoferit përdor kodin më poshtë me ID-të e provës. Rifresko të tre sesionet. Provo sërish kërkesën në pritje me zero vende.
   - ID dhe gjendja para/pas — [plotëso]
   - Përgjigjet reale, njoftimi dhe pamjet nga të tre sesionet — [plotëso]

```js
await Promise.all(["ID_A", "ID_B"].map(async kerkesaId => {
  const r = await fetch("/api/kerkesat", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kerkesaId })
  })
  return { kerkesaId, status: r.status, body: await r.json() }
}))
```

### Verifikimi nga kolegu — plotësohet manualisht

- Kolegu, data, rasti i përsëritur, rezultati dhe lidhja e provës — [plotëso]

### Ndihma nga AI

AI ndihmoi me kodin, migrimin, testet dhe raportin. Rezultatet e provave reale dhe konfirmimi i kolegut plotësohen pas verifikimit.
