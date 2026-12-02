// Abnahmefälle (Auftrag Abschnitt 10), gemeinsam für Aufnahme und Tests.

import { createHash } from "node:crypto";

export const STICHTAG = "2026-12-02";

export function schluessel(url: string, init?: { method?: string; body?: string; headers?: Record<string, string> }): string {
  // Die Sprache gehört zum Schlüssel: CELLAR liefert je «Accept-Language» eine andere Fassung.
  const sprache = init?.headers?.["Accept-Language"] ?? "";
  return `${init?.method ?? "GET"} ${url} ${sprache} ${createHash("sha256").update(init?.body ?? "").digest("hex").slice(0, 16)}`;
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
  // Ausbau EU, DE, AT
  { name: "eu_psd2_73_1", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "EU", gesetz: "PSD2", artikel: "73 Abs. 1", stichtag: STICHTAG } },
  { name: "eu_dsgvo_28", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "EU", gesetz: "DSGVO", artikel: "28", stichtag: STICHTAG } },
  { name: "eu_dsgvo_999", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "EU", gesetz: "DSGVO", artikel: "999", stichtag: STICHTAG } },
  { name: "eu_psd2_64_fr", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "EU", gesetz: "Richtlinie (EU) 2015/2366", artikel: "64", sprache: "fr", stichtag: STICHTAG } },
  { name: "eu_auslegung_psd2", werkzeug: "eu_rechtsprechung", eingabe: { rechtsakt: "PSD2" } },
  { name: "eu_urteil_c287_19", werkzeug: "eu_urteil_holen", eingabe: { rechtssache: "C-287/19", max_zeichen: 2000 } },
  { name: "de_bgb_280", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "DE", gesetz: "BGB", artikel: "280 Abs. 1" } },
  { name: "de_bgb_675u", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "DE", gesetz: "BGB", artikel: "675u" } },
  { name: "de_zag_10", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "DE", gesetz: "ZAG", artikel: "10" } },
  { name: "de_bgb_9999", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "DE", gesetz: "BGB", artikel: "9999" } },
  { name: "at_abgb_1295", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "AT", gesetz: "ABGB", artikel: "1295", stichtag: STICHTAG } },
  { name: "at_zadig_56", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "AT", gesetz: "ZaDiG", artikel: "56", stichtag: STICHTAG } },
  // Luxemburg und weiteres EU-Zahlungsrecht
  { name: "lu_psd_58", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "LU", gesetz: "loi/2009/11/10/n1", artikel: "58 Abs. 1", stichtag: STICHTAG } },
  { name: "lu_mehrdeutig", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "LU", gesetz: "services de paiement", artikel: "1", stichtag: STICHTAG } },
  { name: "eu_ifr_3", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "EU", gesetz: "IFR", artikel: "3", stichtag: STICHTAG } },
  { name: "eu_ipr_1", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "EU", gesetz: "IPR", artikel: "1", stichtag: STICHTAG } },
  // Grenzfälle der Auflösung
  { name: "de_kwg_1", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "DE", gesetz: "KWG", artikel: "1" } },
  { name: "at_ugb_1", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "AT", gesetz: "UGB", artikel: "1", stichtag: STICHTAG } },
  { name: "at_dsg_4", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "AT", gesetz: "DSG", artikel: "4", stichtag: STICHTAG } },
  // Testrunde 1: Lücken aus den Probeläufen
  { name: "at_zadig_50", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "AT", gesetz: "ZaDiG", artikel: "50 Abs. 1", stichtag: STICHTAG } },
  { name: "eu_rom1_3", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "EU", gesetz: "Rom I", artikel: "3", stichtag: STICHTAG } },
  { name: "eu_klausel_3", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "EU", gesetz: "Richtlinie 93/13/EWG", artikel: "3", stichtag: STICHTAG } },
  { name: "eu_bruessel_25", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "EU", gesetz: "Brüssel Ia", artikel: "25", stichtag: STICHTAG } },
  { name: "de_bgh_xizr26_20", werkzeug: "entscheid_holen", eingabe: { rechtsordnung: "DE", zitat_oder_nummer: "XI ZR 26/20", max_zeichen: 1500 } },
  { name: "de_bgh_erfunden", werkzeug: "entscheid_holen", eingabe: { rechtsordnung: "DE", zitat_oder_nummer: "XI ZR 999/19" } },
  { name: "at_ogh_8ob24_18i", werkzeug: "entscheid_holen", eingabe: { rechtsordnung: "AT", zitat_oder_nummer: "8 Ob 24/18i", max_zeichen: 1500 } },
  { name: "at_ogh_erfunden", werkzeug: "entscheid_holen", eingabe: { rechtsordnung: "AT", zitat_oder_nummer: "8 Ob 999/18z" } },
  // Testrunde 2: Zitate über alle Rechtsordnungen
  { name: "zitat_psd2", werkzeug: "zitat_pruefen", eingabe: { zitat: "Art. 73 PSD2" } },
  { name: "zitat_dsgvo_buchst", werkzeug: "zitat_pruefen", eingabe: { zitat: "Art. 6 Abs. 1 Buchst. f DSGVO" } },
  { name: "zitat_bgb_307", werkzeug: "zitat_pruefen", eingabe: { zitat: "§ 307 BGB" } },
  { name: "zitat_zadig_50", werkzeug: "zitat_pruefen", eingabe: { zitat: "§ 50 ZaDiG" } },
  { name: "zitat_bgb_9999", werkzeug: "zitat_pruefen", eingabe: { zitat: "§ 9999 BGB" } },
  { name: "zitat_eugh", werkzeug: "zitat_pruefen", eingabe: { zitat: "C-287/19" } },
  { name: "zitat_eugh_erfunden", werkzeug: "zitat_pruefen", eingabe: { zitat: "C-999/19" } },
  { name: "zitat_bgh", werkzeug: "zitat_pruefen", eingabe: { zitat: "XI ZR 26/20" } },
  { name: "zitat_ogh", werkzeug: "zitat_pruefen", eingabe: { zitat: "8 Ob 24/18i" } },
  // Testrunde 3: Suche über Rechtsordnungen
  { name: "suche_eu_zahlungskonten", werkzeug: "gesetz_suchen", eingabe: { rechtsordnung: "EU", suchbegriff: "Zahlungskonten" } },
  { name: "suche_de_zahlungsdienste", werkzeug: "gesetz_suchen", eingabe: { rechtsordnung: "DE", suchbegriff: "Zahlungsdienste" } },
  { name: "de_pfad_kredwg", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "DE", gesetz: "kredwg", artikel: "1" } },
  // Testrunde 4: Seitenzitate
  { name: "zitat_bge_150_999", werkzeug: "zitat_pruefen", eingabe: { zitat: "BGE 150 III 999" } },
  // Testrunde 5: Zeit und Fassung
  { name: "or_100_naechste", werkzeug: "artikel_holen", eingabe: { gesetz: "OR", artikel: "100", stichtag: STICHTAG } },
  { name: "de_bgb_stichtag", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "DE", gesetz: "BGB", artikel: "280", stichtag: "2020-01-01" } },
  { name: "eu_9546_17", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "EU", gesetz: "Richtlinie 95/46/EG", artikel: "17", stichtag: STICHTAG } },
  // Testrunde 6: Suche Österreich
  { name: "suche_at_zahlungsdienste", werkzeug: "gesetz_suchen", eingabe: { rechtsordnung: "AT", suchbegriff: "Zahlungsdienste", stichtag: STICHTAG } },
  // Testrunde 11: Pinpoints
  { name: "pin_bge_e25", werkzeug: "zitat_pruefen", eingabe: { zitat: "BGE 135 III 1 E. 2.5" } },
  { name: "pin_bge_e99", werkzeug: "zitat_pruefen", eingabe: { zitat: "BGE 135 III 1 E. 9.9" } },
  { name: "pin_eugh_rn47", werkzeug: "zitat_pruefen", eingabe: { zitat: "C-287/19 Rn. 47" } },
  { name: "pin_eugh_rn999", werkzeug: "zitat_pruefen", eingabe: { zitat: "C-287/19 Rn. 999" } },
  { name: "zitat_dsgvo_nr", werkzeug: "zitat_pruefen", eingabe: { zitat: "Art. 4 Nr. 7 DSGVO" } },
  // Testrunde 16: LU- und Richtlinienzitate, Pfade
  { name: "zitat_lu_6bis", werkzeug: "zitat_pruefen", eingabe: { zitat: "Art. 34 Abs. 6bis Loi 2009" } },
  { name: "zitat_lu_lsp", werkzeug: "zitat_pruefen", eingabe: { zitat: "Art. 58 LSP" } },
  { name: "zitat_rl_emd2", werkzeug: "zitat_pruefen", eingabe: { zitat: "Art. 3 Abs. 5 RL 2009/110/EG" } },
  { name: "zitat_vo_sepa", werkzeug: "zitat_pruefen", eingabe: { zitat: "Art. 1 Abs. 1 VO 260/2012" } },
  { name: "de_pfad_zag2018", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "DE", gesetz: "zag_2018", artikel: "1" } },
  // Testrunde 17: Luxemburg Geldwäsche und Finanzsektor
  { name: "lu_aml_2", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "LU", gesetz: "Loi AML", artikel: "2", stichtag: STICHTAG } },
  { name: "lu_lsf_ohne_datei", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "LU", gesetz: "LSF", artikel: "1", stichtag: STICHTAG } },
  // Testrunden 19 bis 21: Pinpoints im ganzen Text, Fussnoten, Selbstkontrolle
  { name: "pin_c549_rn84", werkzeug: "zitat_pruefen", eingabe: { zitat: "C-549/23 Rn. 84" } },
  { name: "eu_amlr_90", werkzeug: "artikel_holen", eingabe: { rechtsordnung: "EU", gesetz: "AMLR", artikel: "90", stichtag: STICHTAG } },
  { name: "antwort_pruefen_test", werkzeug: "antwort_pruefen", eingabe: { text: "Kurzantwort: Nichtig nach Art. 100 Abs. 1 OR [Fedlex](https://www.fedlex.admin.ch).\nGestützt auf BGE 135 III 1 E. 9.9 [BGer].\nDazu Art. 9999 OR ohne Marke." } },
  // Testrunde 26: Randnummern BGH und OGH
  { name: "pin_bgh_rn22", werkzeug: "zitat_pruefen", eingabe: { zitat: "XI ZR 26/20 Rn. 22" } },
  { name: "pin_bgh_rn999", werkzeug: "zitat_pruefen", eingabe: { zitat: "XI ZR 26/20 Rn. 999" } },
  { name: "pin_ogh_21", werkzeug: "zitat_pruefen", eingabe: { zitat: "8 Ob 24/18i Pkt. 2.1" } },
  { name: "pin_ogh_99", werkzeug: "zitat_pruefen", eingabe: { zitat: "8 Ob 24/18i Pkt. 9.9" } },
] as const;
