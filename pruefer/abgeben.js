// Läuft bei Claude in der Cloud, im Paket von kapitel.js: einziger Rückweg zu GitHub, über befristete Adressen aus auftrag.json.
// node abgeben.js hoere 12:30-13:10 1:30:40-1:31:20:ru   Stellen noch einmal erkennen lassen („:ru“ für Russisch) und auf den Text warten
// node abgeben.js antwort                                 weiter auf den Text warten
// node abgeben.js pruefen                                 tabelle.json prüfen
// node abgeben.js tabelle                                 tabelle.json prüfen und abgeben; danach ist Schluss
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), K = require('../kern.js'), { pruefe } = require('../laptop/senden.js');
const HAUS = process.env.KKH_PAKET || path.join(__dirname, '../..'), TAKT = +process.env.KKH_TAKT || 10000, GEDULD = +process.env.KKH_GEDULD || 540000, HOECHSTENS = 600, MERK = path.join(HAUS, 'runde.json');
const lies = f => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')), warte = ms => new Promise(f => setTimeout(f, ms)), panne = t => Object.assign(new Error(t), { eigen: true });
async function netz(url, opt) { for (let n = 1; ; n++) { let r = null; try { r = await fetch(url, { ...opt, signal: AbortSignal.timeout(60000) }); } catch (e) { /* unten */ } if (r && (r.ok || r.status === 404)) return r; if (n > 5) throw panne('Der Speicher antwortet nicht' + (r ? ' (Fehler ' + r.status + ', vielleicht ist der Auftrag abgelaufen)' : '') + '.'); await warte(1000 * 2 ** n); } }
// „12:30-13:10“ oder „1:30:40-1:31:20:ru“ -> [von, bis, Sprache]
function stelle(t) {
  const m = /^([\d:]+?)-([\d:]+?)(?::(ru|de))?$/.exec(t), a = m && K.sekunden(m[1]), b = m && K.sekunden(m[2]); if (!m || a === null || b === null || b <= a || b - a > 180) throw panne('Keine gültige Stelle (höchstens 3 Minuten): ' + t); return [a, b, m[3] || 'de'];
}
async function antwort(auftrag, runde) {
  const bis = Date.now() + GEDULD; for (;;) { const r = await netz(auftrag.hoeren[runde].antwort); if (r.ok) return (await r.json()).map(s => '=== ' + K.zeit(s.von) + '–' + K.zeit(s.bis) + '\n' + (s.text.map(x => K.zeit(x[0]) + '–' + K.zeit(x[1]) + ' ' + x[2]).join('\n') || 'Nichts erkannt.')).join('\n'); if (Date.now() > bis) return 'Noch keine Antwort. Mit „antwort“ weiter warten.'; await warte(TAKT); }
}
// Verbrauch dieser Sitzung aus ihrem eigenen Verlauf, nur Zahlen: neu gelesen, aus dem Zwischenspeicher gelesen, geschrieben (Tokens). Die Schlussmeldung danach fehlt darin
function verbrauch(ordner = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects')) {
  try {
    const l = fs.readdirSync(ordner, { recursive: true }).filter(n => /\.jsonl$/.test(n)).map(n => path.join(ordner, n)), je = new Map(); // je Antwort stehen mehrere Zeilen mit derselben Kennung da
    for (const f of l) for (const z of fs.readFileSync(f, 'utf8').split('\n')) { if (!z.includes('"usage"')) continue; let m; try { m = JSON.parse(z).message; } catch (e) { continue; } if (m && m.id && m.usage) je.set(m.id, m.usage); }
    if (!je.size) return null; const n = { neu: 0, speicher: 0, aus: 0, antworten: je.size }; for (const u of je.values()) { n.neu += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0); n.speicher += u.cache_read_input_tokens || 0; n.aus += u.output_tokens || 0; } return n;
  } catch (e) { return null; }
}
async function los([was, ...r]) {
  const auftrag = lies(path.join(HAUS, 'auftrag.json')), runden = fs.existsSync(MERK) ? lies(MERK) : 0;
  if (was === 'antwort') { if (!runden) throw panne('Es wurde noch nichts gefragt.'); return antwort(auftrag, runden - 1); }
  if (was === 'hoere' && r.length) {
    const l = r.map(stelle); if (l.reduce((n, x) => n + x[1] - x[0], 0) > HOECHSTENS) throw panne('Zusammen höchstens 10 Minuten.'); if (runden >= auftrag.hoeren.length) throw panne('Mehr Runden gibt es nicht. Unklares bleibt „unsicher“.');
    await netz(auftrag.hoeren[runden].frage, { method: 'PUT', body: JSON.stringify(l) }); fs.writeFileSync(MERK, String(runden + 1)); return antwort(auftrag, runden);
  }
  if (was === 'pruefen' || was === 'tabelle') {
    const t = lies(path.join(HAUS, 'tabelle.json')), f = pruefe(t); if (!f.length && !t.gottesdienste[0].kapitel.length) f.push('Es stehen noch keine Kapitel darin.'); if (f.length) throw panne('NICHT ABGEGEBEN:\n' + f.join('\n')); const n = t.gottesdienste[0].kapitel.length;
    if (was === 'pruefen') return 'In Ordnung, ' + n + ' Einträge.'; await netz(auftrag.tabelle, { method: 'PUT', body: JSON.stringify({ ...t, verbrauch: verbrauch() }) }); return 'ABGEGEBEN: ' + n + ' Einträge. GitHub trägt sie ein.';
  }
  throw panne('Aufruf: node abgeben.js hoere VON-BIS[:ru] … | antwort | pruefen | tabelle');
}
module.exports = { stelle, verbrauch };
if (require.main === module) los(process.argv.slice(2)).then(t => console.log(t)).catch(e => { console.log(e.eigen ? e.message : 'FEHLER: ' + e.message); process.exitCode = 1; });
