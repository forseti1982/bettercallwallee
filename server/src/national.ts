// Nationales Recht ausserhalb der Schweiz, je aus der amtlichen Quelle.
// DE: gesetze-im-internet.de (Bundesministerium der Justiz), XML je Gesetz.
// AT: Rechtsinformationssystem des Bundes (RIS), offene Schnittstelle v2.6 (data.bka.gv.at).

import { zuText } from "./akn.ts";
import { gecacht, TTL_GESETZ } from "./cache.ts";
import { QuellenFehler, type Abrufer } from "./http.ts";
import { zipErsteXml } from "./zip.ts";

export const AT_API = "https://data.bka.gv.at/ris/api/v2.6/Bundesrecht";

export interface NationalerArtikel {
  rechtsordnung: "DE" | "AT" | "LU";
  erlass: string;
  abkuerzung: string;
  stand: string | null;
  artikel: { nummer: string; marginalie: string | null; absaetze: { nr: string; text: string }[] };
  link: string;
  datei: string;
}

async function json<T>(abruf: Abrufer, url: string, wer: string): Promise<T> {
  const res = await abruf(url, { headers: { Accept: "application/json" } });
  if (res.status !== 200) throw new QuellenFehler(`${wer} antwortet mit HTTP ${res.status}.`);
  try { return JSON.parse(res.text) as T; } catch { throw new QuellenFehler(`${wer} lieferte keine lesbare Antwort.`); }
}

function nurStichwort(s: string): string {
  if (!/^[\p{L}\p{N} ._\-]{1,40}$/u.test(s)) throw new Error(`«${s}» enthält unzulässige Zeichen.`);
  return s.trim();
}

/** «675u», «10», «1319a» */
function paragraphNr(s: string): string {
  const m = /^(?:§\s*|Art\.?\s*)?(\d+\s*[a-z]*)$/i.exec(s.trim());
  if (!m) throw new Error(`Paragrafenangabe «${s}» nicht lesbar. Beispiel: «280», «675u».`);
  return m[1].replace(/\s+/g, "").toLowerCase();
}

function absaetzeAus(teile: string[]): { nr: string; text: string }[] {
  const out: { nr: string; text: string }[] = [];
  for (const t of teile.map((x) => x.trim()).filter(Boolean)) {
    const m = /^\((\d+(?:[a-z]|bis|ter|quater|quinquies|sexies)?)\)\s*([\s\S]*)$/.exec(t);
    if (m) out.push({ nr: m[1], text: m[2].trim() });
    else if (out.length) out[out.length - 1].text += "\n" + t;
    else out.push({ nr: "", text: t });
  }
  return out;
}

// ---------- Deutschland ----------
// Quelle: gesetze-im-internet.de (Bundesministerium der Justiz), vollständige Sammlung als XML je Gesetz.
// Die neue Schnittstelle des Bundes (rechtsinformationen.bund.de) enthielt am 02.12.2026 erst 21 Gesetze.

export const DE_GII = "https://www.gesetze-im-internet.de";


async function deVerzeichnis(abruf: Abrufer): Promise<string[]> {
  const r = await gecacht("de:toc", TTL_GESETZ, async () => {
    const res = await abruf(`${DE_GII}/gii-toc.xml`);
    if (res.status !== 200) throw new QuellenFehler(`gesetze-im-internet.de antwortet mit HTTP ${res.status}.`);
    return [...res.text.matchAll(/<title>([^<]*)<\/title>\s*<link>[^<]*gesetze-im-internet\.de\/([^/<]+)\/xml\.zip/g)].map((m) => [m[2], zuText(m[1])] as [string, string]);
  });
  return r.wert.map(([p]) => p);
}

/** Titelsuche im amtlichen Gesamtverzeichnis; liefert Pfad und Titel. Der Pfad ist in artikel_holen verwendbar. */
export async function deSuchen(abruf: Abrufer, begriff: string) {
  const woerter = begriff.toLowerCase().split(/\s+/).filter(Boolean);
  if (!woerter.length || !woerter.every((w) => /^[\p{L}\p{N}-]{2,40}$/u.test(w))) throw new Error("Suchbegriff: Wörter aus Buchstaben, Ziffern oder Bindestrich.");
  await deVerzeichnis(abruf);
  const r = await gecacht("de:toc", TTL_GESETZ, async () => [] as [string, string][]);
  return { ...r, wert: r.wert.filter(([, t]) => woerter.every((w) => t.toLowerCase().includes(w))).slice(0, 20).map(([pfad, titel]) => ({ pfad, titel })) };
}

/** Pfade, deren amtliche Abkürzung in der Teilliste genau «abk» lautet. */
async function deTeilliste(abruf: Abrufer, abk: string): Promise<string[]> {
  const buchstabe = abk.trim()[0].toUpperCase().replace(/[ÄÖÜ]/, (c) => ({ Ä: "A", Ö: "O", Ü: "U" })[c as "Ä"]);
  if (!/^[A-Z]$/.test(buchstabe)) return [];
  const r = await gecacht(`de:teilliste:${buchstabe}`, TTL_GESETZ, async () => {
    const res = await abruf(`${DE_GII}/Teilliste_${buchstabe}.html`, { binaer: true });
    if (res.status !== 200) return [] as [string, string][];
    const html = Buffer.from(res.text, "latin1").toString("latin1"); // Seite ist ISO-8859-1
    return [...html.matchAll(/<a href="\.\/([^/"]+)\/index\.html"><abbr[^>]*>\s*([^<]+?)\s*<\/abbr>/g)].map((m) => [m[1], m[2]] as [string, string]);
  });
  return r.wert.filter(([, a]) => a.toLowerCase() === abk.trim().toLowerCase()).map(([p]) => p);
}

export async function deArtikelHolen(abruf: Abrufer, gesetz: string, paragraph: string) {
  const abk = nurStichwort(gesetz);
  const nr = paragraphNr(paragraph);
  const k = abk.toLowerCase().replace(/[\s-]+/g, "_");
  // Zuordnung Abkürzung → Pfad aus der amtlichen Teilliste (z. B. Teilliste_K.html: kredwg → «KWG»),
  // sonst Pfad = Abkürzung. Jeder Kandidat zählt erst, wenn <jurabk>/<amtabk> im XML genau passt.
  const ausListe = await deTeilliste(abruf, abk);
  const verzeichnis = await deVerzeichnis(abruf);
  const kandidaten = [...new Set([
    ...ausListe,
    ...verzeichnis.filter((s) => s === k || s.startsWith(k + "_")).slice(0, 3),
  ])].slice(0, 4);
  let gesetzXml: { wert: string; abgerufen_am: string; aus_cache: boolean } | null = null;
  let slug = "";
  for (const s of kandidaten) {
    const x = await gecacht(`de:gii:${s}`, TTL_GESETZ, async () => {
      const res = await abrufBinär(abruf, `${DE_GII}/${s}/xml.zip`);
      return zipErsteXml(res, "gesetze-im-internet.de");
    });
    const jurabk = zuText(/<jurabk>([\s\S]*?)<\/jurabk>/.exec(x.wert)?.[1] ?? "");
    const amtabk = zuText(/<amtabk>([\s\S]*?)<\/amtabk>/.exec(x.wert)?.[1] ?? "");
    // Treffer, wenn die Abkürzung passt oder ausdrücklich der Pfad angegeben wurde (z. B. «kredwg» aus gesetz_suchen)
    if ([jurabk, amtabk].some((a) => a.toLowerCase() === abk.toLowerCase()) || s === abk.toLowerCase()) { gesetzXml = x; slug = s; break; }
  }
  if (!gesetzXml) throw new Error(`Kein deutsches Bundesgesetz mit der Abkürzung «${abk}» gefunden.`);
  const titel = zuText(/<langue>([\s\S]*?)<\/langue>/.exec(gesetzXml.wert)?.[1] ?? abk);
  const stand = /builddate="(\d{4})(\d{2})(\d{2})/.exec(gesetzXml.wert);
  let norm: string | null = null;
  for (const m of gesetzXml.wert.matchAll(/<norm\b[\s\S]*?<\/norm>/g)) {
    const enbez = zuText(/<enbez>([\s\S]*?)<\/enbez>/.exec(m[0])?.[1] ?? "").replace(/\s+/g, "").toLowerCase();
    if (enbez === `§${nr}` || enbez === `art${nr}` || enbez === `artikel${nr}`) { norm = m[0]; break; }
  }
  if (!norm) throw new Error(`§ ${nr} ${abk} existiert in der geltenden Fassung nicht.`);
  const nummer = zuText(/<enbez>([\s\S]*?)<\/enbez>/.exec(norm)?.[1] ?? "");
  const ueberschrift = /<titel[^>]*>([\s\S]*?)<\/titel>/.exec(norm)?.[1];
  const inhalt = /<Content>([\s\S]*?)<\/Content>/.exec(norm)?.[1] ?? "";
  const teile = [...inhalt.matchAll(/<P>([\s\S]*?)<\/P>/g)].map((p) => zuText(p[1].replace(/<DD\b/g, "\n<DD").replace(/<\/DT>/g, " </DT>")));
  const linkNr = nummer.startsWith("§") ? `__${nr}` : `art_${nr}`;
  return {
    abgerufen_am: gesetzXml.abgerufen_am, aus_cache: gesetzXml.aus_cache,
    wert: {
      rechtsordnung: "DE", erlass: titel, abkuerzung: abk, stand: stand ? `${stand[1]}-${stand[2]}-${stand[3]}` : null,
      artikel: { nummer, marginalie: ueberschrift ? zuText(ueberschrift) : null, absaetze: absaetzeAus(teile.length ? teile : [zuText(inhalt)]) },
      link: `${DE_GII}/${slug}/${linkNr}.html`,
      datei: `${DE_GII}/${slug}/xml.zip`,
    } satisfies NationalerArtikel,
  };
}

/** Binärabruf (ZIP). Der Abrufer liefert Text; für ZIP wird latin1 verlustfrei zurückgewandelt. */
async function abrufBinär(abruf: Abrufer, url: string): Promise<Buffer> {
  const res = await abruf(url, { headers: { Accept: "application/zip" }, binaer: true });
  if (res.status !== 200) throw new QuellenFehler(`gesetze-im-internet.de antwortet mit HTTP ${res.status}.`);
  return Buffer.from(res.text, "latin1");
}

// ---------- Österreich ----------

interface RisDoc { Data: { Metadaten: { Allgemein: { DokumentUrl: string }; Bundesrecht: { Kurztitel: string; Eli?: string; BrKons: { Abkuerzung?: string; ArtikelParagraphAnlage?: string; Inkrafttretensdatum?: string; Ausserkrafttretensdatum?: string } } }; Dokumentliste: { ContentReference: { Urls: { ContentUrl: { DataType: string; Url: string }[] } } | { Urls: { ContentUrl: { DataType: string; Url: string }[] } }[] } } }

export async function atArtikelHolen(abruf: Abrufer, gesetz: string, paragraph: string, stichtag: string) {
  const abk = nurStichwort(gesetz);
  const nr = paragraphNr(paragraph);
  const zahl = parseInt(nr, 10);
  const url = `${AT_API}?Applikation=BrKons&Titel=${encodeURIComponent(abk)}&Abschnitt.Von=${zahl}&Abschnitt.Bis=${zahl}&Abschnitt.Typ=Paragraph&Fassung.FassungVom=${stichtag}`;
  const such = await gecacht(`at:suche:${url}`, TTL_GESETZ, async () => {
    const d = await json<{ OgdSearchResult: { OgdDocumentResults?: { OgdDocumentReference?: RisDoc | RisDoc[] } } }>(abruf, url, "RIS");
    const r = d.OgdSearchResult.OgdDocumentResults?.OgdDocumentReference;
    return r ? (Array.isArray(r) ? r : [r]) : [];
  });
  const norm = (s?: string) => (s ?? "").replace(/\s+/g, "").toLowerCase();
  // Genau diese Abkürzung oder dieser Kurztitel, höchstens mit Jahreszahl («ZaDiG» → «ZaDiG 2018»,
  // «E-Geldgesetz» → «E-Geldgesetz 2010»), nie ein anderes Gesetz mit gleichem Anfang («UGB» ≠ «UGB-SchweVO»).
  const passt = (name?: string) => {
    const n = norm(name);
    return !!n && (n === norm(abk) || new RegExp(`^${norm(abk).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\d{4}$`).test(n));
  };
  // Paragraf direkt («§ 4») oder innerhalb eines Artikels («Art. 2 § 4», österreichisches DSG)
  const desGesetzes = such.wert.filter((d) => passt(d.Data.Metadaten.Bundesrecht.BrKons.Abkuerzung) || passt(d.Data.Metadaten.Bundesrecht.Kurztitel));
  const p = (d: RisDoc) => norm(d.Data.Metadaten.Bundesrecht.BrKons.ArtikelParagraphAnlage);
  const direkt = desGesetzes.filter((d) => p(d) === `§${nr}`);
  const treffer = direkt.length ? direkt : desGesetzes.filter((d) => /^art\.\d+[a-z]*§/.test(p(d)) && p(d).endsWith(`§${nr}`));
  if (new Set(treffer.map((d) => d.Data.Metadaten.Bundesrecht.BrKons.ArtikelParagraphAnlage)).size > 1) {
    throw new Error(`§ ${nr} ${abk} ist mehrdeutig: ${treffer.map((d) => d.Data.Metadaten.Bundesrecht.BrKons.ArtikelParagraphAnlage).join("; ")}.`);
  }
  if (treffer.length === 0) throw new Error(`§ ${nr} ${abk} wurde im RIS per ${stichtag} nicht gefunden.`);
  const d = treffer[0];
  const b = d.Data.Metadaten.Bundesrecht;
  const cr = d.Data.Dokumentliste.ContentReference;
  const urls = (Array.isArray(cr) ? cr[0] : cr).Urls.ContentUrl;
  const xmlUrl = urls.find((u) => u.DataType === "Xml")?.Url;
  if (!xmlUrl) throw new QuellenFehler("RIS liefert für diesen Paragrafen kein XML.");
  const xml = await gecacht(`at:xml:${xmlUrl}`, TTL_GESETZ, async () => {
    const res = await abruf(xmlUrl);
    if (res.status !== 200) throw new QuellenFehler(`RIS (XML) antwortet mit HTTP ${res.status}.`);
    return res.text;
  });
  // Alle Textelemente in Reihenfolge: Überschriften, Absätze, Listenpunkte (Ziffern, lit.), Schlussteile.
  // Am 02.12.2026 fehlte sonst z. B. die ganze Aufzählung in § 50 Abs. 1 ZaDiG 2018.
  const elemente = [...xml.wert.matchAll(/<(ueberschrift|absatz|listelem|schlussteil|erlText)\b([^>]*\bct="text"[^>]*)>([\s\S]*?)<\/\1>/g)];
  const marginalie = elemente.filter((e) => e[1] === "ueberschrift").map((e) => zuText(e[3])).join(" › ") || null;
  const teile = elemente.filter((e) => e[1] !== "ueberschrift").map((e) => zuText(e[3].replace(/<gldsym>[\s\S]*?<\/gldsym>/, "").replace(/<\/symbol>/g, " </symbol>")));
  return {
    abgerufen_am: xml.abgerufen_am, aus_cache: xml.aus_cache,
    wert: {
      rechtsordnung: "AT", erlass: b.Kurztitel, abkuerzung: (b.BrKons.Abkuerzung ?? b.Kurztitel ?? abk).replace(/\s+/g, " ").trim(),
      stand: b.BrKons.Inkrafttretensdatum ?? null,
      artikel: { nummer: (b.BrKons.ArtikelParagraphAnlage ?? `§ ${nr}`).replace(/\s+/g, " "), marginalie, absaetze: absaetzeAus(teile) },
      link: b.Eli ?? d.Data.Metadaten.Allgemein.DokumentUrl,
      datei: xmlUrl,
    } satisfies NationalerArtikel,
  };
}

// ---------- Luxemburg ----------
// Quelle: Legilux (Service central de législation), SPARQL mit JOLux und konsolidierte Fassungen als Akoma Ntoso.
// Luxemburgische Gesetze haben kaum Abkürzungen: Auflösung über ELI-Pfad oder Stichworte im Titel.

export const LU_SPARQL = "https://data.legilux.public.lu/sparqlendpoint";

/** Gebräuchliche, nicht amtliche Kurzbezeichnungen luxemburgischer Gesetze (ELI am 02.12.2026 geprüft). */
export const LU_KURZ: Record<string, string> = {
  "LOI 2009": "loi/2009/11/10/n1", LSP: "loi/2009/11/10/n1", "LOI DU 10 NOVEMBRE 2009": "loi/2009/11/10/n1",
  "LOI DU 12 NOVEMBRE 2004": "loi/2004/11/12/n1", "LOI AML": "loi/2004/11/12/n1",
  "LOI DU 5 AVRIL 1993": "loi/1993/04/05/n1", LSF: "loi/1993/04/05/n1",
};
const LU_ELI = "http://data.legilux.public.lu/eli/etat/leg/";

async function luSparql(abruf: Abrufer, abfrage: string): Promise<Record<string, { value: string }>[]> {
  const res = await abruf(LU_SPARQL, {
    method: "POST",
    headers: { Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" },
    body: "query=" + encodeURIComponent(`PREFIX jolux: <http://data.legilux.public.lu/resource/ontology/jolux#>\n${abfrage}`),
  });
  if (res.status !== 200) throw new QuellenFehler(`Legilux-SPARQL antwortet mit HTTP ${res.status}.`);
  try { return (JSON.parse(res.text) as { results: { bindings: Record<string, { value: string }>[] } }).results.bindings; }
  catch { throw new QuellenFehler("Legilux-SPARQL lieferte keine lesbare Antwort."); }
}

export async function luArtikelHolen(abruf: Abrufer, gesetz: string, artikel: string, stichtag: string) {
  const g = gesetz.trim();
  let werk: string;
  let titel = "";
  const eli = /((?:loi|rgd|code|agd|rmin)\/\d{4}\/\d{2}\/\d{2}\/[a-z]\d+)/i.exec(LU_KURZ[g.toUpperCase().replace(/\s+/g, " ")] ?? g);
  if (eli) {
    werk = LU_ELI + eli[1].toLowerCase();
  } else {
    const wort = nurStichwort(g).toLowerCase().replace(/'/g, "’");
    const t = await gecacht(`lu:titel:${wort}`, TTL_GESETZ, () => luSparql(abruf, `SELECT DISTINCT ?werk ?titel WHERE {
  ?akt jolux:isMemberOf ?werk ; jolux:isRealizedBy ?e ; jolux:typeDocument <http://data.legilux.public.lu/resource/authority/resource-type/LOI> .
  ?e jolux:title ?titel . FILTER(STRSTARTS(STR(?akt), STR(?werk))) FILTER(CONTAINS(LCASE(STR(?titel)), "${wort}"))
  FILTER(STRSTARTS(LCASE(STR(?titel)), "loi du"))
  FILTER EXISTS { ?k jolux:isMemberOf ?werk ; a jolux:Consolidation }
} LIMIT 10`));
    if (t.wert.length === 0) throw new Error(`Kein luxemburgisches Gesetz mit konsolidierter Fassung zu «${g}» gefunden. Tipp: ELI-Pfad wie «loi/2009/11/10/n1» angeben.`);
    if (t.wert.length > 1) throw new Error(`«${g}» ist mehrdeutig: ${t.wert.map((r) => `${r.werk.value.replace(LU_ELI, "")} (${r.titel.value.slice(0, 80)})`).join("; ")}. Bitte ELI-Pfad angeben.`);
    werk = t.wert[0].werk.value;
    titel = t.wert[0].titel.value;
  }
  // Fassungen über die Adresse erkennen: nicht alle sind als jolux:Consolidation typisiert (z. B. loi/1993/04/05/n1)
  const k = await gecacht(`lu:kons:${werk}:${stichtag}`, TTL_GESETZ, () => luSparql(abruf, `SELECT ?k ?f WHERE {
  ?k jolux:isMemberOf <${werk}> . FILTER(CONTAINS(STR(?k), "/consolide/"))
  FILTER(STRAFTER(STR(?k), "/consolide/") <= "${stichtag.replace(/-/g, "")}")
  BIND(IRI(CONCAT(STR(?k), "/fr/xml")) AS ?man) ?man jolux:isExemplifiedBy ?f .
} ORDER BY DESC(?k) LIMIT 1`));
  if (k.wert.length === 0) {
    // Unterscheiden: gar keine Fassung oder Fassung ohne Textdatei (z. B. loi/1993/04/05/n1 am 02.12.2026)
    const ohneDatei = await luSparql(abruf, `SELECT (MAX(STRAFTER(STR(?k), "/consolide/")) AS ?d) WHERE {
  ?k jolux:isMemberOf <${werk}> . FILTER(CONTAINS(STR(?k), "/consolide/"))
  FILTER(STRAFTER(STR(?k), "/consolide/") <= "${stichtag.replace(/-/g, "")}") }`).catch(() => []);
    const d = ohneDatei[0]?.d?.value;
    throw new Error(d
      ? `Legilux verzeichnet für ${werk.replace(LU_ELI, "")} eine konsolidierte Fassung (${d}), stellt aber keine Textdatei bereit. Wortlaut nicht abrufbar; auf legilux.public.lu im Browser prüfen.`
      : `Zu ${werk.replace(LU_ELI, "")} gibt es per ${stichtag} keine konsolidierte Fassung.`);
  }
  const kuenftig = await gecacht(`lu:naechste:${werk}:${stichtag}`, TTL_GESETZ, () => luSparql(abruf, `SELECT (MIN(STRAFTER(STR(?k), "/consolide/")) AS ?d) WHERE {
  ?k jolux:isMemberOf <${werk}> . FILTER(CONTAINS(STR(?k), "/consolide/"))
  FILTER(STRAFTER(STR(?k), "/consolide/") > "${stichtag.replace(/-/g, "")}")
}`)).catch(() => null);
  const naechste = kuenftig?.wert[0]?.d?.value;
  const datei = k.wert[0].f.value.replace(/^http:/, "https:");
  const stand = /\/consolide\/(\d{4})(\d{2})(\d{2})/.exec(k.wert[0].k.value)!;
  const xml = await gecacht(`lu:xml:${datei}`, TTL_GESETZ, async () => {
    const res = await abruf(datei);
    if (res.status !== 200) throw new QuellenFehler(`Legilux-Datei antwortet mit HTTP ${res.status}.`);
    return res.text;
  });
  const nr = artikel.trim().replace(/^(?:Art(?:icle)?\.?\s*)/i, "").toLowerCase();
  // Beide Kennungsformen kommen vor: «article_2» (loi 2009) und «art_2» (loi 2004)
  const ids = (nr === "1" || nr === "1er" ? ["1er", "1"] : [nr]).flatMap((x) => [`article_${x}`, `art_${x}`]);
  let block: string | null = null;
  for (const id of ids) {
    const i = xml.wert.indexOf(`<article id="${id}"`);
    if (i >= 0) { block = xml.wert.slice(i, xml.wert.indexOf("</article>", i)); break; }
  }
  if (!block) throw new Error(`Article ${nr} existiert in der konsolidierten Fassung vom ${stand[1]}-${stand[2]}-${stand[3]} nicht.`);
  const sauber = block.replace(/<scl:JOLUXWork>[\s\S]*?<\/scl:JOLUXWork>/g, "");
  const nummer = zuText(/<num>([\s\S]*?)<\/num>/.exec(sauber)?.[1] ?? `Article ${nr}`).replace(/\.$/, "");
  const ueberschrift = /<heading\b[^>]*>([\s\S]*?)<\/heading>/.exec(sauber)?.[1];
  const teile = [...sauber.matchAll(/<paragraph\b[\s\S]*?<\/paragraph>/g)].map((p) => zuText(p[0].replace(/<\/(p|num)>/g, " </$1>\n")).replace(/\n\s*/g, "\n"));
  if (!titel) {
    const t = await gecacht(`lu:werktitel:${werk}`, TTL_GESETZ, () => luSparql(abruf, `SELECT ?titel WHERE { <${werk}/jo> jolux:isRealizedBy ?e . ?e jolux:title ?titel } LIMIT 1`));
    titel = t.wert[0]?.titel.value ?? werk.replace(LU_ELI, "");
  }
  return {
    abgerufen_am: xml.abgerufen_am, aus_cache: xml.aus_cache,
    wert: {
      rechtsordnung: "LU" as const, erlass: titel.replace(/\\n/g, " ").replace(/\s+/g, " ").trim(), abkuerzung: werk.replace(LU_ELI, ""), stand: `${stand[1]}-${stand[2]}-${stand[3]}`,
      artikel: { nummer, marginalie: ueberschrift ? zuText(ueberschrift).replace(/\.$/, "") : null, absaetze: absaetzeAus(teile.length ? teile : [zuText(sauber.replace(/<num>[\s\S]*?<\/num>/, ""))]) },
      link: `https://legilux.public.lu/eli/etat/leg/${werk.replace(LU_ELI, "")}/consolide/${stand[1]}${stand[2]}${stand[3]}/fr/html`,
      datei,
      naechste_fassung: naechste && /^\d{8}$/.test(naechste) ? `${naechste.slice(0, 4)}-${naechste.slice(4, 6)}-${naechste.slice(6)}` : null,
    },
  };
}

/** Titelsuche im RIS: je Gesetz ein Treffer (über § 1 bzw. Art. 1), mit Kurztitel und Abkürzung. */
export async function atSuchen(abruf: Abrufer, begriff: string, stichtag: string) {
  // RIS sucht wortgenau; mit Platzhalter findet «Zahlungsdienste» auch das «Zahlungsdienstegesetz 2018».
  const b = nurStichwort(begriff).split(/\s+/).map((w) => `${w}*`).join(" ");
  const url = `${AT_API}?Applikation=BrKons&Titel=${encodeURIComponent(b)}&Abschnitt.Von=1&Abschnitt.Bis=1&Abschnitt.Typ=Paragraph&Fassung.FassungVom=${stichtag}&DokumenteProSeite=OneHundred`;
  const r = await gecacht(`at:titelsuche:${b}:${stichtag}`, TTL_GESETZ, async () => {
    const d = await json<{ OgdSearchResult: { OgdDocumentResults?: { OgdDocumentReference?: RisDoc | RisDoc[] } } }>(abruf, url, "RIS");
    const x = d.OgdSearchResult.OgdDocumentResults?.OgdDocumentReference;
    const liste = x ? (Array.isArray(x) ? x : [x]) : [];
    const gesehen = new Map<string, { abkuerzung: string | null; titel: string; link: string }>();
    for (const doc of liste) {
      const bb = doc.Data.Metadaten.Bundesrecht;
      const titel = bb.Kurztitel;
      if (!gesehen.has(titel)) gesehen.set(titel, { abkuerzung: bb.BrKons.Abkuerzung?.replace(/\s+/g, " ").trim() ?? null, titel: titel.replace(/\s+/g, " "), link: bb.Eli ?? doc.Data.Metadaten.Allgemein.DokumentUrl });
    }
    // Gesetze mit Abkürzung zuerst; Bekanntmachungen und Ministerialerlasse ohne Abkürzung danach
    return [...gesehen.values()].sort((x, y) => Number(!x.abkuerzung) - Number(!y.abkuerzung)).slice(0, 20);
  });
  return r;
}
