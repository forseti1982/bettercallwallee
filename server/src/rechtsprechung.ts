// Rechtsprechung ausserhalb der Schweiz und der EU, je aus der amtlichen Quelle.
// DE: rechtsprechung-im-internet.de (BMJ), Entscheide der Bundesgerichte (BGH, BVerwG, BFH, BAG, BSG, BVerfG, BPatG).
//     Gesamtverzeichnis rii-toc.xml (rund 23 MB, 85'000 Entscheide), je Entscheid ein ZIP mit XML.
// AT: RIS-Schnittstelle «Judikatur», Applikation Justiz (OGH und andere ordentliche Gerichte).

import { zuText } from "./akn.ts";
import { gecacht, STUNDE, TTL_URTEIL } from "./cache.ts";
import { QuellenFehler, type Abrufer } from "./http.ts";
import { zipErsteXml } from "./zip.ts";

const DE_RII = "https://www.rechtsprechung-im-internet.de";
const AT_JUDIKATUR = "https://data.bka.gv.at/ris/api/v2.6/Judikatur";
const TTL_VERZEICHNIS = 7 * 24 * STUNDE;


const normAz = (s: string) => s.replace(/\s+/g, "").toLowerCase();

export async function deEntscheidHolen(abruf: Abrufer, aktenzeichen: string, ab = 0, max = 20000) {
  const az = aktenzeichen.trim();
  if (!/^[\p{L}\p{N} ./()\-]{3,40}$/u.test(az)) throw new Error(`«${az}» ist kein Aktenzeichen wie «XI ZR 26/20».`);
  // Nur die nötigen Felder des Verzeichnisses im Cache halten (Aktenzeichen, Gericht, Datum, Link)
  const verz = await gecacht("de:rii-toc", TTL_VERZEICHNIS, async () => {
    const res = await abruf(`${DE_RII}/rii-toc.xml`);
    if (res.status !== 200) throw new QuellenFehler(`rechtsprechung-im-internet.de antwortet mit HTTP ${res.status}.`);
    return [...res.text.matchAll(/<item>\s*<gericht>([^<]*)<\/gericht>\s*<entsch-datum>(\d{8})<\/entsch-datum>\s*<aktenzeichen>([^<]*)<\/aktenzeichen>\s*<link>([^<]*)<\/link>/g)]
      .map((m) => [m[1].trim(), m[2], m[3].trim(), m[4].trim().replace(/^http:/, "https:")] as [string, string, string, string]);
  });
  const treffer = verz.wert.filter(([, , a]) => a.split(/[,;]/).some((x) => normAz(x) === normAz(az)));
  if (treffer.length === 0) throw new Error(`Aktenzeichen «${az}» ist auf rechtsprechung-im-internet.de nicht verzeichnet. Dort stehen nur Entscheide der obersten Bundesgerichte, nicht der Land- und Oberlandesgerichte.`);
  if (treffer.length > 1) throw new Error(`«${az}» ist mehrdeutig: ${treffer.map(([g, d, a]) => `${g}, ${d}, ${a}`).join("; ")}.`);
  const [gericht, datum, , link] = treffer[0];
  const doc = await gecacht(`de:rii:${link}`, TTL_URTEIL, async () => {
    const res = await abruf(link, { binaer: true });
    if (res.status !== 200) throw new QuellenFehler(`rechtsprechung-im-internet.de (ZIP) antwortet mit HTTP ${res.status}.`);
    return zipErsteXml(Buffer.from(res.text, "latin1"), "rechtsprechung-im-internet.de");
  });
  const feld = (n: string) => { const m = new RegExp(`<${n}>([\\s\\S]*?)</${n}>`).exec(doc.wert); return m ? zuText(m[1].replace(/<\/(p|dd|dl|div|tr)>/g, "\n")).replace(/\n\s*\n+/g, "\n").trim() : null; };
  const voll = [feld("tenor") && `Tenor\n${feld("tenor")}`, feld("tatbestand") && `Tatbestand\n${feld("tatbestand")}`, feld("entscheidungsgruende") && `Entscheidungsgründe\n${feld("entscheidungsgruende")}`, feld("gruende") && `Gründe\n${feld("gruende")}`].filter(Boolean).join("\n\n");
  return {
    abgerufen_am: doc.abgerufen_am, aus_cache: doc.aus_cache,
    wert: {
      rechtsordnung: "DE", gericht, datum: `${datum.slice(0, 4)}-${datum.slice(4, 6)}-${datum.slice(6)}`,
      aktenzeichen: feld("aktenzeichen") ?? az, ecli: feld("ecli"), dokumenttyp: feld("doktyp"),
      leitsatz: feld("leitsatz"), normen: feld("norm"),
      volltext: voll.slice(ab, ab + max), volltext_laenge: voll.length, weiter_ab: ab + max < voll.length ? ab + max : null,
      link: link.replace(/\.zip$/, ".html").replace("/jportal/docs/bsjrs/", "/jportal/?quelle=jlink&docid=").replace(/\.html$/, ""),
      datei: link,
      quellenangabe: "Quelle: rechtsprechung-im-internet.de (Bundesministerium der Justiz und Bundesamt für Justiz).",
    },
  };
}

interface RisJudDoc { Data: { Metadaten: { Allgemein: { DokumentUrl: string }; Judikatur: { Dokumenttyp?: string; Geschaeftszahl?: { item: string | string[] }; Entscheidungsdatum?: string; EcliNummer?: string; Justiz?: { Gericht?: string } } }; Dokumentliste: { ContentReference: { Urls: { ContentUrl: { DataType: string; Url: string }[] } } | { Urls: { ContentUrl: { DataType: string; Url: string }[] } }[] } } }

export async function atEntscheidHolen(abruf: Abrufer, geschaeftszahl: string, ab = 0, max = 20000) {
  const gz = geschaeftszahl.trim();
  if (!/^\d{1,2}\s*[A-Za-z]{1,4}\s*\d{1,4}\/\d{2}[a-z]?$/.test(gz)) throw new Error(`«${gz}» ist keine Geschäftszahl wie «8 Ob 24/18i».`);
  const kompakt = gz.replace(/\s+/g, "");
  // Ohne «SucheInEntscheidungstexten» liefert RIS nur Rechtssätze, nie den Entscheidungstext (geprüft 02.12.2026).
  const url = `${AT_JUDIKATUR}?Applikation=Justiz&Geschaeftszahl=${encodeURIComponent(kompakt)}&Dokumenttyp.SucheInEntscheidungstexten=true&Dokumenttyp.SucheInRechtssaetzen=true&DokumenteProSeite=OneHundred`;
  const such = await gecacht(`at:jud:${kompakt}`, TTL_URTEIL, async () => {
    const res = await abruf(url, { headers: { Accept: "application/json" } });
    if (res.status !== 200) throw new QuellenFehler(`RIS Judikatur antwortet mit HTTP ${res.status}.`);
    const d = JSON.parse(res.text) as { OgdSearchResult: { OgdDocumentResults?: { OgdDocumentReference?: RisJudDoc | RisJudDoc[] } } };
    const r = d.OgdSearchResult.OgdDocumentResults?.OgdDocumentReference;
    return r ? (Array.isArray(r) ? r : [r]) : [];
  });
  const zahlen = (d: RisJudDoc) => { const g = d.Data.Metadaten.Judikatur.Geschaeftszahl?.item; return (Array.isArray(g) ? g : [g ?? ""]).flatMap((x) => x.split(";")).map(normAz); };
  // Der eigentliche Entscheidungstext trägt genau diese Geschäftszahl; Rechtssätze bündeln viele Zahlen.
  const text = such.wert.find((d) => d.Data.Metadaten.Judikatur.Dokumenttyp === "Text" && zahlen(d)[0] === normAz(kompakt));
  const saetze = such.wert.filter((d) => d.Data.Metadaten.Judikatur.Dokumenttyp === "Rechtssatz" && zahlen(d).includes(normAz(kompakt)));
  if (!text && saetze.length === 0) throw new Error(`Geschäftszahl «${gz}» ist im RIS (Justiz) nicht auffindbar.`);
  const xmlVon = (d: RisJudDoc) => { const cr = d.Data.Dokumentliste.ContentReference; return (Array.isArray(cr) ? cr[0] : cr).Urls.ContentUrl.find((u) => u.DataType === "Xml")?.Url ?? null; };
  let volltext: string | null = null;
  let abgerufen = such.abgerufen_am, ausCache = such.aus_cache;
  if (text) {
    const x = xmlVon(text);
    if (x) {
      const doc = await gecacht(`at:jud:xml:${x}`, TTL_URTEIL, async () => {
        const res = await abruf(x);
        if (res.status !== 200) throw new QuellenFehler(`RIS (Entscheidungstext) antwortet mit HTTP ${res.status}.`);
        // Kopf- und Fusszeilen der Druckfassung («Seite 1 von 2») und Layoutdaten entfernen
        const ohneLayout = res.text.replace(/<(kzinhalt|fzinhalt|layoutdaten)\b[\s\S]*?<\/\1>/g, "").replace(/<layoutdaten\b[^>]*\/>/g, "");
        return zuText(ohneLayout.replace(/<\/(absatz|ueberschrift|listelem)>/g, "\n")).replace(/\n\s*\n+/g, "\n");
      });
      volltext = doc.wert; abgerufen = doc.abgerufen_am; ausCache = doc.aus_cache;
    }
  }
  const j = (text ?? saetze[0]).Data.Metadaten.Judikatur;
  return {
    abgerufen_am: abgerufen, aus_cache: ausCache,
    wert: {
      rechtsordnung: "AT", gericht: j.Justiz?.Gericht ?? null, geschaeftszahl: gz, datum: text ? j.Entscheidungsdatum ?? null : null, ecli: text ? j.EcliNummer ?? null : null,
      volltext: volltext ? volltext.slice(ab, ab + max) : null, volltext_laenge: volltext?.length ?? null,
      weiter_ab: volltext && ab + max < volltext.length ? ab + max : null,
      rechtssaetze: saetze.slice(0, 5).map((s) => ({ link: s.Data.Metadaten.Allgemein.DokumentUrl, stand: s.Data.Metadaten.Judikatur.Entscheidungsdatum ?? null })),
      hinweis: text ? null : "Kein Entscheidungstext mit genau dieser Geschäftszahl gefunden; nur Rechtssätze, die sie zitieren.",
      link: text?.Data.Metadaten.Allgemein.DokumentUrl ?? saetze[0].Data.Metadaten.Allgemein.DokumentUrl,
      quellenangabe: "Quelle: Rechtsinformationssystem des Bundes (RIS), Judikatur Justiz.",
    },
  };
}
