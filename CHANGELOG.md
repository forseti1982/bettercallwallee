# Änderungen

## 0.1.0 (02.12.2026, final, von Martin Bitzer freigegeben)

- MCP-Server mit sieben Werkzeugen: `gesetz_suchen`, `artikel_holen`, `zitate_extrahieren`, `zitat_pruefen`, `entscheide_suchen`, `entscheid_holen`, `status`
- Bundesrecht aus Fedlex (alle geltenden Erlasse, de/fr/it, Stichtag wählbar)
- Rechtsprechung aus entscheidsuche.ch (BGE, BGer, weitere Bundesgerichte, kantonale Gerichte)
- 18 Fachspezialisten als Plugin-Agenten
- Skills `frage`, `klausel-pruefen`, `zitate-pruefen`, `doctor`
- Lokaler Cache (Gesetze 24 Stunden, Entscheide 30 Tage), Drosselung auf 1 Anfrage pro Sekunde und Quelle
- Playbook wallee-Positionen 0.1 aus AGB v2.8 und Datenschutzhinweisen v2.1
- Netzwerkprotokoll über `BCW_NETZPROTOKOLL` zum Nachweis, was hinausgeht
- Entscheidsuche: Rückfall auf ODER-Suche, wenn mit allen Begriffen nichts gefunden wird
- Gleichzeitige Abrufe derselben Quelle werden zusammengelegt
- 28 automatische Tests ohne Netz; Abnahme in `docs/abnahme.md`
