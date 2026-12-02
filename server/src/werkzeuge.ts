// Die Werkzeuge des Servers als reine Funktionen. Jede Antwort trägt
// quelle, abgerufen_am, aus_cache, verifiziert und im Fehlerfall fehler.

import { cacheGroesse, cacheOrdner } from "./cache.ts";
import { entscheideSuchen, entscheidHolen, QUELLENANGABE, SUCHE, type SuchParameter } from "./entscheide.ts";
import { CELLAR_SPARQL, euArtikelHolen, euRechtsprechungZu, euSuchen, euUrteilHolen, type EuSprache } from "./eu.ts";
import { artikelHolen, gesetzSuchen, SPARQL, type Sprache } from "./fedlex.ts";
import { atArtikelHolen, atSuchen, deArtikelHolen, deSuchen, luArtikelHolen, LU_SPARQL } from "./national.ts";
import { atEntscheidHolen, deEntscheidHolen } from "./rechtsprechung.ts";
import { VERSION, type Abrufer } from "./http.ts";
import { zitateExtrahieren, zitatFormat, type EntscheidZitat, type Zitat } from "./zitate.ts";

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

export type Rechtsordnung = "CH" | "EU" | "DE" | "AT" | "LU";
const QUELLE_JE_RO: Record<string, string> = {
  CH: SPARQL, EU: CELLAR_SPARQL, DE: "https://www.gesetze-im-internet.de", AT: "https://data.bka.gv.at/ris/api/v2.6/Bundesrecht", LU: LU_SPARQL,
};

/**
 * «100 Abs. 1», «28 Abs. 3», «73(1)», «6 Abs. 1 Buchst. f», «675u Abs. 1 Satz 2» → Artikel und Absatz.
 * Feinere Angaben (Satz, lit., Buchst., Nr., Ziff., Z, UAbs.) werden für den Abruf ignoriert; der ganze Absatz kommt zurück.
 */
function artikelUndAbsatz(s: string): { artikel: string; absatz?: string } {
  const ohneFein = s.trim().replace(/\s+(?:Satz|S\.|lit\.|Buchst\.|Bst\.|let\.|lett\.|Nr\.|Ziff\.|Z|UAbs\.|Unterabs\.|Halbsatz|Hs\.)\s*[\w.]+(?=\s|$).*$/i, "");
  const m = /^(?:Art(?:ikel)?\.?\s*|§\s*)?(\d+\s*[a-z]*)\s*(?:(?:Abs\.|al\.|cpv\.|para\.?)\s*(\d+[a-z]?)|\((\d+[a-z]?)\))?\s*$/i.exec(ohneFein);
  if (!m) throw new Error(`Artikelangabe «${s}» nicht lesbar. Beispiele: «28», «28 Abs. 3», «675u».`);
  return { artikel: m[1].replace(/\s+/g, ""), absatz: m[2] ?? m[3] };
}

/**
 * Sicherung gegen abgeschnittene Texte: Endet ein Absatz mitten im Satz (z. B. «Der Zahlungsdienstleister hat»),
 * wird das gemeldet. Anlass: § 50 ZaDiG 2018 kam am 02.12.2026 ohne seine Aufzählung zurück.
 */
function vollstaendigkeitPruefen(r: Antwort): Antwort {
  const abs = r.absaetze as { nr: string; text: string }[] | undefined;
  if (!abs?.length) return r;
  const verdacht = abs.filter((x) => {
    const t = x.text.trim();
    return t.length > 0 && !/[.!?;:)»"“…]$/.test(t) && !/^(Aufgehoben|Abrogé|Abrogato|aufgehoben|\(weggefallen\)|weggefallen)/i.test(t);
  });
  return verdacht.length
    ? { ...r, warnung: `Text möglicherweise unvollständig (Absatz ${verdacht.map((v) => v.nr || "ohne Nummer").join(", ")} endet mitten im Satz). Bitte an der Quelle «${r.quelle}» gegenlesen und so kennzeichnen.` }
    : r;
}

/**
 * Pinpoint im Volltext suchen: Erwägung («2.5») oder EuGH-Randnummer («47») am Zeilenanfang.
 * Liefert einen kurzen Auszug, damit der Anwalt den Wortlaut gegen seine Aussage halten kann.
 */
function pinpointSuchen(volltext: string, wert: string): { gefunden: boolean; auszug: string | null } {
  const muster = new RegExp(`(^|\\n)\\s*${wert.replace(/\./g, "\\.")}\\.?(\\s|\\n)`);
  const m = muster.exec(volltext);
  if (!m) return { gefunden: false, auszug: null };
  return { gefunden: true, auszug: volltext.slice(m.index, m.index + 700).trim() };
}

export function werkzeuge(abruf: Abrufer) {
  return {
    async gesetz_suchen(a: { suchbegriff: string; sprache?: Sprache; rechtsordnung?: "CH" | "EU" | "DE" | "AT"; stichtag?: string }): Promise<Antwort> {
      if (a.rechtsordnung === "EU" || a.rechtsordnung === "DE" || a.rechtsordnung === "AT") {
        try {
          const r = a.rechtsordnung === "EU" ? await euSuchen(abruf, a.suchbegriff) : a.rechtsordnung === "DE" ? await deSuchen(abruf, a.suchbegriff) : await atSuchen(abruf, a.suchbegriff, a.stichtag ?? heute());
          return {
            quelle: a.rechtsordnung === "EU" ? CELLAR_SPARQL : a.rechtsordnung === "DE" ? "https://www.gesetze-im-internet.de/gii-toc.xml" : "https://data.bka.gv.at/ris/api/v2.6/Bundesrecht",
            abgerufen_am: r.abgerufen_am, aus_cache: r.aus_cache, verifiziert: r.wert.length > 0, rechtsordnung: a.rechtsordnung,
            ...(r.wert.length === 0 && { fehler: `Kein Treffer für «${a.suchbegriff}». Die Titelsuche ist wortgenau; andere Wortform versuchen.` }),
            treffer: r.wert,
            hinweis: a.rechtsordnung === "EU" ? "In artikel_holen die CELEX als gesetz verwenden." : a.rechtsordnung === "DE" ? "In artikel_holen den Pfad als gesetz verwenden (z. B. «kredwg»)." : "In artikel_holen die Abkürzung oder den Kurztitel als gesetz verwenden.",
          };
        } catch (e) { return { ...fehler(e, a.rechtsordnung === "EU" ? CELLAR_SPARQL : "https://www.gesetze-im-internet.de"), rechtsordnung: a.rechtsordnung }; }
      }
      try {
        const r = await gesetzSuchen(abruf, a.suchbegriff, a.sprache ?? "de");
        return {
          quelle: SPARQL, abgerufen_am: r.abgerufen_am, aus_cache: r.aus_cache, verifiziert: r.wert.length > 0,
          ...(r.wert.length === 0 && { fehler: `Kein geltender Bundeserlass zu «${a.suchbegriff}» gefunden.` }),
          treffer: r.wert,
        };
      } catch (e) { return fehler(e, SPARQL); }
    },

    async artikel_holen(a: { gesetz: string; artikel: string; sprache?: Sprache | "en"; stichtag?: string; rechtsordnung?: Rechtsordnung }): Promise<Antwort> {
      return vollstaendigkeitPruefen(await this.artikelHolenRoh(a));
    },

    async artikelHolenRoh(a: { gesetz: string; artikel: string; sprache?: Sprache | "en"; stichtag?: string; rechtsordnung?: Rechtsordnung }): Promise<Antwort> {
      const ro = a.rechtsordnung ?? "CH";
      const stichtag = a.stichtag ?? heute();
      try {
        if (ro === "EU") {
          const { artikel, absatz } = artikelUndAbsatz(a.artikel);
          const r = await euArtikelHolen(abruf, a.gesetz, artikel, (a.sprache ?? "de") as EuSprache, stichtag, absatz);
          const w = r.wert;
          return {
            quelle: w.link, abgerufen_am: r.abgerufen_am, aus_cache: r.aus_cache, verifiziert: true, rechtsordnung: "EU",
            erlass: `CELEX ${w.basis_celex}`, celex: w.celex, in_kraft: w.in_kraft, stand_der_fassung: w.fassung,
            ...(w.in_kraft === false && { warnung: "Dieser Rechtsakt ist laut CELLAR nicht mehr in Kraft. Nachfolgeregelung prüfen (gesetz_suchen mit rechtsordnung EU)." }),
            artikel: w.artikel.nummer, marginalie: w.artikel.marginalie, absaetze: w.artikel.absaetze, datei: w.datei,
            hinweis: "Amtlicher EU-Wortlaut, unverändert (inklusive ß).",
          };
        }
        if (ro === "DE" || ro === "AT" || ro === "LU") {
          // LU: Artikel wie «3-1», Absätze wie «6bis»
          const luAbs = /(?:Abs\.|al\.|para\.?)\s*(\d+(?:[a-z]|bis|ter|quater)?)$|\((\d+(?:[a-z]|bis|ter|quater)?)\)$/i;
          const { artikel, absatz } = ro === "LU" ? { artikel: a.artikel.replace(new RegExp(`\\s*${luAbs.source}`, "i"), ""), absatz: luAbs.exec(a.artikel)?.slice(1).find(Boolean) } : artikelUndAbsatz(a.artikel);
          const r = ro === "DE" ? await deArtikelHolen(abruf, a.gesetz, artikel) : ro === "AT" ? await atArtikelHolen(abruf, a.gesetz, artikel, stichtag) : await luArtikelHolen(abruf, a.gesetz, artikel, stichtag);
          const w = r.wert;
          let absaetze = w.artikel.absaetze;
          if (absatz) {
            absaetze = absaetze.filter((x) => x.nr === absatz);
            if (!absaetze.length) throw new Error(`${w.artikel.nummer} ${w.abkuerzung} hat keinen Absatz ${absatz}.`);
          }
          return {
            quelle: w.link, abgerufen_am: r.abgerufen_am, aus_cache: r.aus_cache, verifiziert: true, rechtsordnung: ro,
            erlass: w.erlass, abkuerzung: w.abkuerzung,
            // AT: RIS liefert die am Stichtag geltende Fassung; das Datum ist der Beginn dieses Wortlauts.
            ...(ro === "AT" ? { stand_der_fassung: `geltende Fassung am ${stichtag}`, wortlaut_in_kraft_seit: w.stand } : { stand_der_fassung: w.stand }),
            artikel: w.artikel.nummer, marginalie: w.artikel.marginalie, absaetze, datei: w.datei,
            ...(ro === "DE" && { hinweis: "Stand = Datum der Datenbereitstellung auf gesetze-im-internet.de; massgeblich ist das Bundesgesetzblatt." }),
            ...(ro === "LU" && (w as { naechste_fassung?: string | null }).naechste_fassung && { naechste_fassung: (w as { naechste_fassung?: string }).naechste_fassung, hinweis: `Ab ${(w as { naechste_fassung?: string }).naechste_fassung} gilt eine neue konsolidierte Fassung. Mit diesem Stichtag prüfen, ob sich der Artikel ändert.` }),
            ...(ro === "DE" && a.stichtag && a.stichtag !== heute() && { warnung: `gesetze-im-internet.de führt nur die aktuelle Fassung. Der Stichtag ${a.stichtag} wurde nicht berücksichtigt; für frühere oder künftige Fassungen das Bundesgesetzblatt prüfen.` }),
          };
        }
        if (ro !== "CH") throw new Error(`Rechtsordnung «${ro}» ist noch nicht angebunden. Verfügbar: CH, EU, DE, AT, LU. Litauen (LT): amtliche Portale blocken maschinelle Abrufe. Frankreich (FR): braucht ein Légifrance-Konto (PISTE).`);
        const r = await artikelHolen(abruf, a.gesetz, a.artikel, (a.sprache ?? "de") as Sprache, stichtag);
        const e = r.ergebnis;
        return {
          quelle: e.link, abgerufen_am: r.abgerufen_am, aus_cache: r.aus_cache, verifiziert: true, rechtsordnung: "CH",
          erlass: `${e.erlass.titel} (SR ${e.erlass.sr})`, abkuerzung: e.erlass.abkuerzung, sr: e.erlass.sr,
          stand_der_fassung: e.stand, artikel: e.artikel.nummer, marginalie: e.artikel.marginalie,
          absaetze: e.artikel.absaetze, datei: e.datei,
          ...(e.naechste_fassung && { naechste_fassung: e.naechste_fassung, hinweis: `Ab ${e.naechste_fassung} gilt eine neue Fassung dieses Erlasses. Ob sich dieser Artikel ändert, mit stichtag «${e.naechste_fassung}» prüfen.` }),
        };
      } catch (e) { return { ...fehler(e, QUELLE_JE_RO[ro] ?? SPARQL), rechtsordnung: ro }; }
    },

    async eu_rechtsprechung(a: { rechtsakt: string }): Promise<Antwort> {
      try {
        const r = await euRechtsprechungZu(abruf, a.rechtsakt);
        return {
          quelle: CELLAR_SPARQL, abgerufen_am: r.abgerufen_am, aus_cache: r.aus_cache, verifiziert: r.wert.length > 0,
          ...(r.wert.length === 0 && { fehler: "CELLAR verzeichnet keine EuGH-Urteile, die diesen Rechtsakt auslegen. Das heisst nicht, dass es keine gibt." }),
          urteile: r.wert,
        };
      } catch (e) { return fehler(e, CELLAR_SPARQL); }
    },

    async eu_urteil_holen(a: { rechtssache: string; sprache?: EuSprache; ab_zeichen?: number; max_zeichen?: number }): Promise<Antwort> {
      try {
        const r = await euUrteilHolen(abruf, a.rechtssache, a.sprache ?? "de", a.ab_zeichen ?? 0, Math.min(a.max_zeichen ?? 8000, 50000));
        return { quelle: r.wert.link, abgerufen_am: r.abgerufen_am, aus_cache: r.aus_cache, verifiziert: true, ...r.wert };
      } catch (e) { return fehler(e, CELLAR_SPARQL); }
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
      if (z.art === "gesetz" && z.rechtsordnung !== "CH") {
        // EU: an CELLAR; «§»: zuerst DE, dann AT. Gefunden ist nur, was die Quelle liefert.
        const art = [z.artikel, z.absatz && `Abs. ${z.absatz}`].filter(Boolean).join(" ");
        const versuche: Rechtsordnung[] = z.rechtsordnung === "EU" ? ["EU"] : z.rechtsordnung === "LU" ? ["LU"] : ["DE", "AT"];
        const fehlerJe: string[] = [];
        let letzte: Antwort | null = null;
        for (const ro of versuche) {
          // Jahreszahl nur bei DE/AT abschneiden («ZaDiG 2018» → «ZaDiG»), nicht bei «Loi 2009»
          const gesetz = ro === "DE" || ro === "AT" ? z.gesetz.replace(/\s+(19|20)\d{2}$/, "") : z.gesetz;
          const r = await this.artikel_holen({ rechtsordnung: ro, gesetz, artikel: art });
          if (!r.fehler) return { ...r, an_quelle_geprueft: true, existiert: true, ...basis, normalisiert: z.normalisiert };
          fehlerJe.push(`${ro}: ${r.fehler}`);
          letzte = r;
        }
        return { ...letzte!, fehler: fehlerJe.join(" | "), an_quelle_geprueft: true, existiert: false, ...basis, normalisiert: z.normalisiert };
      }
      if (z.art === "eugh" || z.art === "bgh" || z.art === "ogh") {
        const r = z.art === "eugh"
          ? await this.euUrteilVoll(z.geschaeftsnummer!, Boolean(z.erwaegung))
          : await this.nationalEntscheidVoll(z.art === "bgh" ? "DE" : "AT", z.geschaeftsnummer!, Boolean(z.erwaegung));
        if (!r.fehler && z.erwaegung) return this.pinpointAntwort(r, z, basis, z.art === "ogh" ? `Pkt. ${z.erwaegung}` : `Rn. ${z.erwaegung}`);
        return { ...r, volltext: undefined, an_quelle_geprueft: true, existiert: !r.fehler, ...basis, normalisiert: z.normalisiert };
      }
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
        if (z.erwaegung) {
          const voll = await entscheidHolen(abruf, referenz, 0, 2_000_000);
          return this.pinpointAntwort({ quelle: voll.wert.link, abgerufen_am: voll.abgerufen_am, aus_cache: voll.aus_cache, verifiziert: true,
            datum: voll.wert.datum, regeste: voll.wert.regeste, volltext: voll.wert.volltext, quellenangabe: QUELLENANGABE }, z, basis, `E. ${z.erwaegung}`);
        }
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

    /** BGH- oder OGH-Entscheid für die Pinpoint-Prüfung: ganzer Volltext (Randnummer bzw. Punkt am Zeilenanfang). */
    async nationalEntscheidVoll(ro: "DE" | "AT", nummer: string, mitText: boolean): Promise<Antwort> {
      try {
        const r = ro === "DE" ? await deEntscheidHolen(abruf, nummer, 0, mitText ? 2_000_000 : 0) : await atEntscheidHolen(abruf, nummer, 0, mitText ? 2_000_000 : 0);
        return { quelle: r.wert.link, abgerufen_am: r.abgerufen_am, aus_cache: r.aus_cache, verifiziert: true, ...r.wert };
      } catch (e) { return { ...fehler(e, ro === "DE" ? "https://www.rechtsprechung-im-internet.de" : "https://data.bka.gv.at/ris/api/v2.6/Judikatur"), rechtsordnung: ro }; }
    },

    /** EuGH-Urteil für die Pinpoint-Prüfung: ganzer Volltext, unabhängig von der 50'000-Zeichen-Grenze der Ausgabe. */
    async euUrteilVoll(rechtssache: string, mitText: boolean): Promise<Antwort> {
      try {
        const r = await euUrteilHolen(abruf, rechtssache, "de", 0, mitText ? 2_000_000 : 0);
        return { quelle: r.wert.link, abgerufen_am: r.abgerufen_am, aus_cache: r.aus_cache, verifiziert: true, ...r.wert };
      } catch (e) { return fehler(e, CELLAR_SPARQL); }
    },

    /** Entscheid existiert; jetzt muss auch die zitierte Stelle (E. oder Rn.) im Volltext stehen. */
    pinpointAntwort(r: Antwort, z: EntscheidZitat, basis: object, stelle: string): Antwort {
      const p = pinpointSuchen(String(r.volltext ?? ""), z.erwaegung!);
      const { volltext: _v, ...rest } = r;
      return p.gefunden
        ? { ...rest, verifiziert: true, an_quelle_geprueft: true, existiert: true, pinpoint_gefunden: true, pinpoint: stelle, pinpoint_auszug: p.auszug, ...basis, normalisiert: z.normalisiert }
        : { ...rest, verifiziert: false, an_quelle_geprueft: true, existiert: true, pinpoint_gefunden: false, pinpoint: stelle, ...basis, normalisiert: z.normalisiert,
            fehler: `Den Entscheid gibt es, aber ${stelle} wurde im Volltext nicht gefunden. Pinpoint prüfen; so nicht zitieren.` };
    },

    /**
     * Selbstkontrolle einer fertigen Antwort: alle Zitate lokal erkennen, jedes an der Quelle prüfen
     * (mit Pinpoint), Zeilen mit Zitat ohne Marke melden. Der Antworttext bleibt lokal; hinaus gehen
     * nur die einzelnen Zitate, wie bei zitat_pruefen.
     */
    async antwort_pruefen(a: { text: string; hoechstens?: number }): Promise<Antwort> {
      const alle = zitateExtrahieren(a.text);
      const eindeutig = [...new Map(alle.map((z) => [z.normalisiert.de, z])).values()];
      const grenze = Math.min(a.hoechstens ?? 40, 60);
      const geprueft: Record<string, unknown>[] = [];
      for (const z of eindeutig.slice(0, grenze)) {
        const r = await this.zitat_pruefen({ zitat: z.roh });
        geprueft.push({
          zitat: z.normalisiert.de, existiert: r.existiert ?? null, verifiziert: r.verifiziert,
          ...(r.pinpoint ? { pinpoint: r.pinpoint, pinpoint_gefunden: r.pinpoint_gefunden } : {}),
          ...(r.fehler ? { befund: String(r.fehler).slice(0, 300) } : {}),
          ...(r.quelle ? { link: r.quelle } : {}),
        });
      }
      // Zeilen, in denen ein Zitat steht, aber keine Marke
      const MARKE = /\[(Fedlex|EU|DE|AT|LU|BGer|EuGH|BGH|OGH|Entscheid|nicht verifiziert|nicht existent)[^\]]*\]/;
      const ohneMarke = a.text.split("\n").map((zeile, n) => ({ zeile: n + 1, text: zeile }))
        .filter((z) => zitateExtrahieren(z.text).length > 0 && !MARKE.test(z.text))
        .slice(0, 30).map((z) => ({ zeile: z.zeile, auszug: z.text.trim().slice(0, 160) }));
      const maengel = geprueft.filter((g) => g.verifiziert !== true).length;
      return {
        quelle: null, abgerufen_am: jetzt(), aus_cache: false, verifiziert: maengel === 0 && ohneMarke.length === 0,
        zitate_gefunden: alle.length, zitate_geprueft: geprueft.length,
        ...(eindeutig.length > grenze && { hinweis: `${eindeutig.length - grenze} weitere Zitate nicht geprüft (Grenze ${grenze}).` }),
        maengel, zitate: geprueft, zeilen_ohne_marke: ohneMarke,
      };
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

    async entscheid_holen(a: { zitat_oder_nummer: string; ab_zeichen?: number; max_zeichen?: number; rechtsordnung?: "CH" | "DE" | "AT" }): Promise<Antwort> {
      // Standard 8000 Zeichen: spart Kontext; Tenor, Regeste oder Leitsatz kommen immer mit, mehr über ab_zeichen
      const max = Math.min(a.max_zeichen ?? 8000, 50000);
      try {
        if (a.rechtsordnung === "DE" || a.rechtsordnung === "AT") {
          const r = a.rechtsordnung === "DE"
            ? await deEntscheidHolen(abruf, a.zitat_oder_nummer, a.ab_zeichen ?? 0, max)
            : await atEntscheidHolen(abruf, a.zitat_oder_nummer, a.ab_zeichen ?? 0, max);
          return { quelle: r.wert.link, abgerufen_am: r.abgerufen_am, aus_cache: r.aus_cache, verifiziert: true, ...r.wert };
        }
        const r = await entscheidHolen(abruf, a.zitat_oder_nummer, a.ab_zeichen ?? 0, max);
        return { quelle: r.wert.link, abgerufen_am: r.abgerufen_am, aus_cache: r.aus_cache, verifiziert: true, ...r.wert };
      } catch (e) { return { ...fehler(e, a.rechtsordnung === "DE" ? "https://www.rechtsprechung-im-internet.de" : a.rechtsordnung === "AT" ? "https://data.bka.gv.at/ris/api/v2.6/Judikatur" : SUCHE), rechtsordnung: a.rechtsordnung ?? "CH" }; }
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
        await pruefe("EU CELLAR", CELLAR_SPARQL, { method: "POST", headers: { Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" }, body: "query=" + encodeURIComponent("ASK { ?s ?p ?o }") }),
        await pruefe("DE gesetze-im-internet.de", "https://www.gesetze-im-internet.de/bgb/", { method: "HEAD" }),
        await pruefe("AT RIS", "https://data.bka.gv.at/ris/api/v2.6/Bundesrecht?Applikation=BrKons&Titel=ABGB&Abschnitt.Von=1&Abschnitt.Bis=1&Abschnitt.Typ=Paragraph", { method: "GET" }),
        await pruefe("DE Rechtsprechung (rechtsprechung-im-internet.de)", "https://www.rechtsprechung-im-internet.de/rii-toc.xml", { method: "HEAD" }),
        await pruefe("AT RIS Judikatur", "https://data.bka.gv.at/ris/api/v2.6/Judikatur?Applikation=Justiz&Geschaeftszahl=8Ob24/18i&Dokumenttyp.SucheInEntscheidungstexten=true", { method: "GET" }),
        await pruefe("AT RIS Dokumente", "https://ogd.ris.bka.gv.at/Dokumente/Bundesnormen/NOR12019037/NOR12019037.xml", { method: "HEAD" }),
        await pruefe("LU Legilux", LU_SPARQL, { method: "POST", headers: { Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" }, body: "query=" + encodeURIComponent("ASK { ?s ?p ?o }") }),
        await pruefe("entscheidsuche.ch", SUCHE, { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"size":0,"query":{"match_all":{}}}' }),
      ];
      return {
        quelle: null, abgerufen_am: jetzt(), aus_cache: false, verifiziert: quellen.every((q) => q.erreichbar),
        version: VERSION, quellen, cache: { ordner: cacheOrdner(), ...(await cacheGroesse()) },
      };
    },
  };
}
