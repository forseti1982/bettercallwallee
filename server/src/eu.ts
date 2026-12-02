// EU-Recht aus CELLAR, dem Datenspeicher des Amts für Veröffentlichungen der EU.
// - Metadaten über SPARQL: https://publications.europa.eu/webapi/rdf/sparql
// - Texte über die CELEX-Nummer: http://publications.europa.eu/resource/celex/<CELEX>
// EUR-Lex selbst blockt maschinelle Abrufe (Bot-Schutz); er wird nicht umgangen.
// Amtliche EU-Texte schreiben «ß»; der Wortlaut bleibt unverändert.

import { zuText } from "./akn.ts";
import { gecacht, TTL_GESETZ, TTL_URTEIL } from "./cache.ts";
import { QuellenFehler, type Abrufer } from "./http.ts";

export const CELLAR_SPARQL = "https://publications.europa.eu/webapi/rdf/sparql";
const CELLAR_CELEX = "http://publications.europa.eu/resource/celex/";
const SPRACHE = { de: "deu", fr: "fra", it: "ita", en: "eng" } as const;
export type EuSprache = keyof typeof SPRACHE;

import { EU_KURZ, euKurz } from "./eu-kurz.ts";
export { EU_KURZ };

/** «DSGVO», «32016R0679», «Verordnung (EU) 2016/679», «Richtlinie (EU) 2015/2366», «VO 2016/679» → CELEX */
export function celexAus(eingabe: string): string {
  const e = eingabe.trim();
  const kurz = euKurz(e);
  if (kurz) return kurz;
  if (/^[0-9][0-9]{4}[A-Z]{1,2}[0-9]{4}(-\d{8})?$/.test(e)) return e;
  const m = /(Verordnung|VO|Regulation|Règlement|Richtlinie|RL|Directive|Beschluss|Decision|Décision)\s*(?:\((?:EU|EG|EWG)\)\s*)?(?:Nr\.\s*)?(\d{4})\/(\d{1,4})/i.exec(e)
    ?? /(Verordnung|VO|Regulation|Règlement|Richtlinie|RL|Directive|Beschluss|Decision|Décision)\s*(?:\((?:EU|EG|EWG)\)\s*)?(?:Nr\.\s*)?(\d{1,4})\/(\d{4})/i.exec(e);
  // Ältere Bezeichnungen mit zweistelligem Jahr: «Richtlinie 93/13/EWG», «95/46/EG»
  const alt = !m && /(Richtlinie|RL|Directive|Verordnung|VO|Regulation)\s*(?:\((?:EG|EWG)\)\s*)?(?:Nr\.\s*)?(\d{2})\/(\d{1,4})\/(EWG|EG|EU|CE|CEE)/i.exec(e);
  if (alt) {
    const typ = /^(Verordnung|VO|Regulation)$/i.test(alt[1]) ? "R" : "L";
    const jahr = (parseInt(alt[2], 10) > 50 ? "19" : "20") + alt[2];
    return `3${jahr}${typ}${alt[3].padStart(4, "0")}`;
  }
  if (m) {
    const typ = /^(Verordnung|VO|Regulation|Règlement)$/i.test(m[1]) ? "R" : /^(Richtlinie|RL|Directive)$/i.test(m[1]) ? "L" : "D";
    // Seit 2015 Jahr/Nummer, früher Nummer/Jahr (z. B. Richtlinie 95/46/EG ist hier nicht abgedeckt)
    const [jahr, nr] = m[2].length === 4 ? [m[2], m[3]] : [m[3], m[2]];
    return `3${jahr}${typ}${nr.padStart(4, "0")}`;
  }
  throw new Error(`«${eingabe}» ist keine bekannte EU-Bezeichnung. Erwartet z. B. «DSGVO», «32016R0679» oder «Verordnung (EU) 2016/679».`);
}

type Zeile = Record<string, { value: string }>;
async function sparql(abruf: Abrufer, abfrage: string): Promise<Zeile[]> {
  const res = await abruf(CELLAR_SPARQL, {
    method: "POST",
    headers: { Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" },
    body: "query=" + encodeURIComponent(`PREFIX cdm: <http://publications.europa.eu/ontology/cdm#>\nPREFIX xsd: <http://www.w3.org/2001/XMLSchema#>\n${abfrage}`),
  });
  if (res.status !== 200) throw new QuellenFehler(`CELLAR-SPARQL antwortet mit HTTP ${res.status}.`);
  try {
    return (JSON.parse(res.text) as { results: { bindings: Zeile[] } }).results.bindings;
  } catch {
    throw new QuellenFehler("CELLAR-SPARQL lieferte keine lesbare Antwort.");
  }
}

/** Metadaten eines Rechtsakts: in Kraft, neueste konsolidierte Fassung bis zum Stichtag. */
export async function euRechtsakt(abruf: Abrufer, celex: string, stichtag: string) {
  if (!/^[0-9A-Z-]+$/.test(celex)) throw new Error("Ungültige CELEX-Nummer.");
  return gecacht(`eu:akt:${celex}:${stichtag}`, TTL_GESETZ, async () => {
    // Alle Fassungen holen und das Datum im Code prüfen: Der Datumsvergleich in CELLAR-SPARQL
    // schlug am 02.12.2026 bei der IFR still fehl (bei PSD2 nicht). Massgebend ist das CELEX-Suffix.
    const z = await sparql(abruf, `SELECT ?inkraft ?kons WHERE {
  ?w cdm:resource_legal_id_celex "${celex}"^^xsd:string .
  OPTIONAL { ?w cdm:resource_legal_in-force ?inkraft }
  OPTIONAL { ?c cdm:act_consolidated_consolidates_resource_legal ?w ; cdm:resource_legal_id_celex ?kons .
             # Nur Fassungen genau dieses Akts (32016R0679 → 02016R0679-…); CELLAR verknüpft
             # sonst z. B. die DSGVO mit konsolidierten Fassungen der aufgehobenen Richtlinie 95/46.
             FILTER(STRSTARTS(STR(?kons), "0${celex.slice(1)}-")) }
} LIMIT 200`);
    if (z.length === 0) throw new Error(`Rechtsakt CELEX ${celex} ist in CELLAR nicht bekannt.`);
    const grenze = stichtag.replace(/-/g, "");
    const fassungen = z.map((r) => r.kons?.value).filter((k): k is string => !!k && k.slice(-8) <= grenze).sort();
    const neueste = fassungen.at(-1) ?? null;
    const inkraft = z.find((r) => r.inkraft)?.inkraft?.value;
    return {
      celex,
      in_kraft: inkraft === undefined ? null : inkraft === "1" || inkraft === "true",
      konsolidiert: neueste,
      fassungen: [...fassungen].reverse(),
      stand: neueste ? `${neueste.slice(-8, -4)}-${neueste.slice(-4, -2)}-${neueste.slice(-2)}` : null,
    };
  });
}

/** Dokument über CELLAR holen (XHTML in der gewünschten Sprache). */
async function dokument(abruf: Abrufer, celex: string, sprache: EuSprache, ttl: number): Promise<{ wert: string; abgerufen_am: string; aus_cache: boolean }> {
  return gecacht(`eu:doc:${celex}:${sprache}`, ttl, async () => {
    const res = await abruf(CELLAR_CELEX + celex, { headers: { Accept: "application/xhtml+xml, text/html;q=0.9", "Accept-Language": SPRACHE[sprache] } });
    if (res.status === 404) throw new Error(`CELEX ${celex} hat in CELLAR keine Fassung in «${sprache}».`);
    if (res.status !== 200) throw new QuellenFehler(`CELLAR antwortet mit HTTP ${res.status}.`);
    return res.text;
  });
}

const ARTIKELWORT: Record<EuSprache, string> = { de: "Artikel", fr: "Article", it: "Articolo", en: "Article" };

/**
 * Älteres Format konsolidierter Fassungen (z. B. Rom I, Brüssel Ia): flache Abfolge
 * <p class="title-article-norm">Artikel 3</p>, Titel als erster <p class="norm">, dann Absätze.
 */
function euArtikelFlach(html: string, artikel: string, sprache: EuSprache) {
  const nr = artikel.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const kopf = new RegExp(`<p class="title-article-norm"[^>]*>\\s*${ARTIKELWORT[sprache]}(?:\\s|&nbsp;|\\u00a0)+${nr}\\s*</p>`, "i").exec(html);
  if (!kopf) return null;
  const rest = html.slice(kopf.index + kopf[0].length);
  const ende = rest.search(/class="title-article-norm"|class="title-division-\d"|class="title-annex/);
  const block = (ende < 0 ? rest : rest.slice(0, ende)).replace(/<[^>]*$/, "");
  const zeilen = zuText(block.replace(/<\/(p|div)>/g, "\n")).replace(/[►▼◄][A-Z]?\d*/g, "").split("\n").map((z) => z.trim()).filter(Boolean);
  // Titel nur, wenn die erste Zeile kurz ist, keine Nummer trägt und nicht wie ein Satz endet (Rom I: «Freie Rechtswahl»)
  let marginalie: string | null = null;
  if (zeilen.length && !/^(\(\d|\d+\.|[a-z]\))/.test(zeilen[0]) && zeilen[0].length <= 120 && !/[.;:]$/.test(zeilen[0])) marginalie = zeilen.shift()!;
  const absaetze: { nr: string; text: string }[] = [];
  for (const z of zeilen) {
    const m = /^\((\d+[a-z]?)\)\s*([\s\S]*)$/.exec(z) ?? /^(\d+[a-z]?)\.$/.exec(z)?.concat("") as RegExpExecArray | null;
    if (m) absaetze.push({ nr: m[1], text: m[2] ?? "" });
    else if (absaetze.length) absaetze[absaetze.length - 1].text = (absaetze[absaetze.length - 1].text + "\n" + z).trim();
    else absaetze.push({ nr: "", text: z });
  }
  return { nummer: `${ARTIKELWORT[sprache]} ${artikel.trim()}`, marginalie, absaetze };
}

export function euArtikelHerausschneiden(html: string, artikel: string, sprache: EuSprache = "de") {
  const id = `art_${artikel.trim().toLowerCase()}`;
  const start = html.indexOf(`id="${id}"`);
  if (start < 0) return euArtikelFlach(html, artikel, sprache);
  // Ende: nächster Artikel, Anhang, oder Schlussteil des Amtsblatts (Unterschriften, Fussnoten).
  // Sonst hängen beim letzten Artikel einer Verordnung die Fussnoten als «Absätze» an (Art. 90 AMLR).
  const naechster = html.slice(start + id.length + 4).search(/class="eli-subdivision" id="art_|id="anx_|class="eli-container"|class="oj-final"|class="final"|class="oj-signatory"|class="signatory"|class="oj-note"|class="note"|id="ntr\d/);
  // Schnitt fällt in das Anfangs-Tag des nächsten Elements («<div class=…»): angeschnittenes Tag entfernen
  const block = html.slice(start, naechster < 0 ? undefined : start + id.length + 4 + naechster).replace(/<[^>]*$/, "");
  const titel = /class="(?:oj-sti-art|stitle-article-norm)"[^>]*>([\s\S]*?)<\/p>/.exec(block)?.[1];
  const ohneTitel = block.replace(/<p[^>]*class="(?:oj-ti-art|title-article-norm)"[\s\S]*?<\/p>/, "").replace(/<div class="eli-title"[\s\S]*?<\/div>/, "");
  const text = zuText(ohneTitel.replace(/^[^>]*>/, "").replace(/<\/(p|div)>/g, "\n"))
    .replace(/[►▼◄][A-Z]?\d*/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
  // Absätze: «(1) …» (de) oder eine Zeile nur mit «1.» bzw. «(1)» (fr, it, konsolidiert)
  const absaetze: { nr: string; text: string }[] = [];
  for (const zeile of text.split("\n").map((z) => z.trim()).filter(Boolean)) {
    const m = /^\((\d+[a-z]?)\)\s*(.*)$/.exec(zeile) ?? /^(\d+[a-z]?)\.$/.exec(zeile)?.concat("") as RegExpExecArray | null;
    if (m) absaetze.push({ nr: m[1], text: m[2] });
    else if (absaetze.length) absaetze[absaetze.length - 1].text = (absaetze[absaetze.length - 1].text + "\n" + zeile).trim();
    else absaetze.push({ nr: "", text: zeile });
  }
  return { nummer: `${ARTIKELWORT[sprache]} ${artikel}`, marginalie: titel ? zuText(titel) : null, absaetze };
}

export async function euArtikelHolen(abruf: Abrufer, akt: string, artikel: string, sprache: EuSprache, stichtag: string, absatz?: string) {
  const basis = celexAus(akt);
  const meta = await euRechtsakt(abruf, basis.replace(/-\d{8}$/, ""), stichtag);
  // Reihenfolge: ausdrücklich verlangte Fassung, sonst neueste konsolidierte, ältere, zuletzt Amtsblatt.
  // Genommen wird die neueste Fassung, die Text hat UND den Artikel enthält (bei aufgehobenen Rechtsakten
  // enthält die letzte konsolidierte Fassung oft keinen Volltext mehr, z. B. Richtlinie 95/46/EG).
  const kandidaten = /-\d{8}$/.test(basis) ? [basis] : [...meta.wert.fassungen.slice(0, 4), meta.wert.celex];
  type Dok = { wert: string; abgerufen_am: string; aus_cache: boolean };
  let doc = null as Dok | null;
  let art = null as ReturnType<typeof euArtikelHerausschneiden>;
  let celex = kandidaten[0];
  const ohneText: string[] = [];
  const ohneArtikel: string[] = [];
  for (const k of kandidaten) {
    let d: Dok;
    try { d = await dokument(abruf, k, sprache, TTL_GESETZ); }
    catch (e) { if (e instanceof QuellenFehler) throw e; ohneText.push(k); continue; }
    const a = euArtikelHerausschneiden(d.wert, artikel, sprache);
    if (a) { doc = d; art = a; celex = k; break; }
    ohneArtikel.push(k);
  }
  if (!doc || !art) {
    if (ohneArtikel.length === 0) throw new Error(`Zu ${meta.wert.celex} gibt es in CELLAR keinen Text in «${sprache}» (geprüft: ${ohneText.join(", ")}).`);
    throw new Error(`Artikel ${artikel} existiert in CELEX ${ohneArtikel.join(", ")} nicht.`);
  }
  if (absatz) {
    const a = art.absaetze.filter((x) => x.nr === absatz);
    if (!a.length) throw new Error(`Artikel ${artikel} (CELEX ${celex}) hat keinen Absatz ${absatz}.`);
    art.absaetze = a;
  }
  return {
    abgerufen_am: doc.abgerufen_am, aus_cache: doc.aus_cache,
    wert: {
      celex, basis_celex: meta.wert.celex, in_kraft: meta.wert.in_kraft,
      fassung: celex === meta.wert.celex
        ? (meta.wert.konsolidiert ? `Amtsblatt; konsolidierte Fassung ${meta.wert.konsolidiert} ohne Text in CELLAR` : "Amtsblatt (keine konsolidierte Fassung bis Stichtag)")
        : `konsolidiert, Stand ${celex.slice(-8, -4)}-${celex.slice(-4, -2)}-${celex.slice(-2)}${ohneText.length || ohneArtikel.length ? ` (neuere Fassungen ohne Text oder ohne diesen Artikel: ${[...ohneText, ...ohneArtikel].join(", ")})` : ""}`,
      artikel: art,
      // Link zum Lesen im Browser (EUR-Lex); der Abruf selbst lief über CELLAR
      link: `https://eur-lex.europa.eu/legal-content/${sprache.toUpperCase()}/TXT/?uri=CELEX:${celex}`,
      datei: CELLAR_CELEX + celex,
    },
  };
}

/** EuGH-Urteile, die einen Rechtsakt auslegen (laut CELLAR-Metadaten). */
export async function euRechtsprechungZu(abruf: Abrufer, akt: string) {
  const celex = celexAus(akt).replace(/-\d{8}$/, "");
  return gecacht(`eu:auslegung:${celex}`, TTL_URTEIL, async () => {
    const z = await sparql(abruf, `SELECT DISTINCT ?celex ?ecli ?datum WHERE {
  ?w cdm:resource_legal_id_celex "${celex}"^^xsd:string .
  ?c cdm:case-law_interpretes_resource_legal ?w ; cdm:resource_legal_id_celex ?celex .
  OPTIONAL { ?c cdm:case-law_ecli ?ecli } OPTIONAL { ?c cdm:work_date_document ?datum }
} ORDER BY DESC(?datum) LIMIT 20`);
    return z.map((r) => ({
      celex: r.celex.value, ecli: r.ecli?.value ?? null, datum: r.datum?.value ?? null,
      rechtssache: rechtssacheAus(r.celex.value),
      link: `https://eur-lex.europa.eu/legal-content/DE/TXT/?uri=CELEX:${r.celex.value}`,
    }));
  });
}

/** 62019CJ0287 → C-287/19 (Gerichtshof), 62019TJ0012 → T-12/19 (Gericht) */
export function rechtssacheAus(celex: string): string | null {
  const m = /^6(\d{4})(CJ|TJ|CC|CO|TO)(\d{4})$/.exec(celex);
  if (!m) return null;
  return `${m[2].startsWith("T") ? "T" : "C"}-${parseInt(m[3], 10)}/${m[1].slice(2)}`;
}

/** «C-287/19» oder «ECLI:EU:C:2020:897» oder CELEX → CELEX des Urteils */
export function urteilCelex(eingabe: string): string {
  const e = eingabe.trim();
  if (/^6\d{4}[A-Z]{2}\d{4}$/.test(e)) return e;
  const m = /^([CT])\s*-\s*(\d{1,4})\/(\d{2})$/i.exec(e);
  if (m) {
    const jahr = (parseInt(m[3], 10) > 50 ? "19" : "20") + m[3];
    return `6${jahr}${m[1].toUpperCase()}J${m[2].padStart(4, "0")}`;
  }
  throw new Error(`«${eingabe}» ist keine Rechtssache wie «C-287/19» und keine CELEX wie «62019CJ0287». ECLI bitte über eu_rechtsprechung suchen.`);
}

export async function euUrteilHolen(abruf: Abrufer, eingabe: string, sprache: EuSprache, ab = 0, max = 20000) {
  const celex = urteilCelex(eingabe);
  let doc: { wert: string; abgerufen_am: string; aus_cache: boolean };
  try { doc = await dokument(abruf, celex, sprache, TTL_URTEIL); }
  catch (e) {
    if (e instanceof QuellenFehler) throw e;
    throw new Error(`Rechtssache ${rechtssacheAus(celex) ?? eingabe} (CELEX ${celex}) ist in CELLAR nicht als Urteil in «${sprache}» vorhanden. Möglich: Es gibt sie nicht, sie endete ohne Urteil (z. B. Beschluss), oder sie liegt nur in anderen Sprachen vor.`);
  }
  const text = zuText(doc.wert.replace(/<(script|style|head)\b[\s\S]*?<\/\1>/gi, "").replace(/<\/(p|div|tr|li|h\d)>/gi, "\n")).replace(/\n\s*\n+/g, "\n");
  const tenor = text.search(/(für Recht erkannt|déclare et arrête|dichiara e statuisce|hereby rules)/i);
  // Welche Rechtsakte legt das Urteil aus, und gelten sie noch? (z. B. C-337/20 zur aufgehobenen PSD1)
  const ausgelegt = await gecacht(`eu:legtaus:${celex}`, TTL_URTEIL, async () => {
    const z = await sparql(abruf, `SELECT DISTINCT ?akt ?inkraft WHERE {
  ?c cdm:resource_legal_id_celex "${celex}"^^xsd:string ; cdm:case-law_interpretes_resource_legal ?w .
  ?w cdm:resource_legal_id_celex ?akt . FILTER(REGEX(STR(?akt), "^3[0-9]{4}[RLD][0-9]{4}$"))
  OPTIONAL { ?w cdm:resource_legal_in-force ?inkraft }
} LIMIT 20`);
    return z.map((r) => ({ celex: r.akt.value, in_kraft: r.inkraft ? r.inkraft.value === "1" || r.inkraft.value === "true" : null }));
  }).catch(() => null);
  const aufgehoben = ausgelegt?.wert.filter((x) => x.in_kraft === false) ?? [];
  return {
    abgerufen_am: doc.abgerufen_am, aus_cache: doc.aus_cache,
    wert: {
      celex, rechtssache: rechtssacheAus(celex),
      kopf: text.slice(0, 1500),
      tenor: tenor >= 0 ? text.slice(tenor, tenor + 3000) : null,
      volltext: text.slice(ab, ab + max), volltext_laenge: text.length, weiter_ab: ab + max < text.length ? ab + max : null,
      link: `https://eur-lex.europa.eu/legal-content/${sprache.toUpperCase()}/TXT/?uri=CELEX:${celex}`,
      ausgelegte_rechtsakte: ausgelegt?.wert ?? null,
      ...(aufgehoben.length && { hinweis_fassung: `Das Urteil legt nicht mehr geltendes Recht aus (${aufgehoben.map((x) => x.celex).join(", ")}). Als Beleg für die Nachfolgeregelung nur verwenden, wenn der Wortlaut übereinstimmt, und so kennzeichnen («ergangen zu …»).` }),
      quellenangabe: "Quelle: Amt für Veröffentlichungen der EU (CELLAR). Massgeblich ist die in der Sammlung der Rechtsprechung veröffentlichte Fassung.",
    },
  };
}

/** Titelsuche nach geltenden EU-Verordnungen und -Richtlinien (deutscher Titel, Volltextindex von CELLAR). */
export async function euSuchen(abruf: Abrufer, begriff: string) {
  const woerter = begriff.trim().split(/\s+/).filter(Boolean);
  if (!woerter.length || woerter.length > 6 || !woerter.every((w) => /^[\p{L}\p{N}-]{2,40}$/u.test(w))) {
    throw new Error("Suchbegriff: ein bis sechs Wörter aus Buchstaben, Ziffern oder Bindestrich.");
  }
  const ausdruck = woerter.map((w) => `\\"${w}\\"`).join(" AND ");
  return gecacht(`eu:suche:${woerter.join(" ").toLowerCase()}`, TTL_GESETZ, async () => {
    const z = await sparql(abruf, `SELECT DISTINCT ?celex ?titel WHERE {
  ?w cdm:resource_legal_id_celex ?celex ; cdm:resource_legal_in-force "true"^^xsd:boolean .
  ?e cdm:expression_belongs_to_work ?w ; cdm:expression_title ?titel ; cdm:expression_uses_language <http://publications.europa.eu/resource/authority/language/DEU> .
  ?titel bif:contains "${ausdruck}" .
  FILTER(REGEX(STR(?celex), "^3[0-9]{4}[RL][0-9]{4}$"))
} LIMIT 20`);
    return z.map((r) => ({ celex: r.celex.value, titel: r.titel.value.replace(/\s+/g, " ").slice(0, 300) }));
  });
}
