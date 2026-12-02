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
