// Reinhören im YouTube-Tab, ohne etwas herunterzuladen: Tonpegel, Bilder und Spracherkennung bleiben nur im Speicher der Seite.
// Der ganze Text wird in Claude in Chrome auf der Videoseite ausgeführt und legt window.KKH an. Zeiten sind Sekunden ab Beginn der Übertragung.
// Pegel: 0 = laut … 99 = still (wie -dB). Gesang liegt meist bei 20–45, Rede springt zwischen 30 und 60, Pause und stilles Gebet liegen über 65.
(() => {
  const alt = window.KKH; if (alt && alt.stopp) alt.stopp();
  const S = { id: '', pegel: new Map(), bilder: new Map(), wechsel: [], texte: [], hoer: null, gelesen: 0, bereich: [0, 0, 1, 1], schwelle: 14, meldung: [], letztesT: -1 };
  const video = () => document.querySelector('#movie_player video') || document.querySelector('video'), spieler = () => document.querySelector('#movie_player') || {}, ruf = (n, ...a) => { try { return spieler()[n](...a); } catch (e) { return undefined; } };
  const jetzt = () => { const t = ruf('getCurrentTime'); return typeof t === 'number' ? t : (video() || {}).currentTime || 0; };
  const rand = () => { const p = ruf('getProgressState') || {}, v = video(); return p.seekableEnd || ruf('getDuration') || (v && v.seekable.length ? v.seekable.end(v.seekable.length - 1) : 0); };
  const anfang = () => (ruf('getProgressState') || {}).seekableStart || 0;
  const werbung = () => !!spieler().classList && (spieler().classList.contains('ad-showing') || spieler().classList.contains('ad-interrupting'));
  const zeit = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + x : m + ':' + x; };
  // Zeitgeber sind in verdeckten, stummen Tabs stark gebremst; der Ton-Takt läuft weiter und weckt deshalb mit
  const wartend = new Set(), wecke = () => { const n = performance.now(); for (const w of wartend) if (n >= w.bis) w.los(); };
  const warte = ms => new Promise(f => { const w = { bis: performance.now() + ms, los: () => { if (wartend.delete(w)) { clearTimeout(w.u); f(); } } }; wartend.add(w); w.u = setTimeout(w.los, ms); });
  const springe = t => { if (spieler().seekTo) ruf('seekTo', t, true); else video().currentTime = t; };

  // ---------- Ton ----------
  let ctx, knoten, quelle, strom, spur, laut, ziel, nullen = 0;
  function toene() { // nach Sprüngen und Werbung kann YouTube die Tonspur austauschen
    const v = video(); if (!v || v.readyState < 2) return false;
    if (spur && spur.readyState === 'live' && strom.v === v) return true;
    if (!ctx) { ctx = new AudioContext(); knoten = ctx.createScriptProcessor(4096, 1, 1); knoten.onaudioprocess = miss; knoten.connect(ctx.destination); laut = ctx.createGain(); laut.gain.value = 8; ziel = ctx.createMediaStreamDestination(); laut.connect(ziel); } // laut: der Ton ist für die Spracherkennung sonst zu leise // läuft auch in verdeckten Tabs weiter, Zeitgeber dort nur gebremst
    if (ctx.state !== 'running') ctx.resume();
    const s = v.captureStream(); s.v = v; const t = s.getAudioTracks()[0]; if (!t) return false;
    if (quelle) quelle.disconnect(); strom = s; spur = t; quelle = ctx.createMediaStreamSource(new MediaStream([t])); quelle.connect(knoten); quelle.connect(laut); v.muted = true; nullen = 0; return true;
  }
  function miss(e) {
    wecke(); const v = video(); if (!v || v.paused || v.seeking || v.readyState < 3 || werbung()) return;
    const d = e.inputBuffer.getChannelData(0); let q = 0; for (let i = 0; i < d.length; i++) q += d[i] * d[i];
    const t = jetzt(), c = Math.floor(t / 5); if (c !== S.letztesT) { S.letztesT = c; bild(t); }
    if (!q) { if (++nullen > 25) { nullen = 0; spur = null; toene(); } return; } // völlige Stille heißt: YouTube hat die Tonspur getauscht, neu verbinden
    nullen = 0; const b = Math.floor(t / 2), x = S.pegel.get(b) || []; x.push(-10 * Math.log10(q / d.length + 1e-12)); S.pegel.set(b, x);
  }
  const wert = b => { const x = S.pegel.get(b); return x ? Math.min(99, Math.max(0, Math.round(mitte(x)))) : null; };
  const pegel = (a, b) => { let z = ''; for (let i = Math.floor(a / 2), n = 0; i < b / 2; i++, n++) { if (n % 15 === 0) z += (n ? ' | ' : '') + zeit(i * 2); const w = wert(i); z += ' ' + (w === null ? 'x' : w); } return z; };
  const mitte = l => l.length ? [...l].sort((x, y) => x - y)[l.length >> 1] : null;
  // Übersicht: je 10 Sekunden der mittlere Pegel
  const grob = (a, b) => { let z = ''; for (let t = Math.floor(a / 10) * 10, n = 0; t < b; t += 10, n++) { if (n % 12 === 0) z += (n ? ' | ' : '') + zeit(t); const l = []; for (let i = t / 2; i < t / 2 + 5; i++) { const w = wert(i); if (w !== null) l.push(w); } const m = mitte(l); z += ' ' + (m === null ? 'x' : m); } return z; };
  // Stellen, an denen sich der Ton deutlich ändert oder eine Pause liegt: Vorschläge zum Hinhören, keine fertigen Kapitel
  function stellen(a, b) {
    const r = [], stark = []; let pause = null;
    // guete: wie sauber eine Stelle ihre Umgebung in zwei gleichmäßige Hälften teilt; Stille zählt höchstens 60, sonst überdeckt sie den Wechsel
    const unruhe = l => { l = l.map(x => Math.min(x, 60)); const m = mitte(l); return l.reduce((s, x) => s + Math.abs(x - m), 0); }, guete = (v, n) => unruhe([...v, ...n]) - unruhe(v) - unruhe(n);
    for (let i = Math.floor(a / 2); i < b / 2; i++) {
      const w = wert(i); if (w === null) { pause = null; continue; }
      if (w >= 60) { if (pause === null) pause = i; } else if (pause !== null) { if (i - pause >= 2) r.push([pause * 2, 'Pause bis ' + zeit(i * 2), i * 2]); pause = null; }
      const vor = [], nach = []; for (let j = 1; j <= 10; j++) { const x = wert(i - j), y = wert(i + j - 1); if (x !== null) vor.push(x); if (y !== null) nach.push(y); }
      if (vor.length > 7 && nach.length > 7) { const streu = l => mitte(l.map(x => Math.abs(x - mitte(l)))), d = Math.abs(mitte(vor) - mitte(nach)) + 1.5 * Math.abs(streu(vor) - streu(nach)); if (d >= 9) stark.push([i * 2, 'Pegel ' + mitte(vor) + ' → ' + mitte(nach), guete(vor, nach)]); }
    }
    const wechsel = []; for (const x of stark.sort((x, y) => y[2] - x[2])) if (!wechsel.some(y => Math.abs(x[0] - y[0]) < 20)) wechsel.push(x); // je Umgebung nur die stärkste Änderung
    r.push(...wechsel.filter(x => !r.some(y => x[0] >= y[0] - 2 && x[0] <= y[2] + 2))); // eine Pause verdrängt nur die Änderung an ihr selbst, nicht den Liedbeginn kurz danach
    return r.sort((x, y) => x[0] - y[0]);
  }

  // ---------- Bild ----------
  const klein = new OffscreenCanvas(48, 27), kg = klein.getContext('2d', { willReadFrequently: true }), gross = new OffscreenCanvas(480, 270), gg = gross.getContext('2d');
  let letzte = null, kandidat = null;
  function bild(t) {
    const v = video(); if (!v.videoWidth) return;
    const [x, y, w, h] = S.bereich, W = v.videoWidth, H = v.videoHeight; kg.drawImage(v, x * W, y * H, w * W, h * H, 0, 0, 48, 27); gg.drawImage(v, 0, 0, 480, 270);
    const k = Math.floor(t / 5) * 5; gross.convertToBlob({ type: 'image/jpeg', quality: .7 }).then(b => S.bilder.set(k, b));
    const p = kg.getImageData(0, 0, 48, 27).data, g = new Uint8Array(48 * 27); for (let i = 0; i < g.length; i++) g[i] = (p[i * 4] * 3 + p[i * 4 + 1] * 6 + p[i * 4 + 2]) / 10;
    const ab = (m, n) => { let s = 0; for (let i = 0; i < m.length; i++) s += Math.abs(m[i] - n[i]); return s / m.length; };
    if (!letzte || Math.abs(t - letzte.t) > 60) { letzte = { g, t }; kandidat = null; return; } // Beginn oder Sprung
    if (ab(g, letzte.g) < S.schwelle) { letzte.t = t; kandidat = null; return; }
    if (kandidat && ab(g, kandidat.g) < S.schwelle) { S.wechsel.push(Math.floor(kandidat.t)); letzte = { g, t }; kandidat = null; } else kandidat = { g, t }; // erst melden, wenn das neue Bild stehen bleibt
  }
  // Bilder zu bestimmten Zeiten als Blatt über die Seite legen, dann Bildschirmfoto machen; ohne Zeiten wieder weg
  async function blatt(zeiten, spalten) {
    let c = document.getElementById('kkh-blatt'); if (!zeiten || !zeiten.length) { if (c) c.remove(); return 'weg'; }
    if (!c) { c = document.createElement('canvas'); c.id = 'kkh-blatt'; document.documentElement.append(c); }
    const n = spalten || (zeiten.length > 12 ? 5 : zeiten.length > 4 ? 4 : 2), W = innerWidth, w = W / n, h = w * 9 / 16; c.width = W; c.height = Math.min(innerHeight, Math.ceil(zeiten.length / n) * h); c.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;background:#000;width:' + W + 'px;height:' + c.height + 'px';
    const g = c.getContext('2d'), fehlt = []; g.font = 'bold 15px sans-serif';
    for (let i = 0; i < zeiten.length; i++) {
      const k = [0, -5, 5, -10, 10].map(d => Math.floor(zeiten[i] / 5) * 5 + d).find(k => S.bilder.has(k)), x = i % n * w, y = Math.floor(i / n) * h; if (k === undefined) { fehlt.push(zeit(zeiten[i])); continue; }
      const b = await createImageBitmap(S.bilder.get(k)); g.drawImage(b, x, y, w, h); g.fillStyle = '#000'; g.fillRect(x, y, 72, 20); g.fillStyle = '#ff0'; g.fillText(zeit(k), x + 4, y + 15);
    }
    return fehlt.length ? 'ohne Bild: ' + fehlt.join(' ') : 'fertig';
  }

  // ---------- Laufen lassen ----------
  async function bereit(t, r) {
    for (let n = 0; !video() && n < 40; n++) await warte(500); // Seite lädt noch
    const v = video(); if (!v) { S.meldung.push('Kein Player: Tab neu laden'); return false; } for (let n = 0; werbung() && n < 60; n++) await warte(1000);
    if (t !== undefined && Math.abs(jetzt() - t) > 1.5) springe(t);
    for (let n = 0; n < 40; n++) { if (!v.seeking && v.readyState >= 3 && (t === undefined || Math.abs(jetzt() - t) < 15)) break; await warte(250); }
    v.playbackRate = r; if (v.paused) await v.play().catch(e => S.meldung.push('Abspielen verweigert: einmal in den Player klicken')); return toene();
  }
  let lauf = 0;
  // Schnell messen: Ton und Bilder von a bis b, r-fach (höchstens 8). Kommt am aktuellen Punkt an, läuft es live weiter, wenn live: true
  async function messe(a, b, r = 8, live = false) {
    const mein = ++lauf; S.mess = { a, b, r, fertig: false, live: false }; await bereit(a, Math.min(8, r));
    let vor = -1, steht = 0;
    while (mein === lauf) {
      const t = jetzt(), ende = live ? rand() - 12 : Math.min(b, rand() - 1); toene();
      if (video().playbackRate === 1 && !S.mess.live && r > 1 && !werbung()) video().playbackRate = Math.min(8, r);
      if (live && t >= ende) { video().playbackRate = 1; S.mess.live = true; } else if (!live && t >= ende) { video().pause(); S.mess.fertig = true; return; }
      if (video().ended) { S.mess.fertig = S.mess.live = true; return; }
      if (S.mess.live && rand() - t > 90) { S.mess.live = false; S.meldung.push('Rückstand bei ' + zeit(t) + ', hole auf'); }
      steht = Math.abs(t - vor) < .2 && !werbung() ? steht + 1 : 0; vor = t; if (steht === 15) { S.meldung.push('stand still bei ' + zeit(t)); await bereit(Math.min(t + 1, rand() - 5), S.mess.live ? 1 : Math.min(8, r)); steht = 0; }
      await warte(1000);
    }
  }
  // Live mitlaufen: ab hier bis zum aktuellen Punkt schnell, danach in Echtzeit
  const mitlaufen = (ab = 0) => { messe(Math.max(ab, anfang()), Infinity, 8, true); return 'läuft'; };

  // ---------- Spracherkennung: in Echtzeit, immer nur eine zugleich (auch nicht in zwei Tabs) ----------
  async function hoerLauf(h) {
    const mein = ++lauf; const R = window.SpeechRecognition || window.webkitSpeechRecognition; if (!R) { h.fertig = true; S.meldung.push('Keine Spracherkennung in diesem Browser'); return; }
    for (; h.i < h.teile.length && mein === lauf; h.i++) {
      const [a, b] = h.teile[h.i], ab = Math.max(0, a - 2); if (!await bereit(ab, 1)) { await warte(1500); await bereit(ab, 1); }
      // Chrome liefert oft minutenlang nur vorläufigen Text. Deshalb alle paar Sekunden und in Sprechpausen ablegen, was neu dazukam.
      let an = false, rec, woerter = [], fest = 0, erl = 0, beginn = 0, zuletzt = 0, seitStart = 0, haelt = false;
      const ablegen = bis => { const s = woerter.slice(fest, bis).join(' '); if (!s) return; S.texte.push([Math.round(beginn), Math.round(zuletzt), s]); fest = bis; beginn = zuletzt; };
      const pruefe = () => { if (woerter.length <= fest) return; if (jetzt() - zuletzt >= 2.5) ablegen(woerter.length); else if (jetzt() - beginn >= 8) ablegen(woerter.length - 2); }; // die letzten zwei Wörter ändern sich oft noch
      const starte = () => {
        rec = new R(); rec.lang = h.sprache; rec.continuous = true; rec.interimResults = true; beginn = jetzt();
        woerter = []; fest = erl = 0; seitStart = Date.now(); haelt = false; zuletzt = beginn;
        const mich = rec, lies = (l, ende) => { const w = l.map(x => x[0].transcript).join(' ').split(/\s+/).filter(Boolean); if (w.length > fest && woerter.length <= fest) beginn = Math.max(ab, zuletzt, jetzt() - 1); if (w.join(' ') !== woerter.join(' ')) zuletzt = jetzt(); woerter = w; if (ende) { ablegen(w.length); woerter = []; fest = 0; } else pruefe(); };
        rec.onresult = e => { if (mich !== rec) return; const l = [...e.results]; erl = Math.min(erl, e.resultIndex); while (erl < l.length && l[erl].isFinal) lies([l[erl++]], true); if (erl < l.length) lies(l.slice(erl), false); };
        rec.onerror = e => { if (!['no-speech', 'aborted'].includes(e.error)) S.meldung.push('Spracherkennung: ' + e.error + ' bei ' + zeit(jetzt())); }; rec.onend = () => { if (mich !== rec) return; an = false; ablegen(woerter.length); woerter = []; fest = 0; };
        toene(); try { rec.start(ziel.stream.getAudioTracks()[0]); an = true; } catch (e) { S.meldung.push('Spracherkennung startet nicht: ' + e.message); }
      };
      starte(); let vor = -1, steht = 0, neu = 0;
      while (mein === lauf) {
        await warte(500); const t = jetzt(); if (h.offen && t >= rand() - 4 && video().ended) break; if (t >= b) break;
        if (video().playbackRate !== 1) video().playbackRate = 1;
        steht = t === vor && !werbung() ? steht + 1 : 0; vor = t; if (steht === 40) { if (rand() - t < 6 && !h.offen) break; S.meldung.push('stand still bei ' + zeit(t)); await bereit(t + 1, 1); steht = 0; }
        pruefe(); const dauer = Date.now() - seitStart; if (an && !haelt && (dauer > 120000 && t - zuletzt > 1.5 || dauer > 240000)) { haelt = true; try { rec.stop(); } catch (e) { /* endet schon */ } } // sonst wächst der vorläufige Text ohne Ende
        if (!an && !werbung() && Date.now() - neu > 1000) { neu = Date.now(); starte(); }
      }
      try { rec.stop(); } catch (e) { /* schon zu Ende */ } await warte(1500);
    }
    if (mein === lauf) { video().pause(); h.fertig = true; }
  }
  // hoere([[a,b],…]) hört diese Stellen nacheinander; b = Infinity hört bis zum Schluss mit
  function hoere(teile, sprache = 'de-DE') { if (S.hoer && !S.hoer.fertig) return 'Es läuft noch: Teil ' + (S.hoer.i + 1) + ' von ' + S.hoer.teile.length + '. Erst weiter() oder stopp().'; S.hoer = { teile, sprache, i: 0, fertig: false, offen: teile.some(x => x[1] === Infinity) }; hoerLauf(S.hoer); return 'läuft'; }
  // weitere Stellen hinten anstellen
  function dazu(teile) { if (!S.hoer || S.hoer.fertig) return hoere(teile); S.hoer.teile.push(...teile); return 'angestellt'; }
  const texte = (a = 0, b = Infinity) => S.texte.filter(x => x[1] >= a && x[0] <= b).sort((x, y) => x[0] - y[0]).map(x => zeit(x[0]) + '–' + zeit(x[1]) + ' ' + x[2]);

  // Fehlen Bilder (ohne Bild: …): die Stellen einzeln anspringen und aufnehmen, danach blatt(). Hält an, was in diesem Tab gerade läuft.
  async function bilder(zeiten) { const mein = ++lauf; if (S.hoer) S.hoer.fertig = true; for (const t of zeiten) { if (mein !== lauf) return; await bereit(t, 1); await warte(700); bild(t); } video().pause(); await warte(300); return blatt(zeiten); }

  // ---------- Auskunft ----------
  async function info() {
    let r = {}; try { const h = await (await fetch(location.href, { credentials: 'include' })).text(), i = h.indexOf('ytInitialPlayerResponse = '); if (i > 0) { let t = h.slice(i + 26), n = 0, s = false, e = 0; for (; e < t.length; e++) { const c = t[e]; if (s) { if (c === '\\') e++; else if (c === '"') s = false; } else if (c === '"') s = true; else if (c === '{') n++; else if (c === '}' && !--n) break; } r = JSON.parse(t.slice(0, e + 1)); } } catch (e) { /* dann nur vom Player */ }
    const d = r.videoDetails || {}, m = ((r.microformat || {}).playerMicroformatRenderer || {}).liveBroadcastDetails || {}, p = r.playabilityStatus || {}, live = m.isLiveNow === true || d.isLive === true && !m.endTimestamp, bald = !live && (d.isUpcoming === true || p.status === 'LIVE_STREAM_OFFLINE');
    const slate = JSON.stringify(p).match(/"scheduledStartTime":"(\d+)"/), uhr = x => x ? new Date(x).toLocaleString('de-DE', { timeZone: 'Europe/Berlin' }) : '';
    return { id: d.videoId || new URLSearchParams(location.search).get('v') || location.pathname.split('/').pop(), titel: d.title || document.title, zustand: bald ? 'wartet' : live ? 'live' : 'fertig', geplant: uhr(slate ? +slate[1] * 1000 : m.startTimestamp), begonnen: live || !bald ? uhr(m.startTimestamp) : '', dauer: +d.lengthSeconds || Math.round(rand()), beschreibung: d.shortDescription || '', hinweis: p.reason || '' };
  }
  const stand = () => { const v = video() || {}; return { bei: zeit(jetzt()), rand: zeit(rand()), anfang: zeit(anfang()), tempo: v.playbackRate, pause: v.paused, zuEnde: !!v.ended, ton: !!spur && spur.readyState === 'live' && !!ctx && ctx.state === 'running', werbung: werbung(), pegelwerte: S.pegel.size, bilder: S.bilder.size, messen: S.mess && { fertig: S.mess.fertig, live: S.mess.live }, hoeren: S.hoer && { teil: S.hoer.i + 1, von: S.hoer.teile.length, fertig: S.hoer.fertig }, meldungen: S.meldung.splice(0) }; };
  // Alles Neue seit dem letzten Aufruf, kurz
  function neu() {
    const alle = [...S.pegel.keys()], bis = alle.length ? Math.max(...alle) * 2 : 0, ab = S.gelesen; S.gelesen = Math.max(ab, bis - 20); const tab = S.gelesenText || 0; S.gelesenText = S.texte.length;
    return { stand: stand(), pegel: bis > ab ? grob(ab, bis) : '', stellen: stellen(ab, bis).map(x => zeit(x[0]) + ' ' + x[1]), bildwechsel: S.wechsel.filter(t => t >= ab).map(zeit), gehoert: S.texte.slice(tab).map(x => zeit(x[0]) + '–' + zeit(x[1]) + ' ' + x[2]) };
  }
  const stopp = () => { lauf++; if (S.hoer) S.hoer.fertig = true; if (S.mess) S.mess.fertig = true; const v = video(); if (v) v.pause(); return 'aus'; };
  // Bildausschnitt, in dem die Einblendungen stehen, als Anteile [links, oben, breite, höhe]: eine bewegte Kamera stört dann nicht
  const einblendung = (l, o, b, h, schwelle = 14) => { S.bereich = [l, o, b, h]; S.schwelle = schwelle; letzte = kandidat = null; S.wechsel = []; return 'gesetzt'; };
  window.KKH = { info, stand, neu, messe: (a, b, r) => { messe(a, b, r); return 'läuft'; }, mitlaufen, pegel: l => l.map(x => pegel(x[0], x[1])), grob, stellen: (a, b) => stellen(a, b).map(x => zeit(x[0]) + ' ' + x[1]), wechsel: () => S.wechsel.map(zeit), blatt, bilder, hoere, dazu, texte, einblendung, stopp, zeit, S };
  return 'KKH bereit';
})();
