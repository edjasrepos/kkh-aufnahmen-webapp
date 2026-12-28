// Ordner-Skript mit echtem ffmpeg und rclone gegen einen nachgebildeten Speicher (rclone serve s3). Braucht pwsh (oder PWSH=Pfad), ffmpeg und rclone, sonst wird übersprungen.
const test = require('node:test'), a = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawnSync, spawn } = require('node:child_process');
const PWSH = process.env.PWSH || 'pwsh', RCLONE = process.env.RCLONE || 'rclone', da = (p, x) => !spawnSync(p, [x]).error, geht = da(PWSH, '-v') && da(RCLONE, 'version') && da('ffmpeg', '-version');
const SKRIPT = path.join(__dirname, '../ton/ordner.ps1'), umgebung = { ...process.env, PATH: path.dirname(RCLONE) + path.delimiter + process.env.PATH, DOTNET_SYSTEM_GLOBALIZATION_INVARIANT: '1', POWERSHELL_TELEMETRY_OPTOUT: '1' };
const ff = (...x) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...x]); a.equal(r.status, 0, String(r.stderr)); };
const pause = ms => new Promise(f => setTimeout(f, ms));
test('Ordner-Skript', { skip: geht ? false : 'pwsh, rclone oder ffmpeg fehlt', concurrency: true }, async t => {
  const basis = fs.mkdtempSync(path.join(os.tmpdir(), 'kkh-ton-')), eimer = path.join(basis, 's3'); fs.mkdirSync(path.join(eimer, 'kkh-eingang'), { recursive: true });
  const port = 20000 + process.pid % 20000, s3 = spawn(RCLONE, ['serve', 's3', '--config', '', '--addr', '127.0.0.1:' + port, '--auth-key', 'SCHLUESSEL,GEHEIMGEHEIM', eimer], { stdio: 'ignore' }); t.after(() => { s3.kill(); fs.rmSync(basis, { recursive: true, force: true }); });
  const muster = path.join(basis, 'm.mkv'); ff('-f', 'lavfi', '-i', 'color=c=navy:s=320x180:r=5:d=70', '-f', 'lavfi', '-i', 'sine=f=440:d=70', '-c:v', 'libx264', '-c:a', 'aac', '-metadata', 'title=Geheim', muster);
  const ohneTon = path.join(basis, 'o.mp4'); ff('-f', 'lavfi', '-i', 'color=c=red:s=64x64:r=5:d=3', ohneTon); const opus = path.join(basis, 'p.webm'); ff('-f', 'lavfi', '-i', 'sine=f=300:d=65', '-c:a', 'libopus', opus);
  const geheim = x => spawnSync(PWSH, ['-NoProfile', '-c', "ConvertTo-SecureString '" + x + "' -AsPlainText -Force | ConvertFrom-SecureString"], { env: umgebung, encoding: 'utf8' }).stdout.trim(), G = geheim('GEHEIMGEHEIM');
  let nr = 0; const neu = o => { const w = path.join(basis, 'r' + nr++), ordner = path.join(w, 'Videos äöü [1]'), p = (...x) => path.join(ordner, ...x), cfg = path.join(w, 'e.json'); fs.mkdirSync(ordner, { recursive: true });
    const cf = x => fs.writeFileSync(cfg, JSON.stringify({ ordner, quelle: 'q' + nr, videoTage: 0, mindestMinuten: 1, konto: '', schluesselId: '', geheim: '', ...x })); cf(o);
    const lauf = (...x) => { const r = spawnSync(PWSH, ['-NoProfile', '-File', SKRIPT, '-Einstellungen', cfg, '-Einmal', ...(x.length ? x : ['-RuheSekunden', '0'])], { env: umgebung, encoding: 'utf8', timeout: 50000 }); return { code: r.status, aus: r.stdout + r.stderr }; };
    return { ordner, p, cfg, cf, lauf, stand: () => JSON.parse(fs.readFileSync(p('protokoll', 'stand.json'), 'utf8')).dateien, setze: l => fs.writeFileSync(p('protokoll', 'stand.json'), JSON.stringify({ dateien: l })), liste: x => fs.existsSync(p(x)) ? fs.readdirSync(p(x)).sort() : [] }; };
  const netz = { konto: 'x', schluesselId: 'SCHLUESSEL', geheim: G, adresse: 'http://127.0.0.1:' + port }; await pause(1500);

  await t.test('ohne Schlüssel bleibt der Ton liegen, mit Schlüssel wird er nachgeholt; Löschen erst danach', () => {
    const r = neu({ quelle: 'takeout' }), N = "Gottesdienst 20.12.2026 & 4. Advent (Hennef) 100% it's"; fs.copyFileSync(muster, r.p(N + '.mkv')); let x = r.lauf(); a.equal(x.code, 0, x.aus);
    a.deepEqual([r.liste('ton'), r.liste('fertig')], [[N + '.m4a'], [N + '.mkv']], x.aus); a.match(x.aus, /Kein Cloudflare-Schlüssel/); a.ok(!fs.existsSync(r.p(N + '.mkv')));
    const i = JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', r.p('ton', N + '.m4a')]).stdout); a.equal(i.streams.length, 1); a.equal(i.streams[0].codec_name, 'aac'); a.ok(Math.abs(i.format.duration - 70) < 1); a.ok(!JSON.stringify(i).includes('Geheim'));
    const md5 = f => spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-map', '0:a', '-c', 'copy', '-f', 'data', '-'], { maxBuffer: 1e8 }).stdout; a.ok(md5(r.p('ton', N + '.m4a')).equals(md5(muster)), 'Ton unverändert');
    // alt, aber nie hochgeladen: nichts löschen
    r.cf({ quelle: 'takeout', videoTage: 28 }); fs.utimesSync(r.p('ton', N + '.m4a'), 1, 1); x = r.lauf(); a.equal(r.liste('ton').length, 1); a.equal(r.liste('fertig').length, 1);
    r.cf({ quelle: 'takeout', ...netz }); x = r.lauf(); a.equal(x.code, 0, x.aus); a.match(x.aus, /Vollständig angekommen/); a.ok(fs.readFileSync(path.join(eimer, 'kkh-eingang/takeout', N + '.m4a')).equals(fs.readFileSync(r.p('ton', N + '.m4a')))); a.ok(!x.aus.includes('GEHEIM'));
    x = r.lauf(); a.ok(!/Wird hochgeladen/.test(x.aus), 'nicht doppelt');
    // 40 Tage später: Ton weg; Video bleibt am eigenen Rechner, in der Kirche nicht
    const l = r.stand(); l[0].hochgeladen -= 40 * 86400; r.setze(l); r.lauf(); a.equal(r.liste('ton').length, 0); a.equal(r.liste('fertig').length, 1); fs.writeFileSync(r.p('fertig', 'fremd.mkv'), 'x'); r.cf({ quelle: 'kirche', videoTage: 28, ...netz }); r.lauf(); a.deepEqual(r.liste('fertig'), ['fremd.mkv']);
  });
  await t.test('ohne Ton, kaputt, zu kurz, anderes Format, gleicher Name', () => {
    const r = neu({}); fs.copyFileSync(ohneTon, r.p('stumm.mp4')); fs.writeFileSync(r.p('kaputt.mkv'), 'nichts'); fs.copyFileSync(opus, r.p('A.webm')); fs.copyFileSync(muster, r.p('A.mkv')); fs.writeFileSync(r.p('notiz.txt'), 'x'); let x = r.lauf();
    a.deepEqual(r.liste('fehler'), ['kaputt.mkv', 'kaputt.mkv.txt', 'stumm.mp4', 'stumm.mp4.txt'], x.aus); a.deepEqual(r.liste('ton'), ['A (2).m4a', 'A.m4a'], x.aus); a.equal(r.liste('fertig').length, 2); a.ok(fs.existsSync(r.p('notiz.txt'))); a.match(x.aus, /opus vor/);
    r.cf({ mindestMinuten: 20 }); fs.copyFileSync(muster, r.p('Test.mkv')); x = r.lauf(); a.deepEqual(r.liste('kurz'), ['Test.mkv']); a.equal(r.liste('ton').length, 2);
  });
  await t.test('abgestürzte Aufnahme: der vorhandene Teil wird genommen', () => { const r = neu({}), b = fs.readFileSync(muster); fs.writeFileSync(r.p('2026-12-27 10-00-00.mkv'), b.subarray(0, Math.floor(b.length * .95))); const x = r.lauf(); a.ok(r.liste('ton').length === 1 || r.liste('fehler').length === 2, x.aus); a.equal(r.liste('ton').length, 1, x.aus); });
  await t.test('wartet, solange die Datei neu, offen oder in Arbeit ist', async () => {
    const r = neu({ quelle: 'kirche' }); fs.copyFileSync(muster, r.p('neu.mkv')); r.lauf('-RuheSekunden', '120'); a.ok(fs.existsSync(r.p('neu.mkv'))); a.equal(r.liste('ton').length, 0);
    fs.copyFileSync(muster, r.p('offen.mkv')); const h = spawn(PWSH, ['-NoProfile', '-c', "$f=[IO.File]::Open($env:DATEI,'Open','ReadWrite','Read');'da';Start-Sleep 40"], { env: { ...umgebung, DATEI: r.p('offen.mkv') } }); await new Promise(f => h.stdout.once('data', f));
    let x = r.lauf(); a.equal(r.liste('ton').length, 0, 'in der Kirche ruht alles während der Aufnahme'); r.cf({ quelle: 'takeout' }); x = r.lauf(); a.deepEqual(r.liste('ton'), ['neu.m4a'], x.aus); h.kill('SIGKILL'); await pause(300); r.lauf(); a.deepEqual(r.liste('ton'), ['neu.m4a', 'offen.m4a']);
  });
  await t.test('falscher Schlüssel und kein Netz: nichts geht verloren', () => {
    const r = neu({ ...netz, schluesselId: 'FALSCH' }); fs.copyFileSync(muster, r.p('B.mkv')); let x = r.lauf(); a.equal(x.code, 2); a.match(x.aus, /lehnt den Schlüssel ab/); a.equal(r.liste('ton').length, 1); a.equal(r.stand()[0].hochgeladen, 0);
    r.cf({ ...netz, adresse: 'http://127.0.0.1:9' }); x = r.lauf(); a.equal(x.code, 2, x.aus); a.match(x.aus, /neuer Versuch/); r.cf(netz); x = r.lauf(); a.match(x.aus, /Vollständig/);
  });
  await t.test('unterbrochen vor dem Verschieben, beschädigter Stand, Tagesgrenze', () => {
    const r = neu({}); fs.copyFileSync(muster, r.p('C.mkv')); r.lauf(); fs.renameSync(r.p('fertig', 'C.mkv'), r.p('C.mkv')); let l = r.stand(); l[0].verschoben = false; r.setze(l); r.lauf(); a.deepEqual([r.liste('ton'), r.liste('fertig')], [['C.m4a'], ['C.mkv']]);
    r.setze([...r.stand(), ...Array.from({ length: 20 }, (_, i) => ({ ton: 'x' + i, quelle: '', video: '', bytes: 0, verschoben: false, hochgeladen: Math.floor(Date.now() / 1000) }))]); r.cf(netz); let x = r.lauf(); a.match(x.aus, /Grenze/); a.ok(!/Wird hochgeladen/.test(x.aus));
    fs.writeFileSync(r.p('protokoll', 'stand.json'), '{kaputt'); x = r.lauf(); a.match(x.aus, /beschädigt/); a.match(x.aus, /Vollständig/); a.equal(r.liste('fertig').length, 1);
  });
});
