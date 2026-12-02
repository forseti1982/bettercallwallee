// Artikel aus einer Fedlex-Fassung im Format Akoma Ntoso herausschneiden.
// Bewusst ohne XML-Bibliothek: Die Dateien sind wohlgeformt, und wir brauchen
// nur Artikel, Absätze, Marginalien und den Ausschluss der Fussnoten.

export interface Absatz {
  nr: string;
  text: string;
}

export interface Artikel {
  nummer: string; // z. B. "Art. 40a"
  marginalie: string | null;
  absaetze: Absatz[];
}

/** «8a» → art_8_a, «6bis» → art_6_bis, «100» → art_100 */
export function artikelEid(artikel: string): string {
  const m = /^(\d+)\s*([a-z]+)?$/i.exec(artikel.trim());
  if (!m) throw new Error(`Artikelnummer «${artikel}» nicht lesbar`);
  return m[2] ? `art_${m[1]}_${m[2].toLowerCase()}` : `art_${m[1]}`;
}

const ENTITAETEN: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function zuText(xml: string): string {
  return xml
    .replace(/<authorialNote\b[\s\S]*?<\/authorialNote>/g, "")
    .replace(/<br\s*\/?>/g, " ")
    .replace(/<item\b/g, "\n<item")
    .replace(/<[^>]+>/g, "")
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (_, e: string) =>
      e.startsWith("#x") ? String.fromCodePoint(parseInt(e.slice(2), 16))
      : e.startsWith("#") ? String.fromCodePoint(parseInt(e.slice(1), 10))
      : ENTITAETEN[e] ?? `&${e};`)
    .replace(/[ \t\r\u00a0\u202f]+/g, " ")
    .replace(/ *\n */g, "\n")
    .trim();
}

interface Ebene {
  name: string;
  marginal: boolean;
  titel: string;
}

/** Marginalien der übergeordneten Gliederungsebenen bis zur Position `ende`. */
function marginalienBis(xml: string, ende: number): string[] {
  const tagRe = /<(\/?)([A-Za-z][\w:.-]*)([^>]*?)(\/?)>/g;
  const stapel: Ebene[] = [];
  tagRe.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(xml)) && m.index < ende) {
    const [, zu, name, attr, selbst] = m;
    if (selbst) continue;
    if (zu) {
      const i = stapel.map((e) => e.name).lastIndexOf(name);
      if (i >= 0) stapel.length = i;
      continue;
    }
    if ((name === "heading" || name === "num") && stapel.at(-1)?.name === "level") {
      const schluss = xml.indexOf(`</${name}>`, tagRe.lastIndex);
      const text = zuText(xml.slice(tagRe.lastIndex, schluss));
      stapel.at(-1)!.titel += (stapel.at(-1)!.titel ? " " : "") + text;
      tagRe.lastIndex = schluss + name.length + 3;
      continue;
    }
    stapel.push({ name, marginal: name === "level" && attr.includes('fedlex:role="marginal"'), titel: "" });
  }
  return stapel.filter((e) => e.marginal && e.titel).map((e) => e.titel);
}

/** Liefert den Artikel oder null, wenn es ihn in dieser Fassung nicht gibt. */
export function artikelHerausschneiden(xml: string, artikel: string): Artikel | null {
  const eid = artikelEid(artikel);
  const start = xml.indexOf(`<article eId="${eid}"`);
  if (start < 0) return null;
  const ende = xml.indexOf("</article>", start);
  const block = xml.slice(start, ende);

  const nummer = zuText(/<num>([\s\S]*?)<\/num>/.exec(block)?.[1] ?? "");
  const eigeneUeberschrift = /^<article[^>]*>\s*<num>[\s\S]*?<\/num>\s*<heading>([\s\S]*?)<\/heading>/.exec(block);
  const marginalie = eigeneUeberschrift ? zuText(eigeneUeberschrift[1]) : marginalienBis(xml, start).join(" › ") || null;

  const absaetze: Absatz[] = [];
  const absRe = /<paragraph\b[^>]*>([\s\S]*?)<\/paragraph>/g;
  let a: RegExpExecArray | null;
  while ((a = absRe.exec(block))) {
    const inhalt = a[1];
    const nr = zuText(/^\s*<num>([\s\S]*?)<\/num>/.exec(inhalt)?.[1] ?? "");
    const text = zuText(inhalt.replace(/^\s*<num>[\s\S]*?<\/num>/, ""));
    absaetze.push({ nr, text });
  }
  if (absaetze.length === 0) {
    const rest = block.replace(/^<article[^>]*>\s*<num>[\s\S]*?<\/num>/, "").replace(/^\s*<heading>[\s\S]*?<\/heading>/, "");
    absaetze.push({ nr: "", text: zuText(rest) });
  }
  return { nummer, marginalie, absaetze };
}
