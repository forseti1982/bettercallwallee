---
name: zitate-pruefen
description: Findet alle Gesetzes- und Entscheidzitate in einem Text (Schweiz, EU, Deutschland, Österreich, Luxemburg, EuGH, BGH, OGH), prüft Existenz, Erwägung und Randnummer an der amtlichen Quelle und ob der Wortlaut die Aussage stützt. Verwenden bei «Zitate prüfen», «stimmen die Artikel», «Quellen kontrollieren».
argument-hint: "[Text oder Datei]"
---

# Zitate prüfen

1. **Prüfen in einem Schritt:** `antwort_pruefen` mit dem ganzen Text. Es erkennt alle Zitate lokal (Schweiz, EU, Deutschland, Österreich, Luxemburg, EuGH, BGH, OGH), prüft jedes an der Quelle mit Erwägung oder Randnummer und meldet Zeilen ohne Marke. Der Text verlässt den Rechner nicht, nur die einzelnen Zitate.
2. **Nachfassen:** Für einzelne Zitate mit Befund bei Bedarf `zitat_pruefen` oder `artikel_holen`. Bei Gesetzeszitaten zusätzlich den Wortlaut aus der Antwort lesen. Bei Entscheiden die Regeste lesen, bei Bedarf `entscheid_holen` für die zitierte Erwägung.
3. **Stützt der Wortlaut die Aussage?** Lies den Satz im Text, in dem das Zitat steht, und vergleiche mit Wortlaut oder Regeste: **ja**, **nein** (mit Grund) oder **unklar** (mit Grund).
4. Mehr als 30 Zitate: frag, ob alle oder eine Auswahl geprüft werden sollen.

## Ausgabe

| Nr. | Zitat (normalisiert) | Format | An der Quelle gefunden | Stützt die Aussage | Link |
|---|---|---|---|---|---|

Danach: Liste der Fehler mit Korrekturvorschlag. Ein BGE, der nicht gefunden wird, ist oft eine Seitenangabe in einem anderen Entscheid; sag das, statt eine Fundstelle zu erfinden.

Quellenangabe für Entscheide: «Quelle: entscheidsuche.ch».
