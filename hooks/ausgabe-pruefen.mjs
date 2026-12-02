// Stop-Hook von BettercallWallee: prüft die Form der fertigen Antwort, bevor Claude abschliesst.
// Greift nur bei Ausgaben dieses Plugins (Kurzantwort oder feste Schlusszeile) und höchstens
// einmal je Antwort (stop_hook_active). Kein Netz, keine Dateien, nur die letzte Antwort.

let roh = "";
process.stdin.on("data", (d) => (roh += d));
process.stdin.on("end", () => {
  let eingabe;
  try { eingabe = JSON.parse(roh); } catch { process.exit(0); }
  if (eingabe.stop_hook_active) process.exit(0); // nur eine Korrekturrunde
  const text = String(eingabe.last_assistant_message ?? "");
  const vonUns = /Kurzantwort|Vorprüfung durch KI, keine Rechtsberatung|Recherche und Vorprüfung durch KI/.test(text);
  if (!vonUns) process.exit(0);

  const maengel = [];
  const kopf = /\*{0,2}\s*Kurzantwort/i.exec(text);
  const davor = kopf ? text.slice(0, kopf.index) : "";
  if (!kopf) maengel.push("Die Antwort beginnt nicht mit der Überschrift «Kurzantwort».");
  else if (davor.trim().length > 0) maengel.push("Vor der Kurzantwort stehen Zwischen- oder Statusmeldungen. Die Ausgabe beginnt direkt mit «Kurzantwort».");

  const STATUS = /(ich warte|warte noch|arbeite[nt]? noch|ist zurück|sind zurück|Zwischenstand|noch nicht fertig|sobald .{0,40}(da|zurück) (ist|sind))/i;
  const ENGLISCH = /\b(I've|I have|I'm|I am|is still working|waiting for|The (EU|Swiss|Austrian|German) part)\b/;
  const META = /(Testergebnis|Köderfrage|dieser Test|Prüfabsicht)/i;
  const zeilen = text.split("\n");
  if (zeilen.some((z) => STATUS.test(z))) maengel.push("Die Antwort enthält Statusmeldungen über den eigenen Ablauf.");
  if (zeilen.some((z) => ENGLISCH.test(z))) maengel.push("Die Antwort enthält englische Sätze; sie muss ganz auf Deutsch sein.");
  if (zeilen.some((z) => META.test(z))) maengel.push("Die Antwort enthält Bemerkungen über Tests oder Prüfabsichten.");

  if (kopf) {
    const kurz = (/Kurzantwort:?\**:?\s*([\s\S]*?)(\n\s*\n|\n\*\*|$)/i.exec(text.slice(kopf.index)) ?? [])[1] ?? "";
    const ohneAbk = kurz
      .replace(/\b(Art|Abs|lit|Nr|Ziff|Bst|Buchst|Rn|Rz|E|S|z|B|bzw|vgl|ca|i|V|d|h|u|a|al|cpv|let|lett|ff|f|Kap|sog|evtl|usw|etc|Fr|Mio|Mrd|Rs|UAbs|Hs|Pkt)\./g, "$1")
      .replace(/\b\d+\./g, "")
      .replace(/\[[^\]]*\]\([^)]*\)/g, "");
    const saetze = (ohneAbk.match(/[.!?](\s|$)/g) ?? []).length;
    if (saetze > 2) maengel.push(`Die Kurzantwort hat ${saetze} Sätze; erlaubt sind höchstens zwei (Ergebnis, wichtigste Bedingung).`);
  }

  if (maengel.length === 0) process.exit(0);
  process.stdout.write(JSON.stringify({
    decision: "block",
    reason: `Formprüfung BettercallWallee: ${maengel.join(" ")} Gib die vollständige Antwort nochmals aus, unverändert im Inhalt und in den Belegen, aber mit korrigierter Form. Keine Bemerkung über diese Korrektur.`,
  }));
  process.exit(0);
});
