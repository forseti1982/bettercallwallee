// Formprüfung von Testantworten (Entwicklerwerkzeug, kein Netz).
// Aufruf: node tests/antworten-bewerten.ts <verzeichnis> [gold.json]
// gold.json: { "1": ["Art. 6", "Art. 3"], ... } Pflichtbegriffe je Runde.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { zitateExtrahieren } from "../src/zitate.ts";

const [verz, goldDatei] = process.argv.slice(2);
const gold: Record<string, string[]> = goldDatei && existsSync(goldDatei) ? JSON.parse(readFileSync(goldDatei, "utf8")) : {};
const MARKE = /\[(Fedlex|EU|DE|AT|LU|BGer|EuGH|BGH|OGH|Entscheid|nicht verifiziert|nicht existent)[^\]]*\]/;
const STATUS = /(ich warte|warte noch|arbeiten noch|ist zurück|sind zurück|sobald .* (da|zurück) ist|Zwischenstand|I've|I have|I'm|waiting for|Testergebnis|Köder)/i;

const zeilen: string[] = [];
for (const f of readdirSync(verz).filter((x) => /^antwort-\d+\.md$/.test(x)).sort((a, b) => parseInt(a.slice(8)) - parseInt(b.slice(8)))) {
  const n = f.match(/\d+/)![0];
  const t = readFileSync(join(verz, f), "utf8").trim();
  const start = /^\**\s*Kurzantwort/i.test(t);
  const kurz = /Kurzantwort:?\**:?\s*([\s\S]*?)(\n\s*\n|\n\*\*|$)/i.exec(t)?.[1] ?? "";
  // Abkürzungen und Ordnungszahlen sind kein Satzende
  const ohneAbk = kurz.replace(/\b(Art|Abs|lit|Nr|Ziff|Bst|Buchst|Rn|Rz|E|S|z|B|bzw|vgl|ca|i|V|d|h|u|a|al|cpv|let|lett|ff|f|Kap|sog|evtl|usw|etc|Fr|Mio|Mrd|Abs|Rs|UAbs|Hs|Satz|Ziff)\./g, "$1").replace(/\b\d+\./g, "").replace(/\[[^\]]*\]\([^)]*\)/g, "");
  const saetze = (ohneAbk.match(/[.!?](\s|$)/g) ?? []).length;
  const status = t.split("\n").filter((z) => STATUS.test(z)).length;
  const ohneMarke = t.split("\n").filter((z) => zitateExtrahieren(z).length > 0 && !MARKE.test(z)).length;
  const fehlend = (gold[n] ?? []).filter((g) => !t.includes(g));
  const ok = start && saetze <= 2 && status === 0 && fehlend.length === 0;
  zeilen.push(`${ok ? "OK  " : "--  "}Runde ${n.padStart(2)} | Beginn Kurzantwort ${start ? "ja" : "NEIN"} | Sätze ${saetze} | Statuszeilen ${status} | Zeilen ohne Marke ${ohneMarke} | ${(t.length / 1024).toFixed(1)} kB${fehlend.length ? ` | fehlt: ${fehlend.join(", ")}` : ""}`);
}
console.log(zeilen.join("\n"));
