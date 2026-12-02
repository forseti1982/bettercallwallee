// Kurzbezeichnungen von EU-Rechtsakten. Eigenes Modul ohne Netzzugriff, damit auch die
// rein lokale Zitaterkennung (zitate.ts) es verwenden darf.

/**
 * Gebräuchliche Kurzbezeichnungen. Jede CELEX ist am 02.12.2026 an CELLAR geprüft
 * (Abruf 200, Titel stimmt). PSD3 und PSR fehlen: Endfassung im Amtsblatt nicht nachgewiesen.
 */
export const EU_KURZ: Record<string, string> = {
  DSGVO: "32016R0679", GDPR: "32016R0679", RGPD: "32016R0679",
  PSD2: "32015L2366", DSP2: "32015L2366", ZDRL: "32015L2366",
  IFR: "32015R0751", "INTERCHANGE-VO": "32015R0751",
  EMD2: "32009L0110", "E-GELD-RL": "32009L0110",
  "INSTANT-PAYMENTS-VO": "32024R0886", IPR: "32024R0886",
  "SEPA-VO": "32012R0260",
  CBPR: "32021R1230",
  AMLR: "32024R1624", "AMLA-VO": "32024R1620", AMLD6: "32024L1640",
  TFR: "32023R1113", "GELDTRANSFER-VO": "32023R1113",
  MICA: "32023R1114", DORA: "32022R2554",
  // Kollisionsrecht, Zuständigkeit, Verbraucher- und Digitalrecht (geprüft 02.12.2026, Titel im Dokument)
  "ROM I": "32008R0593", "ROM-I": "32008R0593", "ROM-I-VO": "32008R0593",
  "ROM II": "32007R0864", "ROM-II": "32007R0864", "ROM-II-VO": "32007R0864",
  "BRÜSSEL IA": "32012R1215", "BRÜSSEL-IA": "32012R1215", EUGVVO: "32012R1215",
  EIDAS: "32014R0910",
  "KLAUSEL-RL": "31993L0013", "KLAUSELRICHTLINIE": "31993L0013",
  "VERBRAUCHERRECHTE-RL": "32011L0083", VRRL: "32011L0083",
  "DIGITALE-INHALTE-RL": "32019L0770",
  DSA: "32022R2065", DMA: "32022R1925",
  // Technische Regulierungsstandards zur starken Kundenauthentifizierung, Delegierte VO (EU) 2018/389 (geprüft 02.12.2026)
  "RTS-SCA": "32018R0389", "RTS SCA": "32018R0389", "SCA-RTS": "32018R0389",
};

/** Kurzbezeichnung nachschlagen, unabhängig von Gross-/Kleinschreibung, Leerzeichen, Bindestrich und «-VO»-Zusatz. */
export function euKurz(name: string): string | undefined {
  const k = name.trim().toUpperCase().replace(/\s+/g, " ");
  const varianten = [k, k.replace(/[-\s]VO$/, ""), k.replace(/ /g, "-"), k.replace(/-/g, " "), k.replace(/[-\s]VO$/, "").replace(/ /g, "-")];
  for (const v of varianten) if (EU_KURZ[v]) return EU_KURZ[v];
  return undefined;
}
