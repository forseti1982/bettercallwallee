# Abnahme BettercallWallee 0.1.0

Stand 02.12.2026. Kriterien aus Auftrag 1.0, Abschnitt 10.

| Nr. | Kriterium | Ergebnis | Beleg |
|---|---|---|---|
| 1 | Art. 100 OR Abs. 1 im Wortlaut mit «rechtswidrige Absicht oder grobe Fahrlässigkeit» | erfüllt | Test «Art. 100 OR Abs. 1 …», Live-Aufruf über MCP |
| 2 | Art. 2 ZGB, Art. 19 OR, Art. 119 OR, Art. 9 DSG mit Stand und Link | erfüllt | Tests «Art. … mit Stand und Link» |
| 3 | Art. 9999 OR ergibt Fehlermeldung ohne Text | erfüllt | Test «Art. 9999 OR …» |
| 4 | Format: «Art. 100 Abs. 1 OR», «Art. 8a UWG», «BGE 145 III 229» gültig, «Art. OR 100» abgelehnt | erfüllt | Tests «zitat_pruefen» |
| 5 | BGE mit Regeste, Link und Quellenangabe | erfüllt | Test «entscheid_holen …» (BGE 145 III 225) |
| 6 | Ohne Netz klare Fehler, `zitate_extrahieren` funktioniert | erfüllt | Tests «ohne Netz» |
| 7 | Netzwerkprotokoll eines Probelaufs `klausel-pruefen`: kein Vertragstext | erfüllt | siehe unten |
| 8 | Probelauf Partnervertrag § 3.7: Art. 100 Abs. 1 OR mit `[Fedlex]` und Link, Abgleich mit AGB A12 | erfüllt | siehe unten |
| 9 | Tests grün ohne Netz | erfüllt | 28 von 28 (`npm test`) |
| 10 | Plugin lädt, Skills erscheinen, Prüfbefehl ohne Fehler | erfüllt | `claude plugin validate --strict .` bestanden; Server «Connected»; Probelauf über `--plugin-dir` |
| 11 | Kein «ß», keine Ersatzschreibweisen | erfüllt für Texte und Meldungen | technische Feldnamen der JSON-Ausgabe (z. B. `format_gueltig`) sind ASCII |

## Probelauf (Kriterien 7 und 8)

- Aufruf: Claude Code 2.1.330 ohne Bildschirm (`-p`), nur dieses Plugin über `--plugin-dir`, erlaubt nur die Plugin-Werkzeuge, Agenten, Skills und Lesen; leerer Cache; `BCW_NETZPROTOKOLL` gesetzt.
- Eingabe: § 3.7 (Lieferverzug) des Partnervertrags WAL-SAL-PV-2026-005 Version 1.16, mit Partnername und Vertragsnummer.
- Netzwerkprotokoll: 13 Anfragen, ausschliesslich an `fedlex.data.admin.ch` (11) und `entscheidsuche.ch` (2). Inhalt: Abkürzung «OR», SPARQL-Abfragen, Abruf der OR-Fassung vom 01.10.2026, zwei Stichwortsuchen («Unklarheitenregel …», «Unklarheitenregel Freizeichnungsklausel»). Prüfung mit `server/tests/netzprotokoll-pruefen.ts` gegen den ganzen Vertragstext (Firmenname, Adresse, UID, jede Wortfolge aus vier Wörtern): **0 Funde**.
- Ausgabe: Kurzurteil, Tabelle mit neun Rechtsfragen, Playbook-Stufen, drei Formulierungsvorschläge, Restrisiken, Schlusszeile. Art. 100 Abs. 1 OR mit `[Fedlex]` und Link; ausdrücklicher Abgleich mit AGB A12 (höhere Gewalt, Lieferengpässe) und A1.4 (Vorrang des Partnervertrags). Weitere belegte Normen: Art. 100 Abs. 2, 101 Abs. 2, 102 Abs. 2, 103, 107, 109, 190 OR.
- Die Ausgabe enthält Vertragstext und bleibt deshalb lokal; sie ist nicht im Repo.

## Befunde und Behebung

| Befund | Behebung |
|---|---|
| § 3.7 in Version 1.16 enthält keinen «Vorbehalt der Selbstbelieferung», anders als Auftrag 1.0 schreibt; auch sonst nicht im Vertrag | keine Änderung am Plugin; geprüft wurde § 3.7 wie er ist |
| Entscheidsuche ohne Treffer, weil alle Stichworte vorkommen mussten | Rückfall auf ODER-Suche mit Hinweis `suchmodus: "oder"`; Spezialisten suchen mit ein bis drei Begriffen und Varianten |
| OR-Fassung zweimal geladen, weil zwei Spezialisten gleichzeitig anfragten | gleichzeitige Abrufe teilen sich einen Abruf |
| Spezialisten kennen die AGB nur über das Playbook, nicht im Wortlaut | bewusst so: AGB gehören nicht ins Repo; im Ergebnis korrekt gekennzeichnet |

## Nicht geprüft

- Spezialisten ausserhalb von Vertragsrecht und Kauf (16 von 18 Gebieten) nur über den Prüfbefehl, nicht mit einem eigenen Probelauf.
- Installation über den Marketplace aus GitHub (braucht den Stand auf `main`).
- Französische und italienische Ausgabe der Skills.
