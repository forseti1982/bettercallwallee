// Zitate erkennen und formal prüfen. Läuft rein lokal und importiert bewusst
// nichts, was ins Netz geht: Vertragstext darf diese Datei nie verlassen.

export interface GesetzesZitat {
  art: "gesetz";
  roh: string;
  position: number;
  artikel: string;
  absatz: string | null;
  litera: string | null;
  ziffer: string | null;
  gesetz: string;
  normalisiert: { de: string; fr: string; it: string };
}

export interface EntscheidZitat {
  art: "bge" | "bger";
  roh: string;
  position: number;
  band?: string;
  teil?: string;
  seite?: string;
  erwaegung: string | null;
  geschaeftsnummer?: string;
  normalisiert: { de: string; fr: string; it: string };
}

export type Zitat = GesetzesZitat | EntscheidZitat;

const NUM = String.raw`\d+\s?(?:[a-z]|bis|ter|quater|quinquies|sexies)?`;
// Art. 100 Abs. 1 lit. a Ziff. 2 OR  |  art. 100 al. 1 let. a CO  |  art. 100 cpv. 1 lett. a CO
const GESETZ_RE = new RegExp(
  String.raw`\b(?:Art(?:ikel)?\.?|art\.)\s?(${NUM})` +
  String.raw`(?:\s?(?:Abs\.|al\.|cpv\.)\s?(${NUM}))?` +
  String.raw`(?:\s?(?:lit\.|Bst\.|let\.|lett\.)\s?([a-z]{1,2}))?` +
  String.raw`(?:\s?(?:Ziff\.|ch\.|n\.)\s?(\d+))?` +
  String.raw`\s(?:des\s|der\s|du\s|de\s(?:la\s)?|del(?:la)?\s)?((?:SR\s\d+(?:\.\d+)*)|[A-ZÄÖÜ][A-Za-zÄÖÜäöü]{0,9}(?:-[A-Za-zÄÖÜäöü]+)?)\b`,
  "g",
);
const BGE_RE = /\b(BGE|ATF|DTF)\s(\d{1,3})\s(Ia|Ib|IA|IB|II|III|IV|V|VI|I)\s(\d{1,4})(?:\s(?:E\.|consid\.|cons\.)\s?(\d+(?:\.\d+)*))?/g;
// 4A_123/2020, 2C_1/2019, ältere Form 4C.123/2003
const BGER_RE = /\b(\d{1,2}[A-Z]{1,2}[_.]\d{1,4}\/\d{4})\b/g;

// Häufige Wörter, die nach «Art. 5» stehen können, aber keine Erlasse sind.
const KEIN_GESETZ = new Set(["Abs", "Satz", "Lit", "Ziff", "Bst", "ff", "f", "Und", "Bis", "Sowie", "Oder", "Der", "Die", "Das", "Des", "Et", "Ou", "E", "In"]);

function sauber(s: string | undefined): string | null {
  return s ? s.replace(/\s+/g, "") : null;
}

export function zitateExtrahieren(text: string): Zitat[] {
  const treffer: Zitat[] = [];
  for (const m of text.matchAll(GESETZ_RE)) {
    const gesetz = m[5];
    // Erlassabkürzungen haben mindestens zwei Grossbuchstaben (OR, GwG, SchKG, CO, LugÜ).
    if (KEIN_GESETZ.has(gesetz) || (!gesetz.startsWith("SR") && (gesetz.match(/\p{Lu}/gu) ?? []).length < 2)) continue;
    const artikel = sauber(m[1])!;
    const absatz = sauber(m[2]);
    const litera = m[3] ?? null;
    const ziffer = m[4] ?? null;
    const teile = (abs: string, lit: string, zif: string) =>
      [absatz && `${abs} ${absatz}`, litera && `${lit} ${litera}`, ziffer && `${zif} ${ziffer}`].filter(Boolean).join(" ");
    const mitte = { de: teile("Abs.", "lit.", "Ziff."), fr: teile("al.", "let.", "ch."), it: teile("cpv.", "lett.", "n.") };
    const norm = (pre: string, mi: string) => [pre, artikel, mi, gesetz].filter(Boolean).join(" ");
    treffer.push({
      art: "gesetz", roh: m[0], position: m.index!, artikel, absatz, litera, ziffer, gesetz,
      // Die Abkürzung bleibt wie gegeben; die Übersetzung (OR → CO) liefert erst die Prüfung an der Quelle.
      normalisiert: { de: norm("Art.", mitte.de), fr: norm("art.", mitte.fr), it: norm("art.", mitte.it) },
    });
  }
  for (const m of text.matchAll(BGE_RE)) {
    const [, , band, teilRoh, seite, erw] = m;
    const teil = teilRoh.length === 2 && teilRoh[0] === "I" && /[ab]/i.test(teilRoh[1]) ? "I" + teilRoh[1].toLowerCase() : teilRoh;
    const e = (w: string) => (erw ? ` ${w} ${erw}` : "");
    treffer.push({
      art: "bge", roh: m[0], position: m.index!, band, teil, seite, erwaegung: erw ?? null,
      normalisiert: { de: `BGE ${band} ${teil} ${seite}${e("E.")}`, fr: `ATF ${band} ${teil} ${seite}${e("consid.")}`, it: `DTF ${band} ${teil} ${seite}${e("consid.")}` },
    });
  }
  for (const m of text.matchAll(BGER_RE)) {
    const nr = m[1];
    treffer.push({
      art: "bger", roh: m[0], position: m.index!, geschaeftsnummer: nr, erwaegung: null,
      normalisiert: { de: `Urteil ${nr}`, fr: `arrêt ${nr}`, it: `sentenza ${nr}` },
    });
  }
  return treffer.sort((a, b) => a.position - b.position);
}

/** Formatprüfung eines einzelnen Zitats: gültig nur, wenn der ganze Text genau ein Zitat ist. */
export function zitatFormat(zitat: string): { gueltig: boolean; zitat: Zitat | null; grund: string | null } {
  const t = zitat.trim();
  const gefunden = zitateExtrahieren(t);
  if (gefunden.length === 1 && gefunden[0].roh.trim() === t) return { gueltig: true, zitat: gefunden[0], grund: null };
  if (/^Art\.?\s+[A-ZÄÖÜ]/.test(t)) return { gueltig: false, zitat: null, grund: "Die Artikelnummer muss direkt nach «Art.» stehen, die Abkürzung des Erlasses am Schluss (z. B. «Art. 100 OR»)." };
  if (gefunden.length > 1) return { gueltig: false, zitat: null, grund: "Mehr als ein Zitat erkannt. Bitte einzeln prüfen oder zitate_extrahieren verwenden." };
  return { gueltig: false, zitat: null, grund: "Kein gültiges Zitat erkannt. Erwartet z. B. «Art. 100 Abs. 1 OR», «BGE 145 III 225 E. 4» oder «4A_123/2020»." };
}
