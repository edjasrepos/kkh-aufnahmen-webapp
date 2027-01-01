// Läuft auf dem Laptop: macht aus der fertigen Tabelle den Kapiteltext für die YouTube-Beschreibung. Ändert bei YouTube nichts.
// node youtube.js stand/ID.json   schreibt stand/ID-youtube.txt und zeigt den Text samt Hinweisen
// YouTube verlangt: Beginn bei 0:00, mindestens drei Kapitel, jedes mindestens 10 Sekunden lang, höchstens 5000 Zeichen, keine spitzen Klammern.
'use strict';
const fs = require('node:fs'), K = require('../kern.js');
const NAME = { 'Weitere Lieder': 'Lied', 'Psalm/Lesung': 'Lesung', 'Begrüßung/Einleitung': 'Begrüßung', 'Gebet/Abschluss': 'Gebet', 'Gedichte/Anspiele': 'Gedicht', 'Abendmahl/Taufe/Segnung': 'Abendmahl' };
// Kurz schreiben, aber so, dass die App beim Abgleich dieselbe Art wiedererkennt
function zeile(k, predigt) {
  const name = k.kat === 'Predigt' ? predigt : NAME[k.kat] || k.kat, titel = (k.kat === 'Predigt' ? K.ohneNummer : String)(k.titel || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim(); if (!titel || titel === name) return name;
  const passt = s => { const x = K.erkenne(s); return K.kategorie(x.art) === k.kat; };
  if (k.kat === 'Predigt' || (K.MUSIK.includes(k.kat) && !/^G[BL] \d/.test(titel))) return name + ': ' + titel;
  return passt(titel) ? titel : name + ': ' + titel;
}
function youtube(g) {
  const hinweise = [], l = g.kapitel.map(k => ({ ...k, t: K.sekunden(k.von) })), n = new Set(l.filter(k => k.kat === 'Predigt' && !/\(Fortsetzung\)/.test(k.titel || ''))); let nr = 0;
  const alle = l.map(k => { if (n.has(k)) nr++; return { ...k, text: zeile(k, 'Predigt ' + (k.nr || Math.max(1, nr))) }; }), raus = k => { alle.splice(alle.indexOf(k), 1); hinweise.push('Ausgelassen, für YouTube zu kurz: ' + K.zeit(k.t) + ' ' + k.text); };
  for (let i = 0; i < alle.length - 1;) { const [x, y] = [alle[i], alle[i + 1]]; if (y.t - x.t >= 10) i++; else raus(y.titel || !x.titel ? x : y); if (i && alle[i] && alle[i].t - alle[i - 1].t < 10) i--; }
  if (alle.length && alle[0].t > 0) { if (alle[0].t < 60) alle[0].t = 0; else alle.unshift({ t: 0, text: 'Beginn der Übertragung' }); } // erstes Kapitel muss bei 0:00 stehen
  if (alle.length > 1 && g.dauer && g.dauer - alle[alle.length - 1].t < 10) raus(alle[alle.length - 1]);
  const text = alle.map(k => K.zeit(k.t) + ' ' + k.text).join('\n');
  for (const k of alle) if (k.unsicher) hinweise.push('Unsicher, bitte prüfen: ' + K.zeit(k.t) + ' ' + k.text); else if (k.kat && !k.titel && K.MUSIK.includes(k.kat)) hinweise.push('Titel fehlt: ' + K.zeit(k.t) + ' ' + k.text);
  if (alle.length < 3) hinweise.push('Weniger als drei Kapitel: YouTube zeigt sie nicht an.'); if (text.length > 4800) hinweise.push('Sehr lang: Die Beschreibung darf höchstens 5000 Zeichen haben.');
  return { text, hinweise };
}
if (require.main === module) {
  const datei = process.argv[2]; if (!datei) { console.log('Aufruf: node youtube.js stand/ID.json'); process.exit(1); }
  const { text, hinweise } = youtube(JSON.parse(fs.readFileSync(datei, 'utf8').replace(/^\uFEFF/, '')).gottesdienste[0]), ziel = datei.replace(/\.json$/i, '') + '-youtube.txt';
  fs.writeFileSync(ziel, text + '\n'); console.log(text + '\n\nDATEI: ' + ziel + (hinweise.length ? '\n' + hinweise.join('\n') : ''));
}
module.exports = youtube;
