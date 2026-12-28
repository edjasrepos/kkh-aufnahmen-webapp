// Reinhören (laptop/live.js) an einem erzeugten Video mit bekannten Übergängen. Aufruf: node tests/live.test.js video.webm (Erzeugen siehe laptop/README.md)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), a = require('node:assert/strict');
if (!process.argv[2] || !fs.existsSync(process.argv[2])) { console.error('Testvideo fehlt, siehe laptop/README.md. Aufruf: node tests/live.test.js test.webm'); process.exit(1); }
(async () => {
  const film = fs.readFileSync(process.argv[2]), js = fs.readFileSync(path.join(__dirname, '../laptop/live.js'), 'utf8');
  const antwort = { videoDetails: { videoId: 'NNNNNNNNNNN', title: 'Gottesdienst {"27.12.2026"}', isLive: true, lengthSeconds: '0' }, microformat: { playerMicroformatRenderer: { liveBroadcastDetails: { isLiveNow: true, startTimestamp: '2026-12-27T08:55:00+00:00' } } }, playabilityStatus: { status: 'OK' } };
  const srv = http.createServer((q, r) => { if (!q.url.startsWith('/v')) { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<div id=movie_player><video src=/v width=640></video></div><script>var ytInitialPlayerResponse = ' + JSON.stringify(antwort) + ';</script>'); }
    const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || ''), von = m ? +m[1] : 0, bis = m && m[2] ? +m[2] : film.length - 1; r.writeHead(m ? 206 : 200, { 'content-type': 'video/webm', 'accept-ranges': 'bytes', 'content-length': bis - von + 1, ...(m && { 'content-range': `bytes ${von}-${bis}/${film.length}` }) }); r.end(film.subarray(von, bis + 1)); }).listen(0);
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), c = await b.newContext({ viewport: { width: 1000, height: 700 } }), url = 'http://localhost:' + srv.address().port + '/watch?v=NNNNNNNNNNN';
  const seite = async vor => { const p = await c.newPage(); await p.goto(url); if (vor) await p.evaluate(vor); a.equal(await p.evaluate(js), 'KKH bereit'); return p; }, frag = (p, t) => p.evaluate(t);
  // fertige Aufnahme, stummgeschaltet und im Hintergrund, 8-fach
  const p = await seite(() => { document.querySelector('video').muted = true; });
  // Liveübertragung: Rand wächst in Echtzeit, Beginn 60 Sekunden vor dem Einschalten
  const l = await seite(() => { const s = Date.now(), v = document.querySelector('video'); Object.assign(document.querySelector('#movie_player'), { getCurrentTime: () => v.currentTime, seekTo: t => { v.currentTime = t; }, getProgressState: () => ({ seekableStart: 0, seekableEnd: Math.min(180, 60 + (Date.now() - s) / 1000) }) }); });
  await l.bringToFront(); const i = await frag(l, 'KKH.info()'); a.equal(i.zustand, 'live'); a.equal(i.titel, 'Gottesdienst {"27.12.2026"}'); a.match(i.begonnen, /09:55/);
  await frag(p, 'KKH.messe(0, 180, 8)'); await frag(l, 'KKH.mitlaufen(0)');
  await p.waitForFunction(() => KKH.stand().messen.fertig, null, { timeout: 50000, polling: 1000 }).catch(() => {});
  const n = await frag(p, 'KKH.neu()'); console.log(JSON.stringify(n, null, 1)); console.log(await frag(p, 'KKH.pegel([[50, 80]])'));
  const nah = (liste, t, d) => liste.some(x => { const [m, s] = x.split(' ')[0].split(':'); return Math.abs(+m * 60 + +s - t) <= d; });
  a.ok(n.stand.messen.fertig); a.ok(nah(n.stellen, 60, 4) && nah(n.stellen, 120, 6), 'Übergänge'); a.ok(nah(n.bildwechsel, 60, 8) && nah(n.bildwechsel, 120, 8), 'Bildwechsel');
  await p.bringToFront(); a.equal(await frag(p, 'KKH.blatt([10, 90, 150])'), 'fertig'); if (process.env.BILDER) await p.screenshot({ path: process.env.BILDER + '/blatt.png' });
  // echte Messwerte: Pause 1:52 bis 1:56 darf den Wechsel bei 2:00 nicht verdrängen
  a.deepEqual(await frag(p, `KKH.S.pegel.clear(); [...Array(30).fill(23), 99, 99, 41, 29, 99, 29, 52, 99, 29, 99, 29, 99, 36, 29, 99, 29, 90, 99, 29, 99, 29, 34, 34, 29, 99, 29, 99, 99, 29, 99, ...Array(30).fill(17)].forEach((w, i) => KKH.S.pegel.set(i, [w])); KKH.stellen(0, 180).filter(x => /^(1:00|1:52|2:)/.test(x))`), ['1:00 Pause bis 1:04', '1:52 Pause bis 1:56', '2:00 Pegel 34 → 17']);
  const s = await frag(l, 'KKH.stand()'); console.log(JSON.stringify(s)); a.equal(s.messen.live, true); a.equal(s.tempo, 1); const [m, x] = s.bei.split(':'), [m2, x2] = s.rand.split(':'); a.ok(m2 * 60 + +x2 - m * 60 - x <= 20, 'nah am Rand');
  // Spracherkennung nachgestellt: meldet jede Sekunde einen Satz und bricht nach drei Sätzen ab wie das Original nach einer Weile
  await frag(l, `window.offen = 0; window.meist = 0; window.SpeechRecognition = class { start(t) { if (!t || t.readyState !== 'live') throw new Error('keine Spur'); meist = Math.max(meist, ++offen); let n = 0; this.u = setInterval(() => { this.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'Satz ' + ++n }], { isFinal: true })] }); if (n === 3) this.stop(); }, 1000); } stop() { if (!this.u) return; clearInterval(this.u); this.u = 0; offen--; setTimeout(() => this.onend(), 50); } }; 1`);
  a.equal(await frag(l, 'KKH.hoere([[10, 17]])'), 'läuft'); a.match(await frag(l, 'KKH.hoere([[1, 2]])'), /läuft noch/); a.equal(await frag(l, 'KKH.dazu([[30, 33]])'), 'angestellt'); await l.waitForFunction(() => KKH.stand().hoeren.fertig, null, { timeout: 30000, polling: 500 });
  const h = await frag(l, 'KKH.texte()'); console.log(h.join(' | ')); a.ok(h.filter(x => /^0:1/.test(x)).length >= 4 && h.some(x => /^0:3/.test(x))); a.equal(await frag(l, 'meist'), 1);
  // Nur vorläufiger Text in zwei Teilen, nie endgültig: muss trotzdem laufend, zeitlich verteilt und ohne Doppeltes ankommen
  await frag(l, `KKH.S.texte.length = 0; window.gesagt = 0; window.SpeechRecognition = class { start() { this.w = []; this.u = setInterval(() => { this.w.push('w' + ++gesagt); const k = Math.max(0, this.w.length - 1); this.onresult({ resultIndex: 0, results: [this.w.slice(0, k), this.w.slice(k)].filter(x => x.length).map(x => Object.assign([{ transcript: x.join(' ') }], { isFinal: false })) }); }, 400); } stop() { clearInterval(this.u); setTimeout(() => this.onend(), 50); } }; KKH.hoere([[20, 45]])`);
  await l.waitForFunction(() => KKH.texte().length >= 2, null, { timeout: 24000, polling: 300 }); a.equal(await frag(l, 'KKH.stand().hoeren.fertig'), false);
  await l.waitForFunction(() => KKH.stand().hoeren.fertig, null, { timeout: 35000, polling: 500 }); const vt = await frag(l, 'KKH.texte()'), vw = vt.flatMap(x => x.split(' ').slice(1)); console.log(vt.map(x => x.slice(0, 40)).join(' | ')); a.deepEqual(vw, vw.map((x, i) => 'w' + (i + 1))); a.ok(vw.length > 30);
  a.equal(await frag(l, 'KKH.S.bilder.clear(); KKH.bilder([10, 20])'), 'fertig'); a.equal(await frag(l, "document.querySelector('video').muted"), true);
  a.equal(await frag(l, 'KKH.stopp()'), 'aus'); console.log('Live-Test bestanden'); await b.close(); srv.close();
})().catch(e => { console.error(e.message.split('\n').slice(0, 3).join(' '), (e.stack.match(/live.test.js:[0-9:]+/) || [])[0]); process.exit(1); });
