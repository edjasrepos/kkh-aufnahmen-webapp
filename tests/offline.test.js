// KKH Offline: Pegel wie bei KKH Live, Folien, Reihenfolge und der ganze Lauf mit nachgebildeter Spracherkennung (braucht ffmpeg mit VP9, Opus und drawtext).
const test = require('node:test'), a = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), F = require('../laptop/offline.js');
const bild = (...x) => { const b = Buffer.alloc(320 * 180, 20); for (const [von, n] of x) b.fill(220, von, von + n); return b; }, mal = (n, b) => Array.from({ length: n }, () => b);
test('Folien: kleine Änderung, Rückkehr zur selben Folie, Überblendung, unruhiges Bild', () => {
  const eins = bild([500, 40]), zwei = bild([900, 40]); a.deepEqual(F.folien([...mal(10, eins), bild([0, 9000]), ...mal(10, zwei), ...mal(10, eins)]).folien.map(x => [x.nr, x.von, x.bis]), [[1, 0, 50], [2, 55, 105], [1, 105, 155]]);
  a.equal(F.folien(mal(5, eins)).folien.length, 1); a.deepEqual(F.folien([]).folien, []); const r = F.folien(Array.from({ length: 60 }, (_, i) => bild([i * 900, 700]))); a.ok(r.grob); a.equal(r.folien.length, 1);
});
test('Gehört wird nur an Übergängen: Pause, Gesang/Rede, Folienwechsel; Pegelstellen rechnet live.js', () => {
  const rede = n => Array.from({ length: n }, (_, i) => [28, 36, 44, 34][i % 4]), lied = n => Array(n).fill(24), still = n => Array(n).fill(75), H = (w, f = []) => F.hoerstellen(w, f, w.length * 2);
  a.deepEqual(H(rede(900)), [], 'eine lange Rede bleibt aus'); a.deepEqual(H(lied(200)), []); a.deepEqual(H([]), []);
  a.deepEqual(H([...rede(300), ...still(10), ...rede(300)]), [[575, 604], [616, 660]], 'vor und nach der Pause'); a.deepEqual(H([...rede(300), ...still(3), ...rede(300)]), [], 'Atempause zählt nicht'); a.deepEqual(H([...still(100), ...rede(300)]), [[196, 240]], 'Vorlauf');
  const l = H([...rede(300), ...lied(300)]); a.equal(l.length, 1); a.ok(l[0][0] < 600 && l[0][1] > 600, 'Rede wird Gesang ohne Pause'); a.deepEqual(H(rede(900), [{ von: 0 }, { von: 900 }]), [[875, 920]]); a.deepEqual(H(rede(900), [{ von: 0 }, { von: 900 }, { von: 910 }]), [[875, 930]], 'überlappend wird eine Stelle');
  const M = F.messwerk([...Array(30).fill(25), ...Array(5).fill(80), ...Array(30).fill(45)]); a.match(M.stellen(0, 130).join(), /^1:00 Pause bis 1:10/); a.match(M.pegel([[56, 64]])[0], /0:56 25 25 80 80/);
});
test('Schlüsselbilder nur nehmen, wenn sie dicht genug liegen', () => {
  a.ok(F.dicht([0, 2, 7, 12.1])); a.ok(!F.dicht([0, 5, 15])); a.ok(!F.dicht([9, 12])); a.ok(!F.dicht([0])); a.ok(!F.dicht([])); a.ok(!F.dicht([0, NaN, 5]));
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
  fs.writeFileSync(p('modell'), ''); fs.writeFileSync(p('whisper'), `#!${process.execPath}\nconst v=process.argv,z=n=>v[v.indexOf(n)+1],s=(a,b,text)=>({offsets:{from:a*1000,to:b*1000},text});require('fs').appendFileSync(${JSON.stringify(p('rufe'))},z('-l')+'\\n');require('fs').writeFileSync(z('-of')+'.json',JSON.stringify({transcription:[s(0,5,' [Musik]'),s(5,9,' Amen'),s(9,14,' Amen'),s(40,45,' Wir singen Nummer 13')]}));`, { mode: 0o755 });
  const env = { ...process.env, KKH_OFFLINE: p('haus'), WHISPER: p('whisper'), WHISPER_MODELL: p('modell') }, ruf = (...x) => { const r = spawnSync(process.execPath, [path.join(__dirname, '../laptop/offline.js'), ...x], { env, encoding: 'utf8' }); return r.stdout + r.stderr; }, ID = 'ton20230319', vorher = fs.readFileSync(video);
  a.match(ruf(ID, 'stand'), /FEHLER: Noch nichts gemessen/); a.match(ruf('starte', video), /FERTIG/); a.ok(fs.readFileSync(video).equals(vorher)); a.ok(!fs.existsSync(p('haus', ID, 'schluessel.mkv'))); a.match(ruf(ID, 'stand'), /^Dauer 2:00, Text an 1 von 1 Stellen, 2 verschiedene Folien, steht/); assertRuhe();
  const u = ruf(ID, 'ueberblick'); a.match(u, /0:00 \| 2\d±0 \| F1 \| Amen/); a.match(u, /1:00 \| 3\d±\d+ \| (F1 )?F2 F1 \| Wir singen Nummer 13/); a.match(ruf(ID, 'text', '10', '48'), /Kein Text/); a.match(u, /1:00 Pause bis 1:0[68]/); const b = ruf(ID, 'bei', '1:00', '100'); a.match(b, /=== 1:00\nPegel 0:00 2\d[^]*F2 1:[^]*0:5\d–1:0\d Amen \(2-mal gleich\)[^]*=== 1:40/); a.ok(!/Musik/.test(b));
  const f = ruf(ID, 'folien'); a.match(f, /F1: 0:00–1:0\d, 1:(3|4)\d–(1:55|2:0\d)\nF2: 1:0\d/); a.ok(fs.statSync(f.split('  (')[0]).size > 2000); a.ok(fs.existsSync(ruf(ID, 'bild', '1:30').trim()));
  a.match(ruf(ID, 'hoere', '10', '100', 'ru'), /0:50–0:55 Wir singen/); a.equal(fs.readFileSync(p('rufe'), 'utf8'), 'de\nru\n'); a.match(ruf(ID, 'bei', '1:20'), /nachgehört: Wir singen/); a.match(ruf('starte', video), /FERTIG/); a.equal(fs.readFileSync(p('rufe'), 'utf8'), 'de\nru\n', 'nichts doppelt'); a.match(ruf(ID, 'hoere', 'x', '100'), /FEHLER: Das ist keine Zeit/);
  a.match(ruf(ID, 'aufraeumen'), /Aufgeräumt/); a.deepEqual(fs.readdirSync(p('haus', ID)).sort(), ['folien.json', 'nachgehoert.json', 'pegel.json', 'text.json']); a.match(ruf(ID, 'ueberblick'), /Wir singen/); a.match(ruf(ID, 'hoere', '0', '10'), /aufgeräumt/); a.ok(fs.existsSync(video));
  function assertRuhe() { a.ok(!fs.existsSync(p('haus', ID, 'laeuft'))); a.ok(!fs.readdirSync(p('haus', ID)).some(n => /stueck|teil|neu/.test(n))); }
});
test('Folien: Nur eine Ziffer anders ist eine neue Folie, Rauschen nicht; gelesen wird das Bild aus der Mitte', () => {
  const x = bild([500, 40]), y = bild([500, 40], [700, 7]), l = [...mal(40, x), ...mal(40, y)]; a.deepEqual(F.folien(l).folien, [{ nr: 1, von: 0, bis: 200, bild: 21 }, { nr: 2, von: 200, bis: 400, bild: 61 }]);
  const r = F.folien(Array.from({ length: 200 }, (_, i) => bild([500, 40], [2000 + i * 50, 8]))); a.equal(r.folien.length, 1, 'jedes Bild rauscht anders');
});
