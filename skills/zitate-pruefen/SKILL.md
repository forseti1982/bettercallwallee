---
name: zitate-pruefen
description: Findet alle Gesetzes- und Entscheidzitate in einem Text, prüft Format und Existenz an Fedlex und entscheidsuche.ch und ob der Wortlaut die Aussage stützt. Verwenden bei «Zitate prüfen», «stimmen die Artikel», «Quellen kontrollieren».
argument-hint: "[Text oder Datei]"
---

# Zitate prüfen

1. **Extrahieren:** `zitate_extrahieren` mit dem ganzen Text. Das läuft lokal, der Text verlässt den Rechner nicht.
2. **Prüfen:** Für jedes Zitat `zitat_pruefen`. Bei Gesetzeszitaten zusätzlich den Wortlaut aus der Antwort lesen. Bei Entscheiden die Regeste lesen, bei Bedarf `entscheid_holen` für die zitierte Erwägung.
3. **Stützt der Wortlaut die Aussage?** Lies den Satz im Text, in dem das Zitat steht, und vergleiche mit Wortlaut oder Regeste: **ja**, **nein** (mit Grund) oder **unklar** (mit Grund).
4. Mehr als 30 Zitate: frag, ob alle oder eine Auswahl geprüft werden sollen.

## Ausgabe

| Nr. | Zitat (normalisiert) | Format | An der Quelle gefunden | Stützt die Aussage | Link |
|---|---|---|---|---|---|

Danach: Liste der Fehler mit Korrekturvorschlag. Ein BGE, der nicht gefunden wird, ist oft eine Seitenangabe in einem anderen Entscheid; sag das, statt eine Fundstelle zu erfinden.

Quellenangabe für Entscheide: «Quelle: entscheidsuche.ch».
