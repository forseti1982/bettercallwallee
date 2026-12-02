# BettercallWallee 0.2.0

Rechtsrecherche und Vorprüfung nach Schweizer Recht für Claude Code. 18 Fachspezialisten prüfen Rechtsfragen und Vertragsklauseln; jede Rechtsaussage wird am amtlichen Gesetzestext (Fedlex) oder an der Rechtsprechung (entscheidsuche.ch) belegt und gekennzeichnet.

> **Keine Rechtsberatung.** BettercallWallee liefert eine belegte Vorprüfung. Die Freigabe von wallee-Vertragstexten bleibt bei Legal (Sascha Krüsi).

## Was es kann

| Befehl | Zweck |
|---|---|
| `/bettercallwallee:frage` | Rechtsfrage beantworten, passende Spezialisten beiziehen |
| `/bettercallwallee:klausel-pruefen` | Vertragsklausel prüfen, Formulierungsvorschläge, optional gegen ein Playbook |
| `/bettercallwallee:zitate-pruefen` | Alle Zitate eines Textes an der Quelle prüfen |
| `/bettercallwallee:doctor` | Erreichbarkeit der Quellen prüfen |

Kennzeichnung jeder Rechtsaussage: `[Fedlex]`, `[BGer]`, `[Entscheid]` (je mit Link) oder `[nicht verifiziert]`.

**Fachspezialisten:** Verfassungsrecht · Personen-, Familien- und Erbrecht · Sachenrecht · Vertragsrecht und Haftpflicht · Kauf, Werk, Auftrag, AGB · Arbeitsrecht · Mietrecht · Gesellschaftsrecht · Wettbewerb und Immaterialgüter · Datenschutz · Finanzmarkt und Geldwäscherei · Steuerrecht · Sozialversicherungsrecht · Strafrecht · Zivilprozess und SchKG · Verwaltungsrecht · Migrationsrecht · Internationales Privatrecht

**Werkzeuge des Servers:** `gesetz_suchen`, `artikel_holen`, `zitat_pruefen`, `zitate_extrahieren` (lokal), `entscheide_suchen`, `entscheid_holen`, `status`.

## Grenzen

- Bundesrecht vollständig, **kantonales Recht nicht** (keine geprüfte amtliche Schnittstelle). Kantonale Entscheide sind über entscheidsuche.ch abrufbar.
- Keine Kommentare, keine FINMA-Rundschreiben, kein EU-Recht. Solche Aussagen erscheinen als `[nicht verifiziert]`.
- Entscheide, die nur als PDF vorliegen, liefern Regeste und Link, aber keinen Volltext.

## Datenschutz

Nach aussen gehen nur SR-Nummern, Artikelnummern, Abkürzungen und kurze Stichworte an `fedlex.data.admin.ch` und `entscheidsuche.ch`. `zitate_extrahieren` und die Formatprüfung laufen lokal. Suchanfragen mit mehreren Sätzen, Firmennamen mit Rechtsform oder Beträgen lehnt der Server ab.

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

Für Cloud-Sitzungen oder Firmennetze müssen diese Adressen erlaubt sein: `fedlex.data.admin.ch`, `entscheidsuche.ch`. Die Links in den Antworten zeigen zusätzlich auf `www.fedlex.admin.ch` (nur zum Öffnen im Browser).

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
- Nachweis, was hinausgeht: Claude Code mit `BCW_NETZPROTOKOLL=/pfad/netz.jsonl` starten, danach `node tests/netzprotokoll-pruefen.ts /pfad/netz.jsonl vertrag.txt`. Das Skript meldet jede Anfrage, die Text aus dem Vertrag enthält.
- `npm run build` erzeugt `server/dist/server.mjs`; diese Datei wird mit eingecheckt, damit Installierende nichts bauen müssen.
- Die Spezialisten entstehen aus `scripts/agenten-erzeugen.mjs`. Änderungen dort machen, dann `node scripts/agenten-erzeugen.mjs`.
- Version bei jeder Änderung in `.claude-plugin/plugin.json`, `server/package.json`, `server/src/http.ts`, README und CHANGELOG nachführen.

Quellen: Bundesrecht von [Fedlex](https://www.fedlex.admin.ch). Rechtsprechung über die offene Schnittstelle von [entscheidsuche.ch](https://entscheidsuche.ch); massgeblich ist der amtlich publizierte Entscheid.
