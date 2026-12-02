# BettercallWallee 1.0.0

Rechtsrecherche und Vorprüfung für Claude Code nach Schweizer, EU-, deutschem, österreichischem und luxemburgischem Recht, mit Schwerpunkt Zahlungsverkehr. 27 Fachanwälte prüfen Rechtsfragen und Vertragsklauseln, ein Gegenanwalt greift jedes Ergebnis an. Jede Rechtsaussage wird am amtlichen Text belegt und gekennzeichnet.

> **Keine Rechtsberatung.** BettercallWallee liefert eine belegte Vorprüfung. Die Freigabe von wallee-Vertragstexten bleibt bei Legal (Sascha Krüsi). Für verbindliche Aussagen im Ausland braucht es eine dort zugelassene Anwältin oder einen Anwalt.

## Was es kann

| Befehl | Zweck |
|---|---|
| `/bettercallwallee:frage` | Rechtsfrage beantworten: anwendbares Recht bestimmen, Fachanwälte beiziehen, Gegenanwalt |
| `/bettercallwallee:klausel-pruefen` | Vertragsklausel prüfen, Formulierungsvorschläge, Abgleich mit dem wallee-Playbook |
| `/bettercallwallee:zitate-pruefen` | Alle Zitate eines Textes an der Quelle prüfen |
| `/bettercallwallee:doctor` | Erreichbarkeit der Quellen prüfen |

Kennzeichnung jeder Rechtsaussage: `[Fedlex]`, `[EU]`, `[DE]`, `[AT]`, `[LU]` (Gesetz), `[BGer]`, `[EuGH]`, `[BGH]`, `[OGH]`, `[Entscheid]` (Rechtsprechung), je mit Link, oder `[nicht verifiziert]`. Was laut Quelle nicht existiert, heisst `[nicht existent]`.

Vor jeder Ausgabe prüft `antwort_pruefen` die ganze Antwort: jedes Zitat an der Quelle, inklusive Erwägung (BGE, BGer), Randnummer (EuGH, BGH) und Punkt (OGH), und jede Zeile mit Zitat ohne Marke. Ein Stop-Hook prüft danach die Form (Kurzantwort zuerst, höchstens zwei Sätze, keine Statusmeldungen).

Abnahme: [docs/abnahme-v1.md](docs/abnahme-v1.md).

## Rechtsordnungen und Quellen

| Rechtsordnung | Quelle (amtlich) | Inhalt | Stand |
|---|---|---|---|
| CH | Fedlex (SPARQL, Akoma Ntoso) | alle geltenden Bundeserlasse, de/fr/it, Stichtag wählbar | konsolidierte Fassung |
| CH Rechtsprechung | entscheidsuche.ch | BGE, BGer, Bundesgerichte, kantonale Gerichte; BGE-Seitenzitate werden zugeordnet | |
| EU | CELLAR (Amt für Veröffentlichungen) | Rechtsakte über CELEX, neueste konsolidierte Fassung mit Text, de/fr/it/en; EuGH-Urteile, auch «welche Urteile legen diesen Rechtsakt aus» | |
| DE | gesetze-im-internet.de (BMJ) | alle Bundesgesetze und -verordnungen | aktuelle Fassung, kein Stichtag |
| DE Rechtsprechung | rechtsprechung-im-internet.de | Entscheide der Bundesgerichte (BGH, BAG, BFH, BVerwG, BVerfG) über Aktenzeichen | |
| AT | RIS, offene Schnittstelle | Bundesrecht konsolidiert, Stichtag wählbar | |
| AT Rechtsprechung | RIS Justiz | OGH und ordentliche Gerichte über Geschäftszahl | |
| LU | Legilux (SPARQL, Akoma Ntoso) | konsolidierte Gesetze, Französisch; Kurzbezeichnungen LSP, Loi AML | |
| LT | – | **nicht angebunden**: amtliche Portale blocken maschinelle Abrufe | |
| FR | – | **nicht angebunden**: Légifrance braucht ein PISTE-Konto | |

Geprüfte Kurzbezeichnungen im EU-Recht: DSGVO, PSD2, IFR, EMD2, IPR (Instant Payments), SEPA-VO, CBPR, AMLR, AMLA-VO, AMLD6, TFR, MICA, DORA, RTS-SCA, Rom I, Rom II, Brüssel Ia, eIDAS, Klausel-RL, Verbraucherrechte-RL, DSA, DMA. Andere Rechtsakte über CELEX, «Verordnung (EU) 2016/679», «RL 2009/110/EG» oder die Titelsuche (`gesetz_suchen` mit `rechtsordnung: "EU"`).

Fallsammlung: [docs/eugh-leitfaelle-zahlungsverkehr.md](docs/eugh-leitfaelle-zahlungsverkehr.md) mit 19 EuGH-Urteilen zum Zahlungsverkehr.

**Anwälte:** 18 für Schweizer Rechtsgebiete (Verfassung bis IPR), 4 für EU-Recht (Zahlungsverkehr, Datenschutz, Geldwäscherei und Krypto, digitale Resilienz), 5 für Länder (Deutschland, Österreich, Luxemburg, Litauen, Frankreich) und der Gegenanwalt.

**Werkzeuge des Servers:** `gesetz_suchen` (CH, EU, DE, AT), `artikel_holen` (CH, EU, DE, AT, LU), `zitat_pruefen`, `antwort_pruefen`, `zitate_extrahieren` (lokal), `entscheide_suchen`, `entscheid_holen` (CH, DE, AT), `eu_rechtsprechung`, `eu_urteil_holen`, `status`.

## Grenzen

- **Nicht abrufbar:** kantonales Recht, Recht der deutschen und österreichischen Länder, Verordnungen und Rundschreiben der Aufsichtsbehörden (FINMA, BaFin, FMA, CSSF, Lietuvos bankas, EBA), Kommentare, Entscheide unterer Gerichte in DE und AT, Rechtsprechung in LU, LT und FR, litauisches und französisches Landesrecht. Aussagen dazu erscheinen als `[nicht verifiziert]`.
- Deutsche und österreichische Entscheide nur über das Aktenzeichen, keine Stichwortsuche.
- Luxemburg: Legilux stellt nicht für jede konsolidierte Fassung eine Textdatei bereit (z. B. Finanzsektorgesetz 1993); das wird gemeldet.
- PSD3 und PSR: Endfassung im Amtsblatt am 02.12.2026 nicht nachgewiesen.
- Entscheide, die nur als PDF vorliegen, liefern Regeste und Link, aber keinen Volltext.
- Deutsches Recht: gesetze-im-internet.de ist die amtliche Datenbank; verbindlich ist das Bundesgesetzblatt.
- Amtliche EU-, deutsche und österreichische Texte enthalten «ß»; Zitate bleiben unverändert.

## Datenschutz

Nach aussen gehen nur Abkürzungen, SR- und CELEX-Nummern, Artikelnummern und kurze Stichworte, ausschliesslich an die Quellen in der Tabelle oben. `zitate_extrahieren` und die Formatprüfung laufen lokal. Suchanfragen mit mehreren Sätzen, Firmennamen mit Rechtsform oder Beträgen lehnt der Server ab. Nachweis über das Netzwerkprotokoll (siehe Entwicklung).

## Installation

Voraussetzung: **Node.js ab Version 18** (`node --version`) und Lesezugriff auf das GitHub-Repo.

### Claude Code (Terminal)

```bash
claude plugin marketplace add forseti1982/bettercallwallee
```

```bash
claude plugin install bettercallwallee@wallee-bettercallwallee
```

Danach eine neue Sitzung starten und `/bettercallwallee:doctor` ausführen.

### Claude-Desktop-App (Code-Tab und lokale Cowork-Sitzungen)

1. In einer Sitzung im Code-Tab eingeben: `/plugin install bettercallwallee --marketplace forseti1982/bettercallwallee`
2. Sitzung neu starten.
3. `/bettercallwallee:doctor` ausführen.

Auf claude.ai im Browser läuft das Plugin nicht, weil der Server lokal läuft.

### Zum Testen ohne Installation

```bash
claude --plugin-dir ~/Developer/bettercallwallee
```

### Updates

```bash
claude plugin update bettercallwallee@wallee-bettercallwallee
```

## Netzwerkfilter

Für Cloud-Sitzungen oder Firmennetze müssen diese Adressen erlaubt sein: `fedlex.data.admin.ch`, `entscheidsuche.ch`, `publications.europa.eu`, `www.gesetze-im-internet.de`, `www.rechtsprechung-im-internet.de`, `data.bka.gv.at`, `ogd.ris.bka.gv.at`, `data.legilux.public.lu`. Die Links in den Antworten zeigen zusätzlich auf `www.fedlex.admin.ch`, `eur-lex.europa.eu`, `www.ris.bka.gv.at` und `legilux.public.lu` (nur zum Öffnen im Browser).

## Entwicklung

```bash
cd server && npm install
```

```bash
npm test
```

```bash
npm run build
```

- `npm test` läuft ohne Netz mit gespeicherten Antworten (`server/tests/fixtures`).
- `node tests/aufnehmen.ts` ruft die Abnahmefälle live ab und erneuert die Fixtures.
- Nachweis, was hinausgeht: Claude Code mit `BCW_NETZPROTOKOLL=/pfad/netz.jsonl` und `BCW_WERKZEUGPROTOKOLL=/pfad/werkzeuge.jsonl` starten, danach `node tests/netzprotokoll-pruefen.ts /pfad/netz.jsonl vertrag.txt`. Das Skript meldet jede Anfrage, die Text aus dem Vertrag enthält; das Werkzeugprotokoll zeigt, was die Anwälte an die Werkzeuge übergeben haben (lange Texte nur als Länge).
- Formprüfung von Testantworten: `node tests/antworten-bewerten.ts <verzeichnis> [gold.json]`.
- `npm run build` erzeugt `server/dist/server.mjs`; diese Datei wird mit eingecheckt, damit Installierende nichts bauen müssen.
- Die Spezialisten entstehen aus `scripts/agenten-erzeugen.mjs`. Änderungen dort machen, dann `node scripts/agenten-erzeugen.mjs`.
- Version bei jeder Änderung in `.claude-plugin/plugin.json`, `server/package.json`, `server/src/http.ts`, README und CHANGELOG nachführen.

Quellen: Bundesrecht von [Fedlex](https://www.fedlex.admin.ch). Rechtsprechung über die offene Schnittstelle von [entscheidsuche.ch](https://entscheidsuche.ch); massgeblich ist der amtlich publizierte Entscheid.
