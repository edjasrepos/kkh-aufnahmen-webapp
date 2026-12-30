// Benachrichtigungen verschicken, mit nachgebildetem GitHub, YouTube und Push-Dienst
const test = require('node:test'), a = require('node:assert/strict'), c = require('node:crypto'), http = require('http'), path = require('path'), { spawn } = require('child_process'), K = require('../kern.js'), U = require('../pruefer/umschlag.js'), N = require('../pruefer/nachricht.js');
const b = t => Buffer.from(t, 'base64url'), heute = K.tagHier(Date.now() / 1000), vor = n => K.tagHier(Date.now() / 1000 - n * 86400), jetzt = Math.floor(Date.now() / 1000);
function handy(wahl, name) { // Gegenstelle: entschlüsselt wie ein Browser
  const e = c.createECDH('prime256v1'), auth = c.randomBytes(16); e.generateKeys();
  return { wahl, sub: { endpoint: 'https://fcm.googleapis.com/' + name, keys: { p256dh: e.getPublicKey('base64url'), auth: auth.toString('base64url') } }, lies(t) {
    const salz = t.subarray(0, 16), von = t.subarray(21, 21 + t[20]), g = t.subarray(21 + t[20]), h = (i, s, x, n) => Buffer.from(c.hkdfSync('sha256', i, s, x, n)), ikm = h(e.computeSecret(von), auth, Buffer.concat([Buffer.from('WebPush: info\0'), e.getPublicKey(), von]), 32);
    const d = c.createDecipheriv('aes-128-gcm', h(ikm, salz, 'Content-Encoding: aes128gcm\0', 16), h(ikm, salz, 'Content-Encoding: nonce\0', 12)); d.setAuthTag(g.subarray(-16)); const k = Buffer.concat([d.update(g.subarray(0, -16)), d.final()]); a.equal(k[k.length - 1], 2); return JSON.parse(k.subarray(0, -1)); } };
}
test('Verschlüsselung stimmt mit dem Beispiel aus RFC 8291 überein', () => {
  const e = N.paar('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw');
  a.equal(N.verschluessle('When I grow up, I want to be a watermelon', { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }, e, b('DGv6ra1nlYgDCS1FRnbzlw')).toString('base64url'),
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});
test('Ausweis ist gültig unterschrieben', () => {
  const e = c.createECDH('prime256v1'); e.generateKeys(); const [, t, k] = /^vapid t=(.+), k=(.+)$/.exec(N.ausweis('https://web.push.apple.com/abc', e.getPrivateKey('base64url'))), p = b(k), [x, y, s] = t.split('.'); a.equal(k, e.getPublicKey('base64url'));
  a.ok(c.verify('sha256', Buffer.from(x + '.' + y), { key: c.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: p.subarray(1, 33).toString('base64url'), y: p.subarray(33).toString('base64url') } }), dsaEncoding: 'ieee-p1363' }, b(s))); a.equal(JSON.parse(b(y)).aud, 'https://web.push.apple.com');
});
test('Nur bekannte Push-Dienste', () => {
  const g = u => N.gutesGeraet({ sub: { ...handy('alle', 'x').sub, endpoint: u } }); a.ok(g('https://web.push.apple.com/x') && g('https://updates.push.services.mozilla.com/x'));
  for (const u of ['http://fcm.googleapis.com/x', 'https://evil.de/x', 'https://fcm.googleapis.com.evil.de/x', 'https://evilgoogle.com/x', 'https://fcm.googleapis.com:99/x', 'x']) a.ok(!g(u), u);
});
test('Donnerstagsregel und Text', () => {
  for (const [d, ja] of [['2026-12-27', 1], ['2026-12-23', 1], ['2026-12-17', 0], ['2026-12-24', 1], ['2026-12-31', 1], ['2027-03-25', 1], ['2027-05-06', 1], ['2027-05-27', 1], ['2027-05-20', 0], ['2029-11-01', 1]]) { a.equal(K.pushTag('tage', d), !!ja, d); a.ok(K.pushTag('alle', d)); }
  a.deepEqual(K.pushText({ id: 'AAAAAAAAAAA', datum: '2027-03-26', kapitel: [1, 2] }), { titel: 'Gottesdienst ist fertig', text: 'Karfreitag, 26.03.2027 · 2 Kapitel', id: 'AAAAAAAAAAA' }); a.equal(K.pushText({ id: 'x', datum: '2026-12-23' }).text, 'Mittwoch, 23.12.2026');
  const d = { ohne: [{ id: 'o', datum: heute }, { id: 'c', datum: heute, chat: true, seit: jetzt - 60 }], videos: [{ id: 'f', datum: heute, dauer: 9, kapitel: [1] }, { id: 'l', datum: heute, dauer: 0, kapitel: [1], chat: true, seit: jetzt - 5 * 3600 }, { id: 'alt', datum: vor(3), dauer: 9, kapitel: [1] }] };
  a.deepEqual(K.pushOffen(d, jetzt).map(v => v.id), ['o', 'l']);
  const um = t => K.pushFertig({ videos: ['2026-12-30', '2026-12-31', '2027-01-01'].map(datum => ({ id: datum, datum, dauer: 9, kapitel: [1] })) }, Date.parse(t) / 1000).map(v => v.id); // Zeiten in deutscher Winterzeit
  a.deepEqual(um('2026-12-31T21:07:00+01:00'), ['2026-12-31'], 'abends nur der Tag selbst'); a.deepEqual(um('2027-01-01T00:40:00+01:00'), ['2026-12-31', '2027-01-01'], 'kurz nach Mitternacht'); a.deepEqual(um('2027-01-01T10:00:00+01:00'), ['2027-01-01']);
});
async function haus() {
  const code = K.neuerCode(), f = new Map(), post = [], vapid = c.createECDH('prime256v1'); vapid.generateKeys(); let nr = 0, laeuft = 'none'; const lege = (n, t) => f.set(n, { t, sha: 's' + ++nr }), D = 'x/y/', G = 'edjasrepos/kkh-aufnahmen-geraete/', status = {};
  const srv = http.createServer((q, r) => { const teile = []; q.on('data', x => teile.push(x)).on('end', () => {
    const roh = Buffer.concat(teile), gib = (s, o) => { r.writeHead(s); r.end(JSON.stringify(o || {})); }; if (q.url.startsWith('/youtube')) return gib(200, { items: new URL(q.url, 'http://x').searchParams.get('id').split(',').map(id => ({ id, snippet: { title: 'x', liveBroadcastContent: laeuft }, contentDetails: { duration: laeuft === 'none' ? 'PT1H' : 'P0D' } })) });
    if (!q.url.startsWith('/repos/')) { post.push([q.url.slice(1), roh, q.headers]); return gib(status[q.url.slice(1)] || 201); }
    const [, repo, n] = /^\/repos\/([^/]+\/[^/]+\/)contents\/(.+)$/.exec(q.url), k = repo + n, x = f.get(k); if (q.headers.authorization !== 'Bearer ' + (repo === G ? 'geraeteschluessel' : 't')) return gib(401);
    if (q.method === 'GET') { if (x) return gib(200, { sha: x.sha, content: Buffer.from(x.t).toString('base64') }); const l = [...f.keys()].filter(y => y.startsWith(k + '/')).map(y => ({ name: y.slice(k.length + 1) })); return l.length ? gib(200, l) : gib(404); }
    const j = JSON.parse(roh); if ((x || {}).sha !== j.sha) return gib(409); if (q.method === 'DELETE') f.delete(k); else lege(k, Buffer.from(j.content, 'base64').toString()); gib(200, { content: {} });
  }); }).listen(0);
  const vorn = "const f=fetch;globalThis.fetch=(u,o)=>f(String(u).replace(/^https:\\/\\/[^/]+/,'http://localhost:" + srv.address().port + "'),o)";
  const lauf = async (was, env = {}) => { const p = spawn(process.execPath, ['--import', 'data:text/javascript,' + encodeURIComponent(vorn), ...(was[0] === '-e' ? was : [path.join(__dirname, '../pruefer', was[0]), ...was.slice(1)])], { env: { PATH: process.env.PATH, REPO: 'x/y', GITHUB_TOKEN: 't', ZUGANGSCODE: code, YT_KEY: 'k', PAUSE_MS: '5', PUSH_SCHLUESSEL: vapid.getPrivateKey('base64url'), ...env } }); let aus = ''; p.stdout.on('data', x => aus += x); p.stderr.on('data', x => aus += x); const ende = await new Promise(g => p.on('close', g)); a.ok(!/GEHEIM|[A-D]{11}|20\d\d-\d\d|googleapis|geraeteschl/.test(aus) && !aus.includes(code), 'nichts Vertrauliches: ' + aus); return { aus, ende, post: post.splice(0) }; };
  const daten = async d => lege(D + 'daten.txt', await K.verschluessle(K.sauberDaten(d), code)), geraet = (g, name) => lege(G + 'geraete/' + name.padEnd(22, 'x') + '.json', JSON.stringify({ wahl: g.wahl, sub: g.sub }));
  lege(D + 'benachrichtigung.txt', await K.verschluessle({ token: 'geraeteschluessel', oeffentlich: vapid.getPublicKey('base64url'), frei: false }, code));
  return { code, oeffentlich: vapid.getPublicKey('base64url'), f, D, G, lege, lauf, daten, geraet, status, live: x => { laeuft = x; }, zu: () => srv.close(), tabelle: t => { lege(D + 'tabellen/eingang.txt', U.verschliesse(t, U.adresse(code))); return lauf(['tabelle.js']); } };
}
const tab = (id, datum, dauer) => ({ kkhTabelle: 1, gottesdienste: [{ id, neu: true, name: 'GEHEIM', datum, ...(dauer && { dauer }), kapitel: [{ von: '0:25', bis: '4:43', kat: 'Chorlied', titel: 'GEHEIM' }] }] });
test('Letzte Tabelle vom Laptop: genau eine Nachricht, und zwar erst am Ende', async () => {
  const h = await haus(), eins = handy('alle', 'eins'), zwei = handy('tage', 'zwei'), weg = handy('alle', 'weg'); h.status.weg = 410;
  try {
    await h.daten({ videos: [], ohne: [] }); let r = await h.tabelle(tab('AAAAAAAAAAA', heute, 6000)); a.match(r.aus, /noch kein Gerät/); a.ok(!h.f.has(h.D + 'tabellen/gemeldet.txt')); await h.daten({ videos: [], ohne: [] });
    h.geraet(eins, 'eins'); h.geraet(zwei, 'zwei'); h.geraet(weg, 'weg'); h.geraet({ wahl: 'alle', sub: { ...eins.sub, endpoint: 'https://evil.de/x' } }, 'boese');
    r = await h.tabelle(tab('AAAAAAAAAAA', heute)); a.equal(r.post.length, 0, 'läuft noch'); r = await h.tabelle(tab('AAAAAAAAAAA', heute, 6000)); a.equal(r.ende, 0, r.aus);
    const an = r.post.map(p => p[0]).sort(); a.deepEqual(an, K.pushTag('tage', heute) ? ['eins', 'weg', 'zwei'] : ['eins', 'weg']); const p = r.post.find(p => p[0] === 'eins'), n = eins.lies(p[1]); a.equal(n.titel, 'Gottesdienst ist fertig'); a.match(n.text, / · 1 Eintrag$/); a.equal(n.id, 'AAAAAAAAAAA'); a.equal(p[2]['content-encoding'], 'aes128gcm'); a.equal(p[2].ttl, '86400');
    a.ok(![...h.f.keys()].some(k => /geraete\/weg/.test(k)), 'abgemeldetes Gerät gelöscht'); r = await h.tabelle(tab('AAAAAAAAAAA', heute, 6001)); a.equal(r.post.length, 0, 'nicht doppelt');
    r = await h.tabelle(tab('BBBBBBBBBBB', vor(5), 6000)); a.equal(r.post.length, 0, 'ältere Aufnahme'); r = await h.lauf(['pruefe.js', 'taeglich']); a.equal(r.post.length, 0, r.aus);
  } finally { h.zu(); }
});
test('Älterer Gottesdienst nach Durchlauf 1: nur Creator, genau einmal', async () => {
  const h = await haus(), eins = handy('alle', 'eins'), zwei = handy('alle', 'zwei'), don = handy('tage', 'don'), alt = d => ['-e', 'require(' + JSON.stringify(path.join(__dirname, '../pruefer/nachricht.js')) + ').meldeAlt(' + JSON.stringify({ id: 'ton' + d.replace(/-/g, ''), datum: d, kapitel: [{ unsicher: true }, {}, {}] }) + ')'];
  const einst = async frei => h.lege(h.D + 'benachrichtigung.txt', await K.verschluessle({ ...JSON.parse(JSON.stringify(await K.entschluessle(h.f.get(h.D + 'benachrichtigung.txt').t, h.code))), frei }, h.code));
  try {
    let r = await h.lauf(alt('2022-10-02')); a.match(r.aus, /noch kein Gerät/); h.geraet(zwei, 'zwei'); await einst(true); r = await h.lauf(alt('2022-10-02')); a.equal(r.post.length, 0, 'freigeschaltet: Nutzer erfahren nichts'); a.match(r.aus, /noch kein Gerät/);
    h.lege(h.G + 'geraete/' + 'eins'.padEnd(22, 'x') + '.json', JSON.stringify({ wahl: 'alle', creator: true, sub: eins.sub })); h.lege(h.G + 'geraete/' + 'don'.padEnd(22, 'x') + '.json', JSON.stringify({ wahl: 'tage', creator: true, sub: don.sub }));
    r = await h.lauf(alt('2022-10-02')); a.deepEqual(r.post.map(p => p[0]).sort(), ['don', 'eins']); a.deepEqual(eins.lies(r.post.find(p => p[0] === 'eins')[1]), { titel: 'Neuer Gottesdienst zum Prüfen', text: 'Erntedank, 02.10.2022 · 3 Kapitel, 1 unsicher', id: 'ton20221002' });
    r = await h.lauf(alt('2022-10-02')); a.equal(r.post.length, 0, 'nicht doppelt'); r = await h.lauf(alt('2022-10-06')); a.deepEqual(r.post.map(p => p[0]), ['eins'], 'Donnerstag nur bei „Alle“');
    await einst(false); r = await h.lauf(alt('2022-09-25')); a.deepEqual(r.post.map(p => p[0]).sort(), ['don', 'eins', 'zwei'], 'Testbetrieb: alle Geräte gehören Creatorn');
  } finally { h.zu(); }
});
test('Gescheiterter Lauf: alle Creator, auch donnerstags, sonst niemand', async () => {
  const h = await haus(), eins = handy('alle', 'eins'), don = handy('tage', 'don'), zwei = handy('alle', 'zwei'), leg = (g, n, creator) => h.lege(h.G + 'geraete/' + n.padEnd(22, 'x') + '.json', JSON.stringify({ wahl: g.wahl, ...(creator && { creator }), sub: g.sub }));
  try {
    h.lege(h.D + 'benachrichtigung.txt', await K.verschluessle({ token: 'geraeteschluessel', oeffentlich: h.oeffentlich, frei: true }, h.code)); leg(eins, 'eins', true); leg(don, 'don', true); leg(zwei, 'zwei');
    const env = { AUFTRAG: U.verschliesse({ id: 'ton20221006' }, U.adresse(h.code)) }; let r = await h.lauf(['zwei.js', 'fehler'], env); a.equal(r.ende, 0, r.aus); a.deepEqual(r.post.map(p => p[0]).sort(), ['don', 'eins']);
    a.deepEqual(eins.lies(r.post.find(p => p[0] === 'eins')[1]), { titel: 'Auswertung gescheitert', text: 'Donnerstag, 06.10.2022. Sag bitte Claude Bescheid.', id: 'fehlerton20221006' });
    r = await h.lauf(['zwei.js', 'fehler'], { AUFTRAG: 'kaputt' }); a.equal(r.post.length, 2); a.equal(don.lies(r.post.find(p => p[0] === 'don')[1]).text, 'Sag bitte Claude Bescheid.');
  } finally { h.zu(); }
});
test('Pannen lassen das Eintragen nie scheitern', async () => {
  const h = await haus(); try {
    await h.daten({ videos: [], ohne: [] }); h.geraet(handy('alle', 'eins'), 'eins'); const fremd = c.createECDH('prime256v1'); fremd.generateKeys(); h.lege(h.D + 'tabellen/eingang.txt', U.verschliesse(tab('AAAAAAAAAAA', heute, 6000), U.adresse(h.code)));
    let r = await h.lauf(['tabelle.js'], { PUSH_SCHLUESSEL: fremd.getPrivateKey('base64url') }); a.equal(r.ende, 0); a.match(r.aus, /Eingetragen: 1[^]*::warning::[^]*PUSH_SCHLUESSEL/); a.equal(r.post.length, 0);
    r = await h.lauf(['pruefe.js', 'taeglich'], { PUSH_SCHLUESSEL: '' }); a.equal(r.ende, 0); a.equal(r.post.length, 0); r = await h.lauf(['pruefe.js', 'taeglich']); a.equal(r.post.length, 1, 'abends nachgeholt');
  } finally { h.zu(); }
});
test('Laptop ausgefallen: abends fragt GitHub bei YouTube nach', async () => {
  const h = await haus(), g = handy('alle', 'eins'); try {
    await h.daten({ videos: [], ohne: [{ id: 'CCCCCCCCCCC', titel: 'GEHEIM', datum: heute, chat: true, seit: jetzt - 6 * 3600 }] }); h.geraet(g, 'eins');
    h.live('live'); let r = await h.lauf(['pruefe.js', 'taeglich']); a.equal(r.post.length, 0, 'läuft noch'); h.live('none'); r = await h.lauf(['pruefe.js', 'taeglich']); a.equal(r.post.length, 1, r.aus); a.ok(!/Kapitel/.test(g.lies(r.post[0][1]).text)); r = await h.lauf(['pruefe.js', 'taeglich']); a.equal(r.post.length, 0);
  } finally { h.zu(); }
});
test('Testnachricht geht nur an das eigene Gerät', async () => {
  const h = await haus(), g = handy('tage', 'eins'); try {
    await h.daten(K.sauberDaten({ videos: [{ id: 'DDDDDDDDDDD', titel: 'GEHEIM', datum: '2026-12-25', dauer: 9, kapitel: K.kapitelAus('0:00 Orchester') }], ohne: [] })); h.geraet(g, 'eins'); h.geraet(handy('alle', 'zwei'), 'zwei');
    const bestelle = async name => h.lege(h.D + 'tabellen/probe.txt', await K.verschluessle({ geraet: name }, h.code)); await bestelle('eins'.padEnd(22, 'x')); let r = await h.lauf(['nachricht.js', 'probe']); a.equal(r.ende, 0, r.aus);
    a.deepEqual(r.post.map(p => p[0]), ['eins']); a.deepEqual(g.lies(r.post[0][1]), { titel: 'Test: Gottesdienst ist fertig', text: '1. Weihnachtstag, 25.12.2026 · 1 Eintrag', id: 'DDDDDDDDDDD' }); a.ok(!h.f.has(h.D + 'tabellen/probe.txt'));
    await bestelle('fehlt'.padEnd(22, 'x')); r = await h.lauf(['nachricht.js', 'probe']); a.equal(r.ende, 1); a.match(r.aus, /nicht angemeldet/); a.ok(h.f.has(h.D + 'tabellen/probe.txt'));
  } finally { h.zu(); }
});
