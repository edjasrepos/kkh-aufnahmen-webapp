// Gottesdienst nur als Datei: Kennung aus dem Namen, Ton hochladen, bei GitHub freigeben, eintragen. Speicher und GitHub sind nachgebildet.
const test = require('node:test'), a = require('node:assert/strict'), http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), { spawn, spawnSync } = require('child_process'), K = require('../kern.js'), U = require('../pruefer/umschlag.js'), { lies } = require('../laptop/gottesdienst.js');
const ID = 'ton20230319', EIN = '/kkh-eingang/ton/' + ID + '.m4a', ZIEL = '/kkh-aufnahmen/' + ID + '.m4a', KONTO = 'b'.repeat(32);
test('Kennung, Datum und Titel aus dem Dateinamen', () => {
  a.deepEqual(lies('D:\\Take out\\Klosterkirche Hennef 19.03.2023 Gottesdienst.webm'), { id: ID, datum: '2023-03-19', titel: 'Klosterkirche Hennef 19.03.2023 Gottesdienst' });
  a.deepEqual(lies('Klosterkirche Hennef 02.10.2022 Gottesdienst (2).webm'), { id: 'to220221002', datum: '2022-10-02', titel: 'Klosterkirche Hennef 02.10.2022 Gottesdienst (2)' }); a.equal(lies('Klosterkiche Hennef 30.12.2021 Gottesdienst (1).webm').id, 'ton20211230');
  a.equal(lies('Ohne Datum.webm'), null); a.equal(lies('99.99.2022.webm'), null);
});
function haus(code) { // GitHub und R2 in einem
  const f = new Map(), r2 = new Map(), rufe = []; let nr = 0, halb = false; const lege = (n, t) => f.set(n, { t, sha: 's' + ++nr });
  const srv = http.createServer((q, r) => { let b = ''; q.on('data', x => b += x).on('end', async () => {
    const u = new URL(q.url, 'http://x'), ende = (s, o) => { r.writeHead(s); r.end(o === undefined ? '' : JSON.stringify(o)); };
    if (u.searchParams.has('X-Amz-Signature')) { // Unterschrift nachrechnen
      const kopf = {}; for (const n of u.searchParams.get('X-Amz-SignedHeaders').split(';')) if (n !== 'host') kopf[n] = q.headers[n]; const z = u.searchParams.get('X-Amz-Date'), ms = Date.parse(z.replace(/(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z/, '$1-$2-$3T$4:$5:$6Z'));
      const soll = await K.signiere({ host: KONTO + '.eu.r2.cloudflarestorage.com', id: 'SCHREIBEN', geheim: 'GEHEIMWORT' }, decodeURIComponent(u.pathname).slice(1), { methode: q.method, kopf, ms, sek: 600 }); if (soll.split('Signature=')[1] !== u.searchParams.get('X-Amz-Signature')) return ende(403);
      const p = decodeURIComponent(u.pathname); rufe.push(q.method + ' ' + p); if (q.method === 'HEAD') { if (!r2.has(p)) return ende(404); r.writeHead(200, { 'content-length': r2.get(p) }); return r.end(); } if (q.method === 'PUT') { a.equal(q.headers['content-type'], 'audio/mp4'); r2.set(p, r2.get(q.headers['x-amz-copy-source']) - (halb ? 5 : 0)); return ende(200); } r2.delete(p); r.writeHead(204); return r.end();
    }
    const n = u.pathname.split('/contents/')[1], x = f.get(n), j = b && JSON.parse(b); if (q.method === 'GET') return x ? ende(200, { sha: x.sha, content: Buffer.from(x.t).toString('base64') }) : ende(404, {});
    if ((x || {}).sha !== j.sha) return ende(409, {}); if (q.method === 'DELETE') f.delete(n); else lege(n, Buffer.from(j.content, 'base64').toString()); ende(200, { content: {} });
  }); }).listen(0);
  const vor = "const f=fetch;globalThis.fetch=(u,o)=>f(u.replace(/^https:\\/\\/[^/]+/,'http://localhost:" + srv.address().port + "'),o)";
  const lauf = async env => { const p = spawn(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(vor), path.join(__dirname, '../pruefer/tabelle.js')], { env: { PATH: process.env.PATH, REPO: 'x/y', GITHUB_TOKEN: 't', ZUGANGSCODE: code, PAUSE_MS: '5', R2_KONTO: KONTO, R2_SCHLUESSEL_ID: 'SCHREIBEN', R2_SCHLUESSEL: 'GEHEIMWORT', R2_LESEN_ID: 'LESEN', R2_LESEN: 'LESEGEHEIM', ...env } }); let aus = ''; p.stdout.on('data', x => aus += x); p.stderr.on('data', x => aus += x); return { ende: await new Promise(f => p.on('close', f)), aus }; };
  return { f, r2, rufe, lege, lauf, halb: x => { halb = x; }, zu: () => srv.close(), daten: async () => K.sauberDaten(await K.entschluessle(f.get('daten.txt').t, code)) };
}
const tabelle = kapitel => ({ kkhTabelle: 1, gottesdienste: [{ id: ID, neu: true, name: 'GEHEIMNAME', datum: '2023-03-19', dauer: 7000, kapitel }] });
test('GitHub gibt erst den Ton frei und trägt dann ein', async () => {
  const code = K.neuerCode(), h = haus(code), an = U.adresse(code), sende = async (t, env) => { h.lege('tabellen/eingang.txt', U.verschliesse(t, an)); return h.lauf(env); };
  try {
    h.lege('daten.txt', await K.verschluessle({ v: 1, videos: [], ohne: [] }, code));
    let r = await sende(tabelle([])); a.equal(r.ende, 1); a.match(r.aus, /fehlt der Ton/); a.equal((await h.daten()).ohne.length, 0, 'ohne Ton nichts eingetragen');
    h.r2.set(EIN, 5000000); h.halb(true); r = await h.lauf(); a.equal(r.ende, 1); a.match(r.aus, /nicht vollständig/); a.ok(h.r2.has(EIN), 'Eingang bleibt'); a.equal((await h.daten()).ohne.length, 0); h.halb(false);
    r = await h.lauf(); a.equal(r.ende, 0, r.aus); a.deepEqual([...h.r2], [[ZIEL, 5000000]]); a.deepEqual((await h.daten()).ohne.map(v => [v.id, v.datum, v.titel]), [[ID, '2023-03-19', 'GEHEIMNAME']]);
    a.deepEqual(await K.entschluessle(h.f.get('ton/zugang.txt').t, code), { host: KONTO + '.eu.r2.cloudflarestorage.com', id: 'LESEN', geheim: 'LESEGEHEIM' }); const sha = h.f.get('ton/zugang.txt').sha;
    // Kapitel kommen später; der Ton ist schon da
    r = await sende(tabelle([{ von: '1:00', bis: '3:00', kat: 'Chorlied', titel: 'Lied' }])); a.equal(r.ende, 0, r.aus); const d = await h.daten(); a.deepEqual([d.ohne.length, d.videos[0].dauer, d.videos[0].kapitel.length], [0, 7000, 1]); a.equal(h.f.get('ton/zugang.txt').sha, sha, 'Zugang nicht unnötig neu');
    a.ok(!/GEHEIM|ton2023|LESEN|cloudflare/.test(r.aus), r.aus); a.equal(K.pushFertig(d, Date.now() / 1000).length, 0, 'keine Benachrichtigung für alte Gottesdienste');
    r = await sende(tabelle([]), { R2_SCHLUESSEL: 'falsch' }); a.equal(r.ende, 1); a.match(r.aus, /lehnt ab/); const n = h.rufe.length; await sende({ kkhTabelle: 1, gottesdienste: [{ id: 'AAAAAAAAAAA', neu: true, name: 'x', datum: '2026-12-27', kapitel: [] }] }, { R2_KONTO: '' }); a.equal(h.rufe.length, n); a.equal((await h.daten()).ohne.length, 1, 'YouTube-Gottesdienste brauchen keinen Tonspeicher');
  } finally { h.zu(); }
});
const PWSH = process.env.PWSH || 'pwsh', RCLONE = process.env.RCLONE || 'rclone', da = (p, x) => !spawnSync(p, [x]).error;
test('Laptop: Video bleibt liegen, Ton kommt unter der Kennung an', { skip: da(PWSH, '-v') && da(RCLONE, 'version') && da('ffmpeg', '-version') ? false : 'pwsh, rclone oder ffmpeg fehlt' }, async t => {
  const w = fs.mkdtempSync(path.join(os.tmpdir(), 'kkh-gd-')), p = (...x) => path.join(w, ...x), port = 20000 + (process.pid + 777) % 20000; fs.mkdirSync(p('s3/kkh-eingang'), { recursive: true }); const s3 = spawn(RCLONE, ['serve', 's3', '--config', '', '--addr', '127.0.0.1:' + port, '--auth-key', 'SCHLUESSEL,GEHEIMGEHEIM', p('s3')], { stdio: 'ignore' }); t.after(() => { s3.kill(); fs.rmSync(w, { recursive: true, force: true }); });
  const env = { ...process.env, PATH: path.dirname(RCLONE) + path.delimiter + process.env.PATH, DOTNET_SYSTEM_GLOBALIZATION_INVARIANT: '1', PWSH, KKH_STAND: p('stand'), KKH_EINSTELLUNGEN: p('e.json'), KKH_SENDEN: p('senden.js') }, video = p('Klosterkirche Hennef 19.03.2023 Gottesdienst.webm'); fs.writeFileSync(p('senden.js'), "console.log('GESENDET '+process.argv[2])");
  a.equal(spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=f=300:d=65', '-c:a', 'libopus', '-live', '1', video]).status, 0); const vorher = fs.readFileSync(video), geheim = spawnSync(PWSH, ['-NoProfile', '-c', "ConvertTo-SecureString 'GEHEIMGEHEIM' -AsPlainText -Force | ConvertFrom-SecureString"], { env, encoding: 'utf8' }).stdout.trim();
  const cf = x => fs.writeFileSync(p('e.json'), JSON.stringify({ ordner: p('KKH-Ton'), quelle: 'takeout', videoTage: 0, mindestMinuten: 20, konto: '', schluesselId: '', geheim: '', ...x })), lauf = () => spawnSync(process.execPath, [path.join(__dirname, '../laptop/gottesdienst.js'), video], { env, encoding: 'utf8', timeout: 50000 });
  cf({}); let r = lauf(); a.equal(r.status, 1); a.match(r.stdout, /Kein Cloudflare-Schlüssel[^]*NICHT EINGETRAGEN/); a.ok(!fs.existsSync(p('stand')));
  cf({ konto: 'x', schluesselId: 'SCHLUESSEL', geheim, adresse: 'http://127.0.0.1:' + port }); r = lauf(); a.equal(r.status, 0, r.stdout + r.stderr); a.match(r.stdout, /Vollständig angekommen[^]*GESENDET/); a.ok(fs.readFileSync(video).equals(vorher)); a.deepEqual(fs.readdirSync(p('s3/kkh-eingang')), ['ton']); a.deepEqual(fs.readdirSync(p('s3/kkh-eingang/ton')), [ID + '.m4a']);
  const g = JSON.parse(fs.readFileSync(p('stand', ID + '.json'))).gottesdienste[0]; a.deepEqual(g, { id: ID, neu: true, name: 'Klosterkirche Hennef 19.03.2023 Gottesdienst', datum: '2023-03-19', dauer: 65, kapitel: [] }); g.kapitel.push({ von: '0:01' }); fs.writeFileSync(p('stand', ID + '.json'), JSON.stringify({ gottesdienste: [g] })); r = lauf(); a.equal(r.status, 1); a.match(r.stdout, /schon Kapitel/);
});
