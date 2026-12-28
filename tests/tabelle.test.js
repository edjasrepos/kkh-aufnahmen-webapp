// Tabellen automatisch eintragen, mit nachgebildetem GitHub
const test = require('node:test'), a = require('node:assert/strict'), http = require('http'), path = require('path'), { spawn } = require('child_process'), K = require('../kern.js'), U = require('../pruefer/umschlag.js');
function haus(code) {
  const f = new Map(); let nr = 0, stoer = null, fehler = '', mal = 0; const lege = (n, t) => f.set(n, { t, sha: 's' + ++nr });
  const srv = http.createServer((q, r) => { let b = ''; q.on('data', x => b += x).on('end', async () => {
    const n = q.url.split('/contents/')[1], x = f.get(n), j = b && JSON.parse(b), gib = (s, o) => { r.writeHead(s); r.end(JSON.stringify(o || {})); };
    const kaputt = q.method + ' ' + n === fehler && mal-- > 0; if (kaputt && q.method === 'GET') return gib(500);
    if (q.method === 'GET') return x ? gib(200, { sha: x.sha, content: Buffer.from(x.t).toString('base64') }) : gib(404);
    a.equal(j.message, 'Aktualisiert'); if (stoer && n === 'daten.txt') { const s = stoer; stoer = null; await s(); }
    if ((f.get(n) || {}).sha !== j.sha) return gib(j.sha ? 409 : 422); if (q.method === 'DELETE') f.delete(n); else lege(n, Buffer.from(j.content, 'base64').toString()); gib(kaputt ? 500 : 200, { content: {} });
  }); }).listen(0);
  const vor = "const f=fetch;globalThis.fetch=(u,o)=>f(u.replace(/^https:\\/\\/[^/]+/,'http://localhost:" + srv.address().port + "'),o)";
  const lauf = async (env = {}) => { const p = spawn(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(vor), path.join(__dirname, '../pruefer/tabelle.js')], { env: { PATH: process.env.PATH, REPO: 'x/y', GITHUB_TOKEN: 't', ZUGANGSCODE: code, PAUSE_MS: '5', ...env } }); let aus = ''; p.stdout.on('data', x => aus += x); p.stderr.on('data', x => aus += x); const ende = await new Promise(g => p.on('close', g)); a.ok(!/GEHEIM|AAAAAAAAAAA|2026-12/.test(aus) && !aus.includes(code), 'nichts Vertrauliches: ' + aus); return { aus, ende }; };
  return { f, lege, lauf, zu: () => srv.close(), stoere: s => { stoer = s; }, defekt: (was, n) => { fehler = was; mal = n; }, daten: async () => K.sauberDaten(await K.entschluessle(f.get('daten.txt').t, code)) };
}
const tab = (id = 'AAAAAAAAAAA') => ({ kkhTabelle: 1, gottesdienste: [{ id, datum: '2026-12-20', kapitel: [{ von: '0:25', bis: '4:43', kat: 'Chorlied', titel: 'GEHEIM' }] }] });
test('Umschlag: nur mit dem Zugangscode zu öffnen', () => {
  const code = K.neuerCode(), an = U.adresse(code), u = U.verschliesse(tab(), an); a.equal(U.adresse(code), an); a.deepEqual(U.oeffne(u, code), tab()); a.ok(!u.includes('GEHEIM') && !an.includes(code)); a.notEqual(u, U.verschliesse(tab(), an));
  a.throws(() => U.oeffne(u, K.neuerCode())); a.throws(() => U.oeffne(u.slice(0, -3) + 'AAA', code)); a.throws(() => U.verschliesse({}, 'kurz'));
});
test('Tabelle wird eingetragen, weggeräumt und lässt sich zurücknehmen; gleichzeitiges Speichern der App bleibt erhalten', async () => {
  const code = K.neuerCode(), h = haus(code), pack = async d => h.lege('daten.txt', await K.verschluessle(K.sauberDaten(d), code)), ohne = [{ id: 'AAAAAAAAAAA', titel: 'x', datum: '2026-12-20' }];
  try {
    await pack({ videos: [], ohne }); let r = await h.lauf(); a.equal(r.ende, 0, r.aus); a.match(r.aus, /keine Tabelle/); const an = h.f.get('tabellen/schluessel.txt').t; a.equal(an, U.adresse(code));
    h.lege('tabellen/eingang.txt', U.verschliesse(tab(), an) + '\n'); h.stoere(() => pack({ videos: [], ohne: [...ohne, { id: 'BBBBBBBBBBB', titel: 'y', datum: '2026-12-13' }] }));
    r = await h.lauf(); a.equal(r.ende, 0, r.aus); a.match(r.aus, /Eingetragen: 1 Gottesdienste, nicht gefunden: 0/); let d = await h.daten(); a.deepEqual(d.ohne.map(v => v.id), ['BBBBBBBBBBB']); a.deepEqual(d.videos[0].kapitel.map(k => [k.t, k.bis, k.titel]), [[25, 283, 'GEHEIM']]); a.ok(!h.f.has('tabellen/eingang.txt'));
    h.lege('tabellen/eingang.txt', U.verschliesse({ zurueck: true }, an)); r = await h.lauf(); a.equal(r.ende, 0, r.aus); d = await h.daten(); a.equal(d.videos.length, 0); a.equal(d.ohne.length, 2);
    h.lege('tabellen/eingang.txt', U.verschliesse(tab('CCCCCCCCCCC'), an)); r = await h.lauf(); a.match(r.aus, /Eingetragen: 0 Gottesdienste, nicht gefunden: 1/);
    // Laptop legt einen neuen Gottesdienst an, der Link muss nicht in der App stehen; danach wieder zurück
    h.lege('tabellen/eingang.txt', U.verschliesse({ kkhTabelle: 1, gottesdienste: [{ id: 'DDDDDDDDDDD', neu: true, name: 'GEHEIM', datum: '2026-12-27', kapitel: [] }] }, an)); r = await h.lauf(); a.match(r.aus, /Eingetragen: 1 Gottesdienste, nicht gefunden: 0/); { const n = (await h.daten()).ohne.find(v => v.id === 'DDDDDDDDDDD'); a.ok(n.seit > 1e9); }
    h.lege('tabellen/eingang.txt', U.verschliesse({ zurueck: true }, an)); r = await h.lauf(); a.equal((await h.daten()).ohne.length, 2);
    const vor = h.f.get('daten.txt').t; h.lege('tabellen/eingang.txt', U.verschliesse(tab(), U.adresse(K.neuerCode()))); r = await h.lauf(); a.equal(r.ende, 1); a.match(r.aus, /lässt sich nicht öffnen/); a.equal(h.f.get('daten.txt').t, vor);
    r = await h.lauf({ ZUGANGSCODE: '' }); a.equal(r.ende, 1);
    // offene Gottesdienste verschlossen zurückgeben, auch zusammen mit einer Tabelle
    const mein = K.neuerCode(), frage = async x => { h.lege('tabellen/eingang.txt', U.verschliesse({ ...x, offenAn: U.adresse(mein) }, an)); const r = await h.lauf(); a.equal(r.ende, 0, r.aus); return [r.aus.trim(), U.oeffne(h.f.get('tabellen/offen.txt').t, mein)]; };
    const stand = h.f.get('daten.txt').t; a.deepEqual(await frage({}), ['Offene Gottesdienste: 2.', d.ohne.map(v => [v.id, v.datum])]); a.equal(h.f.get('daten.txt').t, stand); a.deepEqual((await frage(tab()))[1], [['BBBBBBBBBBB', '2026-12-13']]);
    a.deepEqual(await frage({ mitKapiteln: true }), ['Gottesdienste mit Kapiteln: 1.', [['AAAAAAAAAAA', '2026-12-20', 1, 1]]]); { const [aus, [v]] = await frage({ zeige: ['AAAAAAAAAAA'] }); a.equal(aus, 'Nachgesehen: 1.'); a.equal(v[2][0].titel, 'GEHEIM'); } { const vorher = h.f.get('daten.txt').sha, [aus, x] = await frage({ alles: true }); a.equal(aus, 'Ganzer Stand: 1.'); a.equal(x.videos[0].id, 'AAAAAAAAAAA'); a.equal(x.videos[0].kapitel[0].titel, 'GEHEIM'); a.ok(Array.isArray(x.ohne)); a.equal(h.f.get('daten.txt').sha, vorher, 'nur gelesen'); }
  } finally { h.zu(); }
});
test('GitHub antwortet kurz mit Fehler 500: neu versuchen, auch wenn es doch schon gespeichert war', async () => {
  const code = K.neuerCode(), h = haus(code), an = U.adresse(code);
  try {
    for (const was of ['DELETE tabellen/eingang.txt', 'PUT daten.txt', 'PUT tabellen/vorher.txt', 'GET daten.txt']) {
      h.lege('daten.txt', await K.verschluessle(K.sauberDaten({ videos: [], ohne: [{ id: 'AAAAAAAAAAA', titel: 'x', datum: '2026-12-20' }] }), code)); h.lege('tabellen/eingang.txt', U.verschliesse(tab(), an));
      h.defekt(was, 2); const r = await h.lauf(); a.equal(r.ende, 0, was + r.aus); a.equal((await h.daten()).videos[0].kapitel.length, 1); a.ok(!h.f.has('tabellen/eingang.txt'));
    }
    h.lege('tabellen/eingang.txt', U.verschliesse(tab(), an)); h.defekt('GET daten.txt', 99); const r = await h.lauf(); a.equal(r.ende, 1); a.match(r.aus, /Fehler 500/);
  } finally { h.zu(); }
});
