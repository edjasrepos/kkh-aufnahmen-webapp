// Playlist im eingebetteten YouTube-Player. Gesteuert nur über postMessage: kein fremdes Skript auf unserer Seite, weil hier Schlüssel liegen.
'use strict';
const Spieler = (() => {
  const YT = 'https://www.youtube.com', $ = id => document.getElementById(id);
  let liste = [], nr = 0, rahmen = null, uhr = 0, dran = false, laeuft = false, fertig = false, pannen = 0, wach = null, melde = () => {};
  const sende = o => rahmen && rahmen.contentWindow && rahmen.contentWindow.postMessage(JSON.stringify({ id: 1, channel: 'widget', ...o }), YT);
  const befehl = (func, ...args) => sende({ event: 'command', func, args });
  async function wachbleiben(an) { // Bildschirm anlassen, sonst hält YouTube an
    try { if (an && !wach && !document.hidden) { wach = await navigator.wakeLock.request('screen'); wach.addEventListener('release', () => { wach = null; }); } else if (!an && wach) await wach.release(); } catch (e) { /* nicht unterstützt */ }
  }
  function zeige() {
    document.dispatchEvent(new Event('spieler')); // Knöpfe in der Liste nachziehen
    const s = liste[nr]; $('sTitel').textContent = s.titel; $('sInfo').textContent = (nr + 1) + ' von ' + liste.length + (s.info ? ', ' + s.info : '');
    $('sPause').lastElementChild.textContent = $('sPause').title = laeuft ? 'Pause' : 'Weiter'; $('sPause').classList.toggle('an', laeuft); $('sVor').disabled = nr === 0; $('sNach').disabled = nr >= liste.length - 1;
  }
  function starte(n) {
    nr = n; dran = false; fertig = false; spielt = false; $('sZeit').textContent = ''; const s = liste[nr];
    if (!rahmen) {
      rahmen = document.createElement('iframe'); rahmen.title = 'YouTube-Player'; rahmen.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; rahmen.referrerPolicy = 'strict-origin-when-cross-origin';
      rahmen.src = YT + '/embed/' + s.video + '?enablejsapi=1&autoplay=1&playsinline=1&rel=0&start=' + s.t + '&origin=' + encodeURIComponent(location.origin);
      let n = 0; clearInterval(uhr);
      uhr = setInterval(() => { sende({ event: 'listening' }); if (++n > 40) clearInterval(uhr); }, 400);
      $('sBild').replaceChildren(rahmen);
    } else befehl('loadVideoById', { videoId: s.video, startSeconds: s.t });
    $('spieler').hidden = false; document.body.classList.add('spielt'); zeige();
  }
  function weiter() { if (nr < liste.length - 1) starte(nr + 1); else { fertig = true; dran = false; spielt = false; laeuft = false; befehl('pauseVideo'); wachbleiben(false); zeige(); $('sInfo').textContent = 'Playlist zu Ende'; } }
  let gemeldet = 0, spielt = false; // Zeitpunkt der letzten Zeitangabe; Player meldet ausdrücklich „spielt“
  // Das Ende überwacht die App selbst: YouTube beachtet eine mitgegebene Endzeit nicht zuverlässig.
  function stand(zustand, neu) {
    const s = liste[nr]; let l = laeuft;
    if (neu !== undefined) {
      if (zeit !== undefined && neu > zeit && neu - zeit < 5) l = true; // Zeit läuft weiter, also läuft das Lied
      zeit = neu; gemeldet = Date.now();
      if (!dran && zeit >= s.t - 10 && (!s.ende || zeit < s.ende - 1)) { dran = true; pannen = 0; } // Nachzügler des vorigen Liedes ignorieren
      uhrzeit();
    }
    if (zustand !== undefined) { l = zustand === 1 || zustand === 3; spielt = zustand === 1; }
    if (l !== laeuft) { laeuft = l; wachbleiben(l); zeige(); }
    if (dran && (zustand === 0 || (s.ende && zeit >= s.ende - (zustand === 2 ? 2 : 0.3)))) weiter();
  }
  function uhrzeit() { const s = liste[nr], k = x => { x = Math.max(0, Math.floor(x)); return Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0'); }; $('sZeit').textContent = dran ? k(zeit - s.t) + (s.ende ? ' / ' + k(s.ende - s.t) : '') : ''; }
  // Bleiben Zeitangaben aus, obwohl das Lied spielt, zählt die eigene Uhr weiter
  setInterval(() => { const s = liste[nr]; if (rahmen && dran && spielt && s.ende && Date.now() - gemeldet > 2500 && zeit + (Date.now() - gemeldet) / 1000 >= s.ende) weiter(); }, 500);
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
    if (d.event === 'onStateChange') return stand(typeof d.info === 'number' ? d.info : undefined);
    if (d.info && typeof d.info === 'object') { stand(typeof d.info.playerState === 'number' ? d.info.playerState : undefined, typeof d.info.currentTime === 'number' ? d.info.currentTime : undefined); }
  });
  const umschalten = () => fertig ? starte(nr) : befehl(laeuft ? 'pauseVideo' : 'playVideo'); // nach dem Ende: Lied von vorn
  const aktuell = () => rahmen ? { video: liste[nr].video, kid: liste[nr].kid, laeuft } : null;
  function schliesse() { clearInterval(uhr); if (rahmen) rahmen.remove(); rahmen = null; dran = false; spielt = false; laeuft = false; wachbleiben(false); $('spieler').hidden = true; klein(false); document.body.classList.remove('spielt'); document.dispatchEvent(new Event('spieler')); }
  $('sPause').onclick = umschalten;
  $('sVor').onclick = () => nr > 0 && starte(nr - 1); $('sNach').onclick = () => nr < liste.length - 1 && starte(nr + 1);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && laeuft) wachbleiben(true); });
  // Griff: nach unten ziehen verkleinert, noch einmal schließt, nach oben vergrößert, Tippen wechselt. Das Video bleibt sichtbar.
  const sp = $('spieler'), griff = $('sGriff'); let y0 = null, dy = 0, gezogen = false;
  function klein(an) { sp.classList.toggle('klein', an); griff.setAttribute('aria-expanded', String(!an)); griff.setAttribute('aria-label', an ? 'Player vergrößern' : 'Player verkleinern'); }
  griff.onpointerdown = e => { y0 = e.clientY; dy = 0; gezogen = false; griff.setPointerCapture(e.pointerId); };
  griff.onpointermove = e => { if (y0 === null) return; dy = e.clientY - y0; if (Math.abs(dy) > 6) gezogen = true; sp.style.transform = dy > 0 ? 'translateY(' + dy + 'px)' : ''; };
  griff.onpointerup = griff.onpointercancel = () => { if (y0 === null) return; y0 = null; sp.style.transform = ''; if (dy > 40) { if (sp.classList.contains('klein')) schliesse(); else klein(true); } else if (dy < -25) klein(false); };
  griff.onclick = () => { if (!gezogen) klein(!sp.classList.contains('klein')); gezogen = false; };
  // l: [{ video, t, ende, titel, info }]
  return { schliesse, umschalten, aktuell, spiele(l, ab, melder) { if (!l.length) return; melde = melder || melde; schliesse(); liste = l; pannen = 0; zeit = undefined; starte(ab || 0); } };
})();
