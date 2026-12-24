// Oberfläche, Laden und Speichern. Die Daten liegen verschlüsselt im öffentlichen Repo; lesbar nur mit Zugangscode.
'use strict';
(() => {
  const K = Kern, REPO = 'edjasrepos/kkh-aufnahmen-daten', DATEI = 'daten.txt';
  const API = 'https://api.github.com/repos/' + REPO + '/contents/' + DATEI, ROH = 'https://raw.githubusercontent.com/' + REPO + '/main/' + DATEI;
  const $ = id => document.getElementById(id);
  const lies = n => { try { return localStorage.getItem('kkh:' + n) || ''; } catch (e) { return ''; } };
  const schreib = (n, w) => { try { if (w) localStorage.setItem('kkh:' + n, w); else localStorage.removeItem('kkh:' + n); return true; } catch (e) { return false; } };
  const el = (n, text, klasse) => { const e = document.createElement(n); if (text != null) e.textContent = text; if (klasse) e.className = klasse; return e; };
  const fehler = (text, art) => Object.assign(new Error(text), { art });
  const LEER = () => ({ v: 1, videos: [], ohne: [] });
  const verwaltet = () => !!lies('pat');
  const SEITE = 25; // Gottesdienste auf einmal
  let zeigen = SEITE, daten = LEER(), offen = null, eingang = null, beschaeftigt = false;
  let vorschlaege = []; try { vorschlaege = K.sauberVorschlaege(JSON.parse(lies('vorschlaege') || '[]')); } catch (e) { /* leer lassen */ }
  // abgewählte Inhalte; Gemeinsamer Gesang ist anfangs ausgeblendet
  let aus = [K.GESANG]; try { const x = JSON.parse(localStorage.getItem('kkh:aus')); if (Array.isArray(x)) aus = x.filter(k => K.KATEGORIEN.includes(k)); } catch (e) { /* Vorgabe */ }
  const melde = t => { $('meldung').textContent = t || ''; $('meldung').hidden = !t; };

  // ---------- Netz ----------
  async function hole(url, opt) {
    const a = new AbortController(), uhr = setTimeout(() => a.abort(), 25000);
    try { const r = await fetch(url, { cache: 'no-store', signal: a.signal, ...opt }); return { status: r.status, ok: r.ok, text: await r.text() }; }
    catch (e) { throw fehler('Keine Verbindung. Bitte später noch einmal versuchen.', 'netz'); }
    finally { clearTimeout(uhr); }
  }
  const json = t => { try { return JSON.parse(t); } catch (e) { return null; } };
  const kopf = () => ({ Authorization: 'Bearer ' + lies('pat'), Accept: 'application/vnd.github+json' });
  function pruefe(a) {
    if (a.status === 401) throw fehler('Der GitHub-Schlüssel ist ungültig oder abgelaufen.', 'zugang');
    if (a.status === 403 || a.status === 429) throw fehler('GitHub lehnt den Zugriff ab. Der Schlüssel braucht „Contents: Read and write“ für kkh-aufnahmen-daten.', 'zugang');
    if (!a.ok) throw fehler('GitHub antwortet mit Fehler ' + a.status + '.', 'github');
  }
  // Verwalten: aktueller Stand mit SHA. sha null = Datei gibt es noch nicht.
  async function holeStand() {
    const a = await hole(API, { headers: kopf() });
    if (a.status === 404) {
      const r = await hole('https://api.github.com/repos/' + REPO, { headers: kopf() }); // Repo erreichbar, nur Datei fehlt?
      if (r.status === 404) throw fehler('Das Repo kkh-aufnahmen-daten wurde nicht gefunden.', 'zugang');
      pruefe(r); return { sha: null, d: LEER() };
    }
    pruefe(a);
    const j = json(a.text);
    if (!j || !j.sha || j.encoding !== 'base64') throw fehler('Die Datei auf GitHub konnte nicht gelesen werden.', 'github');
    if (!lies('code')) throw fehler('Es gibt schon Daten. Trage in den Einstellungen den Zugangscode ein.', 'code');
    const roh = atob(j.content.replace(/\s/g, ''));
    let d;
    try { d = await K.entschluessle(roh, lies('code')); } catch (e) { // Codewechsel kam an, nur die Antwort ging verloren
      if (!lies('neucode')) throw e;
      d = await K.entschluessle(roh, lies('neucode')); schreib('code', lies('neucode')); schreib('neucode', '');
    }
    return { sha: j.sha, roh, d: K.sauberDaten(d) };
  }
  // Änderung auf den neuesten Stand anwenden; hat ein anderes Gerät gespeichert, neu laden und wiederholen
  async function speichere(aendere, neuerCode) {
    for (let n = 0; n < 4; n++) {
      const s = await holeStand();
      const code = neuerCode || lies('code') || K.neuerCode();
      const d = K.sauberDaten(aendere(structuredClone(s.d)) || s.d);
      const roh = await K.verschluessle(d, code);
      if (!schreib(neuerCode ? 'neucode' : 'code', code)) throw fehler('Dieser Browser erlaubt kein Speichern.'); // erst merken, dann senden: der Code darf nie verloren gehen
      const body = { message: 'Aktualisiert', content: btoa(roh) }; // Text ist öffentlich: nichts Inhaltliches
      if (s.sha) body.sha = s.sha;
      let a; try { a = await hole(API, { method: 'PUT', headers: kopf(), body: JSON.stringify(body) }); } catch (e) { throw fehler('Verbindung unterbrochen. Bitte neu laden und nachsehen, ob gespeichert wurde.', 'netz'); }
      if (a.status === 409 || a.status === 422) { await new Promise(w => setTimeout(w, 400 * (n + 1))); continue; }
      if (a.status === 404) throw fehler('Der GitHub-Schlüssel darf hier nicht schreiben.', 'zugang');
      pruefe(a); if (neuerCode) { schreib('code', code); schreib('neucode', ''); } daten = d; schreib('stand', roh); zeichne(); return;
    }
    throw fehler('Es wird gerade auf mehreren Geräten gespeichert. Bitte noch einmal versuchen.');
  }
  async function lade() {
    const code = lies('code');
    if (!code && !verwaltet()) { zeichne(); return; }
    if (code && lies('stand')) try { daten = K.sauberDaten(await K.entschluessle(lies('stand'), code)); zeichne(); } catch (e) { /* alter Stand, wird ersetzt */ }
    try {
      let roh;
      if (verwaltet()) { const s = await holeStand(); daten = s.d; roh = s.roh; }
      else {
        const a = await hole(ROH);
        if (a.status === 404) throw fehler('Es sind noch keine Aufnahmen da.');
        if (!a.ok) throw fehler('Die Aufnahmen konnten nicht geladen werden (Fehler ' + a.status + ').');
        roh = a.text; daten = K.sauberDaten(await K.entschluessle(roh, code));
      }
      if (roh) schreib('stand', roh);
      raeumeVorschlaege(); melde('');
    } catch (e) { melde(e.art === 'code' && !verwaltet() ? 'Dein Zugang gilt nicht mehr. Bitte um einen neuen Einladungslink.' : e.message + (e.art === 'netz' && daten.videos.length ? ' Du siehst den letzten Stand.' : '')); }
    zeichne();
  }

  // ---------- YouTube ----------
  async function vonYoutube(ids) {
    const gefunden = [];
    for (let i = 0; i < ids.length; i += 50) {
      const a = await hole('https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=' + ids.slice(i, i + 50).join(',') + '&key=' + encodeURIComponent(lies('yt')), { referrerPolicy: 'strict-origin-when-cross-origin' });
      if (!a.ok) throw fehler(a.status === 400 || a.status === 403 ? 'YouTube nimmt den Schlüssel nicht an. Prüfe, ob „YouTube Data API v3“ aktiviert und die Website richtig eingetragen ist.' : 'YouTube antwortet mit Fehler ' + a.status + '.');
      for (const x of (json(a.text) || {}).items || []) {
        const s = x.snippet || {}, m = /^P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec((x.contentDetails || {}).duration || '') || [];
        gefunden.push({ id: x.id, titel: s.title || '', datum: K.datumAus(s.title) || String(s.publishedAt || '').slice(0, 10), dauer: (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0), kapitel: K.kapitelAus(s.description) });
      }
    }
    return gefunden;
  }
  // vorhandene Videos (und Korrekturen) nie überschreiben
  const fuegeEin = neue => d => {
    for (const v of neue) {
      if (d.videos.some(x => x.id === v.id)) continue;
      d.ohne = d.ohne.filter(x => x.id !== v.id);
      (v.kapitel.length ? d.videos : d.ohne).push(v);
    }
    return d;
  };

  // ---------- Öffnen ----------
  const android = /Android/i.test(navigator.userAgent);
  const heim = () => location.origin + location.pathname;
  function setzeLink(a, id, t) {
    let w = lies('oeffnen') || 'auto'; const web = K.ytLink(id, t);
    if (w === 'auto') w = navigator.brave ? 'web' : lies('ohneBrave') ? 'yt' : 'brave';
    if (!android || w === 'web') { a.href = web; a.target = '_blank'; a.rel = 'noopener'; }
    else a.href = w === 'brave' ? K.intent(id, t, 'com.brave.browser', heim() + '#o=' + id + '.' + t) : K.intent(id, t, 'com.google.android.youtube', web);
  }

  // ---------- Anzeige ----------
  const mitVorschlag = (v, k) => { const x = vorschlaege.find(s => s.video === v.id && s.kapitel.id === k.id); return x ? { ...x.kapitel, vor: true } : k; };
  function sicht(v) {
    const l = v.kapitel.map(k => mitVorschlag(v, k));
    for (const s of vorschlaege) if (s.video === v.id && !v.kapitel.some(k => k.id === s.kapitel.id)) l.push({ ...s.kapitel, vor: true });
    return l.sort((a, b) => a.t - b.t);
  }
  const tag = iso => iso ? new Date(iso + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'Ohne Datum';
  // Eintrag für den Player; Ende = Beginn des nächsten Kapitels
  function stueck(v, k, alle) { const n = alle[alle.findIndex(x => x.id === k.id) + 1], e = n && n.t > k.t ? n.t : v.dauer > k.t ? v.dauer : 0, t = k.von && (!e || k.von < e) ? k.von : k.t;
    return { video: v.id, kid: k.id, anfang: k.t, t, ende: k.bis > t && (!e || k.bis < e) ? k.bis : e, titel: k.titel || k.art || 'Ohne Titel', info: v.datum.split('-').reverse().join('.') }; }
  let gefunden = [];
  function symbol(pfad, klasse) { const N = 'http://www.w3.org/2000/svg', s = document.createElementNS(N, 'svg'), p = document.createElementNS(N, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); if (klasse) s.setAttribute('class', klasse); p.setAttribute('d', pfad); s.append(p); return s; }
  // Drei Punkte: öffnet ein Menü. eintraege() liefert [Text, Aktion, Klasse] oder [Link]
  function punkte(titel, info, eintraege) {
    const b = el('button', null, 'punkte'); b.type = 'button'; b.setAttribute('aria-label', 'Mehr: ' + titel); b.append(symbol('M12 3.500a2 2 0 1 1 0 4 2 2 0 0 1 0-4M12 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4M12 16.500a2 2 0 1 1 0 4 2 2 0 0 1 0-4'));
    b.onclick = () => { $('meTitel').textContent = titel; $('meInfo').textContent = info;
      $('mePunkte').replaceChildren(...eintraege().filter(Boolean).map(([was, tun, klasse]) => { if (!tun) { was.className = 'knopf'; was.addEventListener('click', () => $('dMenue').close()); return was; } const x = el('button', was, klasse); x.type = 'button'; x.onclick = () => { $('dMenue').close(); tun(); }; return x; }));
      $('dMenue').showModal(); };
    return b;
  }
  const PLAY = 'M8 4.500v15L20 12z';
  function spielknopf(video, kid, name, starte) {
    const p = el('button', null, 'spielknopf'); p.type = 'button'; Object.assign(p.dataset, { video, kid, name }); p.append(symbol(PLAY, 'iPlay'), symbol('M7 5h3.500v14H7zM13.500 5H17v14h-3.500z', 'iPause'));
    p.onclick = () => { const s = Spieler.aktuell(); if (s && s.video === video && s.kid === kid) Spieler.umschalten(); else starte(); }; return p;
  }
  // Play mit Anzahl und Zufallsknopf, gleich für Suche und Playlists
  let zufall = lies('zufall') === '1'; Spieler.setzeZufall(zufall);
  const zeigeZufall = () => document.querySelectorAll('.zufall').forEach(b => b.setAttribute('aria-pressed', zufall));
  function zufallsknopf() {
    const z = el('button', null, 'zufall'); z.type = 'button';     z.append(symbol('M4 7h3.500c5 0 5 10 10 10H20M4 17h3.500c1.800 0 3-1.300 4-3M13 9.500c.900-1.500 2.200-2.500 4.500-2.500H20M17.500 4.500 20 7l-2.500 2.500M17.500 14.500 20 17l-2.500 2.500')); z.title = 'Zufällige Reihenfolge'; z.setAttribute('aria-label', 'Zufällige Reihenfolge'); z.setAttribute('aria-pressed', zufall);
    z.onclick = () => { zufall = !zufall; schreib('zufall', zufall ? '1' : ''); Spieler.setzeZufall(zufall); zeigeZufall(); }; return z;
  }
  function starter(anzahl, name, los) {
    const p = el('button', null, 'pille haupt'); p.type = 'button'; p.append(symbol(PLAY), el('span', anzahl)); p.setAttribute('aria-label', name); p.disabled = !anzahl; p.onclick = los; return [p, zufallsknopf()];
  }
  $('sText').querySelector('.reihe').append(zufallsknopf());
  function spielknoepfe() { const s = Spieler.aktuell(); for (const b of document.querySelectorAll('.spielknopf')) { const da = !!s && s.video === b.dataset.video && s.kid === b.dataset.kid, an = da && s.laeuft; b.classList.toggle('an', an); b.closest('li').classList.toggle('aktiv', da); b.setAttribute('aria-label', (an ? 'Pause: ' : 'Abspielen: ') + b.dataset.name); } }
  document.addEventListener('spieler', spielknoepfe);
  $('dMenue').onclick = e => { if (e.target === $('dMenue')) $('dMenue').close(); }; // Tippen daneben schließt
  function zeichne() {
    gefunden = [];
    const zugang = !!lies('code') || verwaltet(), jahre = [...new Set(daten.videos.map(v => v.datum.slice(0, 4)).filter(Boolean))].sort().reverse(), j = $('jahr').value;
    $('willkommen').hidden = zugang; $('suchTeil').hidden = !zugang; $('zuNeu').hidden = !verwaltet();
    $('jahr').replaceChildren(...['', ...jahre].map(x => new Option(x || 'Alle Jahre', x))); $('jahr').value = jahre.includes(j) ? j : '';
    if (!$('kats').children.length) $('kats').append(...K.KATEGORIEN.map((x, i) => { const l = el('label', null, 'haken'), c = el('input'); c.type = 'checkbox'; c.id = 'f' + i; c.value = x; c.onchange = () => setzeAus(c.checked ? aus.filter(y => y !== x) : [...aus, x]); l.append(c, el('span'), el('small', '', 'leise')); return l; }));
    const zahl = {}; for (const v of daten.videos) for (const k of v.kapitel) zahl[k.kat] = (zahl[k.kat] || 0) + 1;
    for (const l of $('kats').children) { const x = l.children[0].value; l.children[0].checked = !aus.includes(x); l.children[1].textContent = x; l.children[2].textContent = zahl[x] || 0; }
    $('fText').textContent = aus.length ? 'Inhalte: ' + (K.KATEGORIEN.length - aus.length) + ' von ' + K.KATEGORIEN.length : 'Inhalte: alle';
    let n = 0, treffer = 0; const filtert = !!($('q').value.trim() || $('fehlt').checked);
    const bloecke = daten.videos.filter(v => !$('jahr').value || v.datum.startsWith($('jahr').value)).map(v => {
      const alle = sicht(v), l = alle.filter(k => !aus.includes(k.kat) && (!$('fehlt').checked || K.titelFehlt(k)) && K.passt($('q').value, v, k));
      if (!l.length && (filtert || alle.length)) return null;
      n += l.length; for (const k of l) if (K.istMusik(k)) gefunden.push(stueck(v, k, alle)); if (++treffer > zeigen) return null;
      const b = el('section', null, 'video'), kopfz = el('div', null, 'vkopf'), t = el('div'), ul = el('ul');
      t.append(el('h2', tag(v.datum)), el('p', v.titel, 'leise')); kopfz.append(t);
      kopfz.append(punkte(tag(v.datum), v.titel, () => [[verwaltet() ? 'Eintrag ergänzen' : 'Eintrag vorschlagen', () => oeffneKapitel(v, null)], verwaltet() && ['Aufnahme entfernen', () => entferne(v), 'gefahr']]));
      for (const k of l) {
        const i = alle.findIndex(x => x.id === k.id), ende = alle[i + 1] ? alle[i + 1].t : v.dauer, li = el('li', null, 'kapitel'), a = el('a'), d = el('div'), z = el('time', K.zeit(k.t));
        setzeLink(a, v.id, k.von || k.t);
        d.append(el('strong', k.titel || k.art || 'Ohne Bezeichnung'));
        const info = [k.titel ? k.art : '', K.titelFehlt(k) ? 'Titel fehlt' : '', ende > k.t ? 'bis ' + K.zeit(ende) : '', k.von || k.bis ? 'Beginn/Ende markiert' : '', k.notiz].filter(Boolean).join(', ');
        if (info) d.append(el('span', info, 'leise')); if (k.vor) d.append(el('span', verwaltet() ? ' ungespeichert' : ' vorgeschlagen', 'neu'));
        a.append(z, d); const name = k.titel || k.art, kn = el('div', null, 'knoepfe');
        // Lieder: danach geht es mit den nächsten gefundenen weiter; anderes einzeln
        const p = spielknopf(v.id, k.id, name, () => { const ab = gefunden.findIndex(x => x.video === v.id && x.kid === k.id); if (ab >= 0) Spieler.spiele(gefunden, ab, melde); else Spieler.spiele([stueck(v, k, alle)], 0, melde); });
        const extern = el('a', 'Auf YouTube öffnen'); setzeLink(extern, v.id, k.von || k.t);
        kn.append(p, punkte(name, tag(v.datum) + ', ' + K.zeit(k.t), () => [K.istMusik(k) && ['In Playlist merken', () => oeffneMerken(v, k)], [verwaltet() ? 'Eintrag ändern' : 'Änderung vorschlagen', () => oeffneKapitel(v, k)], [extern]]));
        li.append(a, kn); ul.append(li);
      }
      b.append(kopfz, ul); return b;
    }).filter(Boolean);
    if (!bloecke.length && zugang) bloecke.push(el('p', daten.videos.length ? 'Nichts gefunden. Versuche ein anderes Wort oder wähle unter „Inhalte“ mehr aus.' : verwaltet() ? 'Noch keine Aufnahmen. Tippe oben auf „+“.' : ''));
    if (treffer > zeigen) { const w = el('button', 'Ältere anzeigen (' + (treffer - zeigen) + ')', 'mehr'); w.type = 'button'; w.id = 'aeltere'; w.onclick = () => { zeigen += SEITE; zeichne(); }; bloecke.push(w); }
    $('videos').replaceChildren(...bloecke); $('anzahl').textContent = n + (n === 1 ? ' Eintrag' : ' Einträge');
    $('tKnoepfe').hidden = !gefunden.length; $('tKnoepfe').querySelector('.pille span').textContent = gefunden.length; $('tKnoepfe').querySelector('.pille').disabled = !gefunden.length; $('tKnoepfe').querySelector('.pille').setAttribute('aria-label', zahlLieder(gefunden.length) + ' abspielen'); Spieler.bereit(gefunden);
    if (!$('dListen').hidden) zeigeListen();
    sendeleiste(); spielknoepfe();
  }

  // ---------- Eintrag ändern oder vorschlagen ----------
  $('iKat').append(new Option('Automatisch nach Bezeichnung', ''), ...K.KATEGORIEN.map(x => new Option(x)));
  function oeffneKapitel(v, k) {
    offen = { von: k && k.von, bis: k && k.bis, video: v.id, id: k ? k.id : 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), neu: !k };
    $('kTitel').textContent = k ? 'Eintrag ändern' : 'Eintrag ergänzen'; $('kVideo').textContent = tag(v.datum);
    $('iTitel').value = k ? k.titel : ''; $('iArt').value = k ? k.art : ''; $('iZeit').value = k ? K.zeit(k.t) : ''; $('iNotiz').value = k ? k.notiz : ''; $('iWorte').value = ''; websuche();
    $('iKat').value = k ? k.kat : '';
    $('bekannt').replaceChildren(...[...new Set(daten.videos.flatMap(x => x.kapitel).filter(x => x.titel && K.istMusik(x)).map(x => x.titel))].sort().map(x => new Option(x)));
    $('finden').open = !!k && K.titelFehlt(k); $('kFehler').textContent = '';
    $('kSpeichern').textContent = verwaltet() ? 'Speichern' : 'Änderung vorschlagen'; $('kLoeschen').hidden = !verwaltet() || !k;
    $('dKapitel').showModal();
  }
  const websuche = () => { $('websuche').href = 'https://www.google.com/search?q=' + encodeURIComponent('"' + $('iWorte').value.trim().replace(/"/g, '') + '" Liedtext christlich'); };
  $('iWorte').oninput = websuche; $('websuche').onclick = e => { if (!$('iWorte').value.trim()) { e.preventDefault(); $('iWorte').focus(); } };
  const setzeKapitel = l => d => { for (const s of l) { const v = d.videos.find(x => x.id === s.video); if (v) v.kapitel = v.kapitel.filter(k => k.id !== s.kapitel.id).concat(s.kapitel); } return d; };
  async function mach(knopf, feld, arbeit) {
    if (beschaeftigt) return; beschaeftigt = true; $(knopf).disabled = true; $(feld).textContent = '';
    try { await arbeit(); } catch (e) { $(feld).textContent = e.message; } finally { beschaeftigt = false; $(knopf).disabled = false; }
  }
  $('fKapitel').onsubmit = e => { e.preventDefault(); mach('kSpeichern', 'kFehler', async () => {
    const t = K.sekunden($('iZeit').value.trim()), art = $('iArt').value.trim(), titel = $('iTitel').value.trim();
    if (t === null) throw fehler('Bitte den Beginn als 7:30 oder 1:33:12 eintragen.');
    if (!art && !titel) throw fehler('Bitte einen Titel oder eine Bezeichnung eintragen.');
    const s = K.sauberVorschlaege([{ video: offen.video, kapitel: { id: offen.id, t, art, titel, kat: $('iKat').value || K.kategorie(art), notiz: $('iNotiz').value, von: offen.von, bis: offen.bis } }]);
    if (verwaltet()) { await speichere(setzeKapitel(s)); ohneVorschlag(offen.video, offen.id); } else { ohneVorschlag(offen.video, offen.id); vorschlaege = vorschlaege.concat(s); }
    merke(); zeichne();
    $('dKapitel').close();
  }); };
  const ohneVorschlag = (video, id) => { vorschlaege = vorschlaege.filter(x => x.video !== video || x.kapitel.id !== id); };
  $('kLoeschen').onclick = () => { if (confirm('Diesen Eintrag für alle löschen?')) mach('kLoeschen', 'kFehler', async () => { await speichere(d => { const v = d.videos.find(x => x.id === offen.video); if (v) v.kapitel = v.kapitel.filter(k => k.id !== offen.id); return d; }); ohneVorschlag(offen.video, offen.id); merke(); zeichne(); $('dKapitel').close(); }); };
  async function entferne(v) { if (!confirm('Aufnahme vom ' + tag(v.datum) + ' für alle entfernen? Auch deine Ergänzungen gehen verloren.')) return; try { await speichere(d => { d.videos = d.videos.filter(x => x.id !== v.id); return d; }); melde('Aufnahme entfernt.'); } catch (e) { melde(e.message); } }

  // ---------- Playlists (nur auf diesem Gerät) ----------
  let listen = []; try { listen = JSON.parse(lies('listen') || '[]').filter(l => l && l.id && typeof l.name === 'string' && Array.isArray(l.lieder)); } catch (e) { /* leer lassen */ }
  let merkt = null;
  const merkeListen = () => { if (!schreib('listen', listen.length ? JSON.stringify(listen) : '')) melde('Dieser Browser erlaubt kein Speichern.'); };
  const drin = (l, s) => l.lieder.some(x => x.v === s.v && x.k === s.k);
  const zahlLieder = n => n + (n === 1 ? ' Lied' : ' Lieder');
  // merkt: ein Lied (Haken setzen und entfernen) oder alle gefundenen (nur hinzufügen, nie entfernen)
  const oeffneMerken = (v, k) => zeigeMerken([{ v: v.id, k: k.id }], k.titel || k.art);
  $('tKnoepfe').append(...starter(0, '', () => Spieler.spiele(gefunden, undefined, melde)));
  $('treffer').append(punkte('Gefundene Lieder', 'Gilt für alle Lieder der aktuellen Suche', () => [[gefunden.length ? 'Alle ' + gefunden.length + ' zur Playlist hinzufügen' : 'Keine Lieder gefunden', () => { if (gefunden.length) zeigeMerken(gefunden.map(s => ({ v: s.video, k: s.kid })), zahlLieder(gefunden.length) + ' hinzufügen', true); }]]));
  function zeigeMerken(l, titel, alle) {
    merkt = l; merkt.alle = !!alle; $('mTitel').textContent = titel; $('mName').value = ''; $('mFehler').textContent = '';
    $('mListen').replaceChildren(...listen.map(l => { const z = el('label', null, 'haken'), c = el('input'); c.type = 'checkbox'; c.value = l.id; c.checked = !merkt.alle && drin(l, merkt[0]); z.append(c, l.name + ' (' + l.lieder.length + ')'); return z; })); $('dMerken').showModal();
  }
  $('fMerken').onsubmit = e => { e.preventDefault(); const name = $('mName').value.trim();
    const gewaehlt = $('mListen').querySelectorAll('input:checked').length;
    if (!name && !gewaehlt && (merkt.alle || !listen.length)) { $('mFehler').textContent = listen.length ? 'Bitte eine Playlist auswählen oder einen neuen Namen eintragen.' : 'Bitte einen Namen für die Playlist eintragen.'; return; }
    let dazu = 0;
    for (const c of $('mListen').querySelectorAll('input')) { const l = listen.find(x => x.id === c.value); if (c.checked) for (const s of merkt) { if (!drin(l, s)) { l.lieder.push({ ...s }); dazu++; } } else if (!merkt.alle) l.lieder = l.lieder.filter(x => x.v !== merkt[0].v || x.k !== merkt[0].k); }
    if (name) listen.push({ id: 'p' + Date.now().toString(36), name, lieder: merkt.map(s => ({ ...s })) }); if (name) dazu += merkt.length;
    merkeListen(); $('dMerken').close(); if (merkt.alle) melde(dazu ? zahlLieder(dazu) + ' hinzugefügt.' : 'Alle Lieder waren schon in der Playlist.'); };
  const aufloesen = s => { const v = daten.videos.find(x => x.id === s.v), alle = v && sicht(v), k = alle && alle.find(x => x.id === s.k); return k ? stueck(v, k, alle) : null; };
  const offene = new Set();
  function zeigeListen(auf) {
    if (auf) offene.add(auf);
    const neu = () => { merkeListen(); zeigeListen(); };
    $('lInhalt').replaceChildren(...(listen.length ? listen.map(l => {
      const d = el('section', null, 'pl'), st = l.lieder.map(aufloesen), da = st.filter(Boolean), r = el('div', null, 'plkopf'), ol = el('ol'), n = el('button', null, 'plname'); n.type = 'button';
      n.append(el('strong', l.name), el('span', zahlLieder(l.lieder.length), 'leise')); const zu = () => { ol.hidden = !offene.has(l.id); n.setAttribute('aria-expanded', !ol.hidden); }; n.onclick = () => { if (!offene.delete(l.id)) offene.add(l.id); zu(); };
      r.append(n, ...starter(da.length, 'Abspielen: ' + l.name, () => Spieler.spiele(da, undefined, melde)), punkte(l.name, zahlLieder(l.lieder.length), () => [
        ['Umbenennen', () => { const x = prompt('Name der Playlist', l.name); if (x && x.trim()) { l.name = x.trim().slice(0, 60); neu(); } }],
        ['Playlist löschen', () => { if (confirm('Playlist „' + l.name + '“ löschen?')) { listen = listen.filter(y => y !== l); neu(); } }, 'gefahr']]));
      l.lieder.forEach((s, i) => {
        const li = el('li'), k = st[i], name = k ? k.titel : 'Nicht mehr vorhanden', t = el('div', null, 'lied'), kn = el('div', null, 'knoepfe'), schiebe = j => { l.lieder.splice(j, 0, ...l.lieder.splice(i, 1)); neu(); };
        t.append(el('strong', name), el('span', k ? k.info : '', 'leise')); if (k) kn.append(spielknopf(k.video, k.kid, name, () => Spieler.spiele(da, da.indexOf(k), melde)));
        kn.append(punkte(name, l.name, () => { const extern = el('a', 'Auf YouTube öffnen'); if (k) setzeLink(extern, k.video, k.t);
          return [i > 0 && ['Nach oben', () => schiebe(i - 1)], i < l.lieder.length - 1 && ['Nach unten', () => schiebe(i + 1)], i > 1 && ['Ganz nach oben', () => schiebe(0)], k && [extern], ['Aus Playlist entfernen', () => { l.lieder.splice(i, 1); neu(); }, 'gefahr']]; }));
        li.append(t, kn); ol.append(li);
      });
      zu(); d.append(r, ol); return d;
    }) : [el('p', 'Noch keine Playlist. Tippe bei einem Lied auf die drei Punkte und dann auf „In Playlist merken“.')]));
    spielknoepfe();
  }


  // ---------- Vorschläge ----------
  const merke = () => schreib('vorschlaege', vorschlaege.length ? JSON.stringify(vorschlaege) : '');
  function raeumeVorschlaege() { // übernommene verschwinden von selbst
    vorschlaege = vorschlaege.filter(s => { const v = daten.videos.find(x => x.id === s.video), k = v && v.kapitel.find(x => x.id === s.kapitel.id); return v && JSON.stringify(k) !== JSON.stringify(s.kapitel); }); merke();
  }
  let zaehler = 0;
  async function sendeleiste() {
    const n = vorschlaege.length, verw = verwaltet(), zeig = n > 0 && !!lies('code'), meine = ++zaehler;
    $('sendeleiste').hidden = !zeig; document.body.classList.toggle('sammelt', zeig); if (!zeig) return;
    $('senden').hidden = verw; $('alleSpeichern').hidden = !verw; $('sendeText').textContent = verw ? (n === 1 ? '1 Änderung' : n + ' Änderungen') : n === 1 ? '1 Vorschlag' : n + ' Vorschläge'; if (verw) return;
    const link = heim() + '#v=' + await K.verschluessle(vorschlaege, lies('code'));
    if (meine === zaehler) $('senden').href = 'https://wa.me/?text=' + encodeURIComponent('Vorschläge für KKH Aufnahmen (' + n + '): ' + link);
  }
  $('verwerfen').onclick = () => { if (confirm(verwaltet() ? 'Alle ungespeicherten Änderungen verwerfen?' : 'Alle eigenen Vorschläge verwerfen?')) { vorschlaege = []; merke(); neuGezeichnet(); } };
  $('alleSpeichern').onclick = () => mach('alleSpeichern', 'meldung', async () => { const l = vorschlaege; try { await speichere(setzeKapitel(l)); vorschlaege = vorschlaege.filter(s => !l.includes(s)); merke(); zeichne(); melde('Für alle gespeichert.'); } catch (e) { melde(e.message); } });

  // ---------- Beginn und Ende beim Hören markieren ----------
  // Markierungen sammeln sich wie Vorschläge auf dem Gerät und wirken hier sofort; gespeichert wird gebündelt.
  function neuGezeichnet() {
    zeichne(); if (!$('dListen').hidden) zeigeListen();
    for (const v of daten.videos) { const alle = sicht(v); for (const k of alle) if (K.istMusik(k) || k.von || k.bis) Spieler.setze(stueck(v, k, alle)); }
  }
  const imPlayer = () => { const j = Spieler.aktuell(), v = j && daten.videos.find(x => x.id === j.video), alle = v && sicht(v), k = alle && alle.find(x => x.id === j.kid); return k ? { v, k, alle } : null; };
  function zeigeSchnitt() {
    if ($('schnitt').hidden) return; const p = imPlayer(), k = p && p.k;
    $('cStand').textContent = !k ? 'Starte zuerst ein Lied.' : k.von || k.bis ? [k.von ? 'Beginnt nach ' + K.zeit(k.von - k.t) : '', k.bis ? 'endet nach ' + K.zeit(k.bis - k.t) : ''].filter(Boolean).join(', ') : 'Tippe, sobald es beginnt und sobald es endet.';
    $('cWeg').hidden = !k || !(k.von || k.bis); for (const x of ['cVon', 'cBis', 'cVor', 'cZurueck']) $(x).disabled = !k;
  }
  function markiere(was) {
    const p = imPlayer(), j = Spieler.jetzt(); if (!p || (was && !j)) return; melde(''); const k = { ...p.k };
    if (!was) { delete k.von; delete k.bis; }
    if (was === 'von') { k.von = Math.max(k.t, Math.floor(j.zeit) - 2); if (k.bis <= k.von) delete k.bis; } // Reaktionszeit
    if (was === 'bis') { k.bis = Math.ceil(j.zeit) + 1; if (k.bis <= (k.von || k.t) + 5) return melde('Das Ende liegt zu nah am Beginn.'); }
    ohneVorschlag(p.v.id, k.id); vorschlaege = vorschlaege.concat(K.sauberVorschlaege([{ video: p.v.id, kapitel: k }])); raeumeVorschlaege(); zeichne(); if (!$('dListen').hidden) zeigeListen();
    const alle = sicht(p.v); Spieler.setze(stueck(p.v, alle.find(x => x.id === k.id), alle)); zeigeSchnitt();
  }
  $('cVon').onclick = () => markiere('von'); $('cBis').onclick = () => markiere('bis'); $('cWeg').onclick = () => markiere('');
  $('cZurueck').onclick = () => Spieler.springe(-10); $('cVor').onclick = () => Spieler.springe(10);
  $('sSchere').onclick = () => { $('schnitt').hidden = !$('schnitt').hidden; $('sSchere').setAttribute('aria-expanded', !$('schnitt').hidden); zeigeSchnitt(); };
  document.addEventListener('spieler', () => setTimeout(zeigeSchnitt));
  function zeigeEingang() {
    if (!eingang) return;
    if (!verwaltet()) { melde('Dieser Link enthält Vorschläge. Übernehmen kann sie nur, wer die App verwaltet.'); eingang = null; return; }
    const bekannte = eingang.filter(s => daten.videos.some(v => v.id === s.video));
    const was = k => k ? [K.zeit(k.t), k.art, k.titel, k.kat, k.von && 'beginnt ' + K.zeit(k.von), k.bis && 'endet ' + K.zeit(k.bis), k.notiz].filter(Boolean).join(' | ') : '';
    $('vListe').replaceChildren(...bekannte.map((s, i) => {
      const v = daten.videos.find(x => x.id === s.video), alt = v.kapitel.find(k => k.id === s.kapitel.id), d = el('div', null, 'vor'), l = el('label', null, 'haken'), c = el('input'); c.type = 'checkbox'; c.checked = true; c.dataset.i = i; l.append(c, tag(v.datum)); d.append(l);
      const p = el('p', 'Bisher: '); p.append(alt ? el('del', was(alt)) : 'kein Eintrag'); const q = el('p', 'Neu: '); q.append(el('strong', was(s.kapitel))); d.append(p, q); return d;
    }));
    if (!bekannte.length) $('vListe').append(el('p', 'Diese Vorschläge gehören zu keiner vorhandenen Aufnahme.'));
    eingang = bekannte; $('vJa').hidden = !bekannte.length; $('vFehler').textContent = ''; $('dVorschlag').showModal();
  }
  $('vJa').onclick = () => mach('vJa', 'vFehler', async () => { const l = [...$('vListe').querySelectorAll('input:checked')].map(c => eingang[+c.dataset.i]); if (l.length) await speichere(setzeKapitel(l)); eingang = null; $('dVorschlag').close(); melde(l.length ? 'Übernommen: ' + l.length : ''); });

  // ---------- Hinzufügen ----------
  function zeigeOhne() {
    $('ohne').replaceChildren(); if (!daten.ohne.length) return;
    $('ohne').append(el('h3', 'Übersprungen, weil ohne Kapitel'), ...daten.ohne.map(v => el('p', [v.titel || v.id, v.titel.includes('20') ? '' : v.datum].filter(Boolean).join(', '), 'leise')));
    if (lies('yt')) { const b = el('button', 'Erneut prüfen'); b.type = 'button'; b.onclick = () => { $('nLinks').value = daten.ohne.map(v => K.ytLink(v.id)).join('\n'); $('fNeu').requestSubmit(); }; $('ohne').append(b); }
  }
  const handModus = () => { $('nHand').hidden = !!lies('yt') || K.videoIds($('nLinks').value).length !== 1; };
  $('zuNeu').onclick = () => { $('fNeu').reset(); $('nFehler').textContent = ''; handModus(); zeigeOhne(); $('dNeu').showModal(); };
  $('nLinks').oninput = handModus;
  $('nDatei').onchange = async () => { const f = $('nDatei').files[0]; if (!f || /\.json$/i.test(f.name)) return; const ids = K.videoIds(await f.text()); $('nLinks').value = ids.map(i => K.ytLink(i)).join('\n'); $('nFehler').textContent = ids.length ? '' : 'In dieser Datei sind keine YouTube-Links.'; $('nDatei').value = ''; handModus(); };
  $('fNeu').onsubmit = e => { e.preventDefault(); mach('nLos', 'nFehler', async () => {
    const f = $('nDatei').files[0]; let neue;
    if (f) { const d = json(await f.text()); if (!d) throw fehler('Diese Datei ist keine Startliste.'); const s = K.sauberDaten(d); neue = [...s.videos, ...s.ohne.map(v => ({ ...v, kapitel: [] }))]; }
    else {
      const alle = K.videoIds($('nLinks').value), ids = alle.filter(i => !daten.videos.some(v => v.id === i));
      if (!alle.length) throw fehler('Bitte einen YouTube-Link einfügen.');
      if (!ids.length) throw fehler('Schon vorhanden.');
      if (lies('yt')) { neue = await vonYoutube(ids); if (!neue.length) throw fehler('YouTube kennt diese Links nicht. Vielleicht ist das Video privat oder gelöscht.'); }
      else if (ids.length > 1) throw fehler('Mehrere Links auf einmal gehen nur mit YouTube-Schlüssel.');
      else { const titel = $('nName').value.trim(), text = $('nText').value; if (!titel || !text.trim()) throw fehler('Bitte Titel und Beschreibung einfügen.'); neue = [{ id: ids[0], titel, datum: K.datumAus(titel), dauer: 0, kapitel: K.kapitelAus(text) }]; if (!neue[0].datum) throw fehler('Im Titel fehlt das Datum, zum Beispiel 20.12.2026.'); }
      neue.fehlt = ids.length - neue.length;
    }
    const da = new Set(daten.videos.map(v => v.id)), mit = neue.filter(v => v.kapitel.length && !da.has(v.id)).length, ohne = neue.filter(v => !v.kapitel.length).length;
    await speichere(fuegeEin(neue)); $('fNeu').reset(); handModus(); zeigeOhne();
    const text = ['Hinzugefügt: ' + mit, ohne ? 'ohne Kapitel übersprungen: ' + ohne : '', neue.fehlt ? 'bei YouTube nicht gefunden: ' + neue.fehlt : ''].filter(Boolean).join(', ') + '.';
    melde(text); if (!ohne && !neue.fehlt) $('dNeu').close(); else $('nFehler').textContent = text;
  }); };

  // ---------- Einstellungen ----------
  const einladung = () => heim() + '#e=' + lies('code');
  function zeigeEinst() {
    $('eOeffnen').value = lies('oeffnen') || 'auto'; for (const i of ['ePat', 'eYt', 'eCode', 'eFehler']) $(i).value !== undefined ? $(i).value = '' : $(i).textContent = '';
    $('patStand').textContent = lies('pat') ? '(gespeichert)' : ''; $('ytStand').textContent = lies('yt') ? '(gespeichert)' : ''; $('codeStand').textContent = lies('code') ? '(gespeichert)' : '';
    $('pruefen').hidden = !verwaltet() || !daten.videos.length; $('pText').hidden = true;
    $('einladung').hidden = !verwaltet() || !lies('code'); $('abmelden').hidden = !lies('pat') && !lies('yt'); $('verwalten').open = verwaltet();
  }
  function zeigeTab(id) {
    for (const x of ['liste', 'dListen', 'dEinst']) $(x).hidden = x !== id;
    document.querySelectorAll('[data-tab]').forEach(b => b.dataset.tab === id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    if (id === 'dListen') zeigeListen(listen.length === 1 ? listen[0].id : ''); if (id === 'dEinst') zeigeEinst(); scrollTo(0, 0);
  }
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => zeigeTab(b.dataset.tab)); zeigeTab('liste');
  $('fEinst').onsubmit = e => { e.preventDefault(); mach('eSpeichern', 'eFehler', async () => {
    const w = $('eOeffnen').value, c = $('eCode').value.trim().replace(/^.*#e=/, '');
    if (c && !K.codeGueltig(c)) throw fehler('Der Zugangscode ist unvollständig.');
    if (w === 'auto' && lies('oeffnen')) schreib('ohneBrave', ''); // neu versuchen
    schreib('oeffnen', w === 'auto' ? '' : w); if (c) schreib('code', c);
    for (const [f, n] of [['ePat', 'pat'], ['eYt', 'yt']]) if ($(f).value.trim() && !schreib(n, $(f).value.trim())) throw fehler('Dieser Browser erlaubt kein Speichern.');
    if ($('ePat').value.trim() || c) { if (verwaltet()) { const s = await holeStand(); if (!s.sha && !lies('code')) await speichere(d => d); } }
    zeigeEinst(); zeichne(); zeigeTab('liste'); await lade();
  }); };
  $('pKopieren').onclick = async () => {
    const t = K.pruefliste(daten);
    try { await navigator.clipboard.writeText(t); $('pKopieren').textContent = 'Kopiert'; setTimeout(() => { $('pKopieren').textContent = 'Prüfliste kopieren'; }, 2500); }
    catch (e) { $('pText').value = t; $('pText').hidden = false; $('pText').focus(); $('pText').select(); } // dann von Hand kopieren
  };
  $('kopieren').onclick = async () => { try { await navigator.clipboard.writeText(einladung()); $('kopieren').textContent = 'Kopiert'; } catch (e) { prompt('Einladungslink:', einladung()); } setTimeout(() => { $('kopieren').textContent = 'Einladungslink kopieren'; }, 2500); };
  $('neuerCode').onclick = () => { if (confirm('Alle brauchen danach einen neuen Einladungslink. Fortfahren?')) mach('neuerCode', 'eFehler', async () => { await speichere(d => d, K.neuerCode()); zeigeEinst(); $('eFehler').textContent = 'Neuer Code gilt. Verschicke jetzt den neuen Einladungslink.'; }); };
  $('abmelden').onclick = () => { if (confirm('GitHub- und YouTube-Schlüssel von diesem Gerät löschen? Lesen geht weiter.')) { schreib('pat', ''); schreib('yt', ''); zeigeEinst(); zeichne(); } };

  // ---------- Start ----------
  async function anker() {
    const h = location.hash; if (!h) return; const e = /^#e=([\w-]{43})$/.exec(h), v = /^#v=([\w.-]+)$/.exec(h), o = /^#o=([\w-]{11})\.(\d{1,6})$/.exec(h);
    history.replaceState(null, '', location.pathname); // Code nicht in der Adresse stehen lassen
    if (e) { if (verwaltet() && lies('code') && lies('code') !== e[1]) melde('Dieser Einladungslink passt nicht zu deinem Zugang und wurde ignoriert.'); else { schreib('code', e[1]); return true; } }
    if (v) try { eingang = K.sauberVorschlaege(await K.entschluessle(v[1], lies('code'))); } catch (x) { melde('Die Vorschläge lassen sich nicht lesen. Vielleicht wurde der Zugangscode geändert.'); }
    if (o) { schreib('ohneBrave', '1'); $('oYt').href = K.intent(o[1], +o[2], 'com.google.android.youtube', K.ytLink(o[1], +o[2])); $('oWeb').href = K.ytLink(o[1], +o[2]); zeichne(); $('dOeffnen').showModal(); }
  }
  const setzeAus = l => { aus = l; schreib('aus', JSON.stringify(aus)); zeigen = SEITE; zeichne(); };
  $('fAlle').onclick = () => setzeAus([]); $('fNichts').onclick = () => setzeAus([...K.KATEGORIEN]); $('fLieder').onclick = () => setzeAus(K.KATEGORIEN.filter(x => !K.MUSIK.includes(x) || x === K.GESANG));
  document.addEventListener('click', e => { if (!e.target.closest('#filter')) $('filter').open = false; });
  new ResizeObserver(() => document.body.style.setProperty('--unten', $('unten').offsetHeight + 'px')).observe($('unten'));
  addEventListener('hashchange', async () => { if (!location.hash) return; const neu = await anker(); if (neu) await lade(); zeigeEingang(); });
  document.querySelectorAll('[data-zu]').forEach(b => b.onclick = () => b.closest('dialog').close());
  $('q').oninput = $('jahr').onchange = $('fehlt').onchange = () => { zeigen = SEITE; zeichne(); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !beschaeftigt && !document.querySelector('dialog[open]')) lade(); });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  (async () => { await anker(); await lade(); zeigeEingang(); })();
})();
