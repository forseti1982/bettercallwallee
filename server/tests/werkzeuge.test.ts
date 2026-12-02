// Automatische Tests ohne Netz: Alle Antworten kommen aus gespeicherten Fixtures.
// Ein Aufruf ohne passende Fixture schlägt fehl; so ist belegt, dass kein Netz nötig ist.

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, test } from "node:test";
import { gunzipSync } from "node:zlib";
import { suchbegriffePruefen } from "../src/entscheide.ts";
import { QuellenFehler, type Abrufer } from "../src/http.ts";
import { werkzeuge } from "../src/werkzeuge.ts";
import { zitateExtrahieren } from "../src/zitate.ts";
import { schluessel, STICHTAG } from "./faelle.ts";

const band: Record<string, { status: number; text: string }> = JSON.parse(
  gunzipSync(readFileSync(new URL("./fixtures/antworten.json.gz", import.meta.url))).toString("utf8"),
);
const abgefragt: string[] = [];
const fixtureAbrufer: Abrufer = async (url, init) => {
  const k = schluessel(url, init);
  abgefragt.push(`${url} ${init?.body ?? ""}`);
  if (!band[k]) throw new Error(`Keine Fixture für ${k}`);
  return band[k];
};
const ohneNetz: Abrufer = async (url) => {
  throw new QuellenFehler(`${new URL(url).host} nicht erreichbar (Adresse nicht auflösbar, Netz getrennt oder DNS blockiert).`);
};

beforeEach(() => {
  process.env.BCW_CACHE_DIR = mkdtempSync(join(tmpdir(), "bcw-test-"));
  abgefragt.length = 0;
});

const w = werkzeuge(fixtureAbrufer);
const text = (r: Record<string, unknown>) => (r.absaetze as { text: string }[]).map((a) => a.text).join(" ");

describe("artikel_holen (Abnahme 1–3)", () => {
  test("Art. 100 OR Abs. 1 enthält den amtlichen Wortlaut", async () => {
    const r = await w.artikel_holen({ gesetz: "OR", artikel: "100 Abs. 1", stichtag: STICHTAG });
    assert.equal(r.verifiziert, true);
    assert.equal(r.fehler, undefined);
    assert.match(text(r), /rechtswidrige Absicht oder grobe Fahrlässigkeit/);
    assert.equal((r.absaetze as unknown[]).length, 1);
    assert.equal(r.stand_der_fassung, "2026-10-01");
    assert.equal(r.quelle, "https://www.fedlex.admin.ch/eli/cc/27/317_321_377/de#art_100");
    assert.match(String(r.marginalie), /Wegbedingung der Haftung/);
  });

  for (const [gesetz, artikel, muster, sr] of [
    ["ZGB", "2", /Treu und Glauben/, "210"],
    ["OR", "19", /Schranken des Gesetzes/, "220"],
    ["OR", "119", /unmöglich geworden/, "220"],
    ["DSG", "9", /Auftragsbearbeiter/, "235.1"],
  ] as const) {
    test(`Art. ${artikel} ${gesetz} mit Stand und Link`, async () => {
      const r = await w.artikel_holen({ gesetz, artikel, stichtag: STICHTAG });
      assert.equal(r.verifiziert, true, String(r.fehler));
      assert.equal(r.sr, sr);
      assert.match(text(r), muster);
      assert.match(String(r.stand_der_fassung), /^\d{4}-\d{2}-\d{2}$/);
      assert.match(String(r.quelle), /^https:\/\/www\.fedlex\.admin\.ch\/eli\/cc\//);
    });
  }

  test("DSG löst auf das geltende Gesetz von 2020 auf, nicht auf das alte von 1992", async () => {
    const r = await w.artikel_holen({ gesetz: "DSG", artikel: "9", stichtag: STICHTAG });
    assert.match(String(r.quelle), /eli\/cc\/2022\/491/);
  });

  test("Art. 9999 OR ergibt eine klare Fehlermeldung ohne Text", async () => {
    const r = await w.artikel_holen({ gesetz: "OR", artikel: "9999", stichtag: STICHTAG });
    assert.equal(r.verifiziert, false);
    assert.match(String(r.fehler), /Art\. 9999 OR existiert .* nicht/);
    assert.equal(r.absaetze, undefined);
  });

  test("französische Fassung über die Abkürzung CO", async () => {
    const r = await w.artikel_holen({ gesetz: "CO", artikel: "100", sprache: "fr", stichtag: STICHTAG });
    assert.equal(r.sr, "220");
    assert.match(text(r), /Est nulle toute stipulation/);
  });
});

describe("gesetz_suchen", () => {
  test("Abkürzung, SR-Nummer und Stichwort", async () => {
    const dsg = await w.gesetz_suchen({ suchbegriff: "DSG" });
    assert.equal((dsg.treffer as { sr: string }[])[0].sr, "235.1");
    const or = await w.gesetz_suchen({ suchbegriff: "SR 220" });
    assert.equal((or.treffer as { abkuerzung: string }[])[0].abkuerzung, "OR");
    const ds = await w.gesetz_suchen({ suchbegriff: "Datenschutz" });
    assert.ok((ds.treffer as { sr: string }[]).some((t) => t.sr === "235.1"));
  });

  test("unzulässige Zeichen gehen nicht ins Netz", async () => {
    const r = await w.gesetz_suchen({ suchbegriff: 'x" } ; DROP' });
    assert.match(String(r.fehler), /unzulässige Zeichen/);
    assert.equal(abgefragt.length, 0);
  });
});

describe("zitat_pruefen (Abnahme 4)", () => {
  for (const z of ["Art. 100 Abs. 1 OR", "Art. 8a UWG", "BGE 145 III 229"]) {
    test(`«${z}» hat gültiges Format (lokal)`, async () => {
      const r = await w.zitat_pruefen({ zitat: z, an_quelle_pruefen: false });
      assert.equal(r.format_gueltig, true);
      assert.equal(abgefragt.length, 0);
    });
  }

  test("«Art. OR 100» wird abgelehnt", async () => {
    const r = await w.zitat_pruefen({ zitat: "Art. OR 100" });
    assert.equal(r.format_gueltig, false);
    assert.equal(abgefragt.length, 0);
  });

  test("Existenz an der Quelle und Normalisierung de/fr/it", async () => {
    const r = await w.zitat_pruefen({ zitat: "Art. 8a UWG" });
    assert.equal(r.existiert, true);
    assert.deepEqual(r.normalisiert, { de: "Art. 8a UWG", fr: "art. 8a LCD", it: "art. 8a LCSl" });
  });

  test("BGE 145 III 229 ist als Entscheid nicht auffindbar, BGE 145 III 225 schon", async () => {
    const a = await w.zitat_pruefen({ zitat: "BGE 145 III 229" });
    assert.equal(a.existiert, false);
    assert.equal(a.verifiziert, false);
    const b = await w.zitat_pruefen({ zitat: "BGE 145 III 225" });
    assert.equal(b.existiert, true);
  });
});

describe("Rechtsprechung (Abnahme 5)", () => {
  test("entscheid_holen liefert Regeste, Link und Quellenangabe", async () => {
    const r = await w.entscheid_holen({ zitat_oder_nummer: "BGE 145 III 225", max_zeichen: 3000 });
    assert.equal(r.verifiziert, true);
    assert.match(String(r.regeste), /merkantiler Minderwert/);
    assert.match(String(r.link), /^https:\/\/entscheidsuche\.ch\/docs\/CH_BGE\//);
    assert.match(String(r.quellenangabe), /entscheidsuche\.ch/);
  });

  test("entscheide_suchen begrenzt und liefert Treffer", async () => {
    const r = await w.entscheide_suchen({ suchbegriffe: "Wegbedingung Haftung grobe Fahrlässigkeit", sammlung: "BGE", anzahl: 5 });
    assert.ok((r.treffer as unknown[]).length > 0);
    assert.ok((r.treffer as unknown[]).length <= 20);
  });
});

describe("Schutz vor Vertragstext", () => {
  for (const [eingabe, grund] of [
    ["Die Lieferantin haftet nicht für Lieferverzug. Der Kunde verzichtet auf Schadenersatz.", /mehrere Sätze/],
    ["Haftung Muster Handels AG", /Rechtsform/],
    ["Konventionalstrafe CHF 50'000", /Beträge/],
    ["x".repeat(201), /200 Zeichen/],
  ] as const) {
    test(`abgelehnt: ${eingabe.slice(0, 30)}`, async () => {
      assert.match(String(suchbegriffePruefen(eingabe)), grund);
      const r = await w.entscheide_suchen({ suchbegriffe: eingabe });
      assert.ok(r.fehler);
      assert.equal(abgefragt.length, 0);
    });
  }

  test("normale Stichworte und Zitate sind erlaubt", () => {
    assert.equal(suchbegriffePruefen("Selbstbelieferungsvorbehalt Art. 100 Abs. 1 OR"), null);
    assert.equal(suchbegriffePruefen("BGE 145 III 225 E. 4"), null);
  });
});

describe("ohne Netz (Abnahme 6)", () => {
  const offline = werkzeuge(ohneNetz);
  test("Netzwerkzeuge melden einen klaren Fehler", async () => {
    for (const r of [
      await offline.artikel_holen({ gesetz: "OR", artikel: "100" }),
      await offline.gesetz_suchen({ suchbegriff: "OR" }),
      await offline.entscheide_suchen({ suchbegriffe: "Haftung" }),
      await offline.entscheid_holen({ zitat_oder_nummer: "BGE 145 III 225" }),
    ]) {
      assert.equal(r.verifiziert, false);
      assert.match(String(r.fehler), /nicht erreichbar/);
    }
    const s = await offline.status();
    assert.equal(s.verifiziert, false);
  });

  test("zitate_extrahieren funktioniert weiter", () => {
    const r = offline.zitate_extrahieren({ text: "Nach Art. 100 Abs. 1 OR und BGE 145 III 225 E. 4 sowie 4A_394/2018 gilt ..." });
    assert.equal(r.anzahl, 3);
  });
});

describe("zitate_extrahieren", () => {
  test("Positionen und Arten", () => {
    const z = zitateExtrahieren("Gemäss Art. 2 ZGB und art. 97 al. 1 CO, ferner Art. 5 der Verordnung.");
    assert.deepEqual(z.map((x) => [x.art, x.position]), [["gesetz", 7], ["gesetz", 22]]);
  });
});

describe("Befunde aus dem Probelauf (Phase 4)", () => {
  test("ohne Treffer mit allen Begriffen sucht der Server mit ODER und sagt das", async () => {
    const operatoren: string[] = [];
    const fake: Abrufer = async (_url, init) => {
      const op = JSON.parse(init!.body!).query.bool.must[0].simple_query_string.default_operator;
      operatoren.push(op);
      const hits = op === "or" ? [{ _source: { id: "x", reference: ["BGE 122 III 118"] } }] : [];
      return { status: 200, text: JSON.stringify({ hits: { total: { value: hits.length }, hits } }) };
    };
    const r = await werkzeuge(fake).entscheide_suchen({ suchbegriffe: "Unklarheitenregel Freizeichnungsklausel" });
    assert.deepEqual(operatoren, ["and", "or"]);
    assert.equal(r.suchmodus, "oder");
    assert.match(String(r.hinweis), /mindestens einen der Begriffe/);
  });

  test("gleichzeitige Abrufe derselben Datei laden nur einmal", async () => {
    let aufrufe = 0;
    const zaehler: Abrufer = async (url, init) => {
      if (!url.includes("sparqlendpoint")) aufrufe++;
      return fixtureAbrufer(url, init);
    };
    const z = werkzeuge(zaehler);
    await Promise.all([
      z.artikel_holen({ gesetz: "OR", artikel: "100", stichtag: STICHTAG }),
      z.artikel_holen({ gesetz: "OR", artikel: "19", stichtag: STICHTAG }),
    ]);
    assert.equal(aufrufe, 1);
  });
});

describe("EU-Recht (CELLAR)", () => {
  test("PSD2 Art. 73 Abs. 1 aus der neuesten konsolidierten Fassung", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "EU", gesetz: "PSD2", artikel: "73 Abs. 1", stichtag: STICHTAG });
    assert.equal(r.verifiziert, true, String(r.fehler));
    assert.equal(r.celex, "02015L2366-20250117");
    assert.match(text(r), /nicht autorisierten Zahlungsvorgangs/);
    assert.match(String(r.marginalie), /Haftung des Zahlungsdienstleisters/);
  });

  test("DSGVO löst auf die eigene konsolidierte Fassung auf, nicht auf die Richtlinie 95/46", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "EU", gesetz: "DSGVO", artikel: "28", stichtag: STICHTAG });
    assert.match(String(r.celex), /^02016R0679-/);
    assert.equal(r.marginalie, "Auftragsverarbeiter");
  });

  test("nicht existierender EU-Artikel ergibt Fehler", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "EU", gesetz: "DSGVO", artikel: "999", stichtag: STICHTAG });
    assert.equal(r.verifiziert, false);
    assert.match(String(r.fehler), /Artikel 999 existiert/);
  });

  test("französische Fassung mit «Article» und Absatznummern", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "EU", gesetz: "Richtlinie (EU) 2015/2366", artikel: "64", sprache: "fr", stichtag: STICHTAG });
    assert.equal(r.artikel, "Article 64");
    assert.ok((r.absaetze as { nr: string }[]).some((a) => a.nr === "2"));
  });

  test("EuGH-Urteile zu PSD2 und Tenor von C-287/19", async () => {
    const l = await w.eu_rechtsprechung({ rechtsakt: "PSD2" });
    assert.ok((l.urteile as { rechtssache: string }[]).some((u) => u.rechtssache === "C-287/19"));
    const u = await w.eu_urteil_holen({ rechtssache: "C-287/19", max_zeichen: 2000 });
    assert.match(String(u.tenor), /für Recht erkannt/);
    assert.match(String(u.quellenangabe), /CELLAR/);
  });

  test("Bezeichnungen werden zur CELEX", async () => {
    const { celexAus, urteilCelex } = await import("../src/eu.ts");
    assert.equal(celexAus("Verordnung (EU) 2016/679"), "32016R0679");
    assert.equal(celexAus("Richtlinie (EU) 2015/2366"), "32015L2366");
    assert.equal(urteilCelex("C-287/19"), "62019CJ0287");
    assert.throws(() => celexAus("Bundesgesetz"));
  });
});

describe("Deutschland und Österreich", () => {
  test("BGB § 280 Abs. 1 und § 675u", async () => {
    const a = await w.artikel_holen({ rechtsordnung: "DE", gesetz: "BGB", artikel: "280 Abs. 1" });
    assert.equal(a.verifiziert, true, String(a.fehler));
    assert.match(text(a), /Pflicht aus dem Schuldverhältnis/);
    const b = await w.artikel_holen({ rechtsordnung: "DE", gesetz: "BGB", artikel: "675u" });
    assert.match(String(b.marginalie), /nicht autorisierte Zahlungsvorgänge/);
  });

  test("ZAG wird trotz abweichendem Pfad (zag_2018) gefunden", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "DE", gesetz: "ZAG", artikel: "10" });
    assert.match(String(r.quelle), /zag_2018\/__10\.html$/);
  });

  test("BGB § 9999 ergibt Fehler", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "DE", gesetz: "BGB", artikel: "9999" });
    assert.match(String(r.fehler), /§ 9999 BGB existiert/);
  });

  test("ABGB § 1295 und ZaDiG 2018 § 56 aus dem RIS", async () => {
    const a = await w.artikel_holen({ rechtsordnung: "AT", gesetz: "ABGB", artikel: "1295", stichtag: STICHTAG });
    assert.match(text(a), /Ersatz des Schadens/);
    const b = await w.artikel_holen({ rechtsordnung: "AT", gesetz: "ZaDiG", artikel: "56", stichtag: STICHTAG });
    assert.equal(b.abkuerzung, "ZaDiG 2018");
    assert.match(String(b.quelle), /^https:\/\/www\.ris\.bka\.gv\.at\/eli\//);
  });

  test("nicht angebundene Rechtsordnung meldet das klar", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "LT" as never, gesetz: "x", artikel: "1" });
    assert.match(String(r.fehler), /noch nicht angebunden/);
  });
});

describe("Luxemburg und EU-Rückfall", () => {
  test("LU Zahlungsdienstegesetz 2009, Art. 58 Abs. 1, konsolidiert", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "LU", gesetz: "loi/2009/11/10/n1", artikel: "58 Abs. 1", stichtag: STICHTAG });
    assert.equal(r.verifiziert, true, String(r.fehler));
    assert.match(text(r), /La CSSF veille/);
    assert.equal(r.stand_der_fassung, "2025-04-11");
    assert.doesNotMatch(String(r.erlass), /\\n/);
  });

  test("mehrdeutiger LU-Suchbegriff wird gemeldet, nicht geraten", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "LU", gesetz: "services de paiement", artikel: "1", stichtag: STICHTAG });
    assert.match(String(r.fehler), /mehrdeutig.*loi\/2009\/11\/10\/n1/);
  });

  test("IFR: konsolidierte Fassung ohne Text → Amtsblatt mit Hinweis", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "EU", gesetz: "IFR", artikel: "3", stichtag: STICHTAG });
    assert.equal(r.celex, "32015R0751");
    assert.match(String(r.stand_der_fassung), /ohne Text in CELLAR/);
    assert.match(String(r.marginalie), /Interbankenentgelte/);
  });
});

describe("Grenzfälle der Auflösung (Testrunde 0)", () => {
  test("KWG liegt unter kredwg und wird über die amtliche Teilliste gefunden", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "DE", gesetz: "KWG", artikel: "1" });
    assert.match(String(r.quelle), /\/kredwg\/__1\.html$/);
  });
  test("UGB trifft das Unternehmensgesetzbuch, nicht die UGB-Schwellenwerte-Verordnung", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "AT", gesetz: "UGB", artikel: "1", stichtag: STICHTAG });
    assert.equal(r.erlass, "Unternehmensgesetzbuch");
    assert.equal(r.artikel, "§ 1");
  });
  test("österreichisches DSG: Paragraf innerhalb eines Artikels", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "AT", gesetz: "DSG", artikel: "4", stichtag: STICHTAG });
    assert.equal(r.artikel, "Art. 2 § 4");
  });
});

describe("Testrunde 1: Lücken aus den Probeläufen", () => {
  test("§ 50 Abs. 1 ZaDiG 2018 vollständig mit Aufzählung (Zustimmungsfiktion)", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "AT", gesetz: "ZaDiG", artikel: "50 Abs. 1", stichtag: STICHTAG });
    assert.match(text(r), /als erteilt gilt/);
    assert.match(text(r), /kostenlos fristlos zu kündigen/);
    assert.equal(r.warnung, undefined);
  });

  test("Rom I über Kurzbezeichnung, älteres Format mit Titel", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "EU", gesetz: "Rom I", artikel: "3", stichtag: STICHTAG });
    assert.equal(r.marginalie, "Freie Rechtswahl");
    assert.match(text(r), /dem von den Parteien gewählten Recht/);
  });

  test("Klauselrichtlinie 93/13/EWG mit zweistelligem Jahr, Absätze aus gemischtem Format", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "EU", gesetz: "Richtlinie 93/13/EWG", artikel: "3", stichtag: STICHTAG });
    assert.deepEqual((r.absaetze as { nr: string }[]).map((a) => a.nr).slice(0, 2), ["1", "2"]);
    assert.match(text(r), /Treu und Glauben/);
  });

  test("keine HTML-Reste am Ende von EU-Artikeln", async () => {
    for (const [g, a] of [["DSGVO", "28"], ["Rom I", "3"], ["Brüssel Ia", "25"], ["IFR", "3"]]) {
      const r = await w.artikel_holen({ rechtsordnung: "EU", gesetz: g, artikel: a, stichtag: STICHTAG });
      assert.doesNotMatch(text(r), /<[a-z]+\s*$/, `${g} Art. ${a}`);
    }
  });

  test("BGH XI ZR 26/20 mit Leitsatz und ECLI; erfundenes Aktenzeichen wird abgelehnt", async () => {
    const r = await w.entscheid_holen({ rechtsordnung: "DE", zitat_oder_nummer: "XI ZR 26/20", max_zeichen: 1500 });
    assert.equal(r.ecli, "ECLI:DE:BGH:2021:270421UXIZR26.20.0");
    assert.match(String(r.leitsatz), /Künftige Änderungen dieser Geschäftsbedingungen/);
    const f = await w.entscheid_holen({ rechtsordnung: "DE", zitat_oder_nummer: "XI ZR 999/19" });
    assert.equal(f.verifiziert, false);
    assert.match(String(f.fehler), /nicht verzeichnet/);
  });

  test("OGH 8 Ob 24/18i im Wortlaut ohne Druck-Kopfzeilen; erfundene Geschäftszahl wird abgelehnt", async () => {
    const r = await w.entscheid_holen({ rechtsordnung: "AT", zitat_oder_nummer: "8 Ob 24/18i", max_zeichen: 1500 });
    assert.equal(r.datum, "2019-01-25");
    assert.doesNotMatch(String(r.volltext), /Seite \d von \d/);
    const f = await w.entscheid_holen({ rechtsordnung: "AT", zitat_oder_nummer: "8 Ob 999/18z" });
    assert.match(String(f.fehler), /nicht auffindbar/);
  });

  test("ZIP mit Datendeskriptor (BGH) wird über das zentrale Verzeichnis gelesen", async () => {
    const { zipErsteXml } = await import("../src/zip.ts");
    assert.throws(() => zipErsteXml(Buffer.from("kein zip"), "Test"), /unvollständig/);
  });
});

describe("Testrunde 2: Zitate über alle Rechtsordnungen", () => {
  test("lokale Erkennung aller Zitatarten, ohne Netz", () => {
    const z = zitateExtrahieren("Nach § 675u BGB, Art. 73 PSD2, Rs. C-287/19, BGH XI ZR 26/20, OGH 8 Ob 24/18i und Art. 100 OR.");
    assert.deepEqual(z.map((x) => x.art), ["gesetz", "gesetz", "eugh", "bgh", "ogh", "gesetz"]);
    assert.deepEqual(z.filter((x) => x.art === "gesetz").map((x) => (x as { rechtsordnung: string }).rechtsordnung), ["DE/AT", "EU", "CH"]);
    assert.equal(abgefragt.length, 0);
  });

  for (const [zitat, ro] of [["Art. 73 PSD2", "EU"], ["Art. 6 Abs. 1 Buchst. f DSGVO", "EU"], ["§ 307 BGB", "DE"], ["§ 50 ZaDiG", "AT"]] as const) {
    test(`«${zitat}» wird in ${ro} gefunden`, async () => {
      const r = await w.zitat_pruefen({ zitat });
      assert.equal(r.existiert, true, String(r.fehler));
      assert.equal(r.rechtsordnung, ro);
    });
  }

  test("DSGVO-Zitat wird nicht mehr fälschlich an Fedlex geprüft", async () => {
    const r = await w.zitat_pruefen({ zitat: "Art. 6 Abs. 1 Buchst. f DSGVO" });
    assert.match(String(r.quelle), /eur-lex/);
  });

  test("erfundene Zitate: § 9999 BGB und C-999/19", async () => {
    const a = await w.zitat_pruefen({ zitat: "§ 9999 BGB" });
    assert.equal(a.existiert, false);
    assert.match(String(a.fehler), /DE: .* \| AT: /);
    const b = await w.zitat_pruefen({ zitat: "C-999/19" });
    assert.equal(b.existiert, false);
  });

  test("EuGH, BGH und OGH existieren an der Quelle", async () => {
    for (const zitat of ["C-287/19", "XI ZR 26/20", "8 Ob 24/18i"]) {
      const r = await w.zitat_pruefen({ zitat });
      assert.equal(r.existiert, true, `${zitat}: ${r.fehler}`);
    }
  });
});

describe("Testrunde 3: Suche über Rechtsordnungen", () => {
  test("EU-Titelsuche findet die Zahlungskonten-Richtlinie", async () => {
    const r = await w.gesetz_suchen({ rechtsordnung: "EU", suchbegriff: "Zahlungskonten" });
    assert.ok((r.treffer as { celex: string }[]).some((t) => t.celex === "32014L0092"));
  });
  test("DE-Titelsuche findet das ZAG mit Pfad, Pfad ist direkt abrufbar", async () => {
    const r = await w.gesetz_suchen({ rechtsordnung: "DE", suchbegriff: "Zahlungsdienste" });
    assert.ok((r.treffer as { pfad: string }[]).some((t) => t.pfad === "zag_2018"));
    const k = await w.artikel_holen({ rechtsordnung: "DE", gesetz: "kredwg", artikel: "1" });
    assert.equal(k.erlass, "Gesetz über das Kreditwesen");
  });
  test("unzulässige Zeichen in der EU-Suche gehen nicht ins Netz", async () => {
    const r = await w.gesetz_suchen({ rechtsordnung: "EU", suchbegriff: 'x" } ; DROP' });
    assert.ok(r.fehler);
    assert.equal(abgefragt.length, 0);
  });
});

describe("Testrunde 4: Seitenzitate bei BGE", () => {
  test("BGE 145 III 229 wird als Seite in BGE 145 III 225 erkannt, bleibt aber «nicht gefunden»", async () => {
    const r = await w.zitat_pruefen({ zitat: "BGE 145 III 229" });
    assert.equal(r.existiert, false);
    assert.match(String(r.fehler), /vermutlich in BGE 145 III 225/);
  });
  test("erfundenes BGE 150 III 999 bekommt keinen falschen Vorschlag", async () => {
    const r = await w.zitat_pruefen({ zitat: "BGE 150 III 999" });
    assert.equal(r.existiert, false);
    assert.match(String(r.fehler), /Vermutlich ist das Zitat falsch/);
    assert.doesNotMatch(String(r.fehler), /liegt vermutlich in/);
  });
});

describe("Testrunde 5: Zeit und Fassung", () => {
  test("CH: bevorstehende neue Fassung wird gemeldet", async () => {
    const r = await w.artikel_holen({ gesetz: "OR", artikel: "100", stichtag: STICHTAG });
    assert.match(String(r.naechste_fassung), /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(String(r.naechste_fassung) > STICHTAG);
    assert.match(String(r.hinweis), /neue Fassung/);
  });
  test("DE: Stichtag wird nicht still ignoriert", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "DE", gesetz: "BGB", artikel: "280", stichtag: "2020-01-01" });
    assert.match(String(r.warnung), /nur die aktuelle Fassung/);
  });
  test("EU: aufgehobene Richtlinie 95/46 liefert Art. 17 aus der letzten Fassung mit Text und warnt", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "EU", gesetz: "Richtlinie 95/46/EG", artikel: "17", stichtag: STICHTAG });
    assert.equal(r.verifiziert, true, String(r.fehler));
    assert.equal(r.in_kraft, false);
    assert.match(String(r.warnung), /nicht mehr in Kraft/);
    assert.equal(r.marginalie, "Sicherheit der Verarbeitung");
  });
});

describe("Testrunde 6: Suche Österreich", () => {
  test("«Zahlungsdienste» findet das ZaDiG 2018 trotz wortgenauer RIS-Suche", async () => {
    const r = await w.gesetz_suchen({ rechtsordnung: "AT", suchbegriff: "Zahlungsdienste", stichtag: STICHTAG });
    assert.equal((r.treffer as { abkuerzung: string }[])[0].abkuerzung, "ZaDiG 2018");
  });
});

describe("Testrunde 8 und 9: Artikelangaben und Textmenge", () => {
  test("«28 Abs. 3 Buchst. a» liefert den ganzen Absatz 3 statt eines Lesefehlers", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "EU", gesetz: "DSGVO", artikel: "28 Abs. 3 Buchst. a", stichtag: STICHTAG });
    assert.equal(r.verifiziert, true, String(r.fehler));
    assert.deepEqual((r.absaetze as { nr: string }[]).map((a) => a.nr), ["3"]);
  });
  test("«675u Satz 2» liefert § 675u BGB", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "DE", gesetz: "BGB", artikel: "675u Satz 2" });
    assert.equal(r.artikel, "§ 675u");
  });
  test("Entscheide kommen standardmässig gekürzt (8000 Zeichen) mit Hinweis auf die Fortsetzung", async () => {
    const r = await w.entscheid_holen({ zitat_oder_nummer: "BGE 145 III 225" });
    assert.ok(String(r.volltext).length <= 8000);
    assert.ok(Number(r.weiter_ab) > 0);
  });
});

describe("Testrunde 10: Kollisionsrecht in Zitaten", () => {
  test("Rom I, Rom I-VO, Rom II und Brüssel Ia werden als EU-Zitate erkannt", () => {
    const z = zitateExtrahieren("Art. 3 Abs. 1 Rom I, Art. 6 Rom I-VO, Art. 4 Rom II, Art. 25 Brüssel Ia; Art. 5 Romandie ist keines.");
    assert.deepEqual(z.map((x) => `${(x as { rechtsordnung: string }).rechtsordnung}:${(x as { gesetz: string }).gesetz}`),
      ["EU:Rom I", "EU:Rom I-VO", "EU:Rom II", "EU:Brüssel Ia"]);
  });
  test("«Rom I-VO» wird als CELEX 32008R0593 aufgelöst", async () => {
    const { celexAus } = await import("../src/eu.ts");
    assert.equal(celexAus("Rom I-VO"), "32008R0593");
    assert.equal(celexAus("Brüssel Ia"), "32012R1215");
  });
});

describe("Testrunde 11: Pinpoints (Erwägung, Randnummer)", () => {
  test("BGE 135 III 1 E. 2.5 wird mit Auszug bestätigt", async () => {
    const r = await w.zitat_pruefen({ zitat: "BGE 135 III 1 E. 2.5" });
    assert.equal(r.verifiziert, true);
    assert.equal(r.pinpoint_gefunden, true);
    assert.match(String(r.pinpoint_auszug), /^2\.5 /);
  });
  test("erfundene Erwägung E. 9.9 ist nicht verifiziert, obwohl der Entscheid existiert", async () => {
    const r = await w.zitat_pruefen({ zitat: "BGE 135 III 1 E. 9.9" });
    assert.equal(r.existiert, true);
    assert.equal(r.verifiziert, false);
    assert.match(String(r.fehler), /E\. 9\.9 wurde im Volltext nicht gefunden/);
  });
  test("EuGH-Randnummer: Rn. 47 bestätigt, Rn. 999 nicht", async () => {
    const a = await w.zitat_pruefen({ zitat: "C-287/19 Rn. 47" });
    assert.equal(a.verifiziert, true);
    assert.match(String(a.pinpoint_auszug), /stillschweigenden Zustimmung/);
    const b = await w.zitat_pruefen({ zitat: "C-287/19 Rn. 999" });
    assert.equal(b.verifiziert, false);
  });
  test("«Art. 4 Nr. 7 DSGVO» hat gültiges Format", async () => {
    const r = await w.zitat_pruefen({ zitat: "Art. 4 Nr. 7 DSGVO" });
    assert.equal(r.format_gueltig, true);
    assert.equal(r.existiert, true);
  });
});

describe("Testrunden 12 und 13: Fassung von Urteilen und österreichischen Normen", () => {
  test("AT: Fassung am Stichtag und Beginn des Wortlauts sind getrennt", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "AT", gesetz: "ZaDiG", artikel: "56", stichtag: STICHTAG });
    assert.equal(r.stand_der_fassung, `geltende Fassung am ${STICHTAG}`);
    assert.match(String(r.wortlaut_in_kraft_seit), /^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("Testrunde 16: LU- und Richtlinienzitate, Pfade, Cache für leere Ergebnisse", () => {
  test("LU: «Art. 34 Abs. 6bis Loi 2009» und «Art. 58 LSP» werden in Legilux gefunden", async () => {
    const a = await w.zitat_pruefen({ zitat: "Art. 34 Abs. 6bis Loi 2009" });
    assert.equal(a.existiert, true, String(a.fehler));
    assert.deepEqual((a.absaetze as { nr: string }[]).map((x) => x.nr), ["6bis"]);
    const b = await w.zitat_pruefen({ zitat: "Art. 58 LSP" });
    assert.equal(b.rechtsordnung, "LU");
  });
  test("Richtlinien und Verordnungen mit Nummer werden an CELLAR geprüft", async () => {
    for (const zitat of ["Art. 3 Abs. 5 RL 2009/110/EG", "Art. 1 Abs. 1 VO 260/2012"]) {
      const r = await w.zitat_pruefen({ zitat });
      assert.equal(r.existiert, true, `${zitat}: ${r.fehler}`);
      assert.equal(r.rechtsordnung, "EU");
    }
  });
  test("DE-Pfad mit Unterstrich (zag_2018) ist zulässig", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "DE", gesetz: "zag_2018", artikel: "1" });
    assert.equal(r.verifiziert, true, String(r.fehler));
  });
  test("leere Ergebnisse verfallen nach der kürzeren Frist, Treffer nicht", async () => {
    const { gecacht } = await import("../src/cache.ts");
    let n = 0;
    const leer = { istLeer: (x: number[]) => x.length === 0, ttl: 0 };
    await gecacht("test:leer", 3600_000, async () => { n++; return [] as number[]; }, leer);
    await gecacht("test:leer", 3600_000, async () => { n++; return [] as number[]; }, leer);
    assert.equal(n, 2);
    let m = 0;
    await gecacht("test:voll", 3600_000, async () => { m++; return [1]; }, leer);
    await gecacht("test:voll", 3600_000, async () => { m++; return [1]; }, leer);
    assert.equal(m, 1);
  });
});

describe("Testrunde 17: Luxemburg Geldwäsche und Finanzsektor", () => {
  test("Loi AML (2004) mit Artikelkennung «art_2»", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "LU", gesetz: "Loi AML", artikel: "2", stichtag: STICHTAG });
    assert.equal(r.verifiziert, true, String(r.fehler));
    assert.match(String(r.erlass), /blanchiment/);
  });
  test("Finanzsektorgesetz: Fassung ohne Textdatei wird ehrlich gemeldet", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "LU", gesetz: "LSF", artikel: "1", stichtag: STICHTAG });
    assert.equal(r.verifiziert, false);
    assert.match(String(r.fehler), /keine Textdatei/);
  });
});

describe("Testrunden 19 bis 21: Pinpoints im ganzen Text, Fussnoten, Selbstkontrolle", () => {
  test("C-549/23 Rn. 84 liegt hinter 50'000 Zeichen und wird trotzdem bestätigt", async () => {
    const r = await w.zitat_pruefen({ zitat: "C-549/23 Rn. 84" });
    assert.equal(r.verifiziert, true, String(r.fehler));
  });
  test("Art. 90 AMLR ohne Fussnoten des Amtsblatts", async () => {
    const r = await w.artikel_holen({ rechtsordnung: "EU", gesetz: "AMLR", artikel: "90", stichtag: STICHTAG });
    assert.ok((r.absaetze as unknown[]).length < 5);
    assert.doesNotMatch(text(r), /ABl\. C 210/);
  });
  test("antwort_pruefen findet falschen Pinpoint, erfundenen Artikel und Zeile ohne Marke", async () => {
    const r = await w.antwort_pruefen({ text: "Kurzantwort: Nichtig nach Art. 100 Abs. 1 OR [Fedlex](https://www.fedlex.admin.ch).\nGestützt auf BGE 135 III 1 E. 9.9 [BGer].\nDazu Art. 9999 OR ohne Marke." });
    assert.equal(r.zitate_geprueft, 3);
    assert.equal(r.maengel, 2);
    assert.equal(r.verifiziert, false);
    assert.deepEqual((r.zeilen_ohne_marke as { zeile: number }[]).map((z) => z.zeile), [3]);
  });
});

describe("Testrunde 26: Randnummern bei BGH und OGH (Auflage 1 für Version 1.0)", () => {
  test("BGH XI ZR 26/20 Rn. 22 bestätigt, Rn. 999 nicht", async () => {
    const a = await w.zitat_pruefen({ zitat: "XI ZR 26/20 Rn. 22" });
    assert.equal(a.verifiziert, true, String(a.fehler));
    assert.match(String(a.pinpoint_auszug), /^22\n/);
    const b = await w.zitat_pruefen({ zitat: "XI ZR 26/20 Rn. 999" });
    assert.equal(b.verifiziert, false);
    assert.equal(b.existiert, true);
  });
  test("OGH 8 Ob 24/18i Pkt. 2.1 bestätigt, Pkt. 9.9 nicht", async () => {
    const a = await w.zitat_pruefen({ zitat: "8 Ob 24/18i Pkt. 2.1" });
    assert.equal(a.verifiziert, true, String(a.fehler));
    const b = await w.zitat_pruefen({ zitat: "8 Ob 24/18i Pkt. 9.9" });
    assert.equal(b.verifiziert, false);
  });
});
