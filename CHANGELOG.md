# Änderungen

## 1.0.0 (02.12.2026)

Ergebnis aus 27 Testrunden, drei Testzyklen mit unabhängiger Bewertung (7,8 → 9,1 → 9,3 von 10 Punkten) und drei Kontrollläufen. Abnahme in `docs/abnahme-v1.md`.

**Neu gegenüber 0.3.0**
- Randnummern bei BGH (Rn.) und Punkte bei OGH (Pkt.) werden am Volltext geprüft
- Stop-Hook prüft die Form jeder Antwort technisch (Kurzantwort zuerst, höchstens zwei Sätze, keine Status- oder englischen Zeilen, keine Bemerkungen über Tests)
- `antwort_pruefen` für die Selbstkontrolle der ganzen Antwort; Pinpoint-Prüfung über den ganzen Volltext
- Anwälte suchen bei älteren BGE nach neuerer Praxis
- 90 automatische Tests ohne Netz; Formprüfung von Testantworten (`tests/antworten-bewerten.ts`)

## 0.3.0 (02.12.2026)

Ergebnis aus 18 Testrunden und zwei Testzyklen mit unabhängiger Bewertung.

**Quellen und Rechtsordnungen**
- EU-Recht aus CELLAR: neueste konsolidierte Fassung mit Text, Rückfall auf ältere Fassungen und das Amtsblatt, Warnung bei aufgehobenen Rechtsakten; ältere Formate (Rom I, Brüssel Ia, Klauselrichtlinie); Kurzbezeichnungen für Zahlungs-, Geldwäscherei-, Datenschutz-, Kollisions- und Digitalrecht
- EuGH: Urteile, die einen Rechtsakt auslegen; Urteil im Wortlaut mit Tenor; Hinweis, wenn ein Urteil aufgehobenes Recht auslegt
- Deutschland: Bundesrecht aus gesetze-im-internet.de, Abkürzungen über die amtlichen Teillisten; Entscheide der Bundesgerichte aus rechtsprechung-im-internet.de
- Österreich: Bundesrecht aus dem RIS (Stichtag, Paragrafen in Artikeln, vollständige Aufzählungen); OGH-Entscheide aus RIS Justiz
- Luxemburg: Zahlungsdienste-, Geldwäsche- und Finanzsektorgesetz aus Legilux; ehrliche Meldung, wenn Legilux keine Textdatei bereitstellt
- Litauen und Frankreich bewusst nicht angebunden (Bot-Schutz bzw. Konto nötig)

**Prüfung und Ehrlichkeit**
- `zitat_pruefen` für EU-, DE-, AT- und LU-Zitate sowie EuGH, BGH und OGH; Pinpoints (BGE-Erwägung, EuGH-Randnummer) werden am Volltext geprüft
- BGE-Seitenzitate werden dem enthaltenden Entscheid zugeordnet, mit Obergrenze gegen falsche Vorschläge
- Künftige Fassungen (CH, LU), ignorierter Stichtag (DE) und abgeschnittene Texte werden gemeldet
- Leere Suchergebnisse nur 6 Stunden im Cache
- `gesetz_suchen` auch für EU, DE und AT

**Anwälte und Skills**
- 27 Fachanwälte (18 CH, 4 EU, 5 Länder) und Gegenanwalt
- Pflicht: Beleg trägt genau die Aussage, Pinpoints prüfen, Rolle im Zahlungsfluss klären, Selbstkontrolle vor der Ausgabe, Marke `[nicht existent]`, Längengrenzen

**Nachweis**
- Werkzeugprotokoll `BCW_WERKZEUGPROTOKOLL` (lange Texte nur als Länge), dazu Netzwerkprotokoll
- 85 automatische Tests ohne Netz; Fallsammlung `docs/eugh-leitfaelle-zahlungsverkehr.md`

## 0.2.0 (02.12.2026)

- EU, DE, AT, LU in `artikel_holen`; 27 Fachanwälte und Gegenanwalt; Skills auf Rechtsordnungen erweitert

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
