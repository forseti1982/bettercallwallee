---
name: klausel-pruefen
description: Prüft eine Vertragsklausel oder einen Vertragsabschnitt (Partnervertrag, AGB, Datenschutzhinweis, Lizenz, Kauf, Dienstleistung) nach Schweizer Recht, belegt jede Rechtsaussage an Fedlex oder entscheidsuche.ch und schlägt kleinstmögliche Änderungen vor. Verwenden bei «Klausel prüfen», «ist diese Haftungsklausel gültig», «AGB prüfen», «Vertrag vorprüfen».
argument-hint: "[Klauseltext oder Datei, optional Rolle]"
---

# Vertragsklausel prüfen

## 1 Einordnen

- Dokumentart (Partnervertrag, AGB, Datenschutzhinweis, Kauf, Dienstleistung, Lizenz …)
- Rolle der eigenen Seite: Anbieterin oder Kundin, Unternehmen oder Konsument
- Anwendbares Recht und Auslandsbezug (dann zusätzlich `internationales-privatrecht` und der Anwalt der betroffenen Rechtsordnung, z. B. `anwalt-deutschland` oder `eu-zahlungsverkehr`)

Fehlt die Rolle, frag einmal nach. Empfehlung: aus Sicht der eigenen Firma als Anbieterin.

## 2 Rechtsfragen benennen

Zerlege die Klausel in einzelne Rechtsfragen (z. B. Haftungsausschluss, Lieferverzug, Gerichtsstand). Beauftrage je Rechtsgebiet den passenden Spezialisten (siehe Skill `frage`, höchstens drei parallel). Übergib den Klauseltext an den Spezialisten, aber weise ihn an, keinen Vertragstext in Werkzeug-Aufrufe zu schreiben.

## 3 Am Wortlaut prüfen

Für jede Norm `artikel_holen`, für jedes Urteil `entscheid_holen`. Zitate aus der Klausel selbst mit `zitate_extrahieren` (lokal) und `zitat_pruefen`.

## 4 Playbook (falls vorhanden)

Liegt ein Playbook der eigenen Firma vor (vom Nutzer genannt oder als Datei unter `${CLAUDE_PLUGIN_ROOT}/playbook/`), gleiche jede Rechtsfrage damit ab und ordne ein:

| Stufe | Bedeutung |
|---|---|
| entspricht | wie Standardposition |
| vertretbare Abweichung | innerhalb Rückfallposition |
| verhandeln | ausserhalb Rückfallposition |
| unzulässig | verstösst gegen zwingendes Recht |

Zwingendes Recht geht dem Playbook vor. Einen Widerspruch meldest du, du wendest das Playbook dann nicht stillschweigend an. Gibt es kein Playbook, lass die Spalte weg und sag das.

## 5 Ausgabe

1. **Kurzurteil** in zwei Sätzen
2. **Tabelle**: Rechtsfrage | Ergebnis | Playbook-Stufe | Beleg (Marke und Link)
3. **Formulierungsvorschläge** als kleinstmögliche Änderung am bestehenden Text (alt → neu)
4. **Restrisiken**

Jede Rechtsaussage trägt genau eine Marke: `[Fedlex]`, `[EU]`, `[DE]`, `[AT]`, `[LU]`, `[BGer]`, `[EuGH]`, `[Entscheid]` (jeweils mit Link) oder `[nicht verifiziert]`.

Vor der Ausgabe: Ergebnis an `bettercallwallee:gegenanwalt` geben und seine Befunde einarbeiten. Danach Selbstkontrolle mit `antwort_pruefen` über die ganze Ausgabe, wie im Skill `frage` (Schritt 7). Die Ausgabe beginnt direkt mit dem Kurzurteil, ohne Zwischenmeldungen.

Schlusszeile immer: «Vorprüfung durch KI, keine Rechtsberatung. Freigabe durch Legal (Sascha Krüsi).»
