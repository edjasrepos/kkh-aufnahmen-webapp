// Läuft auf dem Laptop: wertet ein Gottesdienst-Video direkt aus der Datei aus, ohne Chrome und ohne Internet. Das Video wird nur gelesen.
// node offline.js einrichten              Spracherkennung (whisper.cpp) und Sprachmodelle einmal holen und die Geschwindigkeit messen
// node offline.js starte "Video"          erst Ton, Pegel und Folien, dann Text nur an Übergängen (Pause, Gesang/Rede, Folienwechsel); geht nach einer Unterbrechung dort weiter
// node offline.js naechster "Ordner"      das jüngste Video vor dem 23.03.2023, das noch keine Kapitel hat
// node offline.js ID stand                wie weit es ist
// node offline.js ID ueberblick [a b]     je Minute eine Zeile: Pegel, Streuung, Folie, Textanfang; darunter die auffälligen Stellen
// node offline.js ID folien [a b]         Blätter mit je 9 verschiedenen Folien als Bild, dazu wann sie zu sehen waren
// node offline.js ID bei 12:30 [45:10 …]  alles um einen Übergang: Pegel alle 2 Sekunden, Folie, Text
// node offline.js ID text a b             der erkannte Text
// node offline.js ID hoere a b [ru]       eine Stelle noch einmal mit dem besten Modell erkennen
// node offline.js ID bild 12:30           das Bild zu dieser Zeit groß
// node offline.js ID aufraeumen           Ton und Bilder löschen, Text und Messwerte bleiben
// Zeiten: 1:02:03, 12:30 oder Sekunden. Alles liegt in C:\dev\ai\KKH-Offline\ID (KKH_OFFLINE), nichts davon verlässt den Rechner.
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm'), crypto = require('node:crypto'), { spawn } = require('node:child_process'), K = require('../kern.js'), { lies } = require('./gottesdienst.js');
const HAUS = process.env.KKH_OFFLINE || path.join(__dirname, '../../../KKH-Offline'), WH = path.join(HAUS, 'whisper'), WIN = process.platform === 'win32', RATE = 16000, SCHRITT = 5, B = 320, H = 180;
const PROGRAMM = { url: 'https://github.com/ggml-org/whisper.cpp/releases/download/v1.9.0/whisper-bin-x64.zip', art: 'sha256', summe: '00c4304b6be363a224a4b69829df49009f74131df8c3ce6a5878b89a11cd26ef' };
const HF = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/', MODELLE = { gut: { datei: 'ggml-large-v3-turbo-q5_0.bin', art: 'sha1', summe: 'e050f7970618a659205450ad97eb95a18d69c9ee' }, schnell: { datei: 'ggml-small.bin', art: 'sha1', summe: '55356645c2b361a969dfd0ef2c5a50d530afd8d5' } };
const panne = t => Object.assign(new Error(t), { eigen: true }), json = (f, sonst) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return sonst; } }, da = f => fs.existsSync(f);
const sichere = (f, x) => { fs.writeFileSync(f + '.neu', JSON.stringify(x)); fs.renameSync(f + '.neu', f); };
const sek = s => { if (/^\d+$/.test(s)) return +s; const x = K.sekunden(String(s)); if (x === null) throw panne('Das ist keine Zeit: ' + s); return x; };
function finde(name) {
  const extra = WIN ? [path.join(process.env.LOCALAPPDATA || '', 'Microsoft/WinGet/Links')] : []; for (const o of [...(process.env.PATH || '').split(path.delimiter), ...extra]) { const f = path.join(o, name + (WIN ? '.exe' : '')); if (o && da(f)) return f; }
  if (WIN) try { const p = path.join(process.env.LOCALAPPDATA, 'Microsoft/WinGet/Packages'); for (const f of fs.readdirSync(p, { recursive: true })) if (path.basename(f).toLowerCase() === name + '.exe') return path.join(p, f); } catch (e) { /* dann fehlt es */ }
  throw panne(name + ' fehlt. Bitte „1 Einrichten“ aus dem Ordner KKH-Ton-Skript starten.');
}
// Mit niedriger Priorität, damit KKH Live daneben immer Vorrang hat. roh(stück) bekommt die Ausgabe
function lauf(prog, args, roh) {
  return new Promise((gut, schlecht) => {
    const p = spawn(prog, args, { stdio: ['ignore', roh ? 'pipe' : 'ignore', 'pipe'], windowsHide: true }); let f = ''; try { os.setPriority(p.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) { /* dann normal */ }
    if (roh) p.stdout.on('data', roh); p.stderr.on('data', x => { f = (f + x).slice(-2000); }); p.on('error', schlecht); p.on('close', c => c === 0 ? gut(f) : schlecht(panne(path.basename(prog) + ' ist gescheitert: ' + (f.trim().split('\n').pop() || 'Code ' + c))));
  });
}
// Dieselbe Rechnung wie bei KKH Live: live.js wird ohne Browser geladen und bekommt die Pegelwerte
function messwerk(werte) {
  const w = { OffscreenCanvas: class { getContext() { return {}; } }, performance, setTimeout, clearTimeout, document: {} }; w.window = w; vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'live.js'), 'utf8'), w);
  werte.forEach((x, i) => { if (x !== null) w.KKH.S.pegel.set(i, [x]); }); return w.KKH;
}

// ---------- Auswerten ----------
async function pegel(wav) { // je 2 Sekunden der mittlere Wert aus Blöcken von 85 ms
  const werte = [], n = Math.round(RATE * 4096 / 48000); let rest = Buffer.alloc(0), kopf = true, i = 0, q = 0, z = 0, b = 0, l = []; const zu = () => { if (l.length) werte[b] = Math.round(l.sort((x, y) => x - y)[l.length >> 1] * 10) / 10; l = []; };
  for await (const x of fs.createReadStream(wav, { highWaterMark: 1 << 20 })) {
    let d = rest.length ? Buffer.concat([rest, x]) : x; if (kopf) { const p = d.indexOf('data', 12, 'latin1'); if (p < 0) throw panne('Der herausgezogene Ton ist unlesbar.'); d = d.subarray(p + 8); kopf = false; }
    const g = d.length - d.length % 2; for (let o = 0; o < g; o += 2) { const s = d.readInt16LE(o) / 32768; q += s * s; i++; if (++z === n) { const c = Math.floor((i - 1) / RATE / 2); if (c !== b) { zu(); b = c; } l.push(-10 * Math.log10(q / n + 1e-12)); q = z = 0; } } rest = Buffer.from(d.subarray(g));
  }
  zu(); return Array.from(werte, x => x === undefined ? null : x);
}
// Unterscheiden sich mehr als „ab“ Bildpunkte deutlich (um mehr als „um“)?
const anders = (a, b, ab, um = 40) => { for (let i = 0, n = 0; i < a.length; i++) if ((a[i] > b[i] ? a[i] - b[i] : b[i] - a[i]) > um && ++n > ab) return true; return false; };
function einteilung(bilder, ab, um) {
  const laeufe = [], sorten = []; for (let i = 0; i < bilder.length; i++) { const l = laeufe[laeufe.length - 1]; if (l && !anders(bilder[i], bilder[l.a], ab, um)) l.n++; else laeufe.push({ a: i, n: 1 }); }
  const r = []; for (const l of laeufe) { if (l.n < 2 && laeufe.length > 1) continue; let nr = sorten.findIndex(s => !anders(bilder[s], bilder[l.a], ab, um)); if (nr < 0) nr = sorten.push(l.a) - 1; const v = r[r.length - 1]; if (v && v.nr === nr + 1) v.bis = (l.a + l.n) * SCHRITT; else r.push({ nr: nr + 1, von: l.a * SCHRITT, bis: (l.a + l.n) * SCHRITT, bild: l.a + (l.n >> 1) + 1 }); } // einzelne Bilder sind Überblendungen; gelesen wird das Bild aus der Mitte, denn das erste kann noch in der Überblendung liegen
  return r;
}
function folien(bilder) {
  const stufen = [20, 120, 600, 15000], unruhe = (ab, um) => { let n = 0; for (let i = 1; i < bilder.length; i++) if (anders(bilder[i], bilder[i - 1], ab, um)) n++; return n / bilder.length; }, ab = stufen.find(s => bilder.length < 20 || unruhe(s) < .2) || stufen[3], r = einteilung(bilder, ab); // rauscht das Video, gröber vergleichen
  // Eine einzige andere Ziffer („Liederschatz 125“, dann „126“) ändert nur 7 bis 20 Punkte. Der feine Vergleich gilt nur, solange er nicht im Rauschen untergeht: Dann gäbe es viel mehr Abschnitte
  if (ab === 20 && unruhe(4, 25) < .1) { const fein = einteilung(bilder, 4, 25); if (fein.length <= r.length + 12) return { grob: false, folien: fein }; } return { grob: ab > 120, folien: r };
}
// Nur die Schlüsselbilder, ohne das Video zu entpacken: Sekunden statt einer halben Stunde (-skip_frame wirkt bei VP9 nicht). Liegen sie zu weit auseinander oder geht es schief: null, dann wie bisher aus dem ganzen Video
const dicht = (zeiten, hoechstens = 6) => zeiten.length > 1 && zeiten[0] <= hoechstens && zeiten.every((z, i) => Number.isFinite(z) && (!i || z - zeiten[i - 1] <= hoechstens));
async function schluesselbilder(video, ziel) {
  try {
    await lauf(finde('ffmpeg'), ['-v', 'error', '-nostdin', '-y', '-i', video, '-map', '0:v:0', '-c', 'copy', '-bsf:v', 'noise=drop=not(key)', '-f', 'matroska', ziel]); let t = '';
    await lauf(finde('ffprobe'), ['-v', 'error', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', ziel], x => { t += x; }); if (dicht(t.trim().split(/\s+/).map(parseFloat))) return ziel;
  } catch (e) { /* dann das ganze Video */ }
  return null;
}
async function bilder(video, ordner) {
  const mkv = path.join(ordner, 'schluessel.mkv'); try { return await bilderAus(await schluesselbilder(video, mkv), video, ordner); } finally { fs.rmSync(mkv, { force: true }); }
}
async function bilderAus(schluessel, video, ordner) {
  const ziel = path.join(ordner, 'bilder'); fs.rmSync(ziel, { recursive: true, force: true }); fs.mkdirSync(ziel, { recursive: true }); const l = []; let rest = Buffer.alloc(0);
  const f = `[0:v:0]fps=1/${SCHRITT}:start_time=0:round=near,split[a][b];[a]scale=${B}:${H},format=gray[k];[b]scale=960:-2[g]`; // nur Schlüsselbilder: viel schneller, auf etwa 5 Sekunden genau
  await lauf(finde('ffmpeg'), ['-v', 'error', '-nostdin', '-y', ...(schluessel ? ['-i', schluessel] : ['-skip_frame', 'nokey', '-i', video]), '-filter_complex', f, '-map', '[g]', '-q:v', '4', path.join(ziel, '%05d.jpg'), '-map', '[k]', '-f', 'rawvideo', 'pipe:1'], x => { rest = rest.length ? Buffer.concat([rest, x]) : x; while (rest.length >= B * H) { l.push(Buffer.from(rest.subarray(0, B * H))); rest = rest.subarray(B * H); } });
  return folien(l);
}
const cli = () => { if (process.env.WHISPER) return process.env.WHISPER; const eigen = path.join(WH, 'eigen/whisper-cli.exe'); if (da(eigen)) return eigen; const f = path.join(WH, 'Release/whisper-cli.exe'); // eigen: für Prozessoren ohne AVX2 selbst übersetzt
  if (!da(f)) throw panne('Die Spracherkennung fehlt: node offline.js einrichten'); return f; };
function modell(welches) { const e = json(path.join(WH, 'einstellung.json'), {}), m = MODELLE[e[welches] || 'gut'], f = process.env.WHISPER_MODELL || path.join(WH, m.datei); if (!da(f)) throw panne('Das Sprachmodell fehlt: node offline.js einrichten'); return f; }
// Ein Stück erkennen: [[von, bis, text], …] in Sekunden ab Beginn des Gottesdienstes
async function erkenne(wav, a, b, sprache, welches, ordner) {
  const stueck = path.join(ordner, 'stueck-' + process.pid), raus = stueck + '.json';
  try {
    await lauf(finde('ffmpeg'), ['-v', 'error', '-nostdin', '-y', '-ss', String(a), '-t', String(b - a), '-i', wav, '-af', 'dynaudnorm', '-ar', String(RATE), '-ac', '1', stueck + '.wav']);
    await lauf(cli(), ['-m', modell(welches), '-f', stueck + '.wav', '-l', sprache, '-t', String(os.cpus().length > 4 ? Math.floor(os.cpus().length / 2) : os.cpus().length), ...(welches === 'text' || welches === 'kurz' ? ['-bs', '1', '-bo', '1'] : []), ...(welches === 'kurz' ? ['-nf'] : []), '-mc', '0', '-sns', '-np', '-oj', '-of', stueck]); if (!da(raus)) throw panne('Die Spracherkennung hat nichts geliefert.');
    const l = []; for (const s of JSON.parse(fs.readFileSync(raus).toString('utf8')).transcription) { const t = s.text.trim(), v = l[l.length - 1]; if (!t || /^[\s[(*♪].*[\])*♪]$/.test(t)) continue; const von = Math.round(a + s.offsets.from / 1000), bis = Math.round(Math.min(b, a + s.offsets.to / 1000)); if (v && v[2] === t) { v[1] = bis; v[3] = (v[3] || 1) + 1; } else l.push([von, bis, t]); } // „[Musik]“ weg; Wiederholungen zusammenfassen, bei Gesang erfindet die Erkennung sie gern
    return l;
  } finally { for (const e of ['.wav', '.json']) fs.rmSync(stueck + e, { force: true }); }
}
// Nur hier lohnt sich die langsame Spracherkennung: um Pausen, um Wechsel zwischen Gesang (laut und gleichmäßig) und Rede und um Folienwechsel. Lange Reden bleiben aus, von Liedern werden nur die Ränder gehört: Titel stehen meist auf der Folie, sonst hilft hoere.
// gruendlich (bei GitHub): auch die letzten 2½ Minuten langer Reden, dort folgt auf die Predigt oft noch ein Gebet
function hoerstellen(werte, folien, dauer, gruendlich) {
  const mitte = l => [...l].sort((x, y) => x - y)[l.length >> 1], r = [], dazu = (a, b) => { a = Math.max(0, a); b = Math.min(dauer, b); if (b - a >= 2) r.push([a, b]); }; let pause = null;
  const art = werte.map((_, i) => { const l = werte.slice(Math.max(0, i - 10), i + 11).filter(w => w !== null); if (!l.length) return '-'; const m = mitte(l); return m >= 60 ? '-' : m <= 29 && mitte(l.map(w => Math.abs(w - m))) <= 4 ? 'G' : 'R'; });
  for (let i = 0; i <= werte.length; i++) { const still = i < werte.length && (werte[i] === null || werte[i] >= 60); if (still) { if (pause === null) pause = i; } else if (pause !== null) { if (i - pause >= 4) { if (pause) dazu(pause * 2 - 25, pause * 2 + 4); if (i < werte.length) dazu(i * 2 - 4, i * 2 + 40); } pause = null; } }
  const laeufe = []; art.forEach((x, i) => { const l = laeufe[laeufe.length - 1]; if (l && l.x === x) l.n++; else laeufe.push({ x, a: i, n: 1 }); });
  let vor = null; for (const l of laeufe) { if (l.n < 10) continue; if (vor && vor !== l.x && l.x !== '-' && vor !== '-') dazu(l.a * 2 - 30, l.a * 2 + 35); vor = l.x; } // kurze Läufe sind Schwankungen
  folien.slice(1).forEach(q => dazu(q.von - 25, q.von + 20));
  if (gruendlich) { let a = null, still = 0; for (let i = 0; i <= art.length; i++) { if (i < art.length && art[i] === 'R') { if (a === null) a = i; still = 0; } else if (a !== null && (++still > 8 || i === art.length)) { const e = i - still + 1; if (e - a >= 150) dazu(e * 2 - 150, e * 2); a = null; still = 0; } } }
  const z = [], innen = []; for (const l of laeufe) if (l.x === 'G' && l.n >= 20) innen.push([l.a * 2 + 8, (l.a + l.n) * 2 - 8]);
  for (const [a, b] of r.sort((x, y) => x[0] - y[0])) { const v = z[z.length - 1]; if (v && a <= v[1] + 5) v[1] = Math.max(v[1], b); else z.push([a, b]); }
  return innen.reduce((l, [a, b]) => l.flatMap(([c, d]) => d <= a || c >= b ? [[c, d]] : [[c, Math.min(d, a)], [Math.max(c, b), d]].filter(q => q[1] - q[0] >= 4)), z);
}
function sperre(ordner) { // nie zweimal zugleich
  const f = path.join(ordner, 'laeuft'), p = +(da(f) && fs.readFileSync(f, 'utf8')); if (p && p !== process.pid) { let lebt = true; try { process.kill(p, 0); } catch (e) { lebt = e.code === 'EPERM'; } if (lebt) throw panne('Läuft schon.'); }
  fs.writeFileSync(f, String(process.pid)); process.on('exit', () => fs.rmSync(f, { force: true }));
}
async function starte(video, nurMessen) {
  const g = lies(video); if (!g) throw panne('Im Dateinamen fehlt das Datum (TT.MM.JJJJ).'); if (!da(video)) throw panne('Nicht gefunden: ' + video);
  const o = path.join(HAUS, g.id), f = n => path.join(o, n), wav = f('ton.wav'); fs.mkdirSync(o, { recursive: true }); sperre(o); console.log(g.id + ' | ' + g.datum + ' | ' + g.titel); const uhr = Date.now(), min = () => Math.round((Date.now() - uhr) / 6000) / 10 + ' min';
  const ton = async () => { if (!da(wav)) { await lauf(finde('ffmpeg'), ['-v', 'error', '-nostdin', '-y', '-i', video, '-map', '0:a:0', '-vn', '-af', 'aresample=async=1:first_pts=0', '-ar', String(RATE), '-ac', '1', '-c:a', 'pcm_s16le', '-f', 'wav', f('ton.teil')]); fs.renameSync(f('ton.teil'), wav); } if (!da(f('pegel.json'))) sichere(f('pegel.json'), await pegel(wav)); console.log('Ton gemessen nach ' + min()); };
  const bild = async () => { if (da(f('folien.json')) && da(f('bilder'))) return; try { sichere(f('folien.json'), await bilder(video, o)); } catch (e) { sichere(f('folien.json'), { folien: [], fehler: e.message }); console.log('Keine Bilder: ' + e.message); } console.log('Folien erfasst nach ' + min()); };
  await Promise.all([ton(), bild()]); const werte = json(f('pegel.json')), t = json(f('text.json'), { fertig: [], teile: [] }), alle = hoerstellen(werte, json(f('folien.json')).folien, werte.length * 2, nurMessen), offen = alle.filter(x => !t.fertig.some(y => y[0] <= x[0] && y[1] >= x[1]));
  t.stellen = alle; sichere(f('text.json'), t); console.log('Text an ' + alle.length + ' Stellen, zusammen ' + K.zeit(alle.reduce((n, x) => n + x[1] - x[0], 0)) + ' von ' + K.zeit(werte.length * 2) + (offen.length < alle.length ? ', noch offen: ' + offen.length : '')); if (nurMessen) return;
  for (const [a, b] of offen) { t.teile.push(...await erkenne(wav, a, b, 'de', 'text', o)); t.teile.sort((x, y) => x[0] - y[0]); t.fertig.push([a, b]); sichere(f('text.json'), t); console.log('Text ' + K.zeit(a) + '–' + K.zeit(b) + ' nach ' + min()); }
  console.log('FERTIG nach ' + min());
}

// ---------- Auskunft ----------
function oeffne(id) {
  const o = path.join(HAUS, id), f = n => path.join(o, n), werte = json(f('pegel.json')); if (!werte) throw panne('Noch nichts gemessen: node offline.js starte "Video"');
  const F = json(f('folien.json'), { folien: [] }), T = json(f('text.json'), { fertig: [], teile: [], stellen: [] }), M = messwerk(werte); return { o, f, werte, F, T, M, dauer: werte.length * 2 };
}
const satz = x => K.zeit(x[0]) + '–' + K.zeit(x[1]) + ' ' + x[2] + (x[3] ? ' (' + x[3] + '-mal gleich)' : ''), zwischen = (l, a, b) => l.filter(x => x[1] > a && x[0] < b);
function ueberblick(x, a, b) {
  const mitte = l => l.sort((p, q) => p - q)[l.length >> 1], z = ['Minute | Pegel ± Streuung | Folie | Textanfang'];
  for (let t = Math.floor(a / 60) * 60; t < b; t += 60) { const l = x.werte.slice(t / 2, t / 2 + 30).filter(w => w !== null), m = l.length ? Math.min(99, Math.max(0, Math.round(mitte([...l])))) : null, s = l.length ? Math.round(mitte(l.map(w => Math.abs(w - m)))) : 0, F = x.F.folien.filter(q => q.bis > t && q.von < t + 60).map(q => q.nr), w = x.T.teile.filter(q => q[0] >= t && q[0] < t + 60).map(q => q[2]).join(' ').split(/\s+/).slice(0, 9).join(' '); z.push(K.zeit(t) + ' | ' + (m === null ? 'x' : m + '±' + s) + ' | ' + (F.length ? 'F' + F.join(' F') : '-') + ' | ' + (w || (x.T.fertig.some(q => q[1] > t && q[0] < t + 60) ? '' : '(nicht gehört)'))); }
  return z.join('\n') + '\nAuffällige Stellen: ' + x.M.stellen(a, b).join('; ') + (x.F.grob ? '\nAchtung: unruhiges Bild, kleine Folienwechsel (nur eine andere Nummer) können fehlen. Bei Liedern mit bild nachsehen.' : '');
}
async function blaetter(x, a, b) {
  const sicht = x.F.folien.filter(q => q.bis > a && q.von < b), nrn = [...new Set(sicht.map(q => q.nr))], z = []; if (!da(x.f('bilder'))) return 'Keine Bilder da.';
  for (let i = 0; i < nrn.length; i += 9) {
    const teil = nrn.slice(i, i + 9), tmp = x.f('blatt-tmp'), ziel = x.f('blatt-' + teil[0] + '-' + teil[teil.length - 1] + '.jpg'); fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp);
    teil.forEach((n, j) => fs.copyFileSync(x.f('bilder/' + String(x.F.folien.find(q => q.nr === n).bild).padStart(5, '0') + '.jpg'), path.join(tmp, (j + 1) + '.jpg')));
    await lauf(finde('ffmpeg'), ['-v', 'error', '-nostdin', '-y', '-i', path.join(tmp, '%d.jpg'), '-vf', 'scale=512:288:force_original_aspect_ratio=decrease,pad=512:288:(ow-iw)/2:(oh-ih)/2,tile=3x3:padding=6:color=red', '-frames:v', '1', '-q:v', '3', ziel]); fs.rmSync(tmp, { recursive: true, force: true }); z.push(ziel + '  (je Reihe von links: ' + teil.map(n => 'F' + n).join(' ') + ')');
  }
  return z.join('\n') + '\n' + nrn.map(n => 'F' + n + ': ' + sicht.filter(q => q.nr === n).map(q => K.zeit(q.von) + '–' + K.zeit(q.bis)).join(', ')).join('\n');
}
const nachgehoert = x => json(x.f('nachgehoert.json'), []);
function bei(x, t) { const a = Math.max(0, t - 60), b = Math.min(x.dauer, t + 60); return '=== ' + K.zeit(t) + '\nPegel ' + x.M.pegel([[a, b]])[0] + '\nFolien: ' + (x.F.folien.filter(q => q.bis > a && q.von < b).map(q => 'F' + q.nr + ' ' + K.zeit(q.von) + '–' + K.zeit(q.bis)).join(', ') || '-') + '\n' + [...zwischen(x.T.teile, a, b), ...zwischen(nachgehoert(x), a, b).map(q => [q[0], q[1], 'nachgehört: ' + q[2], q[3]])].map(satz).join('\n'); }

// ---------- Einrichten ----------
async function holeDatei(was, ziel, name) {
  const pruef = async f => { const h = crypto.createHash(was.art); for await (const x of fs.createReadStream(f)) h.update(x); return h.digest('hex') === was.summe; }; if (da(ziel) && await pruef(ziel)) return console.log(name + ': schon da');
  console.log(name + ' wird geladen …'); const r = await fetch(was.url); if (!r.ok) throw panne(name + ': Der Server antwortet mit ' + r.status + '.'); await require('node:stream/promises').pipeline(require('node:stream').Readable.fromWeb(r.body), fs.createWriteStream(ziel + '.teil'));
  if (!await pruef(ziel + '.teil')) { fs.rmSync(ziel + '.teil'); throw panne(name + ': Die Prüfsumme stimmt nicht. Bitte noch einmal starten.'); } fs.renameSync(ziel + '.teil', ziel);
}
async function einrichten() {
  if (!WIN) throw panne('Einrichten geht nur unter Windows.'); fs.mkdirSync(WH, { recursive: true }); finde('ffmpeg'); const zip = path.join(WH, 'whisper.zip');
  await holeDatei(PROGRAMM, zip, 'Spracherkennung (5 MB)'); await lauf(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32/tar.exe'), ['-xf', zip, '-C', WH]);
  const m = MODELLE.gut; await holeDatei({ ...m, url: HF + m.datei }, path.join(WH, m.datei), 'Gutes Sprachmodell (550 MB)');
  const probe = path.join(WH, 'probe.wav'); await lauf(finde('ffmpeg'), ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'anoisesrc=d=120:a=0.05:r=16000', probe]); const uhr = Date.now(); await erkenne(probe, 0, 120, 'de', 'gut', WH); fs.rmSync(probe);
  const faktor = 120000 / (Date.now() - uhr), text = faktor >= 1.5 ? 'gut' : 'schnell', hoere = faktor >= .3 ? 'gut' : 'schnell'; if (text === 'schnell') { const s = MODELLE.schnell; await holeDatei({ ...s, url: HF + s.datei }, path.join(WH, s.datei), 'Schnelles Sprachmodell (470 MB)'); }
  sichere(path.join(WH, 'einstellung.json'), { text, hoere, faktor }); console.log('EINGERICHTET: Das gute Modell ist ' + faktor.toFixed(1) + '-mal so schnell wie die Aufnahme. ' + (text === 'gut' ? 'Es wird für alles benutzt.' : 'Für den ganzen Text wird das schnelle benutzt, für einzelne Stellen (hoere) ' + (hoere === 'gut' ? 'das gute.' : 'auch, aber gründlicher.')));
}

// Fertig ist ein Gottesdienst, wenn seine Tabelle (stand/ID.json von KKH Live) Kapitel hat
function naechster(ordner, stand) {
  const l = fs.readdirSync(ordner).filter(n => /\.(webm|mp4|mkv|mov)$/i.test(n)).map(n => ({ n, g: lies(n) })).filter(x => x.g && x.g.datum < '2023-03-23').sort((x, y) => y.g.datum.localeCompare(x.g.datum) || x.g.id.localeCompare(y.g.id) || x.n.localeCompare(y.n)), offen = l.filter(x => { const t = json(path.join(stand, x.g.id + '.json')); return !t || !t.gottesdienste[0].kapitel.length; });
  if (!offen.length) return 'Alle ' + l.length + ' sind fertig.'; const e = offen[0], gleich = l.filter(x => x.g.id === e.g.id); if (gleich.length > 1) return 'ACHTUNG: Mehrere Videos hätten dieselbe Kennung ' + e.g.id + ', bitte klären:\n' + gleich.map(x => path.join(ordner, x.n)).join('\n');
  return e.g.id + ' | noch offen: ' + offen.length + ' von ' + l.length + '\n' + path.join(ordner, e.n);
}

async function los([a, was, ...r]) {
  if (a === 'einrichten') return einrichten(); if (a === 'starte' && was) return starte(path.resolve(was));
  if (a === 'naechster' && was) return naechster(was, process.env.KKH_STAND || path.join(__dirname, '../../stand'));
  if (!K.nurTon(a || '')) throw panne('Aufruf: node offline.js einrichten | naechster "Ordner" | starte "Video" | ID stand|ueberblick|folien|bei|text|hoere|bild|aufraeumen');
  const x = oeffne(a), von = r[0] === undefined ? 0 : sek(r[0]), bis = r[1] === undefined || !/^[\d:]+$/.test(r[1]) ? x.dauer : sek(r[1]);
  if (was === 'stand') return 'Dauer ' + K.zeit(x.dauer) + ', Text an ' + x.T.fertig.length + ' von ' + x.T.stellen.length + ' Stellen' + ', ' + new Set(x.F.folien.map(q => q.nr)).size + ' verschiedene Folien' + (da(x.f('laeuft')) ? ', läuft' : ', steht');
  if (was === 'ueberblick') return ueberblick(x, von, bis); if (was === 'folien') return blaetter(x, von, bis); if (was === 'bei' && r.length) return r.map(t => bei(x, sek(t))).join('\n'); if (was === 'text') return zwischen(x.T.teile, von, bis).map(satz).join('\n') || 'Kein Text.';
  if (was === 'bild' && r.length) { const n = Math.min(Math.round(von / SCHRITT), Math.floor(x.dauer / SCHRITT) - 1) + 1, f = x.f('bilder/' + String(n).padStart(5, '0') + '.jpg'); return da(f) ? f : 'Kein Bild da.'; }
  if (was === 'hoere' && r.length >= 2) { if (bis <= von || bis - von > 900) throw panne('Eine Stelle darf höchstens 15 Minuten lang sein.'); if (!da(x.f('ton.wav'))) throw panne('Der Ton ist schon aufgeräumt. Mit starte wieder holen.'); const l = await erkenne(x.f('ton.wav'), von, Math.min(bis, x.dauer), r[2] || 'de', 'hoere', x.o); sichere(x.f('nachgehoert.json'), [...nachgehoert(x), ...l]); return l.map(satz).join('\n') || 'Nichts erkannt.'; }
  if (was === 'aufraeumen') { if (da(x.f('laeuft'))) throw panne('Läuft noch.'); for (const n of fs.readdirSync(x.o)) if (n === 'ton.wav' || n === 'bilder' || /^blatt-.*\.jpg$/.test(n)) fs.rmSync(x.f(n), { recursive: true, force: true }); return 'Aufgeräumt.'; }
  throw panne('Unbekannter Aufruf.');
}
if (require.main === module) los(process.argv.slice(2)).then(t => { if (t) console.log(t); }).catch(e => { console.log('FEHLER: ' + (e.eigen ? e.message : e.stack)); process.exitCode = 1; });
module.exports = { folien, dicht, bilder, hoerstellen, messwerk, naechster, starte, erkenne, ordner: id => path.join(HAUS, id) };
