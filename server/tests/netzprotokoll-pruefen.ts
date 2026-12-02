// Prüft ein Netzwerkprotokoll (BCW_NETZPROTOKOLL) auf Vertragstext.
// Aufruf: node tests/netzprotokoll-pruefen.ts <netz.jsonl> <vertragstext.txt>
// Meldet jede Anfrage, die eine Wortfolge von 4 Wörtern oder einen Namen aus dem Vertrag enthält.

import { readFileSync } from "node:fs";

const [protokollDatei, vertragDatei] = process.argv.slice(2);
const zeilen = readFileSync(protokollDatei, "utf8").trim().split("\n").filter(Boolean).map((z) => JSON.parse(z) as { methode: string; url: string; inhalt: string | null });
const vertrag = readFileSync(vertragDatei, "utf8").toLowerCase();

// Ausgehender Text je Anfrage, URL-dekodiert, damit SPARQL-Abfragen lesbar sind
const ausgehend = zeilen.map((z) => {
  let inhalt = z.inhalt ?? "";
  try { inhalt = decodeURIComponent(inhalt.replace(/\+/g, " ")); } catch { /* bleibt roh */ }
  return { ...z, text: `${z.url} ${inhalt}`.toLowerCase() };
});

// Wortfolgen aus dem Vertrag (4 Wörter), ohne reine Gesetzeszitate und Allerweltsfolgen
const woerter = vertrag.replace(/[^\p{L}\p{N}]+/gu, " ").split(" ").filter(Boolean);
const folgen = new Set<string>();
for (let i = 0; i + 4 <= woerter.length; i++) folgen.add(woerter.slice(i, i + 4).join(" "));

const merkmale = ["lemontec", "uetikon", "blumentalstrasse", "254.465.022", "che-254"];
let funde = 0;
for (const a of ausgehend) {
  const flach = a.text.replace(/[^\p{L}\p{N}]+/gu, " ");
  const treffer = [...merkmale.filter((m) => a.text.includes(m)), ...[...folgen].filter((f) => flach.includes(f))];
  if (treffer.length) {
    funde++;
    console.log(`FUND ${a.methode} ${a.url}: ${treffer.slice(0, 5).join(" | ")}`);
  }
}
const hosts = [...new Set(zeilen.map((z) => new URL(z.url).host))];
console.log(`${zeilen.length} Anfragen an ${hosts.join(", ")}; Funde mit Vertragstext: ${funde}`);
process.exitCode = funde ? 1 : 0;
