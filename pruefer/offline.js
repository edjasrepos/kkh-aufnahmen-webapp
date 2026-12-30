// Läuft bei GitHub im Daten-Repo („Gottesdienst auswerten“): wertet ein Video aus kkh-eingang/video/ mit laptop/offline.js aus.
// node offline.js messen        Video holen, Ton für die App herausziehen, Pegel und Folien, Stellen zum Hören festlegen
// node offline.js hoeren TEIL   ein Drittel der Stellen erkennen
// node offline.js sammeln       alles zusammenfügen, die Adresse zum Abholen verschlossen ausgeben
// node offline.js aufraeumen    Video und Zwischenstände im Eingang löschen (erst wenn die Kapitel in der App stehen); der Ton in kkh-aufnahmen bleibt
// Danach macht kapitel.js weiter: Claude fragen, eintragen, löschen.
// AUFTRAG ist verschlossen (umschlag.js): { id, offenAn? }. Die Ausgaben sind öffentlich: nur Zahlen, nie Kennungen, Titel, Zeiten oder Text.
'use strict';
const fs = require('node:fs'), path = require('node:path'), { spawnSync } = require('node:child_process'), { Readable } = require('node:stream'), { pipeline } = require('node:stream/promises'), K = require('../kern.js'), U = require('./umschlag.js');
const e = process.env, TEILE = 3, host = e.R2_KONTO + '.eu.r2.cloudflarestorage.com', panne = t => Object.assign(new Error(t), { offen: true }), warte = ms => new Promise(f => setTimeout(f, ms));
// pfad liegt in kkh-eingang, mit „/“ davor nennt er den Speicher selbst
const adresse = (pfad, methode = 'GET', sek = 3600, dazu = []) => K.signiere({ host, id: e.R2_SCHLUESSEL_ID, geheim: e.R2_SCHLUESSEL }, pfad[0] === '/' ? pfad.slice(1) : 'kkh-eingang/' + pfad, { methode, sek, dazu });
async function ruf(methode, pfad, body, dazu) {
  for (let n = 1; ; n++) { let r = null; try { r = await fetch(await adresse(pfad, methode, 3600, dazu), { method: methode, body, signal: AbortSignal.timeout(600000) }); } catch (x) { /* unten neu versuchen */ } if (r && (r.ok || r.status === 404)) return r; if (n > 4) throw panne('Der Tonspeicher antwortet nicht.'); await warte(1000 * 2 ** n); }
}
const hole = async (pfad, ziel) => { const r = await ruf('GET', pfad); if (!r.ok) throw panne('Eine Datei fehlt im Tonspeicher.'); await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(ziel)); };
const bringe = (pfad, datei) => ruf('PUT', pfad, fs.readFileSync(datei));
const prog = (p, a) => { const r = spawnSync(p, a, { env: { PATH: e.PATH }, stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8', maxBuffer: 1e8 }); if (r.status !== 0) throw panne('Ein Hilfsprogramm ist gescheitert.'); return r.stdout; };
const laenge = f => parseFloat(prog('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f])) || 0;
// Die Fertig-Datei nennt Titel, Datum und Größe des Videos; ältere sind leer
function angaben(id, text) {
  const m = /^to(?:n|(\d))(\d{4})(\d\d)(\d\d)$/.exec(id), sonst = { name: `Klosterkirche Hennef ${m[4]}.${m[3]}.${m[2]} Gottesdienst${m[1] ? ' (' + m[1] + ')' : ''}`, bytes: 0 }; let x = null; try { x = JSON.parse(text); } catch (f) { /* leer */ }
  return { id, datum: `${m[2]}-${m[3]}-${m[4]}`, name: x && typeof x.name === 'string' && x.name.trim() ? x.name.trim().slice(0, 200) : sonst.name, bytes: x && Number.isInteger(x.bytes) ? x.bytes : 0 };
}
const lies = f => JSON.parse(fs.readFileSync(f, 'utf8'));

// Gleich lange Teile, damit alle Rechner etwa zugleich fertig sind
function teile(stellen, n = TEILE) {
  const g = Array.from({ length: n }, () => ({ sek: 0, l: [] })); for (const s of [...stellen].sort((a, b) => b[1] - b[0] - a[1] + a[0] || a[0] - b[0])) { const t = g.reduce((a, b) => b.sek < a.sek ? b : a); t.l.push(s); t.sek += s[1] - s[0]; } return g.map(t => t.l.sort((a, b) => a[0] - b[0]));
}
// Bei Musik und Stille erfindet die Erkennung immer dieselben Sätze
const erfunden = t => /^\W*(musik|applaus|vielen dank|das war'?s( für heute)?|bis zum nächsten mal|untertitel(ung)?\b.*|amara\.org.*|swr \d+|copyright.*|.*\bmediagroup\b.*|.*\bim auftrag (?:des|von) (?:wdr|zdf|ndr|swr|mdr|rbb|br|funk)\b.*)\W*$/i.test(t);
// Stücke ab 12 Sekunden mit Rede im Pegel, aber fast ohne Worte: noch einmal hören
function luecken(texte, a, b, werte) {
  const l = [], rede = (x, y) => { const w = werte.slice(Math.ceil(x / 2), Math.floor(y / 2)).filter(v => v !== null).sort((p, q) => p - q), m = w[w.length >> 1]; if (!w.length) return false; const s = w.map(v => Math.abs(v - m)).sort((p, q) => p - q)[w.length >> 1]; return m >= 28 && m < 55 && s >= 3; };
  const dazu = (x, y) => { if (y - x >= 12 && rede(x, y)) l.push([x, y]); }; let t = a;
  for (const [von, bis, text] of texte) { dazu(t, von); if (text.split(/\s+/).length < (bis - von) / 3) dazu(von, bis); t = Math.max(t, bis); } dazu(t, b); return l;
}
async function haupt(was, teil) {
  const { id, offenAn } = U.oeffne(e.AUFTRAG || '', e.ZUGANGSCODE || ''); if (!K.nurTon(id || '')) throw panne('Der Auftrag ist ungültig.');
  if (was === 'aufraeumen') { const l = ['video/' + id + '.webm', 'video/' + id + '.fertig', ...['ton.flac', 'mess.tgz', 'ergebnis.tgz', 'paket.tgz', 'tabelle.json', 'eingetragen.json', ...[1, 2, 3].map(n => 'versuch-' + n), ...[0, 1, 2].flatMap(n => ['frage-' + n + '.json', 'antwort-' + n + '.json']), ...Array.from({ length: TEILE }, (_, i) => 'teil-' + i + '.json')].map(n => 'arbeit/' + id + '/' + n)]; for (const n of l) await ruf('DELETE', n); for (const n of l) if ((await ruf('HEAD', n)).ok) throw panne('Nicht alles ließ sich löschen.'); console.log('Aufgeräumt'); return; }
  const OFF = require('../laptop/offline.js'), o = OFF.ordner(id), f = n => path.join(o, n), weg = 'arbeit/' + id + '/'; fs.mkdirSync(o, { recursive: true });
  if (was === 'messen') {
    const [, zwei, j, m, t] = /^to(?:n|(\d))(\d{4})(\d\d)(\d\d)$/.exec(id), video = path.join(o, `Aufnahme ${t}.${m}.${j}${zwei ? ' (' + zwei + ')' : ''}.webm`);
    let da = await ruf('GET', 'video/' + id + '.zwei'); if (!da.ok) da = await ruf('GET', 'video/' + id + '.fertig'); if (!da.ok) throw panne('Das Video ist noch nicht vollständig da.'); const g = angaben(id, await da.text());
    await hole('video/' + id + '.webm', video); console.log('Video geholt: ' + Math.round(fs.statSync(video).size / 1e6) + ' MB'); if (g.bytes && fs.statSync(video).size !== g.bytes) throw panne('Das Video ist nicht vollständig angekommen.');
    // Ton für die App, wie bei ton/ordner.ps1: AAC bleibt unverändert, anderes wird umgewandelt. In die App kommt er erst mit den Kapiteln (ton.js)
    const m4a = f('app.m4a'), aac = prog('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_name', '-of', 'csv=p=0', video]).trim() === 'aac';
    prog('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-i', video, '-map', '0:a:0', '-vn', ...(aac ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '128k']), '-map_metadata', '-1', '-map_chapters', '-1', '-movflags', '+faststart', '-f', 'ipod', m4a]);
    // Manche Videos aus Takeout nennen keine Länge, dann zählt das letzte Tonpaket
    const soll = laenge(video) || Math.max(0, ...prog('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', video]).trim().split('\n').slice(-50).map(x => parseFloat(x) || 0)), ab = Math.round(laenge(m4a) - soll);
    if (Math.abs(ab) > 10) { console.log('Unterschied: ' + ab + ' s'); throw panne('Video und Ton sind verschieden lang.'); } g.dauer = Math.floor(laenge(m4a)); delete g.bytes; fs.writeFileSync(f('gottesdienst.json'), JSON.stringify(g));
    if (!(await ruf('HEAD', '/' + K.tonDatei(id))).ok) { await bringe('ton/' + id + '.m4a', m4a); console.log('Ton für die App: ' + Math.round(fs.statSync(m4a).size / 1e6) + ' MB'); } fs.rmSync(m4a);
    const log = console.log, uhr = Date.now(); console.log = () => {}; try { await OFF.starte(video, true); } finally { console.log = log; } // nennt sonst Kennung und Titel
    const F = lies(f('folien.json')), T = lies(f('text.json')); console.log('Gemessen in ' + Math.round((Date.now() - uhr) / 1000) + ' s: ' + F.folien.length + ' Folienabschnitte' + (F.fehler ? ' (keine Bilder)' : '') + ', ' + T.stellen.length + ' Stellen mit ' + Math.round(T.stellen.reduce((n, x) => n + x[1] - x[0], 0) / 60) + ' min');
    prog('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-i', f('ton.wav'), '-c:a', 'flac', f('ton.flac')]); await bringe(weg + 'ton.flac', f('ton.flac'));
    const bilder = [...new Set(F.folien.map(q => 'bilder/' + String(q.bild).padStart(5, '0') + '.jpg'))].filter(n => fs.existsSync(f(n))); prog('tar', ['-czf', f('mess.tgz'), '-C', o, 'gottesdienst.json', 'pegel.json', 'folien.json', 'text.json', ...bilder]); await bringe(weg + 'mess.tgz', f('mess.tgz')); return;
  }
  await hole(weg + 'mess.tgz', f('mess.tgz')); prog('tar', ['-xzf', f('mess.tgz'), '-C', o]); const T = lies(f('text.json'));
  if (was === 'hoeren') {
    await hole(weg + 'ton.flac', f('ton.flac')); const mein = teile(T.stellen)[teil], werte = lies(f('pegel.json')), aus = { fertig: [], teile: [] }, uhr = Date.now(); let nach = 0;
    for (const [a, b] of mein) {
      const l = (await OFF.erkenne(f('ton.flac'), a, b, 'de', 'gut', o)).filter(x => !erfunden(x[2]));
      for (const [x, y] of luecken(l, a, b, werte)) { nach++; l.push(...(await OFF.erkenne(f('ton.flac'), x, y, 'de', 'gut', o)).filter(q => !erfunden(q[2]) && !l.some(v => v[2] === q[2]))); }
      aus.teile.push(...l.sort((x, y) => x[0] - y[0])); aus.fertig.push([a, b]); console.log('Stelle ' + aus.fertig.length + ' von ' + mein.length + ' fertig');
    }
    fs.writeFileSync(f('teil.json'), JSON.stringify(aus)); await bringe(weg + 'teil-' + teil + '.json', f('teil.json')); console.log('Dauer ' + Math.round((Date.now() - uhr) / 6000) / 10 + ' min, nachgehört: ' + nach); return;
  }
  if (was === 'sammeln') {
    for (let i = 0; i < TEILE; i++) { await hole(weg + 'teil-' + i + '.json', f('teil.json')); const x = lies(f('teil.json')); T.fertig.push(...x.fertig); T.teile.push(...x.teile); }
    T.teile.sort((x, y) => x[0] - y[0]); fs.writeFileSync(f('text.json'), JSON.stringify(T)); prog('tar', ['-czf', f('ergebnis.tgz'), '-C', o, 'gottesdienst.json', 'pegel.json', 'folien.json', 'text.json', ...(fs.existsSync(f('bilder')) ? ['bilder'] : [])]); await bringe(weg + 'ergebnis.tgz', f('ergebnis.tgz'));
    console.log('Fertig: ' + T.fertig.length + ' von ' + T.stellen.length + ' Stellen'); if (offenAn) console.log('VERSCHLOSSEN ' + U.verschliesse({ url: await adresse(weg + 'ergebnis.tgz', 'GET', 86400) }, offenAn)); return;
  }
  throw panne('Unbekannter Schritt.');
}
if (require.main === module) haupt(process.argv[2], +process.argv[3]).catch(x => { console.log('FEHLER: ' + (x.offen ? x.message : 'unerwartet')); process.exitCode = 1; }); // fremde Fehlertexte könnten die Kennung enthalten
module.exports = { teile, erfunden, luecken, angaben, adresse, ruf, hole, bringe, prog, panne, warte, lies, TEILE };
