// MCP-Server «bettercallwallee» über stdio.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { appendFileSync } from "node:fs";
import { z } from "zod";
import { MAX_TREFFER } from "./entscheide.ts";
import { netzAbrufer, VERSION } from "./http.ts";
import { werkzeuge, type Antwort } from "./werkzeuge.ts";

const w = werkzeuge(netzAbrufer);
const server = new McpServer({ name: "bettercallwallee", version: VERSION });

// Werkzeugprotokoll zum Nachweis, was die Agenten übergeben (nur wenn BCW_WERKZEUGPROTOKOLL gesetzt ist).
// Lange Texte werden nie wörtlich protokolliert, nur ihre Länge.
function werkzeugProtokoll(werkzeug: string, argumente: Record<string, unknown>): void {
  const datei = process.env.BCW_WERKZEUGPROTOKOLL;
  if (!datei) return;
  const kurz = Object.fromEntries(Object.entries(argumente).map(([k, v]) =>
    [k, typeof v === "string" && v.length > 200 ? `[Text, ${v.length} Zeichen, nicht protokolliert]` : v]));
  appendFileSync(datei, JSON.stringify({ zeit: new Date().toISOString(), werkzeug, argumente: kurz }) + "\n");
}

const antwort = (a: Antwort) => ({
  content: [{ type: "text" as const, text: JSON.stringify(a, null, 1) }],
  structuredContent: a,
  isError: Boolean(a.fehler),
});
const sprache = z.enum(["de", "fr", "it"]).optional().describe("Sprache der Fassung, Standard de");
const lesend = { readOnlyHint: true, openWorldHint: true };

server.registerTool("gesetz_suchen", {
  title: "Erlass suchen (CH, EU, DE, AT)",
  description: "Findet geltende Erlasse. CH (Standard, Fedlex): SR-Nummer, Abkürzung (OR, ZGB, DSG, CO, LPD) oder Stichwort im Titel. EU (CELLAR): Stichworte im deutschen Titel geltender Verordnungen und Richtlinien, liefert CELEX. DE (gesetze-im-internet.de): Stichworte im Titel, liefert Pfad. AT (RIS): Wort aus dem Titel, liefert Kurztitel und Abkürzung. Nur Stichworte senden, nie Vertragstext.",
  inputSchema: {
    suchbegriff: z.string().min(1).max(80), sprache,
    rechtsordnung: z.enum(["CH", "EU", "DE", "AT"]).optional().describe("Standard CH"),
    stichtag: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Nur AT: JJJJ-MM-TT, Standard heute"),
  },
  annotations: lesend,
}, async (a) => { werkzeugProtokoll("gesetz_suchen", a); return antwort(await w.gesetz_suchen(a)); });

server.registerTool("artikel_holen", {
  title: "Gesetzesartikel im Wortlaut (CH, EU, DE, AT)",
  description: "Holt einen Artikel im amtlichen Wortlaut aus der am Stichtag geltenden Fassung, mit Absätzen, Titel, Stand und Link. rechtsordnung: CH (Fedlex, Standard), EU (CELLAR; gesetz = DSGVO, PSD2, CELEX oder «Verordnung (EU) 2016/679»), DE (gesetze-im-internet.de; Abkürzung wie BGB, ZAG, GwG), AT (RIS; Abkürzung wie ABGB, ZaDiG), LU (Legilux; ELI-Pfad wie «loi/2009/11/10/n1» oder Stichworte aus dem Titel; nur Französisch). LT und FR sind nicht angebunden. Artikel z. B. «100», «100 Abs. 1», «675u».",
  inputSchema: {
    rechtsordnung: z.enum(["CH", "EU", "DE", "AT", "LU"]).optional().describe("Standard CH"),
    gesetz: z.string().min(1).max(60).describe("Abkürzung, SR-Nummer oder EU-Bezeichnung"),
    artikel: z.string().min(1).max(40).describe("z. B. «100», «100 Abs. 1», «675u», «6 Abs. 1 Buchst. f» (liefert den ganzen Absatz)"),
    sprache: z.enum(["de", "fr", "it", "en"]).optional().describe("Sprache der Fassung, Standard de; en nur EU"),
    stichtag: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("JJJJ-MM-TT, Standard heute"),
  },
  annotations: lesend,
}, async (a) => { werkzeugProtokoll("artikel_holen", a); return antwort(await w.artikel_holen(a)); });

server.registerTool("eu_rechtsprechung", {
  title: "EuGH-Urteile zu einem EU-Rechtsakt (CELLAR)",
  description: "Listet Urteile des Gerichtshofs der EU, die einen Rechtsakt auslegen, laut den amtlichen Metadaten (z. B. «PSD2», «DSGVO», CELEX). Mit Rechtssache, ECLI, Datum und Link.",
  inputSchema: { rechtsakt: z.string().min(1).max(60) },
  annotations: lesend,
}, async (a) => { werkzeugProtokoll("eu_rechtsprechung", a); return antwort(await w.eu_rechtsprechung(a)); });

server.registerTool("eu_urteil_holen", {
  title: "EuGH-Urteil im Wortlaut (CELLAR)",
  description: "Holt ein Urteil des Gerichtshofs der EU nach Rechtssache («C-287/19») oder CELEX: Kopf, Tenor, Volltext seitenweise, Link und Quellenangabe.",
  inputSchema: {
    rechtssache: z.string().min(1).max(40),
    sprache: z.enum(["de", "fr", "it", "en"]).optional(),
    ab_zeichen: z.number().int().min(0).optional(),
    max_zeichen: z.number().int().min(0).max(50000).optional(),
  },
  annotations: lesend,
}, async (a) => { werkzeugProtokoll("eu_urteil_holen", a); return antwort(await w.eu_urteil_holen(a)); });

server.registerTool("zitate_extrahieren", {
  title: "Zitate im Text finden (lokal)",
  description: "Findet Gesetzeszitate, BGE-Zitate und Geschäftsnummern des Bundesgerichts in einem Text, mit Position. Läuft rein lokal ohne Netz; der Text verlässt den Rechner nicht.",
  inputSchema: { text: z.string().max(500_000) },
  annotations: { readOnlyHint: true, openWorldHint: false },
}, async (a) => { werkzeugProtokoll("zitate_extrahieren", a); return antwort(w.zitate_extrahieren(a)); });

server.registerTool("antwort_pruefen", {
  title: "Fertige Antwort prüfen (Selbstkontrolle)",
  description: "Pflicht vor jeder Ausgabe: die GANZE fertige Antwort übergeben. Erkennt alle Zitate lokal, prüft jedes an der Quelle (mit Erwägung bzw. Randnummer) und meldet Zeilen mit Zitat ohne Marke. Der Text bleibt lokal; hinaus gehen nur einzelne Zitate.",
  inputSchema: { text: z.string().min(1).max(200_000), hoechstens: z.number().int().min(1).max(60).optional() },
  annotations: lesend,
}, async (a) => { werkzeugProtokoll("antwort_pruefen", a); return antwort(await w.antwort_pruefen(a)); });

server.registerTool("zitat_pruefen", {
  title: "Zitat prüfen",
  description: "Prüft ein einzelnes Zitat («Art. 100 Abs. 1 OR», «BGE 145 III 225 E. 4», «4A_123/2020»): Format (lokal), Bestandteile, normalisierte Schreibweise de/fr/it und, falls an_quelle_pruefen nicht false ist, die Existenz an Fedlex oder entscheidsuche.ch.",
  inputSchema: { zitat: z.string().min(1).max(120), an_quelle_pruefen: z.boolean().optional() },
  annotations: lesend,
}, async (a) => { werkzeugProtokoll("zitat_pruefen", a); return antwort(await w.zitat_pruefen(a)); });

server.registerTool("entscheide_suchen", {
  title: "Entscheide suchen (entscheidsuche.ch)",
  description: `Sucht Gerichtsentscheide mit Stichworten (höchstens 200 Zeichen, kein Vertragstext, keine Parteinamen, keine Beträge). Sammlung: BGE (Standard), BGer, Bund, Kanton (mit kanton=ZH usw.) oder alle. Höchstens ${MAX_TREFFER} Treffer je Aufruf.`,
  inputSchema: {
    suchbegriffe: z.string().min(1).max(200),
    sammlung: z.enum(["BGE", "BGer", "Bund", "Kanton", "alle"]).optional(),
    kanton: z.string().regex(/^[A-Za-z]{2}$/).optional(),
    jahr_von: z.number().int().min(1875).max(2100).optional(),
    jahr_bis: z.number().int().min(1875).max(2100).optional(),
    artikel: z.string().max(40).optional().describe("Artikelbezug als Wortfolge, z. B. «Art. 100 OR»"),
    anzahl: z.number().int().min(1).max(MAX_TREFFER).optional(),
    ab: z.number().int().min(0).max(1000).optional().describe("Versatz für die nächste Seite"),
  },
  annotations: lesend,
}, async (a) => { werkzeugProtokoll("entscheide_suchen", a); return antwort(await w.entscheide_suchen(a)); });

server.registerTool("entscheid_holen", {
  title: "Entscheid im Wortlaut (CH, DE, AT)",
  description: "Holt einen Entscheid im Wortlaut. CH (Standard, entscheidsuche.ch): BGE-Zitat oder Geschäftsnummer wie «4A_123/2020». DE (rechtsprechung-im-internet.de, nur Bundesgerichte): Aktenzeichen wie «XI ZR 26/20». AT (RIS Justiz): Geschäftszahl wie «8 Ob 24/18i». Mit Regeste oder Leitsatz, Volltext seitenweise über ab_zeichen, Link und Quellenangabe.",
  inputSchema: {
    rechtsordnung: z.enum(["CH", "DE", "AT"]).optional().describe("Standard CH"),
    zitat_oder_nummer: z.string().min(1).max(60),
    ab_zeichen: z.number().int().min(0).optional(),
    max_zeichen: z.number().int().min(0).max(50000).optional().describe("Standard 8000"),
  },
  annotations: lesend,
}, async (a) => { werkzeugProtokoll("entscheid_holen", a); return antwort(await w.entscheid_holen(a)); });

server.registerTool("status", {
  title: "Status der Quellen",
  description: "Prüft je Quelle, ob sie erreichbar ist, mit Antwortzeit und Grund bei Fehlern; dazu Cache-Grösse und Version.",
  inputSchema: {},
  annotations: lesend,
}, async () => { werkzeugProtokoll("status", {}); return antwort(await w.status()); });

await server.connect(new StdioServerTransport());
