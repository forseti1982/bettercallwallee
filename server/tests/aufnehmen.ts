// Entwicklerwerkzeug: ruft die Abnahmefälle gegen die echten Quellen auf und
// speichert alle Antworten gezippt als Fixtures. Aufruf: node tests/aufnehmen.ts
// Nur öffentliche Abfragen (SR-Nummern, Artikel, Stichworte), kein Vertragstext.

import { writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { netzAbrufer, type Abrufer } from "../src/http.ts";
import { werkzeuge } from "../src/werkzeuge.ts";
import { FALLE, schluessel } from "./faelle.ts";

process.env.BCW_CACHE_DIR = process.env.BCW_CACHE_DIR ?? "/tmp/bcw-aufnahme-ohne-cache-" + Date.now();

const band: Record<string, { status: number; text: string }> = {};
const aufzeichner: Abrufer = async (url, init) => {
  const r = await netzAbrufer(url, init);
  band[schluessel(url, init)] = r;
  return r;
};

const w = werkzeuge(aufzeichner) as unknown as Record<string, (a: unknown) => Promise<unknown>>;
const ergebnisse: Record<string, unknown> = {};
for (const f of FALLE) {
  ergebnisse[f.name] = await w[f.werkzeug](f.eingabe);
  console.log(f.name, JSON.stringify(ergebnisse[f.name]).slice(0, 300));
}
writeFileSync(new URL("./fixtures/antworten.json.gz", import.meta.url), gzipSync(JSON.stringify(band)));
writeFileSync(new URL("./fixtures/probelauf.json", import.meta.url), JSON.stringify(ergebnisse, null, 1));
console.log(`\n${Object.keys(band).length} Antworten gespeichert.`);
