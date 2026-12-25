// Prüfprogramm mit nachgebildetem GitHub und YouTube; Pausen auf 0,4 s verkürzt
const test = require('node:test'), a = require('node:assert/strict'), http = require('http'), path = require('path'), { spawn } = require('child_process'), K = require('../kern.js');
async function lauf(art, d, { yt = () => '', env = {}, konflikt = 0, stoer = () => {} } = {}) {
  const code = K.neuerCode(); let datei = await K.verschluessle(K.sauberDaten(d), code), sha = 1, fragen = 0, saves = 0;
  const srv = http.createServer((q, r) => { let b = ''; q.on('data', x => b += x).on('end', async () => {
    const gib = (s, j) => { r.writeHead(s); r.end(JSON.stringify(j)); };
    if (q.url.startsWith('/youtube')) { fragen++; const s = yt(fragen), ids = new URL(q.url, 'http://x').searchParams.get('id').split(','); return typeof s === 'number' ? gib(s, {}) : gib(200, { items: ids.map(id => ({ id, snippet: { title: 'GEHEIM 20.12.2026', description: s }, contentDetails: { duration: 'PT2H' } })) }); }
    if (q.method === 'PUT') { const x = JSON.parse(b); if (konflikt-- > 0) { sha++; return gib(409, {}); } if (x.sha !== 's' + sha) return gib(409, {}); datei = Buffer.from(x.content, 'base64').toString(); sha++; saves++; return gib(200, {}); }
    stoer(); gib(200, { sha: 's' + sha, content: Buffer.from(datei).toString('base64') });
  }); }).listen(0);
  const vor = "const f=fetch;globalThis.fetch=(u,o)=>f(u.replace(/^https:\\/\\/[^/]+/,'http://localhost:" + srv.address().port + "'),o)";
  const p = spawn(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(vor), path.join(__dirname, '../pruefer/pruefe.js'), art], { env: { PATH: process.env.PATH, REPO: 'x/y', GITHUB_TOKEN: 't', YT_KEY: 'GEHEIMKEY', ZUGANGSCODE: code, PAUSE_MS: '400', ZEITPLAN: '7 ' + (/2$/.test(new Intl.DateTimeFormat('en', { timeZone: 'Europe/Berlin', timeZoneName: 'shortOffset' }).format(new Date())) ? 19 : 20) + ' * * *', ...env } });
  let aus = ''; p.stdout.on('data', x => aus += x); p.stderr.on('data', x => aus += x); const ende = await new Promise(f => p.on('close', f)); srv.close();
  a.ok(!/GEHEIM|AAAAAAAAAAA|BBBBBBBBBBB/.test(aus) && !aus.includes(code), 'nichts Vertrauliches: ' + aus);
  return { d: K.sauberDaten(await K.entschluessle(datei, code)), fragen, saves, aus, ende };
}
const jetzt = Math.floor(Date.now() / 1000), offen = (seit, id = 'AAAAAAAAAAA') => ({ id, titel: 'x', datum: '2026-12-20', seit }), text = '0:00 Orchester\n5:00 Chorlied: Alpha';
test('schnell: prüft die ganze Frist weiter, Kapitel kommen nach und nach', async () => {
  const alle = ['0:00 Orchester', '5:00 Chorlied: Alpha', '9:00 Predigt: Lukas 2', '20:00 Chorlied: Omega'], r = await lauf('schnell', { videos: [], ohne: [offen(jetzt - 9000 + 3900)] }, { yt: n => alle.slice(0, n - 1).join('\n') }); // noch 65 Minuten
  a.equal(r.ende, 0, r.aus); a.ok(r.fragen >= 5 && r.fragen <= 7, 'Runden: ' + r.fragen); a.equal(r.d.ohne.length, 0); a.deepEqual(r.d.videos[0].kapitel.map(k => k.t), [0, 300, 540, 1200]); a.equal(r.saves, 5, 'Videotitel, dann vier Kapitelstände'); a.ok(r.d.videos[0].fund && r.d.videos[0].seit);
});
test('schnell: nach 2,5 Stunden Schluss, alte bleiben unberührt', async () => { const r = await lauf('schnell', { videos: [], ohne: [offen(jetzt - 9001), offen(0, 'BBBBBBBBBBB')] }); a.equal(r.fragen, 0); a.equal(r.saves, 0); a.equal(r.ende, 0); });
test('schnell: Konflikt und kurze Störung', async () => { const r = await lauf('schnell', { videos: [], ohne: [offen(jetzt - 9000 + 4800)] }, { konflikt: 2, yt: n => n < 3 ? 500 : text }); a.equal(r.ende, 0, r.aus); a.equal(r.saves, 1); a.equal(r.d.videos.length, 1); });
test('täglich: eine Kontrolle am Folgetag', async () => {
  const v = { id: 'BBBBBBBBBBB', titel: 'x', datum: '2026-12-20', kapitel: K.kapitelAus('0:00 Orchester'), yt: K.alsYt(K.kapitelAus('0:00 Orchester')), fund: jetzt - 86400, seit: jetzt - 90000 };
  const r = await lauf('taeglich', { videos: [v], ohne: [offen(jetzt - 5 * 86400)] }, { yt: () => text }); a.equal(r.ende, 0, r.aus); const k = r.d.videos.find(x => x.id === v.id); a.equal(k.kapitel.length, 2); a.equal(k.fund, undefined); a.equal(k.seit, undefined); a.ok(r.d.videos.find(x => x.id === 'AAAAAAAAAAA').fund);
  a.equal((await lauf('taeglich', { videos: [{ ...v, fund: jetzt }], ohne: [] })).fragen, 0); // am selben Tag noch nicht
});
test('täglich: nur der Termin um 21 Uhr deutscher Zeit', async () => { const f = async (zeit, h) => (await lauf('taeglich', { videos: [], ohne: [offen(jetzt)] }, { env: { JETZT_MS: String(Date.parse(zeit)), ZEITPLAN: '7 ' + h + ' * * *' } })).fragen; a.deepEqual(await Promise.all([f('2026-07-05T19:07Z', 19), f('2026-07-05T20:07Z', 20), f('2026-12-20T19:07Z', 19), f('2026-12-20T20:07Z', 20)]), [1, 0, 0, 1]); });
test('Einrichtung: fehlt, falscher Code, Schlüssel abgelehnt', async () => {
  const d = { videos: [], ohne: [offen(jetzt)] }; let r = await lauf('schnell', d, { env: { YT_KEY: '' } }); a.equal(r.ende, 0); a.match(r.aus, /Noch nicht eingerichtet/);
  r = await lauf('schnell', d, { env: { ZUGANGSCODE: K.neuerCode() } }); a.equal(r.ende, 1); a.match(r.aus, /Zugangscode passt nicht/); r = await lauf('schnell', d, { yt: () => 403 }); a.equal(r.ende, 1); a.match(r.aus, /YT_KEY/); a.equal(r.fragen, 1);
});
test('Probe von Hand: benutzt beide Schlüssel, auch wenn nichts fällig ist', async () => {
  const d = { videos: [{ id: 'BBBBBBBBBBB', titel: 'x', datum: '2026-12-20', kapitel: K.kapitelAus('0:00 Orchester') }], ohne: [] }, env = { ZEITPLAN: '' };
  let r = await lauf('taeglich', d, { env }); a.equal(r.ende, 0, r.aus); a.equal(r.fragen, 1); a.equal(r.saves, 0); a.match(r.aus, /Zugangscode passt, 1 Aufnahmen.*1 von 1/);
  r = await lauf('taeglich', d, { env, yt: () => 403 }); a.equal(r.ende, 1); a.match(r.aus, /YT_KEY/);
});
