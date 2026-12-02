// Rechtsprechung über die offene Schnittstelle von entscheidsuche.ch
// (Elasticsearch über https://entscheidsuche.ch/_search.php, Dokumente unter /docs/).

import { gecacht, STUNDE, TTL_URTEIL } from "./cache.ts";
import { zuText } from "./akn.ts";
import { QuellenFehler, type Abrufer } from "./http.ts";

export const SUCHE = "https://entscheidsuche.ch/_search.php";
const DOCS = "https://entscheidsuche.ch/docs/";
export const QUELLENANGABE = "Quelle: entscheidsuche.ch (https://entscheidsuche.ch), offene Schnittstelle. Massgeblich ist der amtlich publizierte Entscheid.";
export const MAX_TREFFER = 20;

export type Sammlung = "BGE" | "BGer" | "Bund" | "Kanton" | "alle";

interface Quelle {
  id: string;
  date?: string;
  reference?: string[];
  title?: Record<string, string>;
  abstract?: Record<string, string>;
  hierarchy?: string[];
  attachment?: { content_url?: string; content_type?: string };
}

async function suchen(abruf: Abrufer, body: object): Promise<{ total: number; quellen: Quelle[] }> {
  const res = await abruf(SUCHE, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (res.status !== 200) throw new QuellenFehler(`entscheidsuche.ch antwortet mit HTTP ${res.status}.`);
  try {
    const d = JSON.parse(res.text) as { hits: { total: { value: number }; hits: { _source: Quelle }[] } };
    return { total: d.hits.total.value, quellen: d.hits.hits.map((h) => h._source) };
  } catch {
    throw new QuellenFehler("entscheidsuche.ch lieferte keine lesbare Antwort.");
  }
}

/**
 * Schutz vor Vertragstext in Suchanfragen: kurz, höchstens ein Satz,
 * keine Firmennamen mit Rechtsform, keine Beträge.
 */
export function suchbegriffePruefen(q: string): string | null {
  const t = q.trim();
  if (!t) return "Suchbegriffe fehlen.";
  if (t.length > 200) return "Suchbegriffe sind auf 200 Zeichen begrenzt. Bitte nur Stichworte, keinen Vertragstext.";
  // Satzende = Wort aus mind. 3 Kleinbuchstaben, Satzzeichen, Leerzeichen, Grossbuchstabe.
  // «Abs.», «lit.», «E. 4» lösen das nicht aus.
  if (/\p{Ll}{3,}[.!?]\s+\p{Lu}/u.test(t))
    return "Die Eingabe sieht nach Fliesstext aus (mehrere Sätze). Bitte nur Stichworte oder Artikelbezug angeben.";
  if (/\b[\p{L}\d&.-]+\s(AG|GmbH|SA|Sàrl|S\.A\.|S\.à r\.l\.|Ltd\.?|Inc\.?|KlG|KG|Genossenschaft)\b/u.test(t))
    return "Die Eingabe enthält einen Firmennamen mit Rechtsform. Bitte Parteinamen weglassen.";
  if (/\b(CHF|Fr\.|EUR|USD|€|\$)\s?\d|\d[\d'’.,]*\s?(CHF|Franken|EUR|€)/i.test(t) || /\d{1,3}(['’]\d{3})+/.test(t))
    return "Die Eingabe enthält Beträge. Bitte keine Vertragsdaten in Suchanfragen.";
  return null;
}

function sammlungsFilter(sammlung: Sammlung, kanton?: string): object[] {
  switch (sammlung) {
    case "BGE": return [{ term: { hierarchy: "CH_BGE" } }];
    case "BGer": return [{ term: { hierarchy: "CH_BGer" } }];
    case "Bund": return [{ term: { canton: "CH" } }];
    case "Kanton": return [kanton ? { term: { canton: kanton.toUpperCase() } } : { bool: { must_not: { term: { canton: "CH" } } } }];
    default: return [];
  }
}

export interface Treffer {
  zitat: string;
  datum: string | null;
  titel: string | null;
  regeste: string | null;
  link: string | null;
  id: string;
}

function zuTreffer(q: Quelle, laenge = 600): Treffer {
  const regeste = q.abstract?.de ?? q.abstract?.fr ?? q.abstract?.it ?? null;
  return {
    zitat: q.reference?.join(", ") ?? q.id,
    datum: q.date ?? null,
    titel: q.title?.de ?? null,
    regeste: regeste ? zuText(regeste).replace(/^Regeste\s*/, "").slice(0, laenge) : null,
    link: q.attachment?.content_url ?? null,
    id: q.id,
  };
}

export interface SuchParameter {
  suchbegriffe: string;
  sammlung?: Sammlung;
  kanton?: string;
  jahr_von?: number;
  jahr_bis?: number;
  artikel?: string;
  anzahl?: number;
  ab?: number;
}

export async function entscheideSuchen(abruf: Abrufer, p: SuchParameter) {
  const fehler = suchbegriffePruefen(p.suchbegriffe) ?? (p.artikel ? suchbegriffePruefen(p.artikel) : null);
  if (fehler) throw new Error(fehler);
  const anzahl = Math.min(Math.max(p.anzahl ?? 10, 1), MAX_TREFFER);
  const filter: object[] = sammlungsFilter(p.sammlung ?? "BGE", p.kanton);
  if (p.jahr_von || p.jahr_bis) {
    filter.push({ range: { date: { ...(p.jahr_von && { gte: `${p.jahr_von}-01-01` }), ...(p.jahr_bis && { lte: `${p.jahr_bis}-12-31` }) } } });
  }
  const koerper = (operator: "and" | "or") => {
    const must: object[] = [{ simple_query_string: { query: p.suchbegriffe, fields: ["attachment.content", "abstract.*", "title.*", "reference"], default_operator: operator } }];
    if (p.artikel) must.push({ match_phrase: { "attachment.content": p.artikel } });
    return {
      size: anzahl, from: Math.max(p.ab ?? 0, 0),
      _source: ["id", "date", "reference", "title", "abstract", "attachment.content_url"],
      query: { bool: { must, filter } },
    };
  };
  // Zuerst müssen alle Begriffe vorkommen. Ergibt das nichts und sind es mehrere
  // Begriffe, genügt einer; die Antwort sagt das (suchmodus «oder»).
  let suchmodus: "und" | "oder" = "und";
  // Leere Ergebnisse nur 6 Stunden cachen, damit Neues bald gefunden wird
  const leer = { istLeer: (w: { total: number }) => w.total === 0, ttl: 6 * STUNDE };
  let r = await gecacht(`es:suche:${JSON.stringify(koerper("and"))}`, TTL_URTEIL, () => suchen(abruf, koerper("and")), leer);
  if (r.wert.total === 0 && p.suchbegriffe.trim().split(/\s+/).length > 1) {
    suchmodus = "oder";
    r = await gecacht(`es:suche:${JSON.stringify(koerper("or"))}`, TTL_URTEIL, () => suchen(abruf, koerper("or")), leer);
  }
  return { ...r, wert: { gesamt: r.wert.total, suchmodus, treffer: r.wert.quellen.map((q) => zuTreffer(q)) } };
}

/** «BGE 145 III 225», «ATF 145 III 225» oder Geschäftsnummer «4A_123/2020». */
export function entscheidAngabe(s: string): { referenz: string; bge: boolean } {
  const t = s.trim();
  const bge = /^(?:BGE|ATF|DTF)\s+(\d{1,3})\s+(Ia|Ib|II|III|IV|V|VI|I)\s+(\d{1,4})(?:\s+(?:E\.|consid\.).*)?$/i.exec(t);
  if (bge) return { referenz: `BGE ${bge[1]} ${bge[2]} ${bge[3]}`, bge: true };
  if (/^\d{1,2}[A-Z]{1,2}[_.]\d{1,4}\/\d{4}$/.test(t)) return { referenz: t, bge: false };
  throw new Error(`«${s}» ist weder ein BGE-Zitat (z. B. «BGE 145 III 225») noch eine Geschäftsnummer (z. B. «4A_123/2020»).`);
}

export async function entscheidHolen(abruf: Abrufer, angabe: string, ab = 0, maxZeichen = 20000) {
  const { referenz, bge } = entscheidAngabe(angabe);
  const body = {
    size: 3,
    _source: ["id", "date", "reference", "title", "abstract", "attachment.content_url", "attachment.content_type"],
    query: { bool: { must: [{ match_phrase: { reference: referenz } }], filter: bge ? [{ term: { hierarchy: "CH_BGE" } }] : [] } },
  };
  // Keine Treffer nur 6 Stunden cachen: ein neu publizierter Entscheid soll bald gefunden werden.
  const such = await gecacht(`es:entscheid:${referenz}`, TTL_URTEIL, () => suchen(abruf, body), { istLeer: (w) => w.quellen.length === 0, ttl: 6 * STUNDE });
  const q = such.wert.quellen.find((x) => x.reference?.some((r) => r === referenz)) ?? null;
  if (!q) {
    const hinweis = bge ? await bgeSeiteZuordnen(abruf, referenz).catch(() => null) : null;
    throw new Error(`${referenz} wurde auf entscheidsuche.ch nicht als Entscheid gefunden.${hinweis ?? " Das heisst nicht sicher, dass es den Entscheid nicht gibt."}`);
  }
  const url = q.attachment?.content_url ?? "";
  let text: string | null = null;
  let hinweis: string | null = null;
  if (url.startsWith(DOCS) && url.endsWith(".html")) {
    const doc = await gecacht(`es:doc:${url}`, TTL_URTEIL, async () => {
      const res = await abruf(url);
      if (res.status !== 200) throw new QuellenFehler(`Entscheid-Dokument antwortet mit HTTP ${res.status}.`);
      return zuText(res.text.replace(/<(script|style|head)\b[\s\S]*?<\/\1>/gi, "").replace(/<\/(p|div|h\d|tr|li)>/gi, "\n"));
    });
    text = doc.wert;
  } else {
    hinweis = "Der Volltext liegt nur als PDF vor und wird nicht ausgelesen. Bitte über den Link öffnen.";
  }
  const t = zuTreffer(q, 5000);
  return {
    abgerufen_am: such.abgerufen_am,
    aus_cache: such.aus_cache,
    wert: {
      zitat: t.zitat, datum: t.datum, titel: t.titel, regeste: t.regeste, link: t.link,
      volltext: text ? text.slice(ab, ab + maxZeichen) : null,
      volltext_laenge: text?.length ?? null,
      weiter_ab: text && ab + maxZeichen < text.length ? ab + maxZeichen : null,
      hinweis,
      quellenangabe: QUELLENANGABE,
    },
  };
}

/**
 * Seitenzitat («BGE 145 III 229») einem Entscheid zuordnen: der letzte Entscheid des Bandes,
 * der auf oder vor dieser Seite beginnt. Nur ein Hinweis; der Entscheid ist danach selbst zu prüfen.
 */
async function bgeSeiteZuordnen(abruf: Abrufer, referenz: string): Promise<string | null> {
  const m = /^BGE (\d{1,3}) (Ia|Ib|II|III|IV|V|VI|I) (\d{1,4})$/.exec(referenz);
  if (!m) return null;
  const [, band, teil, seiteText] = m;
  const seite = parseInt(seiteText, 10);
  const body = { size: 200, _source: ["reference"], query: { wildcard: { id: `*BGE-${band}-${teil}-*` } } };
  const r = await gecacht(`es:band:${band}:${teil}`, TTL_URTEIL, () => suchen(abruf, body));
  const starts = [...new Set(r.wert.quellen.flatMap((q) => q.reference ?? [])
    .map((x) => new RegExp(`^BGE ${band} ${teil} (\\d+)$`).exec(x)?.[1]).filter((x): x is string => !!x).map(Number))].sort((x, y) => x - y);
  if (!starts.length) return null;
  const vorher = starts.filter((x) => x <= seite).at(-1);
  const nachher = starts.find((x) => x > seite);
  if (vorher === undefined) return ` Band ${band} ${teil} beginnt erst auf Seite ${starts[0]}.`;
  // Kein Folgeentscheid und weit hinter dem letzten Beginn: kein Vorschlag, sondern Warnung.
  // Ein BGE umfasst selten mehr als 50 Seiten; «BGE 150 III 999» ergäbe sonst einen falschen Vorschlag.
  if (nachher === undefined && seite - vorher > 50) {
    return ` Seite ${seite} liegt weit hinter dem letzten bekannten Entscheid dieses Bandes (ab Seite ${vorher}). Vermutlich ist das Zitat falsch.`;
  }
  return ` Seite ${seite} liegt vermutlich in BGE ${band} ${teil} ${vorher}${nachher ? ` (nächster Entscheid ab Seite ${nachher})` : ""}. Als Pinpoint zitieren: «BGE ${band} ${teil} ${vorher} S. ${seite}» und diesen Entscheid selbst prüfen.`;
}
