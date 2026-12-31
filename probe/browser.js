// Öffnet YouTube-Seiten ganz normal, ohne Tarnung, und sagt, ob Bild und Ton laufen. Bei einer Bot-Sperre wird nichts versucht.
'use strict';
const { chromium } = require('playwright-core'), http = require('node:http');
(async () => {
  const s = http.createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end('<iframe width=800 height=450 allow="autoplay" src="https://www.youtube.com/embed/M7lc1UVf-VE?autoplay=1&mute=1"></iframe>'); }).listen(8123);
  const b = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
  const pruefe = async (name, url, eingebettet) => {
    const p = await b.newPage({ locale: 'de-DE' }); let status = 0;
    try {
      const r = await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 }); status = r && r.status(); await p.waitForTimeout(12000);
      const f = eingebettet ? p.frames().find(x => x.url().includes('/embed/')) : p.mainFrame();
      const x = await f.evaluate(async () => {
        const v = document.querySelector('video'), l = () => v ? v.currentTime : -1, a = l(); let laut = null;
        try { v.muted = false; const c = new AudioContext(), n = c.createAnalyser(); c.createMediaStreamSource(v.captureStream()).connect(n); await new Promise(f => setTimeout(f, 5000)); const d = new Float32Array(n.fftSize); n.getFloatTimeDomainData(d); laut = Math.sqrt(d.reduce((q, y) => q + y * y, 0) / d.length); } catch (e) { laut = 'Fehler ' + e.name; await new Promise(f => setTimeout(f, 5000)); }
        const e = document.querySelector('.ytp-error, yt-playability-error-supported-renderers, #error-screen'), pr = (window.ytInitialPlayerResponse || {}).playabilityStatus || {};
        return { seite: location.host + location.pathname.slice(0, 9), von: a, bis: l(), laut, bereit: v && v.readyState, breite: v && v.videoWidth, status: pr.status, grund: pr.reason, meldung: e && e.innerText.slice(0, 200) };
      });
      console.log('ERGEBNIS ' + name + ': HTTP ' + status + ' ' + JSON.stringify(x));
    } catch (e) { console.log('ERGEBNIS ' + name + ': HTTP ' + status + ' ' + e.message.split('\n')[0]); }
    await p.close();
  };
  await Promise.all([pruefe('Aufnahme', 'https://www.youtube.com/watch?v=M7lc1UVf-VE'), pruefe('Livestream', 'https://www.youtube.com/@NASA/live'), pruefe('Eingebettet', 'http://localhost:8123/', true)]);
  await b.close(); s.close();
})();
