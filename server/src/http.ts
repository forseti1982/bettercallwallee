// Netzzugriff auf öffentliche Quellen: Timeout, höchstens 2 Wiederholungen,
// höchstens 1 Anfrage pro Sekunde und Host. Kein Vertragstext geht hier durch:
// Aufrufer übergeben nur SR-Nummern, Artikelnummern und geprüfte Suchbegriffe.

import { appendFileSync } from "node:fs";

export const VERSION = "0.1.0";
const USER_AGENT = `bettercallwallee/${VERSION} (Claude-Plugin; Rechtsrecherche)`;

export interface HttpAntwort {
  status: number;
  text: string;
}

/** binaer: Antwort als latin1-Zeichenkette (verlustfrei in Bytes zurückwandelbar), z. B. für ZIP. */
export type Abrufer = (url: string, init?: { method?: string; headers?: Record<string, string>; body?: string; binaer?: boolean }) => Promise<HttpAntwort>;

export class QuellenFehler extends Error {}

const letzterAufruf = new Map<string, number>();
const MINDESTABSTAND_MS = 1000;
const TIMEOUT_MS = 30000;
const WIEDERHOLUNGEN = 2;

const warte = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function drosseln(host: string): Promise<void> {
  const jetzt = Date.now();
  const frei = (letzterAufruf.get(host) ?? 0) + MINDESTABSTAND_MS;
  letzterAufruf.set(host, Math.max(jetzt, frei));
  if (frei > jetzt) await warte(frei - jetzt);
}

/**
 * Netzwerkprotokoll zum Nachweis, was hinausgeht: Ist BCW_NETZPROTOKOLL gesetzt,
 * wird jede ausgehende Anfrage (Zeit, Methode, URL, Inhalt) als JSON-Zeile angehängt.
 */
function protokollieren(url: string, init: { method?: string; body?: string }): void {
  const datei = process.env.BCW_NETZPROTOKOLL;
  if (!datei) return;
  appendFileSync(datei, JSON.stringify({ zeit: new Date().toISOString(), methode: init.method ?? "GET", url, inhalt: init.body ?? null }) + "\n");
}

/** Standard-Abrufer mit fetch. In Tests wird er durch Fixtures ersetzt. */
export const netzAbrufer: Abrufer = async (url, init = {}) => {
  const host = new URL(url).host;
  protokollieren(url, init);
  let letzterFehler = "";
  for (let versuch = 0; versuch <= WIEDERHOLUNGEN; versuch++) {
    if (versuch > 0) await warte(1000 * 2 ** versuch);
    await drosseln(host);
    try {
      const res = await fetch(url, {
        method: init.method ?? "GET",
        headers: { "User-Agent": USER_AGENT, ...init.headers },
        body: init.body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const text = init.binaer ? Buffer.from(await res.arrayBuffer()).toString("latin1") : await res.text();
      // Nur bei Serverfehlern und 429 erneut versuchen.
      if (res.status >= 500 || res.status === 429) {
        letzterFehler = `HTTP ${res.status}`;
        continue;
      }
      return { status: res.status, text };
    } catch (e) {
      letzterFehler = beschreibeNetzfehler(e);
    }
  }
  throw new QuellenFehler(`${host} nicht erreichbar (${letzterFehler}).`);
};

function beschreibeNetzfehler(e: unknown): string {
  const err = e as { name?: string; message?: string; cause?: { code?: string } };
  if (err?.name === "TimeoutError") return `keine Antwort innert ${TIMEOUT_MS / 1000} s`;
  const code = err?.cause?.code;
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "Adresse nicht auflösbar, Netz getrennt oder DNS blockiert";
  if (code === "ECONNREFUSED" || code === "ECONNRESET") return "Verbindung abgelehnt, eventuell Netzwerkfilter";
  return err?.message ?? String(e);
}
