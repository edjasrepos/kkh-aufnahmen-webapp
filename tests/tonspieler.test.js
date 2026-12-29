// Gottesdienste nur mit Ton: Player, Sperrbildschirm, Übergang zu YouTube, abgelaufene Adresse. GitHub, YouTube und der Tonspeicher sind nachgebildet.
const test = require('node:test'), a = require('node:assert/strict'), { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), K = require('../kern.js');
const wurzel = path.join(__dirname, '..'), art = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' }, bilder = process.env.BILDER;
const TON = 'ton20230319', HOST = 'a'.repeat(32) + '.eu.r2.cloudflarestorage.com', DAUER = 600;
function wav(sek) { const n = sek * 8000, b = Buffer.alloc(44 + n, 128); b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40); return b; }
test('Unterschrift stimmt mit dem Beispiel von Amazon überein', async () => {
  const z = { host: 'examplebucket.s3.amazonaws.com', id: 'AKIAIOSFODNN7EXAMPLE', geheim: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY' };
  a.match(await K.signiere(z, 'test.txt', { ms: Date.UTC(2013, 4, 24), region: 'us-east-1', sek: 86400 }), /Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404$/);
  a.deepEqual([K.tonId('2023-03-19'), K.tonId('2022-10-02', 2)].map(i => [i, K.ID.test(i), K.nurTon(i)]), [[TON, true, true], ['to220221002', true, true]]); a.ok(!K.nurTon('tonABCDEFGH')); a.ok(!K.nurTon('AAAAAAAAAAA'));
});
test('Tonplayer', async t => {
  const srv = http.createServer((q, r) => { const f = path.join(wurzel, q.url.split('?')[0].replace(/^\/app\//, '') || 'index.html'); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': art[f.split('.').pop()] || 'text/plain' }); r.end(fs.readFileSync(f)); }).listen(0);
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); t.after(() => { srv.close(); return b.close(); });
  const code = K.neuerCode(), url = 'http://localhost:' + srv.address().port + '/app/', klang = wav(DAUER), kap = (t, bis, kat, titel) => ({ id: 'a' + t, t, bis, art: kat, kat, titel, auto: true });
  const lied = [kap(60, 120, 'Chorlied', 'Erstes Chorlied'), kap(200, 260, 'Gruppenlied', 'Zweites Lied'), kap(300, 500, 'Predigt', 'Johannes 3, 16')];
  const daten = await K.verschluessle(K.sauberDaten({ videos: [{ id: TON, titel: 'Klosterkirche Hennef 19.03.2023 Gottesdienst', datum: '2023-03-19', dauer: DAUER, chat: true, kapitel: lied }, { id: 'AAAAAAAAAAA', titel: 'Gottesdienst 12.03.2023', datum: '2023-03-12', dauer: 5000, kapitel: [kap(10, 70, 'Chorlied', 'Lied bei YouTube')] }], ohne: [{ id: 'ton20230316', titel: 'Klosterkirche Hennef 16.03.2023 Gottesdienst', datum: '2023-03-16', chat: true, seit: 1 }] }), code);
  const zugang = await K.verschluessle({ host: HOST, id: 'LESEN', geheim: 'GEHEIM' }, code);
  async function geraet() {
    const c = await b.newContext({ ...devices['Pixel 7'] }), p = await c.newPage(), s = { fehler: [], ton: [], youtube: 0, zugang: 0, sperre: 0, mitZugang: true }; p.setDefaultTimeout(6000);
    p.on('pageerror', e => s.fehler.push(e.message)); p.on('console', m => { if (/Content Security/.test(m.text())) s.fehler.push(m.text()); });
    await c.addInitScript(() => addEventListener('DOMContentLoaded', () => { const k = document.querySelector('#alleKlappen'); if (!k) return; const w = new MutationObserver(() => { if (k.disabled || !k.classList.contains('zu')) return; w.disconnect(); k.click(); }); w.observe(k, { attributes: true }); }));
    await c.route(/^https:/, r => {
      const u = new URL(r.request().url()), cors = { 'access-control-allow-origin': '*' };
      if (/github/.test(u.host)) { if (/ton\/zugang\.txt$/.test(u.pathname)) { s.zugang++; return s.mitZugang ? r.fulfill({ headers: cors, body: zugang }) : r.fulfill({ status: 404, headers: cors, body: '' }); } return r.fulfill({ headers: cors, body: daten }); }
      if (u.host === HOST) { s.ton.push(u.pathname); if (s.sperre) { s.sperre--; return r.fulfill({ status: 403, body: '' }); } const m = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || ''), von = m ? +m[1] : 0, bis = m && m[2] ? +m[2] : klang.length - 1; return r.fulfill({ status: m ? 206 : 200, headers: { 'content-type': 'audio/wav', 'accept-ranges': 'bytes', ...(m && { 'content-range': `bytes ${von}-${bis}/${klang.length}` }) }, body: klang.subarray(von, bis + 1) }); }
      if (/youtube|ytimg/.test(u.host)) { s.youtube++; return u.host === 'www.youtube.com' ? r.fulfill({ contentType: 'text/html', body: '<p>YT' }) : r.abort(); } return r.abort();
    });
    await p.goto(url + '#e=' + code); await p.waitForSelector('.kapitel'); return { p, s };
  }
  const sek = async p => { const m = (await p.textContent('#sZeit')).split(' / ')[0].split(':').map(Number); return m.reduce((x, y) => x * 60 + y, 0); }, start = (p, titel) => p.locator('#videos .kapitel', { hasText: titel }).locator('.eintrag').click(), an = p => p.waitForSelector('#sPause.an'), bis = (p, x) => p.waitForFunction(x => document.querySelector('#sTitel').textContent === x, x);

  await t.test('Geschwindigkeit verdeckt Datum und Anlass nicht', async () => {
    const { p } = await geraet(); await p.waitForFunction(() => localStorage['kkh:ton']); await start(p, 'Johannes 3, 16'); await an(p); await p.click('#sTempo'); await p.locator('#teListe button', { hasText: '2x' }).first().click(); await p.waitForSelector('#sTempo.an');
    for (const width of [412, 360, 320]) { await p.setViewportSize({ width, height: 839 }); await p.waitForTimeout(100); const m = await p.evaluate(() => { const q = x => document.querySelector(x).getBoundingClientRect(), t = q('#sTempo'); return { info: q('#sInfo span').bottom, zeit: q('#sZeit').top, oben: t.top, unten: t.bottom, balken: q('#sBalken').top, text: document.querySelector('#sInfo').textContent }; });
      if (bilder) await p.screenshot({ path: bilder + '/tontempo' + width + '.png' }); a.ok(m.oben >= m.info, 'Abstand bei ' + width + ': ' + JSON.stringify(m)); }
    await p.context().close();
  });
  await t.test('spielt, springt, pausiert, ohne YouTube und ohne Tippschutz', async () => {
    const { p, s } = await geraet(); await p.waitForFunction(() => localStorage['kkh:ton']); await start(p, 'Johannes 3, 16'); await an(p); await p.waitForFunction(() => /^0:0[1-4] \/ 3:2/.test(document.querySelector('#sZeit').textContent));
    a.equal(s.ton[0], '/kkh-aufnahmen/' + TON + '.m4a'); a.equal(s.youtube, 0, 'nichts von YouTube'); a.ok(!await p.isVisible('#sSperre')); a.match(await p.getAttribute('#sBild img', 'src'), /kirche-512/); if (bilder) await p.screenshot({ path: bilder + '/ton.png' });
    a.deepEqual(await p.evaluate(() => { const m = navigator.mediaSession.metadata; return [m.title, m.artist, m.album, navigator.mediaSession.playbackState]; }), ['Johannes 3, 16', 'Predigt, 19.03.2023, Sonntag', 'Klosterkirche Hennef', 'playing']);
    const vor = await sek(p); await p.click('#sPlus'); await p.waitForFunction(v => { const m = document.querySelector('#sZeit').textContent.split(' / ')[0].split(':'); return m[0] * 60 + +m[1] >= v + 10; }, vor); await p.click('#sPause'); await p.waitForSelector('#sPause:not(.an)'); const halt = await sek(p); await p.waitForTimeout(1300); a.equal(await sek(p), halt); await p.click('#sPause'); await an(p);
    await p.evaluate(() => { const x = document.querySelector('#sBalken'); x.value = 150; x.oninput(); x.onchange(); }); await p.waitForFunction(() => /^2:3[0-5]/.test(document.querySelector('#sZeit').textContent));
    // Neu geladen: angehalten an derselben Stelle, dann weiter
    await p.click('#sPause'); await p.waitForTimeout(2200); const da = await sek(p); await p.reload(); await p.waitForSelector('.kapitel'); a.ok(Math.abs(await sek(p) - da) <= 1); await p.waitForFunction(() => Spieler.gezeigt()); await p.click('#sPause'); await an(p); await p.waitForFunction(() => /^2:3/.test(document.querySelector('#sZeit').textContent)); a.equal(s.zugang, 1, 'Zugang gemerkt'); a.deepEqual(s.fehler, []);
    // Menü ohne YouTube; Predigt mit Ton lässt sich nicht teilen
    await p.click('#sMehr'); a.ok(!/YouTube/.test(await p.textContent('#dMenue'))); await p.keyboard.press('Escape'); a.ok(!await p.isVisible('#sTeilen'));
    if (bilder) { await p.click('#sAuto'); await p.waitForTimeout(300); await p.screenshot({ path: bilder + '/tonauto.png' }); } a.equal(await p.locator('iframe').count(), 0); await p.context().close();
  });
  await t.test('Ende des Eintrags führt zum nächsten Lied, auch von Ton zu YouTube und zurück', async () => {
    const { p, s } = await geraet(); await p.waitForFunction(() => localStorage['kkh:ton']); await start(p, 'Erstes Chorlied'); await an(p); await p.waitForFunction(() => /^0:0[1-9]/.test(document.querySelector('#sZeit').textContent)); await p.evaluate(() => { const x = document.querySelector('#sBalken'); x.value = 60; x.oninput(); x.onchange(); });
    await bis(p, 'Zweites Lied'); await p.waitForFunction(() => /^0:0[1-9]/.test(document.querySelector('#sZeit').textContent)); const geladen = s.ton.length; await p.click('#sVor'); await bis(p, 'Erstes Chorlied'); await an(p); a.equal(s.ton.length, geladen, 'gleiche Datei wird nicht neu geladen');
    await p.click('#sNach'); await p.click('#sNach'); await bis(p, 'Lied bei YouTube'); await p.waitForSelector('#sBild iframe'); a.ok(await p.isVisible('#sSperre')); a.equal(await p.evaluate(() => navigator.mediaSession.metadata), null);
    await p.click('#sVor'); await bis(p, 'Zweites Lied'); await an(p); a.equal(await p.locator('iframe').count(), 0); await p.waitForFunction(() => /^0:0[1-9]/.test(document.querySelector('#sZeit').textContent)); a.deepEqual(s.fehler, []); await p.context().close();
  });
  await t.test('Sperrbildschirm: Pause, Weiter und Ende kommen an, die Zeit bleibt stehen', async () => {
    const { p, s } = await geraet(); await p.evaluate(() => { const m = navigator.mediaSession, alt = m.setActionHandler.bind(m), lage = m.setPositionState.bind(m); window.tasten = {}; m.setActionHandler = (w, f) => { tasten[w] = f; alt(w, f); }; m.setPositionState = x => { window.lage = x; lage(x); }; });
    const ist = () => p.evaluate(() => navigator.mediaSession.playbackState), wird = x => p.waitForFunction(x => navigator.mediaSession.playbackState === x, x), druck = w => p.evaluate(w => tasten[w](), w); await p.waitForFunction(() => localStorage['kkh:ton']); await start(p, 'Johannes 3, 16'); await an(p); await wird('playing'); await p.waitForFunction(() => /^0:0[1-9]/.test(document.querySelector('#sZeit').textContent));
    await druck('pause'); await wird('paused'); const halt = await sek(p); a.ok(Math.abs(await p.evaluate(() => lage.position) - halt) < 1.5); await p.waitForTimeout(1200); a.equal(await ist(), 'paused'); a.equal(await sek(p), halt); await druck('play'); await wird('playing'); await p.click('#sPause'); await wird('paused'); await p.click('#sPause'); await wird('playing');
    await p.evaluate(() => { const x = document.querySelector('#sBalken'); x.value = 202; x.oninput(); x.onchange(); }); await p.waitForFunction(() => /zu Ende/.test(document.querySelector('#sInfo').textContent)); await wird('paused'); a.deepEqual(s.fehler, []); await p.context().close();
  });
  await t.test('zurück von YouTube zur schon geladenen Tondatei ohne Kapitel: Balken, Länge und Spulen gehen', async () => {
    const { p, s } = await geraet(); await p.evaluate(() => { const m = navigator.mediaSession, alt = m.setActionHandler.bind(m), lage = m.setPositionState.bind(m); window.tasten = {}; window.lagen = []; m.setActionHandler = (w, f) => { tasten[w] = f; alt(w, f); }; m.setPositionState = x => { lagen.push(x); lage(x); }; });
    const ton = () => p.locator('[data-gottesdienst=ton20230316] .kapitel .eintrag').click(), da = () => p.waitForFunction(() => /^0:0[1-9] \/ 10:00$/.test(document.querySelector('#sZeit').textContent)), bei = x => p.waitForFunction(x => { const z = document.querySelector('#sZeit').textContent.split(' / ')[0].split(':'); return Math.abs(z[0] * 60 + +z[1] - x) <= 2; }, x);
    await p.waitForFunction(() => localStorage['kkh:ton']); await ton(); await an(p); await da(); await start(p, 'Lied bei YouTube'); await p.waitForSelector('#sBild iframe'); await ton(); await an(p); await da(); a.ok(!await p.isDisabled('#sBalken'), 'Punkt ist da'); a.equal(await p.evaluate(() => lagen.at(-1).duration), 600);
    await p.evaluate(() => tasten.seekto({ seekTime: 300 })); await bei(300); await p.waitForFunction(() => Math.abs(lagen.at(-1).position - 300) < 2); await p.click('#sPlus'); await bei(310); await p.evaluate(() => tasten.seekbackward({})); await bei(300);
    await p.click('#sPause'); await p.waitForSelector('#sPause:not(.an)'); await p.evaluate(() => tasten.seekto({ seekTime: 303 })); await bei(303); await p.waitForTimeout(600); a.ok(!await p.evaluate(() => document.querySelector('#sPause').classList.contains('an')), 'Spulen in der Pause startet nicht'); a.equal(await p.evaluate(() => navigator.mediaSession.playbackState), 'paused');
    await p.click('#sPause'); await an(p); await p.waitForTimeout(800); const n = await p.evaluate(() => lagen.length); await p.waitForTimeout(2500); a.ok(await p.evaluate(() => lagen.length) - n <= 1, 'keine Dauermeldungen, sie stören das Ziehen am Sperrbildschirm'); a.deepEqual(s.fehler, []); await p.context().close();
  });
  await t.test('ohne Kapitel: ganzer Gottesdienst mit Länge aus der Tondatei', async () => {
    const { p, s } = await geraet(); await p.waitForFunction(() => localStorage['kkh:ton']); await p.locator('[data-gottesdienst=ton20230316] .kapitel .eintrag').click(); await an(p); await p.waitForFunction(() => /\/ 10:00$/.test(document.querySelector('#sZeit').textContent)); a.equal(s.youtube, 0); a.deepEqual(s.fehler, []); await p.context().close();
  });
  await t.test('Teilen nur bei erlaubten Inhalten, nie der ganze Gottesdienst; bei YouTube unverändert', async () => {
    const { p, s } = await geraet(); await p.waitForFunction(() => localStorage['kkh:ton']); await p.evaluate(() => { window.geteilt = []; navigator.share = async x => { geteilt.push(x.text); }; });
    const hat = async knopf => { await knopf.click(); const l = await p.locator('#mePunkte > *').allTextContents(); await p.keyboard.press('Escape'); return l.includes('Teilen'); }, zeile = x => p.locator('#videos .kapitel', { hasText: x }).locator('.punkte'), kopf = id => p.locator('[data-gottesdienst=' + id + '] .vkopf .punkte');
    a.deepEqual([await hat(zeile('Erstes Chorlied')), await hat(zeile('Johannes 3, 16')), await hat(kopf(TON)), await hat(kopf('ton20230316')), await hat(kopf('AAAAAAAAAAA')), await hat(zeile('Lied bei YouTube'))], [true, false, false, false, true, true]);
    const spieler = async () => [await p.isVisible('#sTeilen'), await hat(p.locator('#sMehr'))];
    await start(p, 'Erstes Chorlied'); await bis(p, 'Erstes Chorlied'); a.deepEqual(await spieler(), [true, true]); const hoch = () => p.evaluate(() => Math.round(document.querySelector('#spieler').getBoundingClientRect().height)), h = await hoch(); if (bilder) await p.screenshot({ path: bilder + '/teilen-ja.png' }); await p.click('#sTeilen'); await p.waitForSelector('#dTeilen[open]'); await p.keyboard.press('Escape'); a.deepEqual(await p.evaluate(() => geteilt), [], 'nie nur Text');
    await start(p, 'Johannes 3, 16'); await bis(p, 'Johannes 3, 16'); a.deepEqual(await spieler(), [false, false]); if (bilder) await p.screenshot({ path: bilder + '/teilen-nein.png' }); a.equal(await hoch(), h, 'Player bleibt gleich hoch'); await p.waitForTimeout(2200); await p.reload(); await p.waitForSelector('.kapitel'); a.equal(await p.textContent('#sTitel'), 'Johannes 3, 16'); a.deepEqual(await spieler(), [false, false], 'auch nach dem Neuladen');
    await p.locator('[data-gottesdienst=ton20230316] .kapitel .eintrag').click(); await bis(p, 'Ganzer Gottesdienst'); a.deepEqual(await spieler(), [false, false]);
    // Playlists: feste Liste der Predigten
    await p.click('[data-tab=dListen]'); const pl = p.locator('.pl', { hasText: 'Predigten' }); await pl.locator('.plname').click(); a.equal(await hat(pl.locator('ol .punkte').first()), false); const ch = p.locator('.pl', { hasText: 'Chorlieder' }); await ch.locator('.plname').click(); a.equal(await hat(ch.locator('ol .punkte').first()), true);
    a.deepEqual(s.fehler, []); await p.context().close();
  });
  await t.test('abgelaufene Adresse: neue holen und weiter; bleibt es dabei, klare Meldung und noch einmal versuchen', async () => {
    const { p, s } = await geraet(); await p.waitForFunction(() => localStorage['kkh:ton']); s.sperre = 1; await start(p, 'Zweites Lied'); await an(p); await p.waitForFunction(() => /^0:0[1-9]/.test(document.querySelector('#sZeit').textContent)); a.equal(s.zugang, 2);
    s.sperre = 99; await p.locator('[data-gottesdienst=ton20230316] .kapitel .eintrag').click(); await p.waitForFunction(() => /nicht laden/.test(document.querySelector('#meldung').textContent)); a.ok(s.ton.length < 12, 'keine Endlosschleife'); a.ok(!await p.evaluate(() => document.querySelector('#sPause').classList.contains('an')));
    s.sperre = 0; await p.click('#sPause'); await an(p); await p.waitForFunction(() => /^0:0[1-9]/.test(document.querySelector('#sZeit').textContent)); a.equal(await p.textContent('#meldung'), ''); a.deepEqual(s.fehler, []); await p.context().close();
  });
  await t.test('Zugang fehlt noch: Meldung statt Stille', async () => {
    const { p, s } = await geraet(); s.mitZugang = false; await p.evaluate(() => localStorage.removeItem('kkh:ton')); await p.reload(); await p.waitForSelector('.kapitel'); await start(p, 'Zweites Lied'); await p.waitForFunction(() => /nicht laden/.test(document.querySelector('#meldung').textContent)); a.equal(s.ton.length, 0); a.deepEqual(s.fehler, []); await p.context().close();
  });
});
