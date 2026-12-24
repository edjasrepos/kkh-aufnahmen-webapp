// Playlist im eingebetteten YouTube-Player. Gesteuert nur über postMessage: kein fremdes Skript auf unserer Seite, weil hier Schlüssel liegen.
'use strict';
const Spieler = (() => {
  const YT = 'https://www.youtube.com', $ = id => document.getElementById(id);
  let liste = [], nr = 0, rahmen = null, uhr = 0, dran = false, laeuft = false, pannen = 0, wach = null, melde = () => {};
  const sende = o => rahmen && rahmen.contentWindow && rahmen.contentWindow.postMessage(JSON.stringify({ id: 1, channel: 'widget', ...o }), YT);
  const befehl = (func, ...args) => sende({ event: 'command', func, args });
  async function wachbleiben(an) { // Bildschirm anlassen, sonst hält YouTube an
    try { if (an && !wach && !document.hidden) { wach = await navigator.wakeLock.request('screen'); wach.addEventListener('release', () => { wach = null; }); } else if (!an && wach) await wach.release(); } catch (e) { /* nicht unterstützt */ }
  }
  function zeige() {
    const s = liste[nr]; $('sTitel').textContent = s.titel; $('sInfo').textContent = (nr + 1) + ' von ' + liste.length + (s.info ? ', ' + s.info : '');
    $('sPause').textContent = laeuft ? 'Pause' : 'Weiter'; $('sVor').disabled = nr === 0; $('sNach').disabled = nr >= liste.length - 1;
  }
  function starte(n) {
    nr = n; dran = false; const s = liste[nr];
    if (!rahmen) {
      rahmen = document.createElement('iframe'); rahmen.title = 'YouTube-Player'; rahmen.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; rahmen.referrerPolicy = 'strict-origin-when-cross-origin';
      rahmen.src = YT + '/embed/' + s.video + '?enablejsapi=1&autoplay=1&playsinline=1&rel=0&start=' + s.t + (s.ende ? '&end=' + s.ende : '') + '&origin=' + encodeURIComponent(location.origin);
      let n = 0; clearInterval(uhr);
      uhr = setInterval(() => { sende({ event: 'listening' }); if (++n > 40) clearInterval(uhr); }, 400);
      $('sBild').replaceChildren(rahmen);
    } else befehl('loadVideoById', { videoId: s.video, startSeconds: s.t, ...(s.ende ? { endSeconds: s.ende } : {}) });
    $('spieler').hidden = false; document.body.classList.add('spielt'); zeige();
  }
  function weiter() { if (nr < liste.length - 1) starte(nr + 1); else { dran = false; laeuft = false; befehl('pauseVideo'); wachbleiben(false); zeige(); $('sInfo').textContent = 'Playlist zu Ende'; } }
  function stand(zustand, zeit) {
    const s = liste[nr];
    if (zustand !== undefined) { const l = zustand === 1 || zustand === 3; if (l !== laeuft) { laeuft = l; wachbleiben(l); zeige(); } }
    // Nachzügler des vorigen Liedes ignorieren: erst zählen, wenn das neue wirklich läuft
    if (!dran && laeuft && zeit !== undefined && zeit >= s.t - 3 && (!s.ende || zeit < s.ende - 1)) { dran = true; pannen = 0; }
    if (dran && (zustand === 0 || (s.ende && zeit !== undefined && zeit >= s.ende && zeit < s.ende + 5))) weiter();
  }
  let zeit;
  addEventListener('message', e => {
    if (!rahmen || e.origin !== YT || e.source !== rahmen.contentWindow) return;
    let d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (x) { return; }
    if (!d || !d.event) return;
    if (d.event === 'onReady' || d.event === 'initialDelivery') { clearInterval(uhr); for (const x of ['onStateChange', 'onError']) befehl('addEventListener', x); }
    if (d.event === 'onError') {
      melde('„' + liste[nr].titel + '“ lässt sich hier nicht abspielen' + ([101, 150].includes(d.info) ? ' (Einbetten ist nicht erlaubt).' : '.'));
      if (++pannen < Math.min(3, liste.length)) weiter(); return; // bei mehreren Fehlern nicht endlos springen
    }
    if (d.event === 'onStateChange') return stand(typeof d.info === 'number' ? d.info : undefined, zeit);
    if (d.info && typeof d.info === 'object') { if (typeof d.info.currentTime === 'number') zeit = d.info.currentTime; stand(typeof d.info.playerState === 'number' ? d.info.playerState : undefined, typeof d.info.currentTime === 'number' ? zeit : undefined); }
  });
  function schliesse() { clearInterval(uhr); if (rahmen) rahmen.remove(); rahmen = null; laeuft = false; wachbleiben(false); $('spieler').hidden = true; document.body.classList.remove('spielt'); }
  $('sPause').onclick = () => befehl(laeuft ? 'pauseVideo' : 'playVideo');
  $('sVor').onclick = () => nr > 0 && starte(nr - 1); $('sNach').onclick = () => nr < liste.length - 1 && starte(nr + 1); $('sZu').onclick = schliesse;
  document.addEventListener('visibilitychange', () => { if (!document.hidden && laeuft) wachbleiben(true); });
  // l: [{ video, t, ende, titel, info }]
  return { spiele(l, ab, melder) { if (!l.length) return; melde = melder || melde; schliesse(); liste = l; pannen = 0; zeit = undefined; starte(ab || 0); } };
})();
