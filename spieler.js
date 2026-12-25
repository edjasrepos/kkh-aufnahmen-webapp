// Playlist im eingebetteten YouTube-Player. Gesteuert nur über postMessage: kein fremdes Skript auf unserer Seite, weil hier Schlüssel liegen.
'use strict';
const Spieler = (() => {
  const YT = 'https://www.youtube.com', $ = id => document.getElementById(id);
  let basis = [], liste = [], nr = 0, zufall = false, steht = false, rahmen = null, uhr = 0, dran = false, laeuft = false, fertig = false, pannen = 0, wach = null, melde = () => {};
  const sende = o => rahmen && rahmen.contentWindow && rahmen.contentWindow.postMessage(JSON.stringify({ id: 1, channel: 'widget', ...o }), YT);
  const befehl = (func, ...args) => sende({ event: 'command', func, args });
  async function wachbleiben(an) { // Bildschirm anlassen, sonst hält YouTube an
    try { if (an && !wach && !document.hidden) { wach = await navigator.wakeLock.request('screen'); wach.addEventListener('release', () => { wach = null; }); } else if (!an && wach) await wach.release(); } catch (e) { /* nicht unterstützt */ }
  }
  function zeige() {
    document.dispatchEvent(new Event('spieler')); // Knöpfe in der Liste nachziehen
    const s = liste[nr]; $('sTitel').textContent = s.titel; $('sInfo').textContent = (nr + 1) + ' von ' + liste.length + (s.info ? ', ' + s.info : '');
    $('sPause').lastElementChild.textContent = $('sPause').title = laeuft ? 'Pause' : 'Weiter'; $('sPause').classList.toggle('an', laeuft); $('sVor').disabled = nr === 0; $('sMinus').disabled = $('sPlus').disabled = !rahmen || fertig; $('sNach').disabled = nr >= liste.length - 1;
  }
  function starte(n) {
    nr = n; dran = false; fertig = false; sprung = 0; spielt = false; $('sZeit').textContent = ''; const s = liste[nr];
    if (rahmen && !steht) { rahmen.remove(); rahmen = null; } // lädt noch und hört noch nicht zu
    if (!rahmen) {
      rahmen = document.createElement('iframe'); rahmen.title = 'YouTube-Player'; rahmen.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; rahmen.referrerPolicy = 'strict-origin-when-cross-origin';
      rahmen.src = YT + '/embed/' + s.video + '?enablejsapi=1&autoplay=1&playsinline=1&rel=0&start=' + s.t + '&origin=' + encodeURIComponent(location.origin);
      steht = false; let n = 0; clearInterval(uhr);
      uhr = setInterval(() => { sende({ event: 'listening' }); if (++n > 40) clearInterval(uhr); }, 400);
      $('sBild').replaceChildren(rahmen);
    } else befehl('loadVideoById', { videoId: s.video, startSeconds: s.t });
    $('spieler').hidden = false; zeige();
  }
  function weiter() { if (nr < liste.length - 1) starte(nr + 1); else { fertig = true; dran = false; spielt = false; laeuft = false; befehl('pauseVideo'); wachbleiben(false); zeige(); $('sInfo').textContent = 'Playlist zu Ende'; } }
  let sprung = 0, gemeldet = 0, spielt = false; // Zeitpunkt der letzten Zeitangabe; Player meldet ausdrücklich „spielt“
  // Das Ende überwacht die App selbst: YouTube beachtet eine mitgegebene Endzeit nicht zuverlässig.
  function stand(zustand, neu) {
    const s = liste[nr]; let l = laeuft;
    if (neu !== undefined && Date.now() < sprung && Math.abs(neu - zeit) > 5) neu = undefined; // Nachzügler von vor dem Sprung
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
  const dauer = x => { x = Math.max(0, Math.floor(x)); const h = Math.floor(x / 3600), m = Math.floor(x % 3600 / 60), z = String(x % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + z : m + ':' + z; };
  function uhrzeit() { const s = liste[nr]; $('sZeit').textContent = dran ? dauer(zeit - s.t) + (s.ende ? ' / ' + dauer(s.ende - s.t) : '') : ''; }
  // Bleiben Zeitangaben aus, obwohl das Lied spielt, zählt die eigene Uhr weiter
  setInterval(() => { const s = liste[nr]; if (rahmen && dran && spielt && s.ende && Date.now() - gemeldet > 2500 && zeit + (Date.now() - gemeldet) / 1000 >= s.ende) weiter(); }, 500);
  let zeit;
  addEventListener('message', e => {
    if (!rahmen || e.origin !== YT || e.source !== rahmen.contentWindow) return;
    let d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (x) { return; }
    if (!d || !d.event) return;
    if (d.event === 'onReady' || d.event === 'initialDelivery') { steht = true; clearInterval(uhr); for (const x of ['onStateChange', 'onError']) befehl('addEventListener', x); }
    if (d.event === 'onError') {
      melde('„' + liste[nr].titel + '“ lässt sich hier nicht abspielen' + ([101, 150].includes(d.info) ? ' (Einbetten ist nicht erlaubt).' : '.'));
      if (++pannen < Math.min(3, liste.length)) weiter(); return; // bei mehreren Fehlern nicht endlos springen
    }
    if (d.event === 'onStateChange') return stand(typeof d.info === 'number' ? d.info : undefined);
    if (d.info && typeof d.info === 'object') { stand(typeof d.info.playerState === 'number' ? d.info.playerState : undefined, typeof d.info.currentTime === 'number' ? d.info.currentTime : undefined); }
  });
  const umschalten = () => !rahmen ? spiele(basis, basis.indexOf(liste[nr]), melde) : fertig ? starte(nr) : befehl(laeuft ? 'pauseVideo' : 'playVideo'); // nach dem Ende: Lied von vorn
  const aktuell = () => rahmen ? { video: liste[nr].video, kid: liste[nr].kid, laeuft, fertig, liste: basis } : null;
  // Noch nichts gestartet: Lied nur anzeigen, YouTube wird erst beim Abspielen geladen
  function zeigeBereit(n) {
    nr = n; const s = liste[nr], b = document.createElement('img'); b.alt = ''; b.src = 'https://i.ytimg.com/vi/' + s.video + '/mqdefault.jpg'; b.onclick = umschalten;
    $('sBild').replaceChildren(b); $('spieler').hidden = false; zeige(); $('sZeit').textContent = s.ende ? '0:00 / ' + dauer(s.ende - s.t) : '';
  }
  function bereit(l) {
    if (rahmen) return; const gleich = l.length && liste.length && l[0].video === liste[0].video && l[0].kid === liste[0].kid && nr === 0;
    basis = liste = l; if (!l.length) $('spieler').hidden = true; else if (!gleich || $('spieler').hidden) zeigeBereit(0); else zeige();
  }
  const mische = l => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  // erstes Lied vorn, Rest gemischt; ohne Zufall die ursprüngliche Reihenfolge
  function ordne(erstes) { liste = zufall ? [erstes, ...mische(basis.filter(x => x !== erstes))] : basis; return liste.indexOf(erstes); }
  function setzeZufall(an) { zufall = an; if (rahmen && liste.length) { nr = ordne(liste[nr]); zeige(); } }
  // l: [{ video, kid, t, ende, titel, info }]; ab weglassen = von vorn, bei Zufall mit irgendeinem Lied
  function spiele(l, ab, melder) { if (!l.length) return; melde = melder || melde; basis = l; pannen = 0; zeit = undefined; starte(ordne(l[ab === undefined ? zufall ? Math.floor(Math.random() * l.length) : 0 : ab])); }
  $('sPause').onclick = umschalten;
  const gehe = n => { if (n >= 0 && n < liste.length) (rahmen ? starte : zeigeBereit)(n); };
  $('sVor').onclick = () => gehe(nr - 1); $('sNach').onclick = () => gehe(nr + 1);
  function springe(um) { // bleibt innerhalb des Liedes
    if (!rahmen || !dran) return; const s = liste[nr], da = zeit + (spielt ? Math.min(3, (Date.now() - gemeldet) / 1000) : 0);
    zeit = Math.max(s.t, Math.min(da + um, s.ende ? Math.max(s.t, s.ende - 2) : Infinity)); gemeldet = Date.now(); sprung = gemeldet + 1500; befehl('seekTo', zeit, true); uhrzeit();
  }
  $('sMinus').onclick = () => springe(-10); $('sPlus').onclick = () => springe(10);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && laeuft) wachbleiben(true); });
  return { spiele, bereit, umschalten, aktuell, setzeZufall };
})();
