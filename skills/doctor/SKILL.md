---
name: doctor
description: Prüft, ob BettercallWallee seine Quellen erreicht (Fedlex, entscheidsuche.ch), und erklärt Störungen in einfacher Sprache. Verwenden bei «doctor», «geht das Plugin», «Fedlex nicht erreichbar», Fehlermeldungen der Werkzeuge.
---

# Doctor

1. Rufe `status` auf.
2. Zeige je Quelle eine Zeile: Quelle, Adresse, erreichbar ja/nein, Antwortzeit.
3. Erkläre jeden Fehler in einfacher Sprache mit wahrscheinlicher Ursache und Abhilfe:
   - «Adresse nicht auflösbar»: kein Internet oder DNS blockiert. Verbindung prüfen.
   - «Verbindung abgelehnt» oder Zeitüberschreitung in einer Firmen- oder Cloud-Umgebung: Ein Netzwerkfilter blockt die Adresse. Freigeben lassen: `fedlex.data.admin.ch`, `entscheidsuche.ch`.
   - HTTP 5xx: Die Quelle hat eine Störung. Später erneut versuchen.
   - Ist das Werkzeug `status` gar nicht vorhanden, läuft der Server nicht. Prüfen: Node.js ab Version 18 installiert (`node --version`), dann `/mcp` öffnen und den Server `plugin:bettercallwallee:bettercallwallee` neu verbinden.
4. Nenne Cache-Ordner, Anzahl Dateien und Grösse sowie die Version.

Erfinde keine Ursache. Ist sie unklar, sag das und zeige die Fehlermeldung wörtlich.
