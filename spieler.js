// Playlist im eingebetteten YouTube-Player; Gottesdienste ohne Video spielt ein eigenes Tonelement, auch bei gesperrtem Bildschirm.
// YouTube: Gesteuert nur über postMessage: kein fremdes Skript auf unserer Seite, weil hier Schlüssel liegen.
'use strict';
const Spieler = (() => {
  const YT = 'https://www.youtube.com', $ = id => document.getElementById(id), K = Kern;
  let basis = [], liste = [], nr = 0, reihe = false, zufall = false, steht = false, rahmen = null, uhr = 0, dran = false, laeuft = false, fertig = false, pannen = 0, wach = null, melde = () => {};
  const sende = o => rahmen && rahmen.contentWindow && rahmen.contentWindow.postMessage(JSON.stringify({ id: 1, channel: 'widget', ...o }), YT);
  const befehl = (func, ...args) => rahmen && rahmen === ton ? TONBEFEHL[func] && TONBEFEHL[func](...args) : sende({ event: 'command', func, args });
  // ---------- Ton ----------
  // Immer dasselbe Element: Nur so darf das iPhone im Hintergrund von selbst weiterspielen. rahmen === ton heißt: Ton ist dran.
  let ton = null, tonVideo = '', tonNeu = false, quelle = { adresse: () => '', neu: async () => false };
  const spieleTon = () => { const p = ton.play(); if (p) p.catch(e => { if (e.name === 'NotAllowedError' && rahmen === ton) { anlaufEnde(); stand(2); } }); }; // Browser verlangt ein Tippen: Knopf zeigt „Weiter“
  const TONBEFEHL = { playVideo: () => spieleTon(), pauseVideo: () => ton.pause(), seekTo: x => { ton.currentTime = x; }, setPlaybackRate: x => { ton.playbackRate = x; } };
  const tonLaenge = () => { if (Number.isFinite(ton.duration) && ton.duration > 0) gesamt = ton.duration; };
  function baueTon() {
    ton = new Audio(); ton.preload = 'auto'; const bei = (was, f) => ton.addEventListener(was, () => { if (rahmen === ton) f(); });
    bei('loadedmetadata', () => { tonLaenge(); if (Math.abs(ton.currentTime - beginn) > 1) ton.currentTime = beginn; ton.playbackRate = tempo; }); bei('durationchange', tonLaenge);
    bei('playing', () => { tonNeu = false; stand(1, ton.currentTime); melde(''); sperrbild(); }); bei('waiting', () => { stand(3); stelle(); }); bei('pause', () => { if (!ton.ended) stand(2); stelle(); }); bei('ended', () => stand(0));
    bei('timeupdate', () => { if (ton.readyState && !ton.seeking) { stand(undefined, ton.currentTime); stelle(); } }); bei('seeking', () => stelle()); bei('seeked', () => stelle()); bei('ratechange', () => stelle());
    bei('error', async () => { // Adresse abgelaufen oder Netz weg: einmal mit neuer Adresse an derselben Stelle weiter
      const n = nr, ab = dran && zeit !== undefined ? zeit : beginn; if (!tonNeu) { tonNeu = true; tonVideo = ''; if (await quelle.neu() && rahmen === ton && nr === n && !fertig) return starte(n, ab, true); }
      if (rahmen === ton && nr === n) tonPanne(ab);
    });
  }
  // ---------- Lautsprecher im WLAN ----------
  // Das Symbol im Android-Bedienfeld gehört dem System und lässt sich von hier nicht steuern. Der Browser hat für WLAN-Lautsprecher eine eigene Auswahl. Bei YouTube steckt sie im Player selbst.
  const FUNK = { NotFoundError: 'Kein Lautsprecher gefunden. Handy und Lautsprecher müssen im selben WLAN sein.', NotSupportedError: 'Dieser Browser kann die Aufnahme nicht auf einen Lautsprecher übertragen.' };
  let funk = null;
  function baueFunk() {
    funk = document.createElement('button'); funk.type = 'button'; funk.id = 'sFunk'; funk.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8V6a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1h-6M3 11.500a7.500 7.500 0 0 1 7.500 7.500M3 15.200a3.800 3.800 0 0 1 3.800 3.800M3 19h.01"/></svg>';
    funk.onclick = async () => { melde(''); try { await ton.remote.prompt(); } catch (e) { if (e.name !== 'NotAllowedError' && e.name !== 'AbortError') melde(FUNK[e.name] || 'Die Lautsprecher-Auswahl lässt sich gerade nicht öffnen. Bitte noch einmal versuchen.'); } }; // NotAllowedError: Auswahl ohne Lautsprecher geschlossen
    for (const was of ['connecting', 'connect', 'disconnect']) ton.remote.addEventListener(was, zeigeFunk);
  }
  function zeigeFunk() {
    if (!ton || rahmen !== ton || !ton.remote) { if (funk) funk.remove(); return; }
    if (!funk) baueFunk(); if (funk.parentNode !== $('sBild')) $('sBild').append(funk);
    const an = ton.remote.state === 'connected'; funk.classList.toggle('an', an); funk.classList.toggle('sucht', ton.remote.state === 'connecting'); funk.title = an ? 'Läuft auf dem Lautsprecher' : 'Auf Lautsprecher abspielen'; funk.setAttribute('aria-label', funk.title);
  }
  // Beim ersten Tippen freigeschaltet, sonst darf der Ton auf dem iPhone nach einem YouTube-Lied nicht von selbst beginnen
  addEventListener('click', () => { if (!ton) { baueTon(); ton.load(); } }, { once: true, capture: true });
  function tonPanne(ab) {
    if (dunkel() && navigator.onLine && ++pannen < 3) { const n = suche(nr + 1); if (n < liste.length) return starte(vorbei(n)); } // gesperrt sieht niemand die Meldung: weiter mit dem nächsten Ton
    tonVideo = ''; tonNeu = false; dran = false; spielt = laeuft = false; rahmen = null; halt = ab; melde('Der Ton von „' + liste[nr].titel + '“ lässt sich gerade nicht laden. Bitte Internetverbindung prüfen und noch einmal auf Weiter tippen.'); zeige(); sperrbild();
  }
  // Angabe vor „3 von 12“: bei allem aus „Nur Lieder“ der Inhalt, wie im Filter und in den Playlists; sonst die genauere Bezeichnung
  const artVon = s => s.art && K.istMusik(s) && s.kat !== K.GESANG ? s.kat : s.art;
  // Sperrbildschirm, Kopfhörer und Auto: Titel, Tasten und Stelle im Eintrag
  function sperrbild() {
    const m = navigator.mediaSession; if (!m) return; const an = rahmen && rahmen === ton, s = liste[nr], tu = (was, f) => { try { m.setActionHandler(was, an && f ? f : null); } catch (e) { /* kennt der Browser nicht */ } };
    gemerkt = null; m.metadata = an && window.MediaMetadata ? new MediaMetadata({ title: s.titel, artist: [artVon(s), s.info].filter(Boolean).join(', '), album: 'Klosterkirche Hennef', artwork: motiv(s) === WEISS ? [192, 512].map(g => ({ src: new URL('kirche-' + g + '.png', location.href).href, sizes: g + 'x' + g, type: 'image/png' })) : [{ src: new URL(motiv(s), location.href).href, sizes: '512x512', type: 'image/jpeg' }] }) : null; if (!an) m.playbackState = 'none';
    tu('play', () => { if (!laeuft) umschalten(); }); tu('pause', () => { if (laeuft) umschalten(); }); tu('seekto', e => geheZu(s.t + e.seekTime));
    const mehrere = liste.length > 1; tu('previoustrack', mehrere && (() => gehe(nr - 1))); tu('nexttrack', mehrere && (() => gehe(nr + 1))); tu('seekbackward', !mehrere && (() => springe(-10))); tu('seekforward', !mehrere && (() => springe(10))); if (an) stelle();
  }
  let gemerkt = null; // zuletzt gemeldete Stelle: Nur Abweichungen melden, sonst springt der Punkt am Sperrbildschirm beim Ziehen
  function stelle() {
    const m = navigator.mediaSession, l = laenge(); if (!m || !ton || rahmen !== ton) return; m.playbackState = ton.paused || fertig ? 'paused' : 'playing'; if (!m.setPositionState || !dran || !l) return; // ohne „paused“ zählt das Handy die Zeit weiter
    const pos = Math.min(l, Math.max(0, ton.currentTime - liste[nr].t)), art = [nr, liste[nr].video, liste[nr].t, l, tempo, ton.paused].join(), g = gemerkt; if (g && g.art === art && Math.abs(g.pos + (ton.paused ? 0 : (Date.now() - g.um) / 1000 * tempo) - pos) < 1) return; gemerkt = { art, pos, um: Date.now() };
    try { m.setPositionState({ duration: l, playbackRate: tempo, position: pos }); } catch (e) { /* nicht unterstützt */ }
  }
  // Bildschirm anlassen, sonst hält YouTube an. Ton läuft auch ohne; kommt danach aber noch YouTube, bleibt er trotzdem an, damit nichts übersprungen wird. In der Auto-Ansicht immer.
  const brauchtLicht = () => laeuft && !!rahmen && !document.hidden && (rahmen !== ton || !!zurueck || $('spieler').classList.contains('auto') || liste.slice(nr + 1).some(yt));
  let wachUm = false;
  async function wachbleiben() {
    if (wachUm) return; wachUm = true;
    try { while (brauchtLicht() !== !!wach) { if (wach) { const w = wach; wach = null; await w.release(); } else { const w = await navigator.wakeLock.request('screen'); if (!w.released) { wach = w; w.addEventListener('release', () => { if (wach === w) wach = null; }); } else break; } } } catch (e) { /* nicht unterstützt */ }
    wachUm = false;
  }
  // ---------- Gesperrter Bildschirm ----------
  // Gesperrt oder hinter einer anderen App startet YouTube nicht: Dann spielt nur Ton weiter. Der Reihe nach wird YouTube übersprungen und lässt sich nachholen, bei Zufall rückt es nach hinten.
  // Nur auf Handy und Tablet, am Computer läuft YouTube auch in einem verdeckten Tab. Läuft YouTube trotzdem verdeckt, gilt das alles nicht (rahmen === ton).
  const yt = s => !K.nurTon(s.video), handy = matchMedia('(pointer: coarse)'), dunkel = () => document.hidden && handy.matches && !!rahmen && rahmen === ton, uebergangen = new Set();
  let zurueck = null, angehalten = false; // zurueck: Stand der eigentlichen Playlist, während Übersprungenes nachgeholt wird; angehalten: gesperrt kam nur noch YouTube
  function suche(n, r = 1) { if (dunkel()) while (liste[n] && yt(liste[n])) n += r; return n; }
  // Alles zwischen dem laufenden Eintrag und n wird ausgelassen; liefert die Stelle, an der n danach steht
  function vorbei(n) {
    const weg = liste.slice(nr + 1, n); if (!weg.length || !dunkel()) return n;
    if (liste === basis) { for (const s of weg) uebergangen.add(s); return n; }
    const rest = liste.slice(n + 1); for (const s of weg) rest.splice(Math.floor(Math.random() * (rest.length + 1)), 0, s);
    liste = [...liste.slice(0, nr + 1), liste[n], ...rest]; return nr + 1;
  }
  function haltAn(n) { ton.pause(); rahmen = null; halt = liste[n].t; dran = spielt = laeuft = fertig = false; angehalten = true; sperrbild(); zeigeBereit(n); }
  function holeNach() {
    if (!uebergangen.size) { if (angehalten) umschalten(); return; }
    const l = basis.filter(s => uebergangen.has(s)); zurueck = { ...zustand(), zufall, fertig }; uebergangen.clear(); basis = liste = l; reihe = false; pannen = 0; zeit = undefined; starte(0);
  }
  function heim() {
    const z = zurueck; zurueck = null; basis = z.basis; liste = z.liste; reihe = z.reihe; pannen = 0; zeit = undefined; let n = z.nr; if (z.zufall !== zufall && !reihe) n = ordne(liste[n]);
    if (!z.fertig) return starte(n, z.zeit);
    if (rahmen === ton) ton.pause(); else if (rahmen) rahmen.remove(); clearInterval(uhr); rahmen = null; halt = liste[n].t; dran = spielt = laeuft = fertig = false; zeigeBereit(n); $('sInfo').textContent = 'Playlist zu Ende';
  }
  function zeigeHinweis() {
    const n = uebergangen.size, was = [...uebergangen].every(s => K.istMusik(s)) ? ['Lied', 'Lieder'] : ['Eintrag', 'Einträge']; $('nachholen').hidden = !n && !angehalten; if (!n && !angehalten) return;
    $('nachText').textContent = n ? n + ' ' + was[n === 1 ? 0 : 1] + ' übersprungen. YouTube spielt nur bei eingeschaltetem Bildschirm.' : 'Angehalten. Das nächste Lied kommt von YouTube und spielt nur bei eingeschaltetem Bildschirm.'; $('nachJetzt').textContent = n ? 'Jetzt abspielen' : 'Weiter hören';
  }
  $('nachJetzt').onclick = holeNach; $('nachWeg').onclick = () => { uebergangen.clear(); angehalten = false; zeige(); };
  // Zu langer Titel läuft langsam durch, springt an den Anfang zurück und läuft wieder vorwärts (Mini- und Maxi-Player). Beim Autofahren steht er still, ebenso bei „Bewegung reduzieren“.
  let lauf = null, laufStand = '', breit = null;
  function laufe() {
    const t = $('sTitel'), s = t.firstElementChild; if (!s) return;
    const stand = () => [t.textContent, $('spieler').className, t.clientWidth].join('|'); if (stand() === laufStand && (!lauf || lauf.effect.target === s)) return;
    if (lauf) lauf.cancel(); lauf = null; t.classList.remove('lauf'); laufStand = stand(); if (!t.clientWidth || $('spieler').classList.contains('auto') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (t.scrollWidth <= t.clientWidth + 1 && t.scrollHeight <= t.clientHeight + 3) return;
    t.classList.add('lauf'); laufStand = stand(); const weg = s.offsetWidth - t.clientWidth; if (weg < 2) return;
    const hin = weg / 30 * 1000, ruhe = 2000, ganz = hin + 2 * ruhe, bei = x => 'translateX(' + -x + 'px)'; // 30 Pixel je Sekunde, an beiden Enden 2 Sekunden Ruhe
    lauf = s.animate([{ transform: bei(0), offset: 0 }, { transform: bei(0), offset: ruhe / ganz }, { transform: bei(weg), offset: (ruhe + hin) / ganz }, { transform: bei(weg), offset: 1 }], { duration: ganz, iterations: Infinity });
  }
  function zeige() {
    if (!breit) { breit = new ResizeObserver(() => laufe()); breit.observe($('sTitel')); breit.observe($('spieler')); } document.dispatchEvent(new Event('spieler')); // Knöpfe in der Liste nachziehen
    const s = liste[nr]; if ($('sTitel').textContent !== s.titel || !$('sTitel').firstElementChild) { const lauf = document.createElement('span'); lauf.textContent = s.titel; $('sTitel').replaceChildren(lauf); } laufe(); const wann = document.createElement('span'); wann.textContent = s.info ? s.info.replace(/\. (?=[A-Z\d])/g, '.\u00a0') : ''; $('sInfo').replaceChildren((s.art ? artVon(s) + ', ' : '') + (nr + 1) + ' von ' + liste.length + (s.info ? '\n' : ''), wann); // zwei Zeilen: Gruppenlied, 19 von 272 / So. 06.12.2026 · 2. Advent
    $('sPause').lastElementChild.textContent = $('sPause').title = laeuft ? 'Pause' : 'Weiter'; $('sPause').classList.toggle('an', laeuft); $('sVor').disabled = nr === 0; $('sMinus').disabled = $('sPlus').disabled = !rahmen || fertig; $('sNach').disabled = nr >= liste.length - 1 && !zurueck; zeigeMotiv(); zeigeFunk(); zeigeHinweis(); wachbleiben();
  }
  // halt: gemerkte Stelle nach dem Neuladen, solange YouTube noch nicht läuft; beginn: Stelle, ab der geladen wurde
  let halt = null, beginn = 0, seit = 0, geholt = 0;
  // Beim Laden meldet YouTube durcheinander „lädt“, „nicht gestartet“ und „spielt“. Damit der Knopf dabei nicht flackert, gilt „läuft nicht“ erst, wenn es nach vier Sekunden noch stimmt.
  let anlauf = 0, gestartet = false, haelt = false;
  function laufeAn() { clearTimeout(anlauf); gestartet = haelt = false; anlauf = setTimeout(() => { anlauf = 0; if (haelt && laeuft && rahmen) { laeuft = false; zeige(); } haelt = false; }, 4000); }
  function anlaufEnde() { clearTimeout(anlauf); anlauf = 0; haelt = false; } // ab jetzt gilt jede Meldung sofort
  function starte(n, ab, nochmal) {
    laufeAn(); wacheEnde();
    angehalten = false; uebergangen.delete(liste[n]); if (!nochmal) tonNeu = false; const mitTon = K.nurTon(liste[n].video); $('spieler').classList.toggle('ton', mitTon);
    if (rahmen && mitTon !== (rahmen === ton)) { if (rahmen === ton) ton.pause(); else rahmen.remove(); clearInterval(uhr); rahmen = null; }
    seit = Date.now(); geholt = 0; halt = null; beginn = Math.floor(ab === undefined ? liste[n].t : ab); nr = n; dran = false; fertig = false; sprung = 0; spielt = false; gesamt = 0; zieht = false; $('sZeit').textContent = ''; balken(0); const s = liste[nr];
    if (rahmen && !steht) { rahmen.remove(); rahmen = null; } // lädt noch und hört noch nicht zu
    if (mitTon) {
      if (!ton) baueTon(); const erst = !rahmen; rahmen = ton; steht = true; if (erst || !$('sBild').querySelector('img')) $('sBild').replaceChildren(logo());
      if (tonVideo === s.video && ton.readyState && !ton.error) { tonLaenge(); ton.currentTime = beginn; ton.playbackRate = tempo; spieleTon(); } // schon geladen: Die Länge meldet der Browser nicht noch einmal
      else { const u = quelle.adresse(s.video); if (!u) { nr = n; ladeTonNach(n, beginn, nochmal); } else { tonVideo = s.video; ton.src = u + '#t=' + beginn; ton.playbackRate = tempo; spieleTon(); } }
      sperrbild();
    } else if (!rahmen) {
      sperrbild(); rahmen = document.createElement('iframe'); rahmen.title = 'YouTube-Player'; rahmen.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; rahmen.referrerPolicy = 'strict-origin-when-cross-origin';
      rahmen.src = YT + '/embed/' + s.video + '?enablejsapi=1&autoplay=1&playsinline=1&rel=0' + (s.jetzt ? '' : '&start=' + beginn) + '&origin=' + encodeURIComponent(location.origin);
      steht = false; horche();
      $('sBild').replaceChildren(rahmen);
    } else befehl('loadVideoById', { videoId: s.video, ...(!s.jetzt && { startSeconds: beginn }) }) // jetzt: live ohne Startzeit, dann öffnet YouTube am aktuellen Punkt;
    $('spieler').hidden = false; zeige();
  }
  // Verbindung zum YouTube-Player aufnehmen. Gibt nach 16 Sekunden auf, nach dem Entsperren beginnt es von vorn
  function horche() { let n = 0; clearInterval(uhr); uhr = setInterval(() => { sende({ event: 'listening' }); if (++n > 40) clearInterval(uhr); }, 400); }
  // Bild bei Ton: je Art ein Motiv aus den Folien der Gottesdienste, das Logo darin immer an derselben Stelle wie in kirche-512.png. Ohne Motiv oder wenn es sich nicht laden lässt: das weiße Bild
  const WEISS = 'kirche-512.png', MOTIVE = { 'Chorlied': 'chorlied', 'Gruppenlied': 'gruppenlied', 'Gemeinsamer Gesang': 'gesang', 'Kinderchor': 'kinderchor', 'Orchester': 'orchester', 'Weitere Lieder': 'lieder', 'Predigt': 'predigt', 'Psalm/Lesung': 'lesung', 'Gedichte/Anspiele': 'gedicht', 'Abendmahl/Taufe/Segnung': 'abendmahl', 'Begrüßung/Einleitung': 'kirche', 'Gebet/Abschluss': 'kirche' }, kaputt = new Set();
  const motiv = s => { const m = Object.hasOwn(MOTIVE, s.kat || '') && 'motive/' + MOTIVE[s.kat] + '.jpg'; return m && !kaputt.has(m) ? m : WEISS; };
  const logo = () => { const b = document.createElement('img'); b.alt = ''; b.src = motiv(liste[nr]); b.onerror = () => { const m = b.getAttribute('src'); if (m === WEISS) return; kaputt.add(m); zeigeMotiv(); if (rahmen === ton) sperrbild(); }; return b; };
  function zeigeMotiv() { const b = $('sBild').querySelector('img'), s = liste[nr]; if (b && K.nurTon(s.video) && b.getAttribute('src') !== motiv(s)) b.src = motiv(s); }
  // Zugang zum Ton war beim Tippen noch nicht da
  async function ladeTonNach(n, ab, nochmal) { if (!nochmal && await quelle.neu()) { if (rahmen === ton && nr === n) starte(n, ab, true); } else if (rahmen === ton && nr === n) tonPanne(ab); }
  function weiter() {
    if (nr < liste.length - 1) { const n = suche(nr + 1); if (n < liste.length) starte(vorbei(n)); else haltAn(nr + 1); } else if (zurueck) heim();
    else { fertig = true; dran = false; spielt = false; laeuft = false; befehl('pauseVideo'); zeige(); $('sInfo').textContent = liste[nr].ganz ? 'Gottesdienst zu Ende' : 'Playlist zu Ende'; }
  }
  // Ganzer Gottesdienst: Kapitel für Kapitel (ganz) in derselben Aufnahme. Schließt das nächste direkt an, läuft der Player einfach weiter und nur die Anzeige wechselt; eine Pause dazwischen wird übersprungen. Gemischt gilt das nicht.
  const amStueck = () => liste === basis && !!liste[nr].ganz, bei = z => { let i = liste.length - 1; while (i > 0 && liste[i].t > z + 0.3) i--; return i; };
  function wechsle(n) { nr = n; zieht = false; zeige(); if (rahmen === ton) sperrbild(); uhrzeit(); }
  function naechstes(z) { const t = liste[nr + 1].t, pause = t - z > 1; if (pause) { zeit = t; gemeldet = Date.now(); sprung = gemeldet + 1500; befehl('seekTo', t, true); } wechsle(nr + 1); }
  let sprung = 0, gemeldet = 0, spielt = false; // Zeitpunkt der letzten Zeitangabe; Player meldet ausdrücklich „spielt“
  // Live hängt YouTube oft, wenn die App im Hintergrund war: Es meldet „lädt“ oder „spielt“, aber es kommt nichts mehr, und nur neu laden hilft.
  // Nach dem Zurückkommen und nach „Weiter“ deshalb 12 Sekunden hinsehen: Steht die Zeit 2 Sekunden still (nach „Weiter“ 3, da lädt YouTube erst nach), Player einmal neu laden. Live mithören geht dann am aktuellen Punkt weiter, ein Kapitel an derselben Stelle.
  let wache = 0, zuletzt = 0, bewegt = 0, gemeldeterStand;
  function wacheEnde() { clearInterval(wache); wache = 0; }
  function bewache(soll) { // soll: gerade auf „Weiter“ getippt, also gilt auch ein Player, der gar nicht antwortet
    wacheEnde(); if (!rahmen || rahmen === ton || !steht || fertig || !(liste[nr].live || liste[nr].jetzt)) return; // jetzt: „Live mithören“, live: ein Kapitel daraus
    let rest = 48; bewegt = Date.now(); gemeldeterStand = undefined;
    wache = setInterval(() => {
      if (!navigator.onLine) { bewegt = Date.now(); return; } // ohne Netz hilft neu laden nicht
      if (--rest < 0) return wacheEnde();
      if (Date.now() - bewegt < (soll ? 3000 : 2000) || gemeldeterStand === 2 || !(soll || laeuft)) return;
      const ab = dran ? zeit : beginn; rahmen.remove(); rahmen = null; starte(nr, ab);
    }, 250);
  }
  // Das Ende überwacht die App selbst: YouTube beachtet eine mitgegebene Endzeit nicht zuverlässig.
  function stand(zustand, neu) {
    const s = liste[nr]; let l = laeuft;
    if (neu !== undefined && offen() && Date.now() - seit > 1200) { const x = neu - Date.now() / 1000; if (spitzeVideo !== s.video || x > spitze) { spitze = x; spitzeVideo = s.video; } } // davor noch Nachzügler des vorigen Videos
    if (neu !== undefined) { if (neu > zuletzt) bewegt = Date.now(); zuletzt = neu; } if (zustand !== undefined) gemeldeterStand = zustand;
    if (neu !== undefined && Date.now() < sprung && Math.abs(neu - zeit) > 5) neu = undefined; // Nachzügler von vor dem Sprung
    // Eine laufende Übertragung öffnet YouTube oft am aktuellen Punkt statt am gewünschten Beginn: dann dorthin springen
    if (neu !== undefined && s.live && !sprung && geholt < 3 && Date.now() - seit < 15000 && neu - beginn > 30) { if (Date.now() - seit > 1200 * (geholt + 1)) { geholt++; befehl('seekTo', beginn, true); } return; }
    if (neu !== undefined) {
      if (zeit !== undefined && neu > zeit && neu - zeit < 5 && !(rahmen === ton && ton.paused)) { l = true; haelt = false; } // Zeit läuft weiter, also läuft das Lied
      zeit = neu; gemeldet = Date.now();
      if (!dran && zeit >= s.t - 10 && (!s.ende || zeit < s.ende - 1)) { dran = true; pannen = 0; tempoSeit = Date.now(); if (tempo !== 1) sendeTempo(); } // Nachzügler des vorigen Liedes ignorieren
      uhrzeit();
    }
    if (zustand !== undefined) { l = zustand === 1 || zustand === 3; spielt = zustand === 1; }
    if (zustand === 1) gestartet = true;
    if (zustand !== undefined) { haelt = !l && laeuft && !!anlauf && (zustand === -1 || zustand === 5 || !gestartet); if (haelt) l = true; } // nach „spielt“ zählt eine Pause sofort
    if (l !== laeuft) { laeuft = l; zeige(); }
    if (dran && amStueck() && nr < liste.length - 1) {
      if (zustand === 0) nr = liste.length - 1; // Video ist aus, bevor alle Kapitel dran waren
      else { const n = bei(zeit); if (n > nr || (n < nr && zeit < s.t - 5 && Date.now() > sprung && Date.now() - seit > 3000)) wechsle(n); else if (liste[nr].ende && zeit >= liste[nr].ende - 0.3) naechstes(zeit); return; } // zurück nur, wenn im Player selbst gespult wurde, nicht bei Nachzüglern
    }
    if (dran && (zustand === 0 || (s.ende && zeit >= s.ende - (zustand === 2 ? 2 : 0.3)))) weiter();
  }
  const dauer = x => { x = Math.max(0, Math.floor(x)); const h = Math.floor(x / 3600), m = Math.floor(x % 3600 / 60), z = String(x % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + z : m + ':' + z; };
  // Fortschrittsbalken: Stelle im Lied, nicht im ganzen Video. gesamt: Videolänge laut Player, falls das Ende unbekannt ist
  let gesamt = 0, zieht = false;
  // Live steht das Ende noch nicht fest: YouTube meldet als Länge mal das bisher Gesendete, mal eine Stunde mehr. Deshalb zählt die App selbst: weiteste gehörte Stelle plus die Zeit seitdem.
  let spitze = 0, spitzeVideo = ''; // Abstand der weitesten Stelle zur Uhr, in Sekunden
  const offen = () => { const s = liste[nr]; return !!(s.jetzt || s.live) && !s.ende; };
  const rand = () => dran ? Math.max(zeit, spitzeVideo === liste[nr].video ? spitze + Date.now() / 1000 : 0) : 0;
  const amRand = stelle => !!liste[nr].jetzt && dran && rand() - liste[nr].t - stelle < 20; // wirklich live, nicht zurückgespult
  const laenge = () => { const s = liste[nr]; return Math.max(0, Math.floor((offen() ? rand() : s.ende || gesamt) - s.t)); };
  function balken(stelle) {
    const b = $('sBalken'), l = laenge(), x = Math.min(Math.max(0, Math.floor(stelle)), l); b.disabled = !rahmen || !dran || !l; b.max = l || 1; b.value = x;
    b.style.setProperty('--weit', (l ? x / l * 100 : 0) + '%'); b.setAttribute('aria-valuetext', dauer(x) + (offen() ? amRand(x) ? ', live' : '' : l ? ' von ' + dauer(l) : ''));
  }
  const text = stelle => { const l = laenge(); $('sZeit').textContent = dauer(stelle) + (offen() ? amRand(stelle) ? ' · Live' : '' : l ? ' / ' + dauer(l) : ''); };
  function uhrzeit() { if (zieht) return; if (dran) text(zeit - liste[nr].t); else $('sZeit').textContent = ''; balken(dran ? zeit - liste[nr].t : 0); }
  $('sBalken').oninput = () => { zieht = true; const x = +$('sBalken').value; text(x); balken(x); }; // beim Ziehen nur zeigen, erst beim Loslassen springen
  $('sBalken').onchange = () => { const x = +$('sBalken').value; zieht = false; geheZu(liste[nr].t + x); };
  // Bleiben Zeitangaben aus, obwohl das Lied spielt, zählt die eigene Uhr weiter
  setInterval(() => { const s = liste[nr]; if (rahmen && dran && !laeuft && offen()) uhrzeit(); /* angehalten läuft die Übertragung weiter */ const z = zeit + (Date.now() - gemeldet) / 1000 * tempo; if (rahmen && dran && spielt && s.ende && Date.now() - gemeldet > 2500 && z >= s.ende) { if (amStueck() && nr < liste.length - 1) naechstes(z); else weiter(); } }, 500);
  let zeit;
  // Geschwindigkeit: bleibt beim nächsten Lied, nach dem Neustart der App wieder 1. YouTube setzt sie bei jedem neuen Video zurück, deshalb wird sie neu gesetzt, sobald das Lied läuft.
  // Meldet YouTube später etwas anderes (im Player selbst umgestellt oder live am aktuellen Punkt), gilt das.
  let tempo = 1, tempoSeit = 0, tempoZuletzt = 0; const sendeTempo = () => { tempoZuletzt = Date.now(); befehl('setPlaybackRate', tempo); };
  const zeigeTempo = () => document.querySelectorAll('.tempo').forEach(b => { const x = String(Math.round(tempo * 100) / 100).replace('.', ',') + 'x'; b.textContent = x; b.classList.toggle('an', tempo !== 1); b.setAttribute('aria-label', 'Geschwindigkeit: ' + x); });
  function setzeTempo(x) { tempo = x; tempoSeit = Date.now(); sendeTempo(); zeigeTempo(); }
  function pruefeTempo(x) { if (!dran || x === tempo) return; if (Date.now() - tempoSeit > 6000) { tempo = x; zeigeTempo(); } else if (Date.now() - tempoZuletzt > 800) sendeTempo(); }
  addEventListener('message', e => {
    if (!rahmen || e.origin !== YT || e.source !== rahmen.contentWindow) return;
    let d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (x) { return; }
    if (!d || !d.event) return;
    if (d.event === 'onReady' || d.event === 'initialDelivery') { steht = true; clearInterval(uhr); for (const x of ['onStateChange', 'onError']) befehl('addEventListener', x); }
    if (d.event === 'onError') {
      melde('„' + liste[nr].titel + '“ lässt sich hier nicht abspielen' + ([101, 150].includes(d.info) ? ' (Einbetten ist nicht erlaubt).' : '.'));
      if (!liste[nr].ganz && (++pannen < Math.min(3, liste.length) || zurueck)) weiter(); return; // bei mehreren Fehlern nicht endlos springen
    }
    if (d.event === 'onStateChange') return stand(typeof d.info === 'number' ? d.info : undefined);
    if (d.info && typeof d.info === 'object') { if (dran && d.info.duration > 0) gesamt = d.info.duration; if (typeof d.info.playbackRate === 'number') pruefeTempo(d.info.playbackRate); stand(typeof d.info.playerState === 'number' ? d.info.playerState : undefined, typeof d.info.currentTime === 'number' ? d.info.currentTime : undefined); }
  });
  const umschalten = () => !rahmen && halt !== null ? starte(nr, halt) : !rahmen ? spiele(basis, basis.indexOf(liste[nr]), melde) : fertig ? starte(nr) : (anlaufEnde(), laeuft ? (wacheEnde(), befehl('pauseVideo')) : (befehl('playVideo'), bewache(true))); // nach dem Ende: Lied von vorn
  const aktuell = () => rahmen || halt !== null ? { video: liste[nr].video, kid: liste[nr].kid, laeuft, fertig, liste: basis, ganz: !!liste[nr].ganz, reihe: reihe && liste === basis, geladen: !!rahmen } : null; // reihe: ganzer Gottesdienst oder Gruppe
  // Noch nichts gestartet: Lied nur anzeigen, YouTube wird erst beim Abspielen geladen
  function zeigeBereit(n) {
    nr = n; const s = liste[nr], mitTon = K.nurTon(s.video), b = mitTon ? logo() : document.createElement('img'); if (!mitTon) { b.alt = ''; b.src = 'https://i.ytimg.com/vi/' + s.video + '/mqdefault.jpg'; } $('spieler').classList.toggle('ton', mitTon); b.onclick = umschalten;
    $('sBild').replaceChildren(b); $('spieler').hidden = false; zeige(); $('sZeit').textContent = s.ende ? '0:00 / ' + dauer(s.ende - s.t) : ''; balken(0);
    if (halt !== null) { text(halt - s.t); balken(halt - s.t); }
  }
  // Stand zum Merken und Wiederherstellen; wiederhergestellt wird angehalten, weiter geht es erst auf Tippen
  const zustand = () => zurueck ? { ...zurueck, weg: liste.slice(nr) } : liste.length && (rahmen || halt !== null) ? { basis, liste, nr, reihe, zeit: Math.floor(!rahmen ? halt : fertig ? liste[nr].t : dran ? zeit : beginn), weg: [...uebergangen] } : null; // weg: Übersprungenes, das noch nachgeholt werden kann
  function stelleHer(z) { if (rahmen) return; zurueck = null; angehalten = false; uebergangen.clear(); for (const s of z.weg || []) uebergangen.add(s); basis = z.basis; liste = z.liste; reihe = !!z.reihe; const s = liste[z.nr]; halt = z.zeit >= s.t && (!s.ende || z.zeit < s.ende - 1) ? z.zeit : s.t; zeigeBereit(z.nr); }
  function bereit(l) {
    if (rahmen || halt !== null) return; const gleich = l.length && liste.length && l[0].video === liste[0].video && l[0].kid === liste[0].kid && nr === 0;
    basis = liste = l; if (!l.length) $('spieler').hidden = true; else if (!gleich || $('spieler').hidden) zeigeBereit(0); else zeige();
  }
  const mische = l => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
  // erstes Lied vorn, Rest gemischt; ohne Zufall die ursprüngliche Reihenfolge
  function ordne(erstes) { liste = zufall ? [erstes, ...mische(basis.filter(x => x !== erstes))] : basis; return liste.indexOf(erstes); }
  function setzeZufall(an) { zufall = an; if (zurueck) return; if (an) uebergangen.clear(); /* kommt gemischt ohnehin noch */ if ((rahmen || halt !== null) && liste.length) { nr = ordne(liste[nr]); zeige(); } }
  // l: [{ video, kid, t, ende, titel, info }]; ab weglassen = von vorn, bei Zufall mit irgendeinem Lied
  // reihe: immer der Reihe nach, auch bei eingeschaltetem Zufall
  function spiele(l, ab, melder, folge) { if (!l.length) return; reihe = !!folge; melde = melder || melde; zurueck = null; uebergangen.clear(); basis = l; pannen = 0; zeit = undefined; if (reihe) { liste = basis; return starte(ab || 0); } starte(ordne(l[ab === undefined ? zufall ? Math.floor(Math.random() * l.length) : 0 : ab])); }
  $('sPause').onclick = umschalten;
  const gehe = n => { const r = n < nr ? -1 : 1; if (r > 0 && n >= liste.length && zurueck) return heim(); n = suche(n, r); if (n < 0 || n >= liste.length) return; if (r > 0) n = vorbei(n); if (!rahmen) angehalten = false; if (!rahmen && halt !== null) halt = liste[n].t; (rahmen ? starte : zeigeBereit)(n); };
  $('sVor').onclick = () => gehe(nr - 1); $('sNach').onclick = () => gehe(nr + 1);
  function springe(um) { // bleibt innerhalb des Liedes, beim ganzen Gottesdienst nicht
    geheZu(zeit + (spielt ? Math.min(3, (Date.now() - gemeldet) / 1000) * tempo : 0) + um);
  }
  function geheZu(ziel) {
    if (!rahmen || !dran) return;
    if (amStueck()) { const e = liste[liste.length - 1].ende || gesamt; ziel = Math.max(0, e ? Math.min(ziel, e - 2) : ziel); let n = bei(ziel); const f = liste[n + 1], p = liste[n].ende;
      if (f && p && ziel > p) { if (ziel > zeit) ziel = f.t, n++; else ziel = p - Math.max(2, f.t - ziel); } // in der Pause gelandet: vorwärts zum nächsten Kapitel, zurück vor das Ende des vorigen
      if (n !== nr) { zeit = ziel; wechsle(n); } } // auch über Kapitelgrenzen
    const s = liste[nr], e = s.jetzt && offen() ? rand() : s.ende || gesamt; if (s.jetzt && offen() && ziel > zeit && zeit > e - 3) return; // weiter als live geht nicht
    zeit = Math.max(s.t, Math.min(ziel, e ? Math.max(s.t, e - 2) : Infinity)); gemeldet = Date.now(); sprung = gemeldet + 1500; befehl('seekTo', zeit, true); uhrzeit();
  }
  $('sMinus').onclick = () => springe(-10); $('sPlus').onclick = () => springe(10);
  document.addEventListener('visibilitychange', () => { if (document.hidden) return wacheEnde(); wachbleiben(); if (rahmen && rahmen !== ton && !steht) horche(); bewache(); });
  function erneuere(neu) { let anders = false; for (const s of new Set([...basis, ...liste, ...(zurueck ? zurueck.basis : [])])) { const n = neu(s); if (!n || JSON.stringify(n) === JSON.stringify(s)) continue; if (s === liste[nr]) { anders = true; if (dran && !s.ende && n.ende && zeit >= n.ende - 1) n.ende = 0; } /* live mitgehört, das Ende kam erst danach: nicht mitten drin abbrechen */ Object.assign(s, n); } if (anders) zeige(); }
  return { setzeQuelle: q => { quelle = q; }, erneuere, gezeigt: () => liste[nr], zustand, stelleHer, spiele, bereit, umschalten, wachbleiben, aktuell, setzeZufall, setzeTempo, tempo: () => tempo };
})();
