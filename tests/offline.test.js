// KKH Offline: Pegel wie bei KKH Live, Folien, Reihenfolge und der ganze Lauf mit nachgebildeter Spracherkennung (braucht ffmpeg mit VP9, Opus und drawtext).
const test = require('node:test'), a = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), F = require('../laptop/offline.js');
const bild = (...x) => { const b = Buffer.alloc(320 * 180, 20); for (const [von, n] of x) b.fill(220, von, von + n); return b; }, mal = (n, b) => Array.from({ length: n }, () => b);
test('Folien: kleine Änderung, Rückkehr zur selben Folie, Überblendung, unruhiges Bild', () => {
  const eins = bild([500, 40]), zwei = bild([900, 40]); a.deepEqual(F.folien([...mal(10, eins), bild([0, 9000]), ...mal(10, zwei), ...mal(10, eins)]).folien.map(x => [x.nr, x.von, x.bis]), [[1, 0, 50], [2, 55, 105], [1, 105, 155]]);
  a.equal(F.folien(mal(5, eins)).folien.length, 1); a.deepEqual(F.folien([]).folien, []); const r = F.folien(Array.from({ length: 60 }, (_, i) => bild([i * 900, 700]))); a.ok(r.grob); a.equal(r.folien.length, 1);
});
test('Schnitte liegen an der stillsten Stelle; Pegelstellen rechnet live.js', () => {
  const w = Array.from({ length: 900 }, (_, i) => i === 310 ? 80 : 30); a.deepEqual(F.schnitte(w, 1800), [0, 621, 1161, 1800]); a.deepEqual(F.schnitte([30], 2), [0, 2]);
  const M = F.messwerk([...Array(30).fill(25), ...Array(5).fill(80), ...Array(30).fill(45)]); a.match(M.stellen(0, 130).join(), /^1:00 Pause bis 1:10/); a.match(M.pegel([[56, 64]])[0], /0:56 25 25 80 80/);
});
test('nächster: neu nach alt, Fertiges übersprungen, doppelte Kennung gemeldet', t => {
  const w = fs.mkdtempSync(path.join(os.tmpdir(), 'kkh-n-')); t.after(() => fs.rmSync(w, { recursive: true })); for (const n of ['X 19.03.2023.webm', 'X 16.03.2023.webm', 'X 26.03.2023.webm', 'X 02.10.2022.webm', 'X 02.10.2022 (1).webm', 'Markt.webm']) fs.writeFileSync(path.join(w, n), '');
  const s = (id, k) => fs.writeFileSync(path.join(w, id + '.json'), JSON.stringify({ gottesdienste: [{ kapitel: k }] })); s('ton20230319', []); a.match(F.naechster(w, w), /^ton20230319 \| noch offen: 4 von 4\n.*19\.03\.2023\.webm$/); s('ton20230319', [1]); a.match(F.naechster(w, w), /^ton20230316 /); s('ton20230316', [1]); a.match(F.naechster(w, w), /ACHTUNG[^]*\(1\)/); s('ton20221002', [1]); a.match(F.naechster(w, w), /^Alle 4/);
});
const schrift = (spawnSync('fc-match', ['-f', '%{file}', 'DejaVu Sans']).stdout || '') + '';
test('ganzer Lauf aus der Datei', { skip: !schrift || spawnSync('ffmpeg', ['-version']).error ? 'ffmpeg oder Schrift fehlt' : false }, t => {
  const w = fs.mkdtempSync(path.join(os.tmpdir(), 'kkh-o-')), p = (...x) => path.join(w, ...x), video = p('Klosterkirche Hennef 19.03.2023 Gottesdienst.webm'); t.after(() => fs.rmSync(w, { recursive: true, force: true }));
  const txt = (x, wann) => `drawtext=fontfile=${schrift}:fontsize=70:fontcolor=white:x=200:y=150:text='${x}':enable='${wann}'`;
  a.equal(spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', "aevalsrc='if(lt(t,60),0.1*sin(2*PI*440*t),if(lt(t,68),0,0.02*sin(2*PI*200*t)))':d=120:s=48000", '-f', 'lavfi', '-i', 'color=c=navy:s=640x360:d=120:r=5,' + [txt('GL 12', 'lt(t,62)'), txt('GL 13', 'between(t,62,98)'), txt('GL 12', 'gt(t,98)')].join(), '-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '8', '-g', '25', '-c:a', 'libopus', '-live', '1', video]).status, 0);
  fs.writeFileSync(p('modell'), ''); fs.writeFileSync(p('whisper'), `#!${process.execPath}\nconst v=process.argv,z=n=>v[v.indexOf(n)+1],s=(a,b,text)=>({offsets:{from:a*1000,to:b*1000},text});require('fs').appendFileSync(${JSON.stringify(p('rufe'))},z('-l')+'\\n');require('fs').writeFileSync(z('-of')+'.json',JSON.stringify({transcription:[s(0,5,' [Musik]'),s(5,9,' Amen'),s(9,14,' Amen'),s(70,75,' Wir singen Nummer 13')]}));`, { mode: 0o755 });
  const env = { ...process.env, KKH_OFFLINE: p('haus'), WHISPER: p('whisper'), WHISPER_MODELL: p('modell') }, ruf = (...x) => { const r = spawnSync(process.execPath, [path.join(__dirname, '../laptop/offline.js'), ...x], { env, encoding: 'utf8' }); return r.stdout + r.stderr; }, ID = 'ton20230319', vorher = fs.readFileSync(video);
  a.match(ruf(ID, 'stand'), /FEHLER: Noch nichts gemessen/); a.match(ruf('starte', video), /FERTIG/); a.ok(fs.readFileSync(video).equals(vorher)); a.match(ruf(ID, 'stand'), /^Dauer 2:00, Text bis 2:00, 2 verschiedene Folien, steht/); assertRuhe();
  const u = ruf(ID, 'ueberblick'); a.match(u, /0:00 \| 2\d±0 \| F1 \| Amen/); a.match(u, /1:00 \| 3\d±\d+ \| F2 F1 \| Wir singen Nummer 13/); a.match(u, /1:00 Pause bis 1:0[68]/); const b = ruf(ID, 'bei', '1:00', '100'); a.match(b, /=== 1:00\nPegel 0:00 2\d[^]*F2 1:[^]*0:05–0:14 Amen \(2-mal gleich\)[^]*=== 1:40/); a.ok(!/Musik/.test(b));
  const f = ruf(ID, 'folien'); a.match(f, /F1: 0:00–1:0\d, 1:(3|4)\d–2:0\d\nF2: 1:0\d/); a.ok(fs.statSync(f.split('  (')[0]).size > 2000); a.ok(fs.existsSync(ruf(ID, 'bild', '1:30').trim()));
  a.match(ruf(ID, 'hoere', '10', '100', 'ru'), /1:20–1:25 Wir singen/); a.equal(fs.readFileSync(p('rufe'), 'utf8'), 'de\nru\n'); a.match(ruf(ID, 'bei', '1:20'), /nachgehört: Wir singen/); a.match(ruf('starte', video), /FERTIG/); a.equal(fs.readFileSync(p('rufe'), 'utf8'), 'de\nru\n', 'nichts doppelt'); a.match(ruf(ID, 'hoere', 'x', '100'), /FEHLER: Das ist keine Zeit/);
  a.match(ruf(ID, 'aufraeumen'), /Aufgeräumt/); a.deepEqual(fs.readdirSync(p('haus', ID)).sort(), ['folien.json', 'nachgehoert.json', 'pegel.json', 'text.json']); a.match(ruf(ID, 'ueberblick'), /Wir singen/); a.match(ruf(ID, 'hoere', '0', '10'), /aufgeräumt/); a.ok(fs.existsSync(video));
  function assertRuhe() { a.ok(!fs.existsSync(p('haus', ID, 'laeuft'))); a.ok(!fs.readdirSync(p('haus', ID)).some(n => /stueck|teil|neu/.test(n))); }
});
