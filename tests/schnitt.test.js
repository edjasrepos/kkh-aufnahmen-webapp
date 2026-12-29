// Zuschneiden einer m4a-Datei wie von ton/ordner.ps1 erzeugt; das Ergebnis prüft das echte ffmpeg.
const test = require('node:test'), a = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), S = require('../schnitt.js');
test('Schnitt', { skip: spawnSync('ffmpeg', ['-version']).error ? 'ffmpeg fehlt' : false }, async t => {
  const w = fs.mkdtempSync(path.join(os.tmpdir(), 'kkh-s-')), p = n => path.join(w, n); t.after(() => fs.rmSync(w, { recursive: true, force: true })); const ff = (...x) => { const r = spawnSync('ffmpeg', ['-v', 'warning', '-nostdin', '-y', ...x], { maxBuffer: 1e9 }); a.equal(r.status, 0, String(r.stderr)); return r; };
  // jede Sekunde eine andere Tonhöhe: 200 Hz + 10 Hz je Sekunde
  ff('-f', 'lavfi', '-i', "aevalsrc='0.3*sin(2*PI*(200+10*floor(t))*t)':s=48000:d=120", '-ac', '2', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', '-f', 'ipod', p('vorn.m4a')); ff('-i', p('vorn.m4a'), '-c', 'copy', '-f', 'ipod', p('hinten.m4a')); ff('-itsoffset', '3', '-i', p('vorn.m4a'), '-c', 'copy', '-f', 'ipod', p('spaeter.m4a'));
  const schnitt = async (datei, von, bis, info) => { const b = fs.readFileSync(p(datei)), s = { zahl: 0, n: 0 }, x = await S.schneide(async (c, d) => { s.zahl++; const y = new Uint8Array(b.subarray(c, d)); s.n += y.length; return y; }, von, bis, info); fs.writeFileSync(p('aus.m4a'), x); return { ...s, ganz: b.length, x }; };
  const pcm = f => { const r = ff('-i', p(f), '-f', 's16le', '-ac', '1', '-ar', '48000', '-'); a.equal(String(r.stderr), '', 'ffmpeg meldet nichts'); return new Int16Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + r.stdout.length - r.stdout.length % 2)); };
  const hoehe = (x, s) => { let n = 0; const o = Math.round(s * 48000); for (let i = o + 1; i < o + 24000; i++) if (x[i - 1] < 0 && x[i] >= 0) n++; return n * 2; };
  await t.test('Länge, Inhalt, Titel; nur der Abschnitt wird geladen', async () => {
    const r = await schnitt('vorn.m4a', 50, 60, { titel: 'GL 59: Gott ist gegenwärtig', von: 'Klosterkirche Hennef', album: 'Gottesdienst' }); a.ok(r.n < r.ganz / 5, r.n + ' von ' + r.ganz); const i = JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', p('aus.m4a')]).stdout);
    a.ok(Math.abs(i.format.duration - 10) < .05, i.format.duration); a.deepEqual([i.format.tags.title, i.format.tags.artist, i.format.tags.album], ['GL 59: Gott ist gegenwärtig', 'Klosterkirche Hennef', 'Gottesdienst']); a.equal(i.streams[0].codec_name, 'aac');
    const x = pcm('aus.m4a'); a.ok(Math.abs(x.length / 48000 - 10) < .05); for (const s of [0, 4, 9]) a.ok(Math.abs(hoehe(x, s + .25) - (200 + 10 * (50 + s))) <= 4, s + ': ' + hoehe(x, s + .25));
  });
  await t.test('Verzeichnis am Ende, Anfang, Schluss, späterer Beginn', async () => {
    const vorn = (await schnitt('vorn.m4a', 50, 60)).x, hinten = (await schnitt('hinten.m4a', 50, 60)).x; a.deepEqual(vorn.subarray(2000), hinten.subarray(2000)); await schnitt('vorn.m4a', 0, 5); let x = pcm('aus.m4a'); a.ok(Math.abs(x.length / 48000 - 5) < .06); a.ok(Math.abs(hoehe(x, 2.25) - 220) <= 4);
    await schnitt('vorn.m4a', 110, 0); x = pcm('aus.m4a'); a.ok(Math.abs(x.length / 48000 - 10) < .08); await schnitt('vorn.m4a', 110, 999); a.ok(Math.abs(pcm('aus.m4a').length - x.length) < 10); await schnitt('spaeter.m4a', 53, 60); a.ok(Math.abs(hoehe(pcm('aus.m4a'), 1.25) - 710) <= 4);
  });
  await t.test('Unbrauchbares wird gemeldet', async () => { fs.writeFileSync(p('x.m4a'), 'keine Tondatei, nur Text, der lang genug ist'); await a.rejects(schnitt('x.m4a', 1, 2), /nicht lesbar/); await a.rejects(schnitt('vorn.m4a', 500, 510), /nicht lesbar/); fs.writeFileSync(p('halb.m4a'), fs.readFileSync(p('vorn.m4a')).subarray(0, 300000)); await a.rejects(schnitt('halb.m4a', 100, 110), /nicht lesbar/); });
});
