// Bundesrecht aus Fedlex: Erlass auflösen (SR-Nummer, Abkürzung, Stichwort),
// geltende konsolidierte Fassung finden, Artikel im Wortlaut holen.

import { artikelHerausschneiden, artikelEid, type Artikel } from "./akn.ts";
import { gecacht, TTL_GESETZ } from "./cache.ts";
import { QuellenFehler, type Abrufer } from "./http.ts";

export const SPARQL = "https://fedlex.data.admin.ch/sparqlendpoint";
const SPRACHEN = { de: "DEU", fr: "FRA", it: "ITA" } as const;
export type Sprache = keyof typeof SPRACHEN;

export interface Erlass {
  sr: string;
  abkuerzung: string | null;
  titel: string;
  eli: string;
  link: string;
}

export interface Fassung {
  fassung: string;
  stand: string;
  xml: string;
}

const PRAEFIX = `PREFIX jolux: <http://data.legilux.public.lu/resource/ontology/jolux#>
PREFIX skos: <http://www.w3.org/2004/02/skos/core#>
PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>
`;

type Zeile = Record<string, { value: string }>;

async function sparql(abruf: Abrufer, abfrage: string): Promise<Zeile[]> {
  const res = await abruf(SPARQL, {
    method: "POST",
    headers: { Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" },
    body: "query=" + encodeURIComponent(PRAEFIX + abfrage),
  });
  if (res.status !== 200) throw new QuellenFehler(`Fedlex-SPARQL antwortet mit HTTP ${res.status}.`);
  try {
    return (JSON.parse(res.text) as { results: { bindings: Zeile[] } }).results.bindings;
  } catch {
    throw new QuellenFehler("Fedlex-SPARQL lieferte keine lesbare Antwort.");
  }
}

/** Nur harmlose Zeichen dürfen in eine SPARQL-Abfrage. */
function literal(s: string): string {
  if (!/^[\p{L}\p{N} .,'’()\-\/]{1,80}$/u.test(s)) throw new Error(`Eingabe «${s}» enthält unzulässige Zeichen oder ist zu lang.`);
  return `"${s.replace(/'/g, "’")}"`;
}

const SR_MUSTER = /^(?:SR\s*)?(\d+(?:\.\d+)*)$/i;

function erlassMuster(sprache: Sprache, filter: string): string {
  return `SELECT DISTINCT ?act (STR(?sr) AS ?srn) ?abk ?titel WHERE {
  ?act jolux:inForceStatus <https://fedlex.data.admin.ch/vocabulary/enforcement-status/0> ;
       jolux:classifiedByTaxonomyEntry ?t ; jolux:isRealizedBy ?e .
  ?t skos:notation ?sr .
  ?e jolux:language <http://publications.europa.eu/resource/authority/language/${SPRACHEN[sprache]}> ; jolux:title ?titel .
  OPTIONAL { ?e jolux:titleShort ?abk }
  FILTER(STRSTARTS(STR(?act), "https://fedlex.data.admin.ch/eli/cc/"))
  ${filter}
} LIMIT 20`;
}

function zuErlass(z: Zeile, sprache: Sprache): Erlass {
  const eli = z.act.value;
  return {
    sr: z.srn.value,
    abkuerzung: z.abk?.value ?? null,
    titel: z.titel.value,
    eli,
    link: eli.replace("https://fedlex.data.admin.ch/", "https://www.fedlex.admin.ch/") + "/" + sprache,
  };
}

/** Sucht geltende Erlasse nach SR-Nummer, Abkürzung (de/fr/it) oder Stichwort im Titel. */
export async function gesetzSuchen(abruf: Abrufer, eingabe: string, sprache: Sprache = "de") {
  const e = eingabe.trim();
  const sr = SR_MUSTER.exec(e);
  const lit = literal(sr ? sr[1] : e);
  return gecacht(`fedlex:suche:${sprache}:${e}`, TTL_GESETZ, async () => {
    const holen = async (filter: string) => (await sparql(abruf, erlassMuster(sprache, filter))).map((z) => zuErlass(z, sprache));
    if (sr) return holen(`FILTER(STR(?sr) = ${lit})`);
    if (/^[\p{L}\-]{1,12}$/u.test(e)) {
      // Abkürzung in irgendeiner Amtssprache, Titel in der gewünschten Sprache
      const treffer = await holen(`?act jolux:isRealizedBy ?e2 . ?e2 jolux:titleShort ?k . FILTER(STR(?k) = ${lit})`);
      if (treffer.length) return treffer;
    }
    return holen(`FILTER(CONTAINS(LCASE(STR(?titel)), LCASE(${lit})))`);
  });
}

/** Erlass eindeutig auflösen, sonst klarer Fehler. */
export async function erlassAufloesen(abruf: Abrufer, eingabe: string, sprache: Sprache): Promise<Erlass> {
  const { wert } = await gesetzSuchen(abruf, eingabe, sprache);
  if (wert.length === 0) throw new Error(`Kein geltender Bundeserlass «${eingabe}» gefunden.`);
  const genau = wert.filter((w) => w.abkuerzung === eingabe.trim() || w.sr === SR_MUSTER.exec(eingabe.trim())?.[1]);
  const kandidaten = genau.length ? genau : wert;
  if (kandidaten.length > 1) {
    throw new Error(`«${eingabe}» ist mehrdeutig: ${kandidaten.map((k) => `SR ${k.sr} ${k.abkuerzung ?? k.titel}`).join("; ")}. Bitte SR-Nummer angeben.`);
  }
  return kandidaten[0];
}

/** Am Stichtag geltende konsolidierte Fassung mit XML-Datei. */
export async function geltendeFassung(abruf: Abrufer, eli: string, sprache: Sprache, stichtag: string): Promise<Fassung> {
  const q = `SELECT ?cons ?datum ?datei WHERE {
  ?cons jolux:isMemberOf <${eli}> ; jolux:dateApplicability ?datum ; jolux:isRealizedBy ?ce .
  OPTIONAL { ?cons jolux:dateEndApplicability ?ende }
  FILTER(?datum <= "${stichtag}"^^xsd:date && (!BOUND(?ende) || ?ende >= "${stichtag}"^^xsd:date))
  FILTER(STRENDS(STR(?ce), "/${sprache}"))
  ?ce jolux:isEmbodiedBy ?m . ?m jolux:isExemplifiedBy ?datei .
  FILTER(CONTAINS(STR(?datei), "/xml/"))
} ORDER BY DESC(?datum) LIMIT 1`;
  const z = (await sparql(abruf, q))[0];
  if (!z) throw new QuellenFehler(`Zu ${eli} gibt es per ${stichtag} keine konsolidierte XML-Fassung in «${sprache}».`);
  return { fassung: z.cons.value, stand: z.datum.value, xml: z.datei.value };
}

/** Datum der nächsten, schon publizierten Fassung nach dem Stichtag (z. B. beschlossene Änderung), sonst null. */
export async function naechsteFassung(abruf: Abrufer, eli: string, stichtag: string): Promise<string | null> {
  const r = await gecacht(`fedlex:naechste:${eli}:${stichtag}`, TTL_GESETZ, async () => {
    const z = await sparql(abruf, `SELECT (MIN(?datum) AS ?d) WHERE {
  ?cons jolux:isMemberOf <${eli}> ; jolux:dateApplicability ?datum .
  FILTER(?datum > "${stichtag}"^^xsd:date)
}`);
    return z[0]?.d?.value ?? null;
  });
  return r.wert;
}

export interface ArtikelErgebnis {
  erlass: Erlass;
  stand: string;
  naechste_fassung?: string | null;
  artikel: Artikel;
  link: string;
  datei: string;
}

/** «100», «100 Abs. 1», «8a», «40a Abs. 1 lit. b» zerlegen. */
export function artikelAngabe(s: string): { artikel: string; absatz?: string } {
  const m = /^(?:Art\.?\s*)?(\d+\s*[a-z]*)(?:\s*(?:Abs\.|al\.|cpv\.)\s*(\d+\s*[a-z]*))?(?:\s*(?:lit\.|Bst\.|let\.)\s*[a-z])?(?:\s*Ziff\.\s*\d+)?$/i.exec(s.trim());
  if (!m) throw new Error(`Artikelangabe «${s}» nicht lesbar. Beispiele: «100», «100 Abs. 1», «8a».`);
  return { artikel: m[1].replace(/\s+/g, ""), absatz: m[2]?.replace(/\s+/g, "") };
}

export async function artikelHolen(abruf: Abrufer, gesetz: string, artikelText: string, sprache: Sprache, stichtag: string) {
  const { artikel, absatz } = artikelAngabe(artikelText);
  artikelEid(artikel); // Formatprüfung vor jedem Netzaufruf
  const erlass = await erlassAufloesen(abruf, gesetz, sprache);
  const fassung = await geltendeFassung(abruf, erlass.eli, sprache, stichtag);
  const datei = await gecacht(`fedlex:datei:${fassung.xml}`, TTL_GESETZ, async () => {
    const res = await abruf(fassung.xml);
    if (res.status !== 200) throw new QuellenFehler(`Fedlex-Datei antwortet mit HTTP ${res.status}.`);
    return res.text;
  });
  const art = artikelHerausschneiden(datei.wert, artikel);
  if (!art) throw new Error(`Art. ${artikel} ${erlass.abkuerzung ?? "SR " + erlass.sr} existiert in der Fassung vom ${fassung.stand} nicht.`);
  if (absatz) {
    const abs = art.absaetze.filter((a) => a.nr === absatz);
    if (abs.length === 0) throw new Error(`Art. ${artikel} ${erlass.abkuerzung ?? "SR " + erlass.sr} hat keinen Absatz ${absatz}.`);
    art.absaetze = abs;
  }
  return {
    ergebnis: {
      erlass, stand: fassung.stand, artikel: art, link: `${erlass.link}#${artikelEid(artikel)}`, datei: fassung.xml,
      naechste_fassung: await naechsteFassung(abruf, erlass.eli, stichtag).catch(() => null),
    } satisfies ArtikelErgebnis,
    abgerufen_am: datei.abgerufen_am,
    aus_cache: datei.aus_cache,
  };
}
