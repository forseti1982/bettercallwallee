// Die Werkzeuge des Servers als reine Funktionen. Jede Antwort trägt
// quelle, abgerufen_am, aus_cache, verifiziert und im Fehlerfall fehler.

import { cacheGroesse, cacheOrdner } from "./cache.ts";
import { entscheideSuchen, entscheidHolen, QUELLENANGABE, SUCHE, type SuchParameter } from "./entscheide.ts";
import { artikelHolen, gesetzSuchen, SPARQL, type Sprache } from "./fedlex.ts";
import { VERSION, type Abrufer } from "./http.ts";
import { zitateExtrahieren, zitatFormat, type Zitat } from "./zitate.ts";

export interface Antwort {
  quelle: string | null;
  abgerufen_am: string | null;
  aus_cache: boolean;
  verifiziert: boolean;
  fehler?: string;
  [feld: string]: unknown;
}

const jetzt = () => new Date().toISOString();
export const heute = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Zurich" });

function fehler(e: unknown, quelle: string | null): Antwort {
  return { quelle, abgerufen_am: jetzt(), aus_cache: false, verifiziert: false, fehler: e instanceof Error ? e.message : String(e) };
}

export function werkzeuge(abruf: Abrufer) {
  return {
    async gesetz_suchen(a: { suchbegriff: string; sprache?: Sprache }): Promise<Antwort> {
      try {
        const r = await gesetzSuchen(abruf, a.suchbegriff, a.sprache ?? "de");
        return {
          quelle: SPARQL, abgerufen_am: r.abgerufen_am, aus_cache: r.aus_cache, verifiziert: r.wert.length > 0,
          ...(r.wert.length === 0 && { fehler: `Kein geltender Bundeserlass zu «${a.suchbegriff}» gefunden.` }),
          treffer: r.wert,
        };
      } catch (e) { return fehler(e, SPARQL); }
    },

    async artikel_holen(a: { gesetz: string; artikel: string; sprache?: Sprache; stichtag?: string }): Promise<Antwort> {
      try {
        const r = await artikelHolen(abruf, a.gesetz, a.artikel, a.sprache ?? "de", a.stichtag ?? heute());
        const e = r.ergebnis;
        return {
          quelle: e.link, abgerufen_am: r.abgerufen_am, aus_cache: r.aus_cache, verifiziert: true,
          erlass: `${e.erlass.titel} (SR ${e.erlass.sr})`, abkuerzung: e.erlass.abkuerzung, sr: e.erlass.sr,
          stand_der_fassung: e.stand, artikel: e.artikel.nummer, marginalie: e.artikel.marginalie,
          absaetze: e.artikel.absaetze, datei: e.datei,
        };
      } catch (e) { return fehler(e, SPARQL); }
    },

    zitate_extrahieren(a: { text: string }): Antwort {
      // Rein lokal. Der Text verlässt den Rechner nicht.
      const z = zitateExtrahieren(a.text).slice(0, 200);
      return { quelle: null, abgerufen_am: jetzt(), aus_cache: false, verifiziert: false, anzahl: z.length, zitate: z };
    },

    async zitat_pruefen(a: { zitat: string; an_quelle_pruefen?: boolean }): Promise<Antwort> {
      const f = zitatFormat(a.zitat); // lokal
      const basis = { format_gueltig: f.gueltig, bestandteile: f.zitat, grund: f.grund };
      if (!f.gueltig || !f.zitat || a.an_quelle_pruefen === false) {
        return { quelle: null, abgerufen_am: jetzt(), aus_cache: false, verifiziert: false, an_quelle_geprueft: false, ...basis, normalisiert: f.zitat?.normalisiert ?? null };
      }
      return this.quellePruefen(f.zitat, basis);
    },

    async quellePruefen(z: Zitat, basis: object): Promise<Antwort> {
      if (z.art === "gesetz") {
        const art = [z.artikel, z.absatz && `Abs. ${z.absatz}`].filter(Boolean).join(" ");
        const r = await this.artikel_holen({ gesetz: z.gesetz.replace(/^SR\s*/, ""), artikel: art });
        if (r.fehler) return { ...r, an_quelle_geprueft: true, existiert: false, ...basis, normalisiert: z.normalisiert };
        // Abkürzungen in fr/it über die SR-Nummer an der Quelle nachschlagen
        const abk: Record<string, string> = { de: (r.abkuerzung as string) ?? z.gesetz };
        for (const s of ["fr", "it"] as const) {
          const t = await gesetzSuchen(abruf, String(r.sr), s).catch(() => null);
          abk[s] = t?.wert[0]?.abkuerzung ?? `SR ${r.sr}`;
        }
        const normalisiert = Object.fromEntries((["de", "fr", "it"] as const).map((s) =>
          [s, z.normalisiert[s].replace(new RegExp(`${z.gesetz.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), abk[s])]));
        return { ...r, an_quelle_geprueft: true, existiert: true, ...basis, normalisiert };
      }
      const referenz = z.art === "bge" ? `BGE ${z.band} ${z.teil} ${z.seite}` : z.geschaeftsnummer!;
      try {
        const r = await entscheidHolen(abruf, referenz, 0, 0);
        return {
          quelle: r.wert.link, abgerufen_am: r.abgerufen_am, aus_cache: r.aus_cache, verifiziert: true,
          an_quelle_geprueft: true, existiert: true, ...basis, normalisiert: z.normalisiert,
          datum: r.wert.datum, regeste: r.wert.regeste, quellenangabe: QUELLENANGABE,
        };
      } catch (e) {
        return { ...fehler(e, SUCHE), an_quelle_geprueft: true, existiert: false, ...basis, normalisiert: z.normalisiert };
      }
    },

    async entscheide_suchen(a: SuchParameter): Promise<Antwort> {
      try {
        const r = await entscheideSuchen(abruf, a);
        return {
          quelle: SUCHE, abgerufen_am: r.abgerufen_am, aus_cache: r.aus_cache, verifiziert: r.wert.treffer.length > 0,
          ...(r.wert.treffer.length === 0 && { fehler: "Keine Entscheide zu diesen Suchbegriffen gefunden. Die Suche ist wortgenau: Varianten probieren (z. B. «Unklarheitsregel» statt «Unklarheitenregel») oder weniger Begriffe verwenden." }),
          gesamt: r.wert.gesamt, suchmodus: r.wert.suchmodus,
          ...(r.wert.suchmodus === "oder" && { hinweis: "Mit allen Begriffen gab es keinen Treffer. Diese Treffer enthalten mindestens einen der Begriffe; Relevanz am Entscheid prüfen." }),
          treffer: r.wert.treffer, quellenangabe: QUELLENANGABE,
        };
      } catch (e) { return fehler(e, SUCHE); }
    },

    async entscheid_holen(a: { zitat_oder_nummer: string; ab_zeichen?: number; max_zeichen?: number }): Promise<Antwort> {
      try {
        const r = await entscheidHolen(abruf, a.zitat_oder_nummer, a.ab_zeichen ?? 0, Math.min(a.max_zeichen ?? 20000, 50000));
        return { quelle: r.wert.link, abgerufen_am: r.abgerufen_am, aus_cache: r.aus_cache, verifiziert: true, ...r.wert };
      } catch (e) { return fehler(e, SUCHE); }
    },

    async status(): Promise<Antwort> {
      const pruefe = async (name: string, url: string, init: Parameters<Abrufer>[1]) => {
        const t0 = Date.now();
        try {
          const r = await abruf(url, init);
          return { quelle: name, adresse: new URL(url).host, erreichbar: r.status === 200, http: r.status, antwortzeit_ms: Date.now() - t0 };
        } catch (e) {
          return { quelle: name, adresse: new URL(url).host, erreichbar: false, grund: e instanceof Error ? e.message : String(e), antwortzeit_ms: Date.now() - t0 };
        }
      };
      const quellen = [
        await pruefe("Fedlex SPARQL", SPARQL, { method: "POST", headers: { Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" }, body: "query=" + encodeURIComponent("ASK { ?s ?p ?o }") }),
        await pruefe("Fedlex Dateiablage", "https://fedlex.data.admin.ch/filestore/fedlex.data.admin.ch/eli/cc/27/317_321_377/", { method: "HEAD" }),
        await pruefe("entscheidsuche.ch", SUCHE, { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"size":0,"query":{"match_all":{}}}' }),
      ];
      return {
        quelle: null, abgerufen_am: jetzt(), aus_cache: false, verifiziert: quellen.every((q) => q.erreichbar),
        version: VERSION, quellen, cache: { ordner: cacheOrdner(), ...(await cacheGroesse()) },
      };
    },
  };
}
