# Änderungen

## 0.1.0 (02.12.2026, Entwurf)

- MCP-Server mit sieben Werkzeugen: `gesetz_suchen`, `artikel_holen`, `zitate_extrahieren`, `zitat_pruefen`, `entscheide_suchen`, `entscheid_holen`, `status`
- Bundesrecht aus Fedlex (alle geltenden Erlasse, de/fr/it, Stichtag wählbar)
- Rechtsprechung aus entscheidsuche.ch (BGE, BGer, weitere Bundesgerichte, kantonale Gerichte)
- 18 Fachspezialisten als Plugin-Agenten
- Skills `frage`, `klausel-pruefen`, `zitate-pruefen`, `doctor`
- Lokaler Cache (Gesetze 24 Stunden, Entscheide 30 Tage), Drosselung auf 1 Anfrage pro Sekunde und Quelle
- 26 automatische Tests ohne Netz
