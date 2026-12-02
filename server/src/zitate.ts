// Zitate erkennen und formal prüfen. Läuft rein lokal und importiert bewusst
// nichts, was ins Netz geht: Vertragstext darf diese Datei nie verlassen.

import { euKurz } from "./eu-kurz.ts";

export type ZitatRechtsordnung = "CH" | "EU" | "DE/AT" | "LU";

export interface GesetzesZitat {
  art: "gesetz";
  /** Lokal vermutet: EU bei bekannter EU-Kurzbezeichnung, DE/AT bei «§», sonst CH. Die Quelle entscheidet. */
  rechtsordnung: ZitatRechtsordnung;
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
  art: "bge" | "bger" | "eugh" | "bgh" | "ogh";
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
  String.raw`(?:\s?(?:UAbs\.|Unterabs\.)\s?\d+)?` +
  String.raw`(?:\s?(?:lit\.|Bst\.|Buchst\.|let\.|lett\.)\s?([a-z]{1,2}))?` +
  String.raw`(?:\s?(?:Ziff\.|ch\.|n\.|Nr\.)\s?(\d+))?` +
  String.raw`\s(?:des\s|der\s|du\s|de\s(?:la\s)?|del(?:la)?\s)?((?:SR\s\d+(?:\.\d+)*)|Rom\s(?:II|I)(?:-VO)?|Brüssel\s(?:Ia|I)(?:-VO)?|(?:RL|VO|Richtlinie|Verordnung)\s(?:\((?:EU|EG|EWG)\)\s)?(?:Nr\.\s)?\d{2,4}\/\d{1,4}(?:\/(?:EU|EG|EWG))?|Loi\s(?:du\s\d{1,2}\s[a-zéèêûôàç]+\s)?\d{4}|LSP|[A-ZÄÖÜ][A-Za-zÄÖÜäöü0-9]{0,9}(?:-[A-Za-zÄÖÜäöü]+)?)(?![\wÄÖÜäöü])`,
  "g",
);
// § 307 BGB, § 675u Abs. 1 Satz 2 BGB, § 50 Abs. 1 Z 2 ZaDiG
const PARA_RE = new RegExp(
  String.raw`§\s?(${NUM})(?:\s?Abs\.\s?(${NUM}))?(?:\s?(?:Satz|S\.)\s?\d+)?(?:\s?(?:Nr\.|Z)\s?(\d+))?(?:\s?(?:lit\.|Buchst\.)\s?([a-z]))?` +
  String.raw`\s([A-ZÄÖÜ][A-Za-zÄÖÜäöü-]{1,14}(?:\s(?:19|20)\d{2})?)\b`,
  "g",
);
// EuGH und EuG: C-287/19, T-12/19
const EUGH_RE = /\b(?:Rs\.\s?|Rechtssache\s|affaire\s|causa\s)?([CT])-(\d{1,4})\/(\d{2})\b(?:,?\s(?:Rn\.|Randnr\.|Randnummer|Rz\.|point|punto|para\.?)\s?(\d{1,4}))?/g;
// BGH-Zivil- und Strafsenate: XI ZR 26/20, VIII ZB 3/21, 1 StR 123/20
const BGH_RE = /\b((?:[IVX]{1,5}a?|[1-6])\s(?:ZR|ZB|ZA|StR|ARZ|AR)\s\d{1,4}\/\d{2})\b(?:,?\s(?:Rn\.|Rz\.|Randnr\.)\s?(\d{1,4}))?/g;
// OGH: 8 Ob 24/18i, 9 ObA 1/20b, 10 ObS 3/21x
const OGH_RE = /\b(\d{1,2}\s?Ob[AS]?\s?\d{1,4}\/\d{2}[a-z])\b(?:,?\s(?:Pkt\.|Punkt|E\.)\s?(\d+(?:\.\d+)*))?/g;
const BGE_RE = /\b(BGE|ATF|DTF)\s(\d{1,3})\s(Ia|Ib|IA|IB|II|III|IV|V|VI|I)\s(\d{1,4})(?:\s(?:E\.|consid\.|cons\.)\s?(\d+(?:\.\d+)*))?/g;
// 4A_123/2020, 2C_1/2019, ältere Form 4C.123/2003
const BGER_RE = /\b(\d{1,2}[A-Z]{1,2}[_.]\d{1,4}\/\d{4})\b(?:,?\s(?:E\.|consid\.|cons\.)\s?(\d+(?:\.\d+)*))?/g;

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
    const kollision = /^(Rom|Brüssel|RL|VO|Richtlinie|Verordnung|Loi)\s/.test(gesetz) || gesetz === "LSP";
    if (KEIN_GESETZ.has(gesetz) || (!gesetz.startsWith("SR") && !kollision && (gesetz.match(/\p{Lu}/gu) ?? []).length < 2)) continue;
    const artikel = sauber(m[1])!;
    const absatz = sauber(m[2]);
    const litera = m[3] ?? null;
    const ziffer = m[4] ?? null;
    const teile = (abs: string, lit: string, zif: string) =>
      [absatz && `${abs} ${absatz}`, litera && `${lit} ${litera}`, ziffer && `${zif} ${ziffer}`].filter(Boolean).join(" ");
    const mitte = { de: teile("Abs.", "lit.", "Ziff."), fr: teile("al.", "let.", "ch."), it: teile("cpv.", "lett.", "n.") };
    const norm = (pre: string, mi: string) => [pre, artikel, mi, gesetz].filter(Boolean).join(" ");
    treffer.push({
      art: "gesetz", rechtsordnung: euKurz(gesetz) || /^(RL|VO|Richtlinie|Verordnung)\s/.test(gesetz) ? "EU" : /^(Loi\s|LSP$)/.test(gesetz) ? "LU" : "CH", roh: m[0], position: m.index!, artikel, absatz, litera, ziffer, gesetz,
      // Die Abkürzung bleibt wie gegeben; die Übersetzung (OR → CO) liefert erst die Prüfung an der Quelle.
      normalisiert: { de: norm("Art.", mitte.de), fr: norm("art.", mitte.fr), it: norm("art.", mitte.it) },
    });
  }
  for (const m of text.matchAll(PARA_RE)) {
    const gesetz = m[5];
    if ((gesetz.match(/\p{Lu}/gu) ?? []).length < 2 && !/^[A-ZÄÖÜ][a-zäöü]+G$/.test(gesetz)) continue;
    const artikel = sauber(m[1])!, absatz = sauber(m[2]), ziffer = m[3] ?? null, litera = m[4] ?? null;
    const de = ["§", artikel, absatz && `Abs. ${absatz}`, ziffer && `Nr. ${ziffer}`, litera && `lit. ${litera}`, gesetz].filter(Boolean).join(" ");
    treffer.push({ art: "gesetz", rechtsordnung: "DE/AT", roh: m[0], position: m.index!, artikel, absatz, litera, ziffer, gesetz, normalisiert: { de, fr: de, it: de } });
  }
  for (const m of text.matchAll(EUGH_RE)) {
    const nr = `${m[1]}-${parseInt(m[2], 10)}/${m[3]}`;
    const rn = m[4] ?? null;
    treffer.push({ art: "eugh", roh: m[0], position: m.index!, geschaeftsnummer: nr, erwaegung: rn,
      normalisiert: { de: `EuGH, Rs. ${nr}${rn ? `, Rn. ${rn}` : ""}`, fr: `CJUE, aff. ${nr}${rn ? `, point ${rn}` : ""}`, it: `CGUE, causa ${nr}${rn ? `, punto ${rn}` : ""}` } });
  }
  for (const m of text.matchAll(BGH_RE)) {
    const rn = m[2] ?? null;
    const de = `BGH, ${m[1]}${rn ? ` Rn. ${rn}` : ""}`;
    treffer.push({ art: "bgh", roh: m[0], position: m.index!, geschaeftsnummer: m[1], erwaegung: rn, normalisiert: { de, fr: de, it: de } });
  }
  for (const m of text.matchAll(OGH_RE)) {
    const gz = m[1].replace(/^(\d+)\s?(Ob[AS]?)\s?/, "$1 $2 ");
    const pkt = m[2] ?? null;
    const de = `OGH ${gz}${pkt ? ` Pkt. ${pkt}` : ""}`;
    treffer.push({ art: "ogh", roh: m[0], position: m.index!, geschaeftsnummer: gz, erwaegung: pkt, normalisiert: { de, fr: de, it: de } });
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
    const e = m[2] ?? null;
    treffer.push({
      art: "bger", roh: m[0], position: m.index!, geschaeftsnummer: nr, erwaegung: e,
      normalisiert: { de: `Urteil ${nr}${e ? ` E. ${e}` : ""}`, fr: `arrêt ${nr}${e ? ` consid. ${e}` : ""}`, it: `sentenza ${nr}${e ? ` consid. ${e}` : ""}` },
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
  return { gueltig: false, zitat: null, grund: "Kein gültiges Zitat erkannt. Erwartet z. B. «Art. 100 Abs. 1 OR», «Art. 6 DSGVO», «§ 307 BGB», «BGE 145 III 225 E. 4», «4A_123/2020», «C-287/19», «XI ZR 26/20» oder «8 Ob 24/18i»." };
}
