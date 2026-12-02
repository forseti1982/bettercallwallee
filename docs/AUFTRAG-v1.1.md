# Auftrag BettercallWallee, Version 1.1

Stand 02.12.2026 · Auftraggeber: Martin Bitzer, Wallee Group AG · Entwurf, noch ohne DMS-Nummer

Grundlage ist der Auftrag «wallee-recht» Version 1.0 vom 02.12.2026. Diese Fassung hält nur die Änderungen fest, die Martin im Gespräch vom 02.12.2026 entschieden hat. Alles andere aus Version 1.0 gilt weiter.

## Entscheide

| Nr. | Thema | Version 1.0 | Version 1.1 |
|---|---|---|---|
| 1 | Name | wallee-recht | **BettercallWallee**, technisch `bettercallwallee` |
| 2 | Repo | offen | privat, `github.com/forseti1982/bettercallwallee`, lokal `~/Developer/bettercallwallee` |
| 3 | Verteilung | zuerst nur Martin | **von Anfang an im Team verteilbar** (eigener Marketplace im Repo) |
| 4 | Umfang | Vorprüfung wallee-Verträge | **Rechtsexperte für alle Bereiche des Schweizer Rechts**, mit einem eigenen Spezialisten je Fachgebiet |
| 5 | Mehr-Agenten | ausgeschlossen | **18 Fachspezialisten** als Plugin-Agenten (Liste unten), ein Einstieg `/bettercallwallee:frage` |
| 6 | Kantonale Gerichte | ausgeschlossen | **enthalten**, über entscheidsuche.ch (Sammlung «Kanton») |
| 7 | wallee-Playbook | Pflicht vor Skill-Einsatz | **optionales Modul**; Stopp 2 gilt weiter, sobald es gebaut wird |

Unverändert: keine Code- oder Textübernahme aus BetterCallClaude (AGPL), alles lokal, nur öffentliche Abfragen nach aussen, fail-closed, keine Rechtsberatung.

## Fachgebiete (von Martin bestätigt)

1. Verfassungsrecht und Grundrechte
2. Personen-, Familien- und Erbrecht
3. Sachenrecht und Grundbuch
4. Allgemeines Vertragsrecht und Haftpflicht
5. Kauf, Werkvertrag, Auftrag und AGB
6. Arbeitsrecht
7. Mietrecht
8. Gesellschaftsrecht und Handelsregister
9. Wettbewerbs- und Immaterialgüterrecht
10. Datenschutz
11. Finanzmarkt- und Geldwäschereirecht
12. Steuerrecht
13. Sozialversicherungsrecht
14. Strafrecht und Strafprozess
15. Zivilprozess und Schuldbetreibung
16. Verwaltungsrecht und Verwaltungsverfahren
17. Ausländer- und Migrationsrecht
18. Internationales Privatrecht

Für wallee zuerst wichtig: 4, 5, 8, 9, 10, 11.

## Technische Abweichungen von Version 1.0 (begründet)

- **Werkzeug `bge_suchen` heisst `entscheide_suchen`**, weil es auch BGer-Urteile und kantonale Entscheide durchsucht.
- **Keine Abkürzungstabelle im Code.** Fedlex löst jede Abkürzung (de, fr, it) und jede SR-Nummer selbst auf. Die Tabelle aus 6 ist trotzdem geprüft, siehe Phase-0-Bericht.
- **SR-Nummer über die Systematik (`skos:notation`), nicht über `historicalLegalId`.** Das neue DSG hat keine `historicalLegalId`; nur so wird es gefunden.
- **Nur Erlasse mit Status «In Kraft».** Sonst trifft «DSG» das aufgehobene alte Datenschutzgesetz (`eli/cc/1993/…`) und «KG» das frühere Kartellgesetz (`eli/cc/1986/…`).
- **Server-Eintrag in `plugin.json` statt `.mcp.json`.** Eine `.mcp.json` im Repo-Wurzelordner wird beim Arbeiten im Repo zusätzlich als Projekt-Konfiguration gelesen und erzeugt Warnungen.
- **Cache in `${CLAUDE_PLUGIN_DATA}/cache`** statt `~/.wallee-recht/cache`; dieser Ordner überlebt Plugin-Updates.
- **Server als ein gebündeltes JavaScript (`server/dist/server.mjs`) im Repo**, damit Teammitglieder nur Node.js brauchen und nichts installieren müssen.
- **Kennzeichnung um `[Entscheid]` erweitert** für Entscheide anderer Gerichte als des Bundesgerichts.
