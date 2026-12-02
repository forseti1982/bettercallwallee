# Phase 0: Abklärung (02.12.2026)

## Erreichbarkeit vom Mac

| Quelle | Ergebnis |
|---|---|
| `https://fedlex.data.admin.ch/sparqlendpoint` (GET und POST) | HTTP 200, ca. 0,1 s |
| `https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de` | HTTP 200, ca. 3 s |
| Fedlex-Dateiablage (XML der Fassung, 2,2 MB) | HTTP 200, 0,4 s |
| `https://entscheidsuche.ch/_search.php` | HTTP 200 |
| `https://entscheidsuche.ch/docs/…` (Entscheid als HTML) | HTTP 200 |
| `https://entscheidsuche.ch/pdf/EntscheidsucheAPI.pdf` | HTTP 200, Stand der Beschreibung 03.07.2022 |

## Weg «SR 220, Art. 100 → Wortlaut»

1. Erlass: `?act jolux:inForceStatus <…/enforcement-status/0> ; jolux:classifiedByTaxonomyEntry ?t . ?t skos:notation "220"` → `https://fedlex.data.admin.ch/eli/cc/27/317_321_377`
2. Fassung: `?cons jolux:isMemberOf ?act ; jolux:dateApplicability ?d`, optional `jolux:dateEndApplicability`, Stichtag dazwischen; dann `jolux:isRealizedBy` (Sprachfassung `/de`) → `jolux:isEmbodiedBy` → `jolux:isExemplifiedBy` mit `/xml/` im Pfad
3. XML (Akoma Ntoso): `<article eId="art_100">`, Absätze `art_100/para_N`, Fussnoten in `<authorialNote>` (werden entfernt), Marginalien in den übergeordneten `<level fedlex:role="marginal">` oder als `<heading>` im Artikel; Buchstaben-Artikel heissen `art_40_a`
4. Fedlex führt auch künftige Fassungen (OR: 2029). Deshalb immer mit Stichtag filtern.

## entscheidsuche.ch

- Elasticsearch über `_search.php`. Felder: `reference` (z. B. «BGE 145 III 225»), `abstract.de` (Regeste), `attachment.content` (Volltext), `attachment.content_url`, `hierarchy`, `canton`, `date`.
- Sammlungen Bund: `CH_BGE` (21'435 publizierte BGE), `CH_BGer` (179'884 weitere Urteile), dazu BVGer, BStGer u. a. Kantonale Entscheide im selben Index.
- «BGE 145 III 229» aus Auftrag 1.0 ist **kein** Entscheid im Index; BGE 145 III 225 existiert. 229 ist vermutlich eine Seite darin (nicht verifiziert).

## Geprüfte Abkürzungen (in Kraft, 02.12.2026)

Alle Abkürzungen aus Auftrag 1.0 stimmen: OR 220, ZGB 210, DSG 235.1, UWG 241, KG 251, MWSTG 641.20, GwG 955.0, ZPO 272, IPRG 291. Dazu für die Spezialisten 62 weitere, siehe `scripts/agenten-erzeugen.mjs`. Ohne Abkürzung in Fedlex: Wiener Kaufrecht (SR 0.221.211.1), Mitwirkungsgesetz (SR 822.14); «ArGV 1» (SR 822.111) enthält ein Leerzeichen und wird über die SR-Nummer angesprochen.

## Noch nicht geprüft

- Lizenz von «fedlex-mcp»: nicht nötig, es wurde nichts übernommen.
- Offene amtliche Schnittstelle für kantonale Gesetze.
