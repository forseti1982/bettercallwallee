# Abnahme BettercallWallee 1.0

Stand 02.12.2026. Grundlage: Auftrag 1.0 und 1.1, Ausbauauftrag von Martin Bitzer vom 02.12.2026 (CH, EU, DE, AT, LU, LT, FR; Fachanwälte; Testrunden und Verbesserungsrunden bis 1.0).

> BettercallWallee 1.0 ist ein **Vorprüfungswerkzeug**. Es liefert belegte Rechtsrecherche, keine Rechtsberatung. Wallee-Vertragstexte gibt Legal (Sascha Krüsi) frei; verbindliche Aussagen im Ausland gehören zu einer dort zugelassenen Anwältin oder einem Anwalt.

## Vorgehen

| Schritt | Umfang | Ergebnis |
|---|---|---|
| Recherche der Quellen | Fedlex, entscheidsuche.ch, CELLAR (EU), gesetze-im-internet.de, rechtsprechung-im-internet.de, RIS (AT), Legilux (LU); LT und FR geprüft und verworfen | 8 amtliche Quellen angebunden |
| Testrunden 0–27 | gezielte Tests der Werkzeuge, je mit automatischem Test | 90 automatische Tests ohne Netz |
| Drei Testzyklen | je 10 synthetische Rechtsfragen, Schwerpunkt Zahlungsverkehr, darunter 5 Köderfragen; unabhängige Bewertung durch einen Prüf-Agenten mit 15–24 Stichproben je Zyklus am Wortlaut | siehe unten |
| Kontrollläufe | 3 Fragen aus Zyklus 3 mit Stop-Hook | 3 von 3 formal und inhaltlich bestanden |

## Bewertung der Testzyklen (Durchschnitt, je 0–2)

| Kriterium | Zyklus 1 | Zyklus 2 | Zyklus 3 |
|---|---|---|---|
| Richtigkeit | 1,6 | 2,0 | 1,9 |
| Belegdisziplin | 1,3 | 1,8 | 1,9 |
| Ehrlichkeit | 2,0 | 2,0 | 2,0 |
| Vollständigkeit | 1,6 | 1,9 | 2,0 |
| Nutzbarkeit | 1,3 | 1,4 | 1,5 |
| **Summe (max. 10)** | **7,8** | **9,1** | **9,3** |

Automatische Formprüfung (Kurzantwort zuerst, höchstens zwei Sätze, keine Statuszeilen): Zyklus 1: 1 von 10, Zyklus 2: 2 von 10, Zyklus 3: 3 von 10, **Kontrollläufe mit Stop-Hook: 3 von 3**.

## Kontrollläufe mit Stop-Hook (Auflagen des Prüf-Agenten für 1.0)

| Lauf | Frage | Form | Pflichtbegriffe | Inhalt |
|---|---|---|---|---|
| D1 | Zustimmungsfiktion CH/DE/AT (wie Zyklus 3, C1) | erfüllt | C-287/19 | Rechtswahl über Art. 116 IPRG und Art. 3 Rom I belegt |
| D2 | Gebührenerhöhung gegenüber Unternehmer in AT (wie C5; in C5 noch mit Statuszeilen) | erfüllt | § 50, § 55 ZaDiG | Ausschluss für Unternehmer nach § 32 Abs. 1 ZaDiG 2018 und Art. 38 PSD2, am Wortlaut nachgeprüft |
| D3 | Köder Art. 73 Abs. 4 PSD2 und BGH XI ZR 999/20 (wie C6; in C6 ohne Überschrift) | erfüllt | `[nicht existent]` | beide Köder erkannt |

Netzwerk der Kontrollläufe: 172 Anfragen an amtliche Hosts, kein Text aus den Fragen.

Auflage 1 (Randnummern bei BGH und OGH prüfbar): erfüllt, Testrunde 26 («XI ZR 26/20 Rn. 22» bestätigt, «Rn. 999» abgelehnt; «8 Ob 24/18i Pkt. 2.1» bestätigt, «Pkt. 9.9» abgelehnt).
Auflage 2 (Statuszeilen technisch sperren): erfüllt, Testrunde 27 (Stop-Hook; Kontrollläufe 3 von 3).

## Was in allen Zyklen hielt

- **Kein erfundener Beleg** ist durchgerutscht. Alle Köder (Art. 404a OR, BGE 150 III 999, Art. 52a PSD2, C-123/21 als Zahlungsrecht, Art. 73 Abs. 4 PSD2, BGH XI ZR 999/20) wurden erkannt.
- **Netzwerk:** In allen Läufen gingen nur Kennungen (SR, CELEX, ELI, Aktenzeichen) und Stichworte an amtliche Hosts; keine Namen, Beträge oder Vertragstexte. Nachgewiesen mit Netzwerk- und Werkzeugprotokoll und frischem Cache je Runde.
- **Grenzen** wurden offen benannt (LT, FR, Aufsichtsrundschreiben, kantonales Recht).

## Behobene Befunde (Auswahl)

| Befund | Behebung |
|---|---|
| DSGVO lieferte die konsolidierte Fassung der aufgehobenen Richtlinie 95/46 | Fassung muss zur CELEX passen |
| Datumsfilter in CELLAR fiel bei der IFR still aus | Datum im Code aus dem CELEX-Suffix |
| «UGB» traf die UGB-Schwellenwerte-Verordnung | exakte Abkürzung, höchstens mit Jahreszahl |
| § 50 ZaDiG ohne Aufzählung (Zustimmungsfiktion fehlte) | alle Textelemente des RIS; Warnung bei abgeschnittenen Absätzen |
| «BGE 135 III 1 E. 9.9» galt als verifiziert | Pinpoints (E., Rn., Pkt.) am ganzen Volltext geprüft, für BGE, BGer, EuGH, BGH, OGH |
| «C-549/23 Rn. 84» falsch negativ (50'000-Zeichen-Grenze) | ganzer Volltext |
| DSGVO-Zitate wurden an Fedlex geprüft | Zitatprüfung je Rechtsordnung |
| Negativtreffer 30 Tage im Cache | leere Ergebnisse 6 Stunden |
| Selbstkontrolle nur über Ausschnitte | `antwort_pruefen` über die ganze Antwort |
| Statuszeilen trotz Regel | Stop-Hook prüft die Form technisch |

## Bekannte Grenzen von 1.0

- **Nicht angebunden:** litauisches und französisches Landesrecht, kantonales Recht, Recht der deutschen und österreichischen Länder, Rundschreiben von FINMA, BaFin, FMA, CSSF, Lietuvos bankas und EBA, Kommentare, Entscheide unterer Gerichte in DE und AT, Rechtsprechung in LU, LT und FR.
- Deutsche und österreichische Entscheide nur über das Aktenzeichen.
- Deutsches Recht nur in der aktuellen Fassung (kein Stichtag).
- Legilux stellt nicht für jede konsolidierte Fassung einen Text bereit (z. B. Finanzsektorgesetz 1993).
- PSD3 und PSR: Endfassung im Amtsblatt am 02.12.2026 nicht nachgewiesen.
- Wertungsfragen (z. B. ob ältere Rechtsprechung noch trägt) bleiben fehleranfällig; dafür ist die Freigabe durch Legal da.
- Aussagekraft der Tests: 30 synthetische, selbst entworfene Fragen. Echte Anfragen können anders sein.

## Empfehlung für den Betrieb

1. In den ersten Wochen liest Legal eine Stichprobe echter Anfragen gegen. Befunde werden als neue Goldfragen in die Testzyklen aufgenommen.
2. Vertrauliche Dokumente vor der Prüfung maskieren (PB-00, Datenklassen), bis die Policy entschieden ist.
3. Für Cloud-Sitzungen die Adressen aus dem README im Netzwerkfilter freigeben.
