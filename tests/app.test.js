// Ganze App im Browser; GitHub und YouTube sind nachgebildet.
const { chromium, devices } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), a = require('node:assert/strict');
const wurzel = path.join(__dirname, '..'), art = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', webmanifest: 'application/manifest+json' };
const bilder = process.env.BILDER;
(async () => {
  const srv = http.createServer((q, r) => { let p = q.url.split('?')[0].replace(/^\/app\//, ''); p = p || 'index.html'; const f = path.join(wurzel, p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': art[p.split('.').pop()] || 'text/plain' }); r.end(fs.readFileSync(f)); }).listen(0);
  const url = 'http://localhost:' + srv.address().port + '/app/', b = await chromium.launch(), fehler = [];
  let datei = null, sha = 0, konflikt = 0, nachrichten = [];
  const yt = { AAAAAAAAAAA: ['Gottesdienst 13.12.2026', '00:00 Gemeinsamer Gesang\n21:10 Predigt 1: Matthäus 11, 2-10\n43:57 Chorlied: Das ist der Tag'], BBBBBBBBBBB: ['Gottesdienst 06.12.2026', 'Ohne Zeiten'], CCCCCCCCCCC: ['Gottesdienst 28.12.2025', '0:00 Orchester\n5:00 <img src=x onerror=window.xss=1>'] };
  // Nachgebildeter YouTube-Player, 1000-mal so schnell. Wie das Original beachtet er keine Endzeit; „spielt“ meldet er absichtlich nie.
  // STUMMVIDEO1 meldet dagegen nur einmal die Zeit und danach nur noch „spielt“.
  const PLAYER = `<script>let q=new URLSearchParams(location.search),v=location.pathname.slice(7),t=+q.get('start'),z=1,ok=0,einmal=0;const m=o=>parent.postMessage(JSON.stringify(o),'*'),i=o=>m({event:'infoDelivery',info:o});
    addEventListener('message',x=>{const d=JSON.parse(x.data);if(d.event==='listening'&&!ok){ok=1;m({event:'onReady'})}if(d.func==='loadVideoById'){i({currentTime:t,playerState:3});({videoId:v,startSeconds:t}=d.args[0]);z=1;einmal=0;m({event:'onStateChange',info:-1})}if(d.func==='pauseVideo'){z=2;m({event:'onStateChange',info:2})}if(d.func==='seekTo'){i({currentTime:t});t=d.args[0];i({currentTime:t})}if(d.func==='playVideo')z=1});
    setInterval(()=>{if(!ok)return;if(v==='STUMMVIDEO1'){if(!einmal++)i({currentTime:t});m({event:'onStateChange',info:z});return}if(z===1){t+=t%100?3:4;i({currentTime:t})}},4)<\/script>`;
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  async function geraet(opt) {
    const c = await b.newContext(opt); c.setDefaultTimeout(5000); const p = await c.newPage();
    p.on('pageerror', e => fehler.push(e.message)); p.on('dialog', d => d.accept());
    p.on('console', m => { if (/Content Security/.test(m.text())) fehler.push(m.text()); });
    await c.route(/^https:/, async r => {
      const q = r.request(), u = new URL(q.url()), gib = (status, j) => r.fulfill({ status, headers: cors, body: typeof j === 'string' ? j : JSON.stringify(j) });
      if (q.method() === 'OPTIONS') return gib(200, '');
      if (u.host === 'raw.githubusercontent.com') return datei ? gib(200, datei) : gib(404, '');
      if (u.host === 'api.github.com') {
        if (q.headers().authorization !== 'Bearer pat') return gib(401, {});
        if (q.method() === 'PUT') { const x = JSON.parse(q.postData()); if (konflikt-- > 0 || (x.sha || null) !== (datei ? 's' + sha : null)) return gib(409, {}); datei = Buffer.from(x.content, 'base64').toString(); sha++; nachrichten.push(x.message); return gib(200, {}); }
        if (u.pathname.includes('/contents/')) return datei ? gib(200, { sha: 's' + sha, encoding: 'base64', content: Buffer.from(datei).toString('base64') }) : gib(404, {});
        return gib(200, {});
      }
      if (u.host === 'www.googleapis.com') return gib(200, { items: u.searchParams.get('id').split(',').filter(i => yt[i]).map(id => ({ id, snippet: { title: yt[id][0], description: yt[id][1], publishedAt: '2026-01-01T00:00:00Z' }, contentDetails: { duration: 'PT1H40M5S' } })) });
      if (u.host === 'www.youtube.com' && u.pathname.startsWith('/embed/')) return r.fulfill({ status: 200, contentType: 'text/html', body: PLAYER });
      return r.abort();
    });
    return p;
  }
  const warte = (p, sel, t) => p.waitForFunction(([s, x]) => document.querySelector(s).textContent.includes(x), [sel, t], { timeout: 5000 });
  const menue = async (p, sel, i, text) => { await p.locator(sel + ' .punkte').nth(i).click(); await p.click('#mePunkte >> text=' + text); };
  // Verwalten
  const c = await geraet({ viewport: { width: 900, height: 900 } }); await c.goto(url);
  a.ok(await c.isVisible('#willkommen')); a.ok(!await c.isVisible('#zuNeu'));
  await c.click('[data-tab=dEinst]'); await c.click('#verwalten summary'); await c.fill('#ePat', 'pat'); await c.fill('#eYt', 'yt'); await c.click('#eSpeichern'); await c.waitForSelector('#dEinst', { state: 'hidden' });
  await c.click('#zuNeu'); await c.fill('#nLinks', 'https://m.youtube.com/watch?v=AAAAAAAAAAA https://youtu.be/BBBBBBBBBBB\nhttps://youtu.be/CCCCCCCCCCC'); konflikt = 1; await c.click('#nLos');
  await warte(c, '#meldung', 'Hinzugefügt: 2, Kapitel folgen: 1'); await c.waitForSelector('#dNeu', { state: 'hidden' });
  { // Ohne Kapitel: sofort sichtbar und abspielbar; Aktualisieren im Menü und für alle
    a.equal(await c.locator('.video').count(), 3); const w = c.locator('.video:has-text("Kapitel folgen")'), akt = async (n, t) => { await w.or(c.locator('.video')).nth(0).waitFor(); await c.locator('.video:has-text("' + n + '") .vkopf .punkte').click(); await c.click('#mePunkte >> text=Aktualisieren'); await warte(c, '#meldung', t); };
    // eigener Punkt im Filter; auch ältere ohne laufende Prüfung stehen in der Liste
    const O = '#kats label:has-text("Gottesdienst ohne Kapitel")'; await c.click('#fText'); a.equal(await c.locator(O + ' small').textContent(), '1'); await c.click('#fNichts'); a.equal(await c.locator('.video').count(), 0); await c.click(O); a.equal(await c.locator('.video').count(), 1); a.equal(await w.count(), 1); a.equal(await c.textContent('#anzahl'), '1 Eintrag'); if (bilder) await c.screenshot({ path: bilder + '/ohnefilter.png' }); await c.click('#fLieder'); a.equal(await w.count(), 0); await c.click('#fAlle'); await c.click('h1');
    await c.fill('#q', '2. advent'); a.equal(await c.locator('.video').count(), 1); await c.fill('#q', 'ohne kapitel'); a.equal(await w.count(), 1); await c.fill('#q', '');
    { const alt = datei, cd = await c.evaluate(() => localStorage['kkh:code']), K = require('../kern.js'), d = await K.entschluessle(datei, cd); d.ohne.push({ id: 'EEEEEEEEEEE', titel: 'Alt 07.01.2024', datum: '2024-01-07' }); datei = await K.verschluessle(d, cd); const e = await geraet({ ...devices['Pixel 7'] }); await e.goto(url + '#e=' + cd); await e.waitForSelector('.video:has-text("07.01.2024") >> text=Ohne Kapitel'); a.equal(await e.locator('.video').count(), 4);
      await e.evaluate(() => { localStorage['kkh:filter'] = '["Predigt"]'; localStorage.removeItem('kkh:filterOhne'); }); await e.reload(); await e.waitForSelector('.kapitel'); a.equal(await e.locator('text=Ganzer Gottesdienst').count(), 0, 'schon gefiltert: nicht ungefragt dazu'); await e.close(); datei = alt; }
    a.equal(await w.count(), 1); await w.locator('.spielknopf').click(); await warte(c, '#sTitel', 'Ganzer Gottesdienst'); if (bilder) await c.screenshot({ path: bilder + '/folgen.png' });
    const g = await geraet({ ...devices['Pixel 7'] }); await g.goto(url + '#e=' + await c.evaluate(() => localStorage['kkh:code'])); await g.waitForSelector('text=Kapitel folgen'); await g.locator('.video:has-text("Kapitel folgen") .vkopf .punkte').click(); a.equal(await g.textContent('#mePunkte'), 'In YouTube oder Brave öffnen'); await g.click('#dMenue [data-zu]'); if (bilder) await g.screenshot({ path: bilder + '/folgenhandy.png' }); await g.close();
    const n = nachrichten.length; await akt('06.12.2026', 'noch keine Kapitel'); a.equal(nachrichten.length, n, 'nichts Neues, nichts gespeichert');
    yt.BBBBBBBBBBB[1] = '0:00 Chorlied: Halb'; await akt('06.12.2026', 'Kapitel gefunden'); a.equal(await w.count(), 0); a.match(await c.textContent('#videos'), /Halb/);
    yt.BBBBBBBBBBB[1] = '0:00 Chorlied: Ganz\n9:00 Orchester: Suite'; await akt('06.12.2026', 'Aktualisiert'); a.match(await c.textContent('#videos'), /Ganz[^]*Suite/); a.ok(!/Halb/.test(await c.textContent('#videos'))); await akt('06.12.2026', 'neuesten Stand');
    // eigene Änderung gegen neue von YouTube: fragen, Vorgabe ist behalten
    await c.locator('.kapitel:has-text("Suite") .punkte').click(); await c.click('#mePunkte >> text=Eintrag ändern'); await c.fill('#iTitel', 'Meins'); await c.click('#kSpeichern'); await c.waitForSelector('#dKapitel', { state: 'hidden' });
    yt.BBBBBBBBBBB[1] = '0:00 Chorlied: Ganz\n9:00 Orchester: Anders'; await c.click('#zuNeu'); if (bilder) await c.screenshot({ path: bilder + '/alleakt.png' }); await c.click('#alleAkt'); await c.waitForSelector('#dVorschlag[open]'); a.match(await c.textContent('#dVorschlag'), /Unterschiede zu YouTube[^]*Meins[^]*Anders/); if (bilder) await c.screenshot({ path: bilder + '/unterschied.png' });
    a.ok(!await c.isChecked('#vListe input')); await c.check('#vListe input'); await c.click('#vJa'); await c.waitForSelector('#dVorschlag', { state: 'hidden' }); a.match(await c.textContent('#videos'), /Anders/); a.ok(!/Meins/.test(await c.textContent('#videos')));
    await menue(c, '.video:has-text("06.12.2026") .vkopf', 0, 'Aufnahme entfernen'); await warte(c, '#meldung', 'entfernt'); }
  a.equal(await c.locator('.video').count(), 2); a.equal(await c.evaluate(() => window.xss), undefined);
  a.ok(!/Gottesdienst|AAAA/.test(datei), 'verschlüsselt'); a.ok(nachrichten.every(x => x === 'Aktualisiert'));
  await c.fill('#q', 'mathäus 11'); a.equal(await c.textContent('#anzahl'), '1 Eintrag'); await c.fill('#q', '');
  a.match(await c.textContent('#videos'), /Gemeinsamer Gesang/); a.equal(await c.textContent('#fText'), 'Inhalte: alle'); await c.click('#fText');
  a.deepEqual(await c.evaluate(() => [...document.querySelectorAll('#kats input:not(:checked)')].map(x => x.value)), []); { const n = await c.evaluate(() => [...document.querySelectorAll('#kats small')].map(x => +x.textContent)); a.deepEqual(n, [...n].sort((x, y) => y - x)); a.ok(n[0] > 0); a.equal(await c.locator('#kats label:visible').count(), n.filter(Boolean).length); }
  await c.click('#fNichts'); a.equal(await c.textContent('#anzahl'), '0 Einträge'); await c.click('#kats >> text=Chorlied'); a.equal(await c.textContent('#anzahl'), '1 Eintrag'); await c.click('#fLieder'); a.equal(await c.textContent('#anzahl'), '2 Einträge'); if (bilder) await c.screenshot({ path: bilder + '/pc.png' }); await c.click('#fAlle'); a.equal(await c.textContent('#anzahl'), '5 Einträge'); await c.click('h1'); a.ok(!await c.isVisible('#fFeld'));
  await c.check('#fehlt'); a.equal(await c.textContent('#anzahl'), '1 Eintrag'); await c.uncheck('#fehlt');
  { // Zeitfilter: Jahr, Monat, Tag, Zeitraum
    const n = () => c.locator('.video').count(), z = () => c.textContent('#zText'), alle = await n(); a.equal(await z(), 'Zeit: alle'); await c.click('#zText');
    await c.selectOption('#zJahr', '2025'); a.equal(await n(), 1); a.equal(await z(), 'Zeit: 2025'); await c.selectOption('#zMonat', '2025-12'); a.equal(await n(), 1); a.equal(await z(), 'Zeit: Dezember 2025'); await c.selectOption('#zTag', '2026-12-13'); a.equal(await n(), 1); a.equal(await z(), 'Zeit: 3. Advent, So 13.12.2026'); a.match(await c.locator('.video h2').first().textContent(), /^3\. Advent, Sonntag/); a.ok(await c.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await c.fill('#zVon', '2026-01-01'); a.equal(await n(), 1); a.equal(await z(), 'Zeit: ab 01.01.2026'); await c.fill('#zBis', '2025-12-28'); a.equal(await n(), alle - 1 || 1); a.match(await z(), /28\.12\.2025 bis 01\.01\.2026/); await c.fill('#zVon', '2024-01-01'); await c.fill('#zBis', '2024-02-01'); a.equal(await n(), 0); a.match(await c.textContent('#videos'), /Nichts gefunden/);
    await c.check('[name=zArt][value=""]'); a.equal(await n(), alle); await c.click('h1'); a.ok(!await c.isVisible('#zVon')); }
  const linkVon = async s => { await s.locator('.kapitel .punkte').nth(1).click(); const h = await s.locator('#mePunkte a').getAttribute('href'); await s.click('#dMenue [data-zu]'); return h; };
  a.equal(await linkVon(c), 'https://www.youtube.com/watch?v=AAAAAAAAAAA&t=1270s');
  const code = await c.evaluate(() => localStorage['kkh:code']);
  // Nur lesen, Android
  const u = await geraet({ ...devices['Pixel 7'] }); await u.goto(url + '#e=' + code); await u.waitForSelector('.kapitel'); await u.click('#fText'); if (bilder) await u.screenshot({ path: bilder + '/filter.png' }); await u.click('#fAlle'); await u.click('h1');
  a.equal(new URL(u.url()).hash, ''); a.ok(!await u.isVisible('#zuNeu')); await u.locator('.vkopf .punkte').first().click(); if (bilder) await u.screenshot({ path: bilder + '/menue.png' }); a.equal(await u.textContent('#mePunkte'), 'Eintrag vorschlagen'); await u.click('#dMenue [data-zu]');
  const link = () => linkVon(u);
  // Öffnen: eigene Auswahl mit YouTube-App, Brave, Browser; fest einstellbar; Hinweis, wenn Brave fehlt
  const wahl = async () => { await u.waitForSelector('#dMenue[open] >> text=YouTube-App'); return u.locator('#mePunkte a').evaluateAll(l => l.map(x => x.textContent + ' ' + x.getAttribute('href'))); };
  a.match(await link(), /^https:/); await menue(u, '.kapitel', 1, 'In YouTube oder Brave öffnen'); const w = await wahl(); if (bilder) await u.screenshot({ path: bilder + '/oeffnen.png' });
  a.match(w[0], /^YouTube-App intent:\/\/www\.youtube\.com\/watch\?v=AAAAAAAAAAA&t=1270s#Intent;scheme=vnd\.youtube;.*package=com\.google\.android\.youtube;/); a.match(w[1], /^Brave intent:.*scheme=https;.*package=com\.brave\.browser;.*%23o%3DAAAAAAAAAAA\.1270;end$/); a.match(w[2], /^Browser https:/); await u.click('#dMenue [data-zu]');
  await u.evaluate(() => { location.hash = '#o=AAAAAAAAAAA.1270'; }); await wahl(); a.match(await u.textContent('#meInfo'), /Brave wurde nicht/); await u.click('#dMenue [data-zu]');
  for (const [v, m] of [['brave', /com\.brave/], ['yt', /vnd\.youtube/], ['fragen', /^https:/]]) { await u.click('[data-tab=dEinst]'); await u.selectOption('#eOeffnen', v); await u.click('#eSpeichern'); await u.waitForSelector('#dEinst', { state: 'hidden' }); a.match(await link(), m); }
  await menue(u, '.kapitel', 0, 'Änderung vorschlagen'); await u.fill('#iTitel', 'Neuer Titel'); a.equal(await u.textContent('#kSpeichern'), 'Änderung vorschlagen'); if (bilder) await u.screenshot({ path: bilder + '/dialog.png' });
  const vorher = datei; await u.click('#kSpeichern'); await u.waitForSelector('#sendeleiste:not([hidden])'); a.equal(datei, vorher); await u.waitForFunction(() => document.querySelector('#senden').href.startsWith('https://wa.me/'));
  a.ok(await u.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); if (bilder) await u.screenshot({ path: bilder + '/handy.png' });
  const nachricht = new URL(await u.getAttribute('#senden', 'href')).searchParams.get('text'), v = nachricht.slice(nachricht.indexOf('#v='));
  // Vorschlag übernehmen
  await c.evaluate(h => { location.hash = h; }, v); await c.waitForSelector('#dVorschlag[open]'); a.match(await c.textContent('#vListe'), /Neuer Titel/); await c.click('#vJa'); await c.waitForSelector('#dVorschlag', { state: 'hidden' }); a.match(await c.textContent('#videos'), /Neuer Titel/);
  await u.reload(); await u.waitForSelector('text=Neuer Titel'); await u.waitForSelector('#sendeleiste', { state: 'hidden' });
  // Playlist: merken, sortieren, abspielen, von selbst weiter, Ende
  const merken = async (i, name) => { await menue(u, '.kapitel:has-text("' + i + '")', 0, 'In Playlist merken'); if (name) await u.fill('#mName', name); else await u.locator('#mListen input').first().check(); await u.click('#fMerken .haupt'); };
  await merken('Neuer Titel', 'Chorlieder'); await merken('Das ist der Tag'); await merken('Orchester');
  await u.reload(); await u.waitForSelector('.kapitel'); await u.waitForSelector('#sBild img'); a.equal(await u.textContent('#sTitel'), 'Neuer Titel'); a.equal(await u.locator('#sBild iframe').count(), 0); // bereit, aber pausiert
  if (bilder) await u.screenshot({ path: bilder + '/bereit.png' }); await u.click('#sNach'); a.equal(await u.textContent('#sTitel'), 'Das ist der Tag'); a.equal(await u.locator('#sBild iframe').count(), 0);
  await u.fill('#q', 'orchester'); a.equal(await u.textContent('#sTitel'), 'Orchester'); await u.fill('#q', ''); a.equal(await u.textContent('#sTitel'), 'Neuer Titel');
  await u.click('[data-tab=dListen]'); a.equal(await u.locator('.pl li').count(), 3); await menue(u, '.pl li', 1, 'Nach oben'); a.match(await u.locator('.pl li').first().textContent(), /Das ist der Tag/);
  await u.locator('.pl .pille').click(); await warte(u, '#sInfo', '1 von 3'); a.match(await u.getAttribute('#sBild iframe', 'src'), /embed\/AAAAAAAAAAA\?.*start=2637&origin/);
  await warte(u, '#sPause', 'Pause'); a.match(await u.textContent('#sZeit'), /\/ 56:08$/); await u.click('#sPause'); await warte(u, '#sPause', 'Weiter'); a.equal(await u.locator('.pl .aktiv').count(), 1); if (bilder) await u.screenshot({ path: bilder + '/listen.png' });
  a.ok(await u.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await u.click('#sPause'); await warte(u, '#sInfo', '2 von 3'); await u.click('#sNach'); await warte(u, '#sInfo', '3 von 3'); await warte(u, '#sInfo', 'Playlist zu Ende'); await u.click('[data-tab=liste]');
  // Tippen auf die Zeile spielt ab, nochmal pausiert; auch in der Playlist
  for (const sel of ['.kapitel:has-text("Das ist der Tag")', '.pl li:has-text("Das ist der Tag")']) {
    if (sel[1] === 'p') await u.click('[data-tab=dListen]'); const z = u.locator(sel).first(); await z.locator('strong').click(); await u.waitForSelector(sel + '.aktiv .spielknopf.an'); a.equal(await u.locator('#dMenue[open]').count(), 0); await z.locator('strong').click(); await u.waitForSelector(sel + '.aktiv .spielknopf:not(.an)'); if (bilder) await u.screenshot({ path: bilder + '/tippen' + sel[1] + '.png' });
  } await u.click('[data-tab=liste]');
  // Plus bei jedem Lied, nicht bei Predigten; im Menü bleibt der Punkt zusätzlich
  a.equal(await u.locator('.kapitel .plus').count(), 3); a.equal(await u.locator('.kapitel:has-text("Predigt") .plus').count(), 0); await u.locator('.kapitel:has-text("Das ist der Tag") .plus').click(); await u.waitForSelector('#dMerken[open]'); a.equal(await u.textContent('#mTitel'), 'Das ist der Tag'); await u.click('#dMerken [data-zu]');
  a.equal(await u.locator('#treffer .punkte').count(), 0); for (const width of [320, 360, 412]) { await u.setViewportSize({ width, height: 860 }); if (bilder) await u.screenshot({ path: bilder + '/plus' + width + '.png' }); a.deepEqual(await u.evaluate(() => [...document.querySelectorAll('.kapitel button, .kapitel time, .kapitel .eintrag > span, #treffer button, #treffer span')].filter(y => y.offsetWidth && (y.getBoundingClientRect().right > innerWidth || y.scrollWidth > y.clientWidth + 1) && getComputedStyle(y).display !== 'inline').map(y => [y.className || y.tagName, y.textContent.slice(0, 20), y.scrollWidth, y.clientWidth])), [], 'Zeilen bei ' + width); } await u.setViewportSize({ width: 412, height: 839 });
  // Griff: ziehen und tippen, Video lädt nicht neu und bleibt sichtbar, Zustand bleibt gemerkt
  { const hoehe = () => u.evaluate(() => document.querySelector('#spieler').offsetHeight), gr = await hoehe(), zieh = async um => { const b = await u.locator('#sGriff').boundingBox(); await u.mouse.move(b.x + b.width / 2, b.y + 10); await u.mouse.down(); await u.mouse.move(b.x + b.width / 2, b.y + 10 + um, { steps: 4 }); await u.mouse.up(); };
    await u.evaluate(() => { document.querySelector('#sBild iframe').dataset.gleich = '1'; }); await zieh(40); const kl = await hoehe(); a.ok(kl < 80 && kl < gr * 0.6, gr + ' -> ' + kl); a.equal(await u.evaluate(() => localStorage['kkh:klein']), '1');
    for (const width of [320, 412]) { await u.setViewportSize({ width, height: 860 }); a.ok(await u.isVisible('#sBild iframe[data-gleich]')); a.ok(await u.isVisible('#sPause')); a.ok(await u.isVisible('#sNach')); a.ok(await u.isVisible('#sPlus')); a.ok(!await u.isVisible('#sMinus')); a.ok(await u.evaluate(() => document.querySelector('#sNach').getBoundingClientRect().right <= innerWidth && document.querySelector('#sText').offsetWidth > 60)); if (bilder) await u.screenshot({ path: bilder + '/mini' + width + '.png' }); }
    await zieh(-40); a.equal(await hoehe(), gr); await u.click('#sGriff'); a.equal(await hoehe(), kl); await u.click('#sGriff'); a.equal(await hoehe(), gr); a.ok(await u.isVisible('#sMinus')); }
  // Touchsperre: fängt alles ab, Musik läuft weiter, nur der ganze Bogen entsperrt
  { const offen = () => u.evaluate(() => document.querySelector('#dSperre').open), bogen = async (von, bis, r = 150, schritt = 6) => { const b = await u.locator('#spBogen').boundingBox(), p = g => [b.x + 212 - r * Math.cos(g * Math.PI / 180), b.y + 212 - r * Math.sin(g * Math.PI / 180)]; await u.mouse.move(...p(von)); await u.mouse.down(); for (let g = von; g <= bis; g += schritt) await u.mouse.move(...p(g)); if (bilder && bis === 50) await u.screenshot({ path: bilder + '/sperre.png' }); await u.mouse.up(); };
    await u.click('#sSperre'); await u.waitForSelector('#dSperre[open]'); const t = await u.textContent('#sTitel'), l = await u.evaluate(() => Spieler.aktuell().laeuft); a.equal(await u.textContent('#spTitel'), t);
    for (const s of ['#sPause', '#sNach', '[data-tab=dEinst]']) { const b = await u.locator(s).boundingBox(); await u.mouse.click(b.x + b.width / 2, b.y + b.height / 2); } a.equal(await u.textContent('#sTitel'), t); a.equal(await u.evaluate(() => Spieler.aktuell().laeuft), l); a.ok(!await u.isVisible('#dEinst')); a.ok(await offen());
    for (let i = 0; i < 4; i++) await u.keyboard.press('Escape'); await u.waitForTimeout(50); a.ok(await offen(), 'Zurück entsperrt nicht'); await bogen(0, 50); a.ok(await offen(), 'halb'); await bogen(45, 90); a.ok(await offen(), 'Start in der Mitte'); await bogen(0, 90, 150, 45); a.ok(await offen(), 'abgekürzt'); await bogen(0, 90, 60); a.ok(await offen(), 'daneben');
    a.ok(!await u.isVisible('#spText')); await u.click('#spInfo'); a.ok(await u.isVisible('#spText')); a.ok(await offen()); await u.waitForTimeout(550);
    await u.evaluate(() => document.fullscreenElement && document.exitFullscreen()); await u.waitForFunction(() => !document.fullscreenElement); a.ok(await offen(), 'Sperre bleibt ohne Vollbild');
    a.ok(/\d:\d\d/.test(await u.textContent('#spZeit'))); a.equal(await u.textContent('#spZeit'), await u.textContent('#sZeit'));
    a.equal(await u.evaluate(async () => { const z = document.querySelector('#sZeit'), alt = z.textContent; z.textContent = '9:59 / 10:00'; await new Promise(f => setTimeout(f, 0)); const neu = document.querySelector('#spZeit').textContent; z.textContent = alt; return neu; }), '9:59 / 10:00', 'Zeit läuft mit');
    for (const [width, height] of [[360, 640], [360, 780], [412, 892]]) { await u.setViewportSize({ width, height }); a.ok(await u.evaluate(() => document.querySelector('#spText').getBoundingClientRect().bottom <= document.querySelector('#spBogen').getBoundingClientRect().top + 25), 'Infotext über dem Bogen ' + width); if (bilder) await u.screenshot({ path: bilder + '/spinfo' + width + '.png' }); }
    a.ok(await u.evaluate(() => innerHeight - document.querySelector('#spBogen').getBoundingClientRect().bottom >= 115), 'Bogen über der Chrome-Meldung'); await u.click('#spInfo'); a.ok(!await u.isVisible('#spText')); await u.waitForTimeout(4700); if (bilder) await u.screenshot({ path: bilder + '/sperredunkel.png' });
    await bogen(0, 90); a.ok(!await offen(), 'entsperrt'); a.ok(await u.isVisible('#sPause')); }
  // 10 Sekunden vor und zurück, auch mehrfach schnell, bleibt im Lied
  await u.locator('.kapitel:has-text("Das ist der Tag") .spielknopf').click(); await warte(u, '#sPause', 'Pause'); await u.waitForFunction(() => /^\d+:\d\d \//.test(document.querySelector('#sZeit').textContent)); await u.click('#sPause'); await warte(u, '#sPause', 'Weiter');
  const sek = () => u.evaluate(() => { const [m, s] = document.querySelector('#sZeit').textContent.split(' / ')[0].split(':'); return m * 60 + +s; }), s0 = await sek();
  await u.evaluate(() => { for (let i = 0; i < 3; i++) document.querySelector('#sPlus').click(); }); a.equal(await sek(), s0 + 30); await u.waitForTimeout(100); a.equal(await sek(), s0 + 30); await u.click('#sMinus'); a.equal(await sek(), s0 + 20);
  await u.evaluate(() => { for (let i = 0; i < 400; i++) document.querySelector('#sMinus').click(); }); a.equal(await sek(), 0); a.match(await u.textContent('#sTitel'), /Das ist der Tag/);
  const gross = u.viewportSize(); for (const width of [320, 412]) { await u.setViewportSize({ width, height: 740 }); await u.click('#zText'); await u.waitForTimeout(60); if (bilder && width === 412) await u.screenshot({ path: bilder + '/zeit.png' }); a.ok(await u.evaluate(() => { const f = document.querySelector('#zeit .klappfeld'), r = f.getBoundingClientRect(); return f.scrollWidth <= f.clientWidth && r.left >= 0 && r.right <= innerWidth && r.bottom <= document.querySelector('#unten').getBoundingClientRect().top; }), 'Zeitfeld bei Breite ' + width); await u.click('h1'); }
  await u.setViewportSize({ width: 320, height: 700 }); await u.click('#fText'); a.ok(await u.evaluate(() => { const f = document.querySelector('#fFeld'); return f.scrollWidth <= f.clientWidth; }), 'Filterknöpfe passen'); await u.click('h1'); for (const width of [320, 360, 412]) { await u.setViewportSize({ width, height: 740 }); a.deepEqual(await u.evaluate(() => { const b = [...document.querySelectorAll('#sKnoepfe button')].map(x => [x.id, x.getBoundingClientRect()]); return b.filter(([, r], i) => r.width < 32 || r.left < 0 || r.right > innerWidth || (i && r.left < b[i - 1][1].right - 0.5)).map(x => x[0]); }), [], 'Breite ' + width); if (bilder && width !== 412) await u.screenshot({ path: bilder + '/zehn' + width + '.png' }); } await u.setViewportSize(gross);
  // Filter bleibt über dem Player und lässt sich bis zum letzten Eintrag scrollen
  for (const height of [560, 740, 860]) {
    await u.setViewportSize({ width: 412, height }); await u.evaluate(() => scrollTo(0, 0)); await u.click('#fText'); await u.waitForTimeout(80); if (bilder && height === 740) await u.screenshot({ path: bilder + '/filter.png' });
    a.ok(await u.evaluate(() => { const f = document.querySelector('#fFeld'), oben = document.querySelector('#unten').getBoundingClientRect().top; f.scrollTop = 1e4; const l = [...document.querySelectorAll('#kats label:not([hidden])')].pop().getBoundingClientRect(); return f.getBoundingClientRect().bottom <= oben && l.bottom <= oben && l.bottom <= f.getBoundingClientRect().bottom && document.querySelector('#fAlle').getBoundingClientRect().top >= f.getBoundingClientRect().top; }), 'Filter bei Höhe ' + height); await u.click('h1');
  } await u.setViewportSize(gross);
  // Zufall: alle Lieder genau einmal, laufendes Lied bleibt; aus = alte Reihenfolge
  const reihenfolge = await u.evaluate(() => { const l = Array.from({ length: 30 }, (_, i) => ({ video: 'STUMMVIDEO1', kid: 'x' + i, t: i, ende: i + 900, titel: 'L' + i, info: '' })), titel = () => document.querySelector('#sTitel').textContent, erg = [];
    Spieler.setzeZufall(true); Spieler.spiele(l, 4); for (let i = 0; i < 30; i++) { erg.push(titel()); document.querySelector('#sNach').click(); } const da = titel(); Spieler.setzeZufall(false); return { erg, da, danach: titel(), info: document.querySelector('#sInfo').textContent }; });
  a.equal(reihenfolge.erg[0], 'L4'); a.equal(new Set(reihenfolge.erg).size, 30); a.notDeepEqual(reihenfolge.erg.slice(1, 6), ['L5', 'L6', 'L7', 'L8', 'L9']); a.equal(reihenfolge.da, reihenfolge.danach); a.equal(reihenfolge.info, (+reihenfolge.da.slice(1) + 1) + ' von 30');
  a.ok(await u.isVisible('#sInfo')); await u.click('#spieler .zufall'); a.equal(await u.getAttribute('.pl .zufall', 'aria-pressed'), 'true'); a.equal(await u.evaluate(() => localStorage['kkh:zufall']), '1'); await u.click('#treffer .zufall');
  // Abspielen und Pause direkt in der Liste; nach dem Ende startet Play das Lied von vorn
  const k = u.locator('#videos .spielknopf').first(); await k.click(); await u.waitForSelector('#videos .aktiv .spielknopf.an'); await k.click(); await u.waitForSelector('#videos .aktiv .spielknopf:not(.an)'); a.match(await k.getAttribute('aria-label'), /^Abspielen/); if (bilder) await u.screenshot({ path: bilder + '/zeile.png' });
  await u.locator('.kapitel:has-text("Orchester") .spielknopf').click(); await warte(u, '#sInfo', 'Playlist zu Ende');
  a.match(await u.evaluate(() => { Spieler.umschalten(); return document.querySelector('#sInfo').textContent; }), /^3 von 3/); await warte(u, '#sInfo', 'Playlist zu Ende');
  await u.evaluate(() => Spieler.spiele([{ video: 'STUMMVIDEO1', t: 5, ende: 8, titel: 'A', info: '' }, { video: 'STUMMVIDEO1', t: 20, ende: 90, titel: 'B', info: '' }], 0)); await warte(u, '#sTitel', 'A'); await u.waitForFunction(() => document.querySelector('#sTitel').textContent === 'B', null, { timeout: 7000 });
  await u.click('#fText'); await u.click('#fNichts'); await u.click('#kats >> text=Orchester'); await u.click('h1'); a.equal((await u.textContent('#treffer .pille')).trim(), '1'); await u.click('#treffer .pille'); await warte(u, '#sInfo', '1 von 1');
  // Play mit Anzahl wird zu Pause, solange genau diese Liste läuft; andere Auswahl startet neu
  { await u.click('#fText'); await u.click('#fLieder'); await u.click('h1'); const p = '#treffer .pille', an = () => u.waitForSelector(p + '.an'), aus = () => u.waitForSelector(p + ':not(.an)'), nr = () => u.textContent('#sTitel'); await aus(); await u.click(p); await u.waitForFunction(p => { const b = document.querySelector(p), da = x => b.querySelector(x).getClientRects().length > 0; return da('.iPause') && !da('.iPlay') && /^Pause/.test(b.getAttribute('aria-label')); }, p); if (bilder) await u.screenshot({ path: bilder + '/pille.png' });
    await u.click(p); await aus(); const t = await nr(); await u.waitForSelector('#sPause:not(.an)'); await u.click(p); await an(); a.equal(await nr(), t, 'weiter, nicht von vorn'); await u.click(p); await aus();
    await u.click('#fText'); await u.click('#fNichts'); await u.click('#kats >> text=Orchester'); await u.click('h1'); await aus(); await u.click(p); await warte(u, '#sInfo', '1 von 1'); await warte(u, '#sInfo', 'Playlist zu Ende'); await aus(); }
  // Alle gefundenen Lieder merken: in vorhandene (ohne Doppelte, ohne zu entfernen) und in eine neue Playlist
  await u.click('#treffer .plus'); if (bilder) await u.screenshot({ path: bilder + '/alle.png' }); await u.click('#fMerken .haupt'); await warte(u, '#mFehler', 'auswählen'); await u.locator('#mListen input').first().check(); await u.click('#fMerken .haupt'); await warte(u, '#meldung', 'schon in der Playlist');
  await u.click('#fText'); await u.click('#fLieder'); await u.click('h1'); if (bilder) await u.screenshot({ path: bilder + '/treffer.png' }); await u.click('#treffer .plus'); await u.fill('#mName', 'Alles'); await u.click('#fMerken .haupt'); await warte(u, '#meldung', '2 Lieder hinzugefügt');
  a.deepEqual(await u.evaluate(() => JSON.parse(localStorage['kkh:listen']).map(l => [l.name, l.lieder.length, Object.keys(l.lieder[0]).join()])), [['Chorlieder', 3, 'v,k'], ['Alles', 2, 'v,k']]); await u.click('#fText'); await u.click('#fAlle'); await u.click('h1');
  // Gewählter Bereich: Gold statt Streifen, der wie ein Abspielbalken aussah
  { const f = () => u.evaluate(() => [...document.querySelectorAll('nav button')].map(b => { const s = getComputedStyle(b); return [s.color, s.borderTopWidth]; })); for (const [t, i] of [['dListen', 1], ['dEinst', 2], ['liste', 0]]) { await u.click('[data-tab=' + t + ']'); const l = await f(); a.ok(l.every(x => x[1] === '0px')); a.deepEqual(l.map(x => x[0] === 'rgb(255, 255, 255)'), [0, 1, 2].map(x => x !== i)); }
    await u.emulateMedia({ colorScheme: 'dark' }); if (bilder) await u.screenshot({ path: bilder + '/gold.png' }); await u.emulateMedia({ colorScheme: 'light' }); }
  // Version nur in den Einstellungen, gleich wie im Service Worker
  { const v = /kkh-aufnahmen-(\d+\.\d+)'/.exec(fs.readFileSync(path.join(wurzel, 'sw.js'), 'utf8'))[1]; await u.click('[data-tab=liste]'); a.ok(!await u.isVisible('#version')); await u.click('[data-tab=dEinst]'); a.equal(await u.textContent('#version'), 'Version ' + v); await u.locator('#version').scrollIntoViewIfNeeded(); if (bilder) await u.screenshot({ path: bilder + '/version.png' }); await u.click('[data-tab=liste]'); }
  // Prüfliste: nur für Verwalter, ohne Zwischenablage als Textfeld
  await c.click('[data-tab=dEinst]'); await c.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('x')); }); await c.click('#pKopieren'); await c.waitForSelector('#pText:visible'); a.match(await c.inputValue('#pText'), /^KKH Prüfliste\n\d+ Aufnahmen/); await c.click('[data-tab=liste]');
  a.ok(await u.evaluate(() => document.querySelector('#pruefen').hidden));
  // Codewechsel sperrt den alten Zugang, Abmelden lässt Lesen zu
  await c.click('[data-tab=dEinst]'); await c.click('#neuerCode'); await warte(c, '#eFehler', 'Neuer Code gilt'); a.notEqual(await c.evaluate(() => localStorage['kkh:code']), code); await c.click('#abmelden'); await c.click('[data-tab=liste]'); a.ok(!await c.isVisible('#zuNeu')); a.ok(await c.isVisible('.kapitel'));
  await u.reload(); await warte(u, '#meldung', 'Zugang gilt nicht mehr');
  // Ohne YouTube-Schlüssel von Hand, danach Entfernen
  await c.click('[data-tab=dEinst]'); await c.click('#verwalten summary'); await c.fill('#ePat', 'pat'); await c.click('#eSpeichern'); await c.waitForSelector('#dEinst', { state: 'hidden' });
  await c.click('#zuNeu'); await c.fill('#nLinks', 'https://youtu.be/DDDDDDDDDDD'); await c.fill('#nName', 'Gottesdienst 1.11.2026'); await c.fill('#nText', '0:00 Lied: Test'); await c.click('#nLos'); await c.waitForSelector('#dNeu', { state: 'hidden' }); a.equal(await c.locator('.video').count(), 3);
  await menue(c, '.vkopf', 0, 'Aufnahme entfernen'); await warte(c, '#meldung', 'entfernt'); a.equal(await c.locator('.video').count(), 2);
  // Startliste
  if (process.env.START) { await c.click('#zuNeu'); await c.setInputFiles('#nDatei', process.env.START); await c.click('#nLos'); await c.waitForSelector('#dNeu', { state: 'hidden' }); a.equal(await c.locator('.video').count(), 4); a.match(await c.textContent('#videos'), /Niemals war die Nacht so dunkel/); }
  // Viele Links auf einmal: 450 Videos mit je 9 Kapiteln
  const viele = Array.from({ length: 450 }, (_, i) => 'V' + String(i).padStart(10, '0'));
  viele.forEach((id, i) => { const d = new Date(Date.UTC(2023, 0, 1 + i * 3)); yt[id] = ['Klosterkirche Hennef ' + d.getUTCDate() + '.' + (d.getUTCMonth() + 1) + '.' + d.getUTCFullYear() + ' Gottesdienst', Array.from({ length: 9 }, (_, k) => k + ':00:00 ' + (k % 2 ? 'Chorlied: Lied ' : 'Predigt: Lukas ') + (i * 7 + k * 13) % 997 + ' ' + (i * 31 + k).toString(36)).join('\n')]; });
  await c.click('[data-tab=dEinst]'); await c.fill('#eYt', 'yt'); await c.click('#eSpeichern'); await c.waitForSelector('#dEinst', { state: 'hidden' });
  await c.click('#zuNeu'); await c.setInputFiles('#nDatei', { name: 'chat.txt', mimeType: 'text/plain', buffer: Buffer.from(viele.map(i => '01.01.24, 10:00 - X: https://youtu.be/' + i).join('\n')) });
  await c.waitForFunction(() => document.querySelector('#nLinks').value.length > 9000); await c.click('#nLos'); await c.waitForSelector('#dNeu', { state: 'hidden' });
  a.equal(await c.locator('.video').count(), 25); await c.click('#aeltere'); a.equal(await c.locator('.video').count(), 50);
  const ms = await c.evaluate(() => { const q = document.querySelector('#q'), t = performance.now(); q.value = 'lukass 42'; q.dispatchEvent(new Event('input')); return Math.round(performance.now() - t); });
  console.log('450 Videos: Datei ' + Math.round(datei.length / 1024) + ' KB, erste Suche ' + ms + ' ms'); a.ok(datei.length < 7e5 && ms < 1000);
  a.deepEqual(fehler, []); console.log('App-Test bestanden'); await b.close(); srv.close();
})().catch(e => { console.error(e.message.split('\n')[0], e.stack.match(/app.test.js:[0-9:]+/)); process.exit(1); });
