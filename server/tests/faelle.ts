// Abnahmefälle (Auftrag Abschnitt 10), gemeinsam für Aufnahme und Tests.

import { createHash } from "node:crypto";

export const STICHTAG = "2026-12-02";

export function schluessel(url: string, init?: { method?: string; body?: string }): string {
  return `${init?.method ?? "GET"} ${url} ${createHash("sha256").update(init?.body ?? "").digest("hex").slice(0, 16)}`;
}

export const FALLE = [
  { name: "or_100", werkzeug: "artikel_holen", eingabe: { gesetz: "OR", artikel: "100", stichtag: STICHTAG } },
  { name: "or_100_abs1", werkzeug: "artikel_holen", eingabe: { gesetz: "OR", artikel: "100 Abs. 1", stichtag: STICHTAG } },
  { name: "zgb_2", werkzeug: "artikel_holen", eingabe: { gesetz: "ZGB", artikel: "2", stichtag: STICHTAG } },
  { name: "or_19", werkzeug: "artikel_holen", eingabe: { gesetz: "OR", artikel: "19", stichtag: STICHTAG } },
  { name: "or_119", werkzeug: "artikel_holen", eingabe: { gesetz: "OR", artikel: "119", stichtag: STICHTAG } },
  { name: "dsg_9", werkzeug: "artikel_holen", eingabe: { gesetz: "DSG", artikel: "9", stichtag: STICHTAG } },
  { name: "or_9999", werkzeug: "artikel_holen", eingabe: { gesetz: "OR", artikel: "9999", stichtag: STICHTAG } },
  { name: "co_100_fr", werkzeug: "artikel_holen", eingabe: { gesetz: "CO", artikel: "100", sprache: "fr", stichtag: STICHTAG } },
  { name: "suche_dsg", werkzeug: "gesetz_suchen", eingabe: { suchbegriff: "DSG" } },
  { name: "suche_220", werkzeug: "gesetz_suchen", eingabe: { suchbegriff: "SR 220" } },
  { name: "suche_datenschutz", werkzeug: "gesetz_suchen", eingabe: { suchbegriff: "Datenschutz" } },
  { name: "zitat_or", werkzeug: "zitat_pruefen", eingabe: { zitat: "Art. 100 Abs. 1 OR" } },
  { name: "zitat_uwg", werkzeug: "zitat_pruefen", eingabe: { zitat: "Art. 8a UWG" } },
  { name: "zitat_bge_229", werkzeug: "zitat_pruefen", eingabe: { zitat: "BGE 145 III 229" } },
  { name: "zitat_bge_225", werkzeug: "zitat_pruefen", eingabe: { zitat: "BGE 145 III 225" } },
  { name: "zitat_falsch", werkzeug: "zitat_pruefen", eingabe: { zitat: "Art. OR 100" } },
  { name: "suche_entscheide", werkzeug: "entscheide_suchen", eingabe: { suchbegriffe: "Wegbedingung Haftung grobe Fahrlässigkeit", sammlung: "BGE", anzahl: 5 } },
  { name: "entscheid_225", werkzeug: "entscheid_holen", eingabe: { zitat_oder_nummer: "BGE 145 III 225", max_zeichen: 3000 } },
] as const;
