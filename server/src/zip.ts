// Minimaler ZIP-Leser ohne Zusatzbibliothek: liest das zentrale Verzeichnis am Dateiende,
// damit auch ZIPs mit nachgestellten Grössenangaben (Datendeskriptor) funktionieren.

import { inflateRawSync } from "node:zlib";
import { QuellenFehler } from "./http.ts";

/** Inhalt der ersten .xml-Datei im ZIP als UTF-8-Text. */
export function zipErsteXml(buf: Buffer, quelle: string): string {
  // Ende des zentralen Verzeichnisses suchen (Signatur 0x06054b50), höchstens 64 KB Kommentar
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new QuellenFehler(`ZIP von ${quelle} ist unvollständig.`);
  const anzahl = buf.readUInt16LE(eocd + 10);
  let o = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < anzahl && buf.readUInt32LE(o) === 0x02014b50; n++) {
    const methode = buf.readUInt16LE(o + 10);
    const groesse = buf.readUInt32LE(o + 20);
    const nameLen = buf.readUInt16LE(o + 28), extraLen = buf.readUInt16LE(o + 30), kommLen = buf.readUInt16LE(o + 32);
    const lokal = buf.readUInt32LE(o + 42);
    const name = buf.toString("utf8", o + 46, o + 46 + nameLen);
    if (name.toLowerCase().endsWith(".xml")) {
      const lName = buf.readUInt16LE(lokal + 26), lExtra = buf.readUInt16LE(lokal + 28);
      const start = lokal + 30 + lName + lExtra;
      const daten = buf.subarray(start, start + groesse);
      if (methode === 0) return daten.toString("utf8");
      if (methode === 8) return inflateRawSync(daten).toString("utf8");
      throw new QuellenFehler(`ZIP von ${quelle} nutzt eine nicht unterstützte Kompression (${methode}).`);
    }
    o += 46 + nameLen + extraLen + kommLen;
  }
  throw new QuellenFehler(`ZIP von ${quelle} enthält keine XML-Datei.`);
}
