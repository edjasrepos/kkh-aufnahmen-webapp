// Block auf dem Laptop: Auswahl, Anstoß im Daten-Repo und das Hochladen mit echtem PowerShell und rclone gegen einen nachgebildeten Speicher (sonst übersprungen)
const test = require('node:test'), a = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawnSync, spawn, execFileSync } = require('node:child_process'), B = require('../laptop/block.js');
const PWSH = process.env.PWSH || 'pwsh', RCLONE = process.env.RCLONE || 'rclone', da = (p, x) => !spawnSync(p, [x]).error, warte = ms => new Promise(f => setTimeout(f, ms)), N = 'Klosterkirche Hennef ';
const repo = w => { const g = (o, ...x) => execFileSync('git', ['-C', o, '-c', 'user.name=x', '-c', 'user.email=x@x', ...x], { encoding: 'utf8' }).trim(), fern = path.join(w, 'fern'), nah = path.join(w, 'nah'); fs.mkdirSync(fern); g(fern, 'init', '-q', '--bare', '-b', 'main'); g(w, 'clone', '-q', fern, nah); fs.writeFileSync(path.join(nah, 'daten.txt'), 'x'); g(nah, 'checkout', '-q', '-B', 'main'); g(nah, 'add', '.'); g(nah, 'commit', '-qm', 'a'); g(nah, 'push', '-q', 'origin', 'main'); return { g, fern, nah }; };
test('Auswahl: neu nach alt, ohne Fertige, Doppelte und Neuere', () => {
  const x = B.auswahl([N + '05.03.2023 Gottesdienst.webm', N + '09.03.2023 Gottesdienst.webm', N + '12.03.2023 Gottesdienst.mp4', N + '19.03.2023 Gottesdienst.webm', N + '26.03.2023 Gottesdienst.webm', N + '05.03.2023 Taufe.webm', N + '02.03.2023 Gottesdienst.webm', N + '02.03.2023 Gottesdienst (2).webm', 'liste.csv'], new Set(['ton20230319']), 3, '2023-03-23'); a.deepEqual(B.auswahl([N + '05.01.2023 Gottesdienst.webm', N + '01.01.2023 Gottesdienst.webm', N + '31.12.2022 Gottesdienst.webm'], new Set(), 1).naechste.map(y => y.g.id), ['ton20230101']);
  a.deepEqual([x.alle, x.offen, x.doppelt, x.naechste.map(y => y.g.id)], [7, 6, ['2023-03-05'], ['ton20230312', 'ton20230309', 'to220230302'].sort((p, q) => q.slice(3).localeCompare(p.slice(3)))]);
});
test('Vergleich: Datei und YouTube-Gottesdienst vom selben Tag, eindeutig, mit Predigt, die meisten Lieder zuerst', () => {
  const v = (id, datum, n, x = {}) => ({ id, datum, kapitel: [{ kat: 'Predigt', titel: 'P' }, ...Array(8).fill({ kat: 'Gemeinsamer Gesang', titel: 'G' }), ...Array(n).fill({ kat: 'Chorlied', titel: 'C' })], ...x }), f = d => N + d + ' Gottesdienst.webm';
  const l = [v('aaaaaaaaaaa', '2024-01-07', 2), v('bbbbbbbbbbb', '2024-01-14', 5), v('ccccccccccc', '2024-01-21', 9, { kapitel: [] }), v('ton20240128', '2024-01-28', 9), v('ddddddddddd', '2024-02-04', 9), v('eeeeeeeeeee', '2024-02-04', 9), v('fffffffffff', '2024-02-11', 7)], d = ['07.01.2024', '14.01.2024', '21.01.2024', '28.01.2024', '04.02.2024', '11.02.2024'].map(f);
  const w = B.tage(d, l, new Set(['ton20240107']), ['14.01.2024', '07.01.2024', '01.01.1999']); a.deepEqual([w.fehlt, w.fertig, w.naechste.map(x => x.app)], [['01.01.1999'], ['07.01.2024'], ['bbbbbbbbbbb']]); // feste Tage
  a.deepEqual(B.paare(d, l, new Set(['ton20240211']), 3).map(x => [x.app, x.g.id]), [['bbbbbbbbbbb', 'ton20240114'], ['aaaaaaaaaaa', 'ton20240107']]);
});
test('Alles: Was in der App fehlt, auch neuere Tage ohne YouTube-Gottesdienst', () => {
  const f = d => N + d + ' Gottesdienst.webm', l = ['12.03.2023', '01.10.2023', '08.10.2023', '02.10.2022'].map(f), d = B.schonDa(l, [{ id: 'aaaaaaaaaaa', datum: '2023-10-01', kapitel: [1] }, { id: 'ton20221002', datum: '2022-10-02', kapitel: [1] }, { id: 'ton20230312', datum: '2023-03-12', kapitel: [] }]);
  a.deepEqual(B.auswahl(l, d, Infinity, '9999').naechste.map(x => x.g.id), ['ton20231008', 'ton20230312']);
});
test('Kette: höchstens zwei unterwegs, Stopp, einmal neu anstoßen, dann weiter', async () => {
  const l = n => Array.from({ length: n }, (_, i) => ({ g: { id: 't' + i, datum: '2022-10-0' + (9 - i) } })), lauf = async (n, dauert, stoppAb = Infinity) => {
    let uhr = 0, frei = 0, meist = 0; const da = new Map(), reihe = [], text = []; let stoesse = 0;
    const r = await B.kette(l(n), { liegtDa: x => da.get(x) > uhr, hoch: async x => { reihe.push(x.g.id); uhr += 4; frei = Math.max(frei, uhr) + dauert(x); da.set(x, frei); meist = Math.max(meist, [...da.values()].filter(z => z > uhr).length); }, anstoss: async () => { stoesse++; }, stopp: () => uhr >= stoppAb, warte: async () => { uhr++; }, jetzt: () => uhr * 60000, sage: t => text.push(t) }); return { ...r, reihe, meist, stoesse, text };
  };
  let r = await lauf(5, () => 18); a.deepEqual([r.ende, r.fertig, r.meist, r.stoesse, r.reihe], ['fertig', 5, 2, 0, ['t0', 't1', 't2', 't3', 't4']]); a.match(r.text[0], /Fertig: 09\.10\.2022 \(1 von 5\)/);
  r = await lauf(5, () => 18, 30); a.equal(r.ende, 'stopp'); a.ok(r.reihe.length < 5 && r.unterwegs.length <= 2);
  r = await lauf(9, () => 1e6); a.deepEqual([r.ende, r.fertig, r.hing.length], ['haengt', 0, 2]); a.ok(r.stoesse === 2 && r.reihe.length <= 3);
  r = await lauf(0, () => 1); a.equal(r.ende, 'fertig');
});
test('Stopp setzt nur ein Zeichen im Daten-Ordner', () => {
  const w = fs.mkdtempSync(path.join(os.tmpdir(), 'kkh-bl-')); fs.mkdirSync(path.join(w, '.git')); const r = spawnSync(process.execPath, [path.join(__dirname, '../laptop/block.js'), 'stopp'], { encoding: 'utf8', env: { ...process.env, KKH_DATEN: w } }); a.equal(r.status, 0, r.stderr); a.match(r.stdout, /Stopp ist gesetzt/); a.ok(fs.existsSync(path.join(w, '.git/kkh-stopp'))); fs.rmSync(w, { recursive: true });
});
test('Anstoß: ein Commit auf main, Arbeitsordner und andere Dateien bleiben', async () => {
  const w = fs.mkdtempSync(path.join(os.tmpdir(), 'kkh-bl-')); try {
    const { g, fern, nah } = repo(w); fs.writeFileSync(path.join(nah, 'daten.txt'), 'in Arbeit'); const kopf = g(nah, 'rev-parse', 'HEAD'), alt = process.env.KKH_DATEN; process.env.KKH_DATEN = nah;
    const r = spawnSync(process.execPath, ['-e', "require(" + JSON.stringify(path.join(__dirname, '../laptop/block.js')) + ").stosseAn().catch(e=>{console.log(e.message);process.exit(1)})"], { encoding: 'utf8', env: { ...process.env, KKH_DATEN: nah } }); if (alt === undefined) delete process.env.KKH_DATEN; a.equal(r.status, 0, r.stdout + r.stderr);
    a.equal(g(fern, 'show', 'main:daten.txt'), 'x'); a.match(g(fern, 'show', 'main:tabellen/anstoss2.txt'), /^20\d\d-/); a.equal(g(fern, 'rev-list', '--count', 'main'), '2'); a.equal(g(nah, 'rev-parse', 'HEAD'), kopf); a.equal(fs.readFileSync(path.join(nah, 'daten.txt'), 'utf8'), 'in Arbeit'); a.equal(g(nah, 'diff', '--cached', '--name-only'), '');
  } finally { fs.rmSync(w, { recursive: true, force: true }); }
});
test('ganzer Block: hochladen und anstoßen, ohne zu warten; das Original bleibt', { skip: da(PWSH, '-v') && da(RCLONE, 'version') ? false : 'pwsh oder rclone fehlt' }, async t => {
  const w = fs.mkdtempSync(path.join(os.tmpdir(), 'kkh-bl-')), p = (...x) => path.join(w, ...x), ein = p('s3/kkh-eingang'), port = 20000 + (process.pid + 7) % 20000; fs.mkdirSync(ein, { recursive: true }); fs.mkdirSync(p('Videos ä')); const { nah, fern, g } = repo(w);
  const s3 = spawn(RCLONE, ['serve', 's3', '--config', '', '--dir-cache-time', '100ms', '--addr', '127.0.0.1:' + port, '--auth-key', 'SCHLUESSEL,GEHEIMGEHEIM', p('s3')], { stdio: 'ignore' }); t.after(() => { s3.kill(); fs.rmSync(w, { recursive: true, force: true }); });
  const env = { ...process.env, PWSH, PATH: path.dirname(RCLONE) + path.delimiter + process.env.PATH, DOTNET_SYSTEM_GLOBALIZATION_INVARIANT: '1', KKH_DATEN: nah, KKH_TAKT: '300', KKH_VOR: '2023-03-23', KKH_EINSTELLUNGEN: p('e.json') }, G = spawnSync(PWSH, ['-NoProfile', '-c', "ConvertTo-SecureString 'GEHEIMGEHEIM' -AsPlainText -Force | ConvertFrom-SecureString"], { env, encoding: 'utf8' }).stdout.trim();
  fs.writeFileSync(p('e.json'), JSON.stringify({ ordner: p('ablage'), quelle: 'takeout', videoTage: 0, mindestMinuten: 1, konto: 'x', schluesselId: 'SCHLUESSEL', geheim: G, adresse: 'http://127.0.0.1:' + port }));
  const v1 = p('Videos ä', N + '12.03.2023 Prüfung & Test.webm'), v2 = p('Videos ä', N + '09.03.2023 Gottesdienst.webm'); fs.writeFileSync(v1, Buffer.alloc(300000, 1)); fs.writeFileSync(v2, Buffer.alloc(200000, 2)); fs.writeFileSync(p('app.js'), 'require(' + JSON.stringify(path.join(__dirname, '../laptop/gesamt.js')) + ").hole=async()=>({videos:[{id:'ton20230319',kapitel:[1]}]});");
  const q = spawn(process.execPath, ['-r', p('app.js'), path.join(__dirname, '../laptop/block.js'), p('Videos ä'), '2'], { env }); let aus = '', ende = null; q.stdout.on('data', x => aus += x); q.stderr.on('data', x => aus += x); q.on('close', c => ende = c);
  for (let n = 0; n < 300 && ende === null; n++) await warte(200);
  a.equal(ende, 0, aus); a.deepEqual(fs.readdirSync(path.join(ein, 'video')).sort(), ['ton20230309.webm', 'ton20230309.zwei', 'ton20230312.webm', 'ton20230312.zwei']); a.deepEqual(JSON.parse(fs.readFileSync(path.join(ein, 'video/ton20230312.zwei'), 'utf8')), { name: N + '12.03.2023 Prüfung & Test', bytes: 300000 }); a.equal(g(fern, 'rev-list', '--count', 'main'), '3');
  a.match(aus, /BLOCK FERTIG\. Noch offen: 0/); a.ok(fs.statSync(v1).size === 300000 && fs.statSync(v2).size === 200000); a.ok(!/GEHEIM/.test(aus));
});
