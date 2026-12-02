// Einfacher Dateicache. Ort: $BCW_CACHE_DIR, sonst ${CLAUDE_PLUGIN_DATA}/cache,
// sonst ~/.bettercallwallee/cache. Jeder Eintrag trägt seine Abrufzeit.

import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

export const STUNDE = 3600_000;
export const TTL_GESETZ = 24 * STUNDE;
export const TTL_URTEIL = 30 * 24 * STUNDE;

export interface CacheTreffer<T> {
  wert: T;
  abgerufen_am: string;
  aus_cache: boolean;
}

export function cacheOrdner(): string {
  if (process.env.BCW_CACHE_DIR) return process.env.BCW_CACHE_DIR;
  if (process.env.CLAUDE_PLUGIN_DATA) return join(process.env.CLAUDE_PLUGIN_DATA, "cache");
  return join(homedir(), ".bettercallwallee", "cache");
}

function pfad(schluessel: string): string {
  return join(cacheOrdner(), createHash("sha256").update(schluessel).digest("hex") + ".json");
}

// Laufende Abrufe je Schlüssel: Gleichzeitige Anfragen (z. B. zwei Spezialisten
// holen dasselbe Gesetz) teilen sich einen Abruf statt doppelt zu laden.
const laufend = new Map<string, Promise<CacheTreffer<unknown>>>();

/** Liefert den Cache-Wert, wenn jünger als ttl, sonst ruft holen() auf und speichert. */
/**
 * ttlLeer: kürzere Lebensdauer für «leere» Ergebnisse (keine Treffer), damit z. B. ein neu publizierter
 * Entscheid nicht wochenlang als «nicht existent» gilt. istLeer entscheidet, was leer ist.
 */
export function gecacht<T>(schluessel: string, ttl: number, holen: () => Promise<T>, leer?: { istLeer: (w: T) => boolean; ttl: number }): Promise<CacheTreffer<T>> {
  const k = `${cacheOrdner()}\u0000${schluessel}`;
  const vorhanden = laufend.get(k);
  if (vorhanden) return vorhanden as Promise<CacheTreffer<T>>;
  const p = gecachtEinzeln(schluessel, ttl, holen, leer).finally(() => laufend.delete(k));
  laufend.set(k, p);
  return p;
}

async function gecachtEinzeln<T>(schluessel: string, ttl: number, holen: () => Promise<T>, leer?: { istLeer: (w: T) => boolean; ttl: number }): Promise<CacheTreffer<T>> {
  const datei = pfad(schluessel);
  try {
    const roh = JSON.parse(await readFile(datei, "utf8")) as { abgerufen_am: string; wert: T };
    const gueltig = leer && leer.istLeer(roh.wert) ? leer.ttl : ttl;
    if (Date.now() - Date.parse(roh.abgerufen_am) < gueltig) {
      return { wert: roh.wert, abgerufen_am: roh.abgerufen_am, aus_cache: true };
    }
  } catch {
    // kein oder defekter Eintrag: neu holen
  }
  const wert = await holen();
  const abgerufen_am = new Date().toISOString();
  try {
    await mkdir(cacheOrdner(), { recursive: true });
    await writeFile(datei, JSON.stringify({ abgerufen_am, wert }));
  } catch {
    // Cache ist Hilfsmittel; Schreibfehler brechen den Abruf nicht ab.
  }
  return { wert, abgerufen_am, aus_cache: false };
}

export async function cacheGroesse(): Promise<{ dateien: number; bytes: number }> {
  try {
    const namen = await readdir(cacheOrdner());
    let bytes = 0;
    for (const n of namen) bytes += (await stat(join(cacheOrdner(), n))).size;
    return { dateien: namen.length, bytes };
  } catch {
    return { dateien: 0, bytes: 0 };
  }
}
