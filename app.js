// Oberfläche, Laden und Speichern. Die Daten liegen verschlüsselt im öffentlichen Repo; lesbar nur mit Zugangscode.
'use strict';
(() => {
  const VERSION = '4.41'; // bei jeder Änderung hochzählen, zusammen mit sw.js
  const K = Kern, REPO = 'edjasrepos/kkh-aufnahmen-daten', DATEI = 'daten.txt';
  const API = 'https://api.github.com/repos/' + REPO + '/contents/' + DATEI, ROH = 'https://raw.githubusercontent.com/' + REPO + '/main/' + DATEI, TONROH = 'https://raw.githubusercontent.com/' + REPO + '/main/ton/zugang.txt';
  const $ = id => document.getElementById(id);
  const lies = n => { try { return localStorage.getItem('kkh:' + n) || ''; } catch (e) { return ''; } };
  const schreib = (n, w) => { try { if (w) localStorage.setItem('kkh:' + n, w); else localStorage.removeItem('kkh:' + n); return true; } catch (e) { return false; } };
  const el = (n, text, klasse) => { const e = document.createElement(n); if (text != null) e.textContent = text; if (klasse) e.className = klasse; return e; };
  const fehler = (text, art) => Object.assign(new Error(text), { art });
  // „25.12.2026“ -> „25.12.2026, 1. Weihnachtstag“; alles andere bleibt
  const wann = K.wann;
  const mitAnlass = t => { const m = /^(?:[A-Z][a-z]\. )?(\d\d)\.(\d\d)\.(\d{4})(?:(?:,| ·) (.*))?$/.exec(t); return m ? wann({ datum: m[3] + '-' + m[2] + '-' + m[1], titel: m[4] || '' }) : t; };
  const LEER = () => ({ v: 1, videos: [], ohne: [] });
  const verwaltet = () => !!lies('pat');
  const SEITE = 25; // so viele ausgeklappte Gottesdienste auf einmal zeichnen; eingeklappt alle, denn teuer sind nur die Inhalte
  let zeigen = SEITE, daten = LEER(), offen = null, eingang = null, beschaeftigt = false;
  let vorschlaege = []; try { vorschlaege = K.sauberVorschlaege(JSON.parse(lies('vorschlaege') || '[]')); } catch (e) { /* leer lassen */ }
  // abgewählte Inhalte; Gemeinsamer Gesang ist anfangs ausgeblendet
  const OHNE = 'Gottesdienst ohne Kapitel', INHALTE = [...K.KATEGORIEN, OHNE]; // OHNE gibt es nur im Filter, nicht als Kategorie eines Eintrags
  const anzeige = kat => kat === 'Gebet/Abschluss' ? 'Gebet' : kat; // nur der gezeigte Name; in den Daten und beim Laptop bleibt die Kategorie gleich
  let aus = []; try { const x = JSON.parse(localStorage.getItem('kkh:filter')); if (Array.isArray(x)) aus = x.map(k => ({ Kinder: 'Kinderchor', Gedicht: 'Gedichte/Anspiele' })[k] || k).filter(k => INHALTE.includes(k)); if (aus.length && !lies('filterOhne')) aus.push(OHNE); } catch (e) { /* Vorgabe */ }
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
  // Lesen ohne Schlüssel: Die einfache Adresse liefert bis zu 5 Minuten alte Daten, die Schnittstelle höchstens 1 Minute, aber nur 60-mal je Stunde und Anschluss.
  // Lehnt sie ab, eine Viertelstunde die einfache Adresse; direkt nach einem frischen Stand die aber nicht, sonst käme der alte zurück.
  let apiWieder = 0, apiZuletzt = 0;
  async function holeOffen() {
    if (Date.now() >= apiWieder) {
      let a = null; try { a = await hole(API, { headers: { Accept: 'application/vnd.github.raw+json' } }); } catch (e) { /* dann die einfache Adresse */ }
      if (a && a.ok) { apiZuletzt = Date.now(); return a; }
      if (a) apiWieder = Date.now() + 15 * 60000;
    }
    if (lies('stand') && Date.now() - apiZuletzt < 330000) return { status: 200, ok: true, text: lies('stand') };
    return hole(ROH);
  }
  // Kurze Rückmeldung nach dem Aktualisieren, verschwindet von selbst
  let standUhr; const uhrzeit = () => new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  function zeigeStand(neues) {
    $('version').textContent = 'Version ' + VERSION + ', Aufnahmen zuletzt geprüft um ' + uhrzeit() + ' Uhr';
    if (neues === undefined) return; $('frisch').textContent = (neues ? 'Neues geladen, ' : 'Alles aktuell, ') + uhrzeit() + ' Uhr'; $('frisch').classList.add('da'); clearTimeout(standUhr); standUhr = setTimeout(() => $('frisch').classList.remove('da'), 2500);
  }
  // Zurück in der App: nur neu zeichnen, wenn sich etwas geändert hat, denn eine lange Liste kostet Zeit
  let gezeichnet = '';
  const lage = () => lies('stand') && [lies('stand'), JSON.stringify(vorschlaege), verwaltet(), lies('code'), sichtbare().filter(v => istLive(v) || (v.wartet && K.wartetNoch(v, jetzt()))).map(v => v.id)].join('|');
  const zeichneNeues = () => { const x = lage(); if (x && x === gezeichnet) return; if (scrollY < 300) zeigen = SEITE; zeichne(); };
  let nochmal; // Uhr für den zweiten Versuch
  async function lade(zeigeEs, versuch) {
    clearTimeout(nochmal); const code = lies('code'), vorher = lies('stand');
    if (!code && !verwaltet()) { zeichne(); return; }
    if (code && lies('stand')) try { daten = K.sauberDaten(await K.entschluessle(lies('stand'), code)); zeichneNeues(); } catch (e) { /* alter Stand, wird ersetzt */ }
    try {
      let roh;
      if (verwaltet()) { const s = await holeStand(); daten = s.d; roh = s.roh; }
      else {
        const a = await holeOffen();
        if (a.status === 404) throw fehler('Es sind noch keine Aufnahmen da.');
        if (!a.ok) throw fehler('Die Aufnahmen konnten nicht geladen werden (Fehler ' + a.status + ').');
        roh = a.text; daten = K.sauberDaten(await K.entschluessle(roh, code));
      }
      if (roh) schreib('stand', roh);
      raeumeVorschlaege(); melde(''); gesehen = Date.now(); zeigeStand(zeigeEs ? roh !== vorher : undefined);
    } catch (e) {
      if (e.art === 'netz' && !versuch) nochmal = setTimeout(() => { if (!document.hidden && !beschaeftigt) lade(zeigeEs, 1); }, 3000); // gleich nach dem Aufwecken ist das Netz oft noch nicht da
      melde(e.art === 'code' && !verwaltet() ? 'Dein Zugang gilt nicht mehr. Bitte um einen neuen Einladungslink.' : e.message + (e.art === 'netz' && daten.videos.length ? ' Du siehst den letzten Stand.' : '')); }
    zeichneNeues(); bereiteTon();
  }

  // ---------- Ton ----------
  // Der Leseschlüssel für den Tonspeicher liegt verschlossen im Daten-Repo. Die Adressen werden vorab unterschrieben: Beim Tippen muss es sofort losgehen, sonst verweigert das iPhone den Ton.
  const tonAdressen = new Map(); let tonSeit = 0;
  async function bereiteTon(neu) {
    const ids = [...daten.videos, ...daten.ohne].map(v => v.id).filter(K.nurTon), code = lies('code'); if (!ids.length || !code) return false;
    if (!neu && ids.every(i => tonAdressen.has(i)) && Date.now() - tonSeit < 6 * 3600000) return true;
    if (neu || !lies('ton')) try { const a = await hole(TONROH); if (a.ok) schreib('ton', a.text); } catch (e) { if (!lies('ton')) return false; }
    let z; try { z = await K.entschluessle(lies('ton'), code); } catch (e) { schreib('ton', ''); return neu ? false : bereiteTon(true); }
    if (!z || !/^[0-9a-f]{32}\.eu\.r2\.cloudflarestorage\.com$/.test(z.host)) return false;
    const l = await Promise.all(ids.map(async i => [i, await K.signiere(z, K.tonDatei(i))])); tonAdressen.clear(); for (const [i, u] of l) tonAdressen.set(i, u); tonSeit = Date.now(); return true;
  }
  Spieler.setzeQuelle({ adresse: id => tonAdressen.get(id) || '', neu: () => bereiteTon(true) }); setInterval(() => bereiteTon(), 3600000);

  // Offene App: nur rund um einen laufenden Gottesdienst alle 3 Minuten nachsehen, sonst genügt das Öffnen (siehe zurueck). Nie, während etwas geöffnet ist oder gespeichert wird.
  let gesehen = Date.now();
  async function frische() {
    const ruht = () => document.hidden || beschaeftigt || !!document.querySelector('dialog[open], .klapp[open]') || /^(input|select|textarea)$/i.test((document.activeElement || {}).tagName || '');
    const live = [...daten.ohne, ...daten.videos].some(v => v.seit && !v.dauer && (v.datum === K.tagHier(jetzt()) || v.datum === K.tagHier(jetzt() - 4 * 3600)));
    if (ruht() || (gesehen && !(live && Date.now() - gesehen > 178000)) || (!lies('code') && !verwaltet())) return; gesehen = Date.now();
    try {
      let roh, d; if (verwaltet()) { const s = await holeStand(); roh = s.roh; d = s.d; } else { const a = await holeOffen(); if (!a.ok) return; roh = a.text; if (roh !== lies('stand')) d = K.sauberDaten(await K.entschluessle(roh, lies('code'))); }
      if (roh) zeigeStand(); if (!roh || !d || roh === lies('stand') || ruht()) return;
      daten = d; schreib('stand', roh); raeumeVorschlaege(); zeichneNeues();
    } catch (e) { /* still: beim nächsten Mal wieder */ }
  }
  setInterval(frische, 10000);

  // ---------- YouTube ----------
  async function vonYoutube(ids) {
    const gefunden = [];
    for (let i = 0; i < ids.length; i += 50) {
      const a = await hole('https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=' + ids.slice(i, i + 50).join(',') + '&key=' + encodeURIComponent(lies('yt')), { referrerPolicy: 'strict-origin-when-cross-origin' });
      if (!a.ok) throw fehler(a.status === 400 || a.status === 403 ? 'YouTube nimmt den Schlüssel nicht an. Prüfe, ob „YouTube Data API v3“ aktiviert und die Website richtig eingetragen ist.' : 'YouTube antwortet mit Fehler ' + a.status + '.');
      gefunden.push(...((json(a.text) || {}).items || []).map(K.ausYoutube));
    }
    return gefunden;
  }
  // vorhandene Videos (und Korrekturen) nie überschreiben
  // warten: gerade eingestellte Links; ohne Kapitel sind sie sofort sichtbar und GitHub sucht weiter nach Kapiteln
  const jetzt = () => Math.floor(Date.now() / 1000);
  const fuegeEin = (neue, warten) => d => {
    for (const v of neue) {
      if (d.videos.some(x => x.id === v.id) || d.ohne.some(x => x.id === v.id && x.chat)) continue; // chat: der Laptop erstellt die Kapitel gerade
      d.ohne = d.ohne.filter(x => x.id !== v.id);
      if (v.kapitel.length) d.videos.push({ ...v, yt: K.alsYt(v.kapitel), ...(warten && { fund: jetzt(), seit: jetzt() }) }); else d.ohne.push({ ...v, ...(warten && { seit: jetzt() }) });
    }
    return d;
  };
  // Kapitel erneut von YouTube holen; unklare Stellen zeigt danach das Fenster für Änderungen
  async function aktualisiere(ids) {
    ids = ids.filter(i => !K.nurTon(i));
    if (beschaeftigt) return; if (!lies('yt')) return melde('Dafür fehlt der YouTube-Schlüssel. Trage ihn in den Einstellungen ein.');
    beschaeftigt = true; melde('YouTube wird abgefragt …');
    try {
      const gelesen = await vonYoutube(ids), fehlt = ids.length - gelesen.length; let erg;
      const probe = K.sauberDaten(structuredClone(daten)), vorher = JSON.stringify(probe); K.wendeAn(probe, gelesen, jetzt());
      if (JSON.stringify(K.sauberDaten(probe)) !== vorher) await speichere(d => { erg = K.wendeAn(d, gelesen, jetzt()); return d; }); else erg = { gefunden: 0, geaendert: 0, fragen: [] };
      const einzeln = ids.length === 1, leer = einzeln && gelesen[0] && !gelesen[0].kapitel.length;
      melde([leer ? 'Bei YouTube stehen noch keine Kapitel' : '', erg.gefunden ? (einzeln ? 'Kapitel gefunden' : 'Kapitel gefunden bei ' + erg.gefunden) : '', erg.geaendert ? (einzeln ? 'Abgeglichen' : 'Geändert: ' + erg.geaendert) : '', erg.fragen.length ? 'Bitte prüfen: ' + erg.fragen.length : '', fehlt ? (einzeln ? 'YouTube kennt dieses Video nicht mehr' : 'bei YouTube nicht gefunden: ' + fehlt) : ''].filter(Boolean).join(', ') || 'Alles ist auf dem neuesten Stand');
      if (erg.fragen.length) { eingang = erg.fragen; zeigeEingang(true); }
    } catch (e) { melde(e.message); } finally { beschaeftigt = false; }
  }
  // Aufnahmen für die Liste: auch die ohne Kapitel
  let ohneStand = null, ohneListe = []; // Suche merkt sich die Wörter je Objekt, deshalb nicht jedes Mal neu bauen
  const ohneKapitel = () => { if (ohneStand !== daten.ohne) { ohneStand = daten.ohne; ohneListe = daten.ohne.map(v => ({ ...v, dauer: 0, kapitel: [], wartet: true, such: { art: OHNE, titel: '', notiz: '', kat: '' } })); } return ohneListe; };
  const sichtbare = () => { const w = ohneKapitel(); return w.length ? [...w, ...daten.videos].sort((a, b) => b.datum.localeCompare(a.datum)) : daten.videos; };

  // ---------- Zeitfilter ----------
  const kurz = d => d.split('-').reverse().join('.');
  let zStand = ''; const zNamen = new Map(), zFeld = { jahr: 'zJahr', monat: 'zMonat', tag: 'zTag' };
  // Nur Jahre, Monate und Tage anbieten, zu denen nach Suche, Inhalten und Sonstige etwas bleibt, mit Zahl. jeTag: Datum -> Einträge. Das gerade Gewählte bleibt immer stehen, sonst spränge der Filter von selbst um.
  function fuelleZeit(jeTag) {
    const gewaehlt = zFeld[document.querySelector('[name=zArt]:checked').value], stand = JSON.stringify([gewaehlt, gewaehlt && $(gewaehlt).value, [...jeTag]]); if (zStand === stand) return; zStand = stand;
    const am = (d, o) => new Date(d + 'T12:00:00').toLocaleDateString('de-DE', o), setze = (id, n, name) => {
      const alt = $(id).value, summe = new Map(); for (const [d, z] of jeTag) summe.set(d.slice(0, n), (summe.get(d.slice(0, n)) || 0) + z); if (id === gewaehlt && alt && !summe.has(alt)) summe.set(alt, 0);
      $(id).replaceChildren(...[...summe].sort((a, b) => a[0] < b[0] ? 1 : -1).map(([x, z]) => { if (!zNamen.has(x)) zNamen.set(x, name(x)); const o = new Option(zNamen.get(x) + ' (' + z + ')', x); o.dataset.name = zNamen.get(x); if (n === 7) o.dataset.kurz = am(x + '-01', { month: 'short', year: 'numeric' }); return o; }));
      if (summe.has(alt)) $(id).value = alt; $(id).disabled = !summe.size;
    };
    setze('zJahr', 4, x => x); setze('zMonat', 7, x => am(x + '-01', { month: 'long', year: 'numeric' })); setze('zTag', 10, x => (K.feiertag(x) ? K.feiertag(x) + ', ' : '') + am(x, { weekday: 'short' }) + ' ' + kurz(x));
  }
  function zeitraum() { // [ab, bis, Text, kurzer Text für den Knopf]; Vergleich als ISO-Text, ~ steht hinter allen Ziffern
    const art = document.querySelector('[name=zArt]:checked').value, feld = zFeld[art];
    if (feld) { const x = $(feld).value, o = $(feld).selectedOptions[0]; return x ? [x, x + '~', o.dataset.name, o.dataset.kurz] : ['', '', 'alle']; }
    let a = $('zVon').value, b = $('zBis').value; if (art !== 'raum' || (!a && !b)) return ['', '', 'alle']; if (a && b && a > b) [a, b] = [b, a];
    return [a, b, a && b ? (a === b ? kurz(a) : kurz(a) + ' bis ' + kurz(b)) : a ? 'ab ' + kurz(a) : 'bis ' + kurz(b)];
  }

  // ---------- Öffnen ----------
  const android = /Android/i.test(navigator.userAgent);
  const heim = () => location.origin + location.pathname;
  const ziel = { yt: (id, t) => K.intent(id, t, K.YT_APP, K.ytLink(id, t)), brave: (id, t) => K.intent(id, t, 'com.brave.browser', heim() + '#o=' + id + '.' + t) };
  function setzeLink(a, id, t, wie) {
    const w = wie || lies('oeffnen');
    if (android && ziel[w]) { a.href = ziel[w](id, t); return a; }
    a.href = K.ytLink(id, t); a.target = '_blank'; a.rel = 'noopener';
    if (android && !wie) a.onclick = e => { e.preventDefault(); setTimeout(() => waehle(id, t)); }; // erst ein offenes Menü schließen lassen
    return a;
  }
  // Eigene Auswahl, weil die von Android die YouTube-App nicht immer anbietet
  const waehle = (id, t, info) => zeigeMenue('Öffnen mit', info || 'Fest einstellen kannst du das in den Einstellungen.', [['YouTube-App', 'yt'], ['Brave', 'brave'], ['Browser', 'web']].map(([name, w]) => [setzeLink(el('a', name), id, t, w)]));

  // ---------- Anzeige ----------
  if (verwaltet()) vorschlaege = []; // Verwalter speichern direkt
  const mitVorschlag = (v, k) => { const x = vorschlaege.find(s => s.video === v.id && s.kapitel.id === k.id); return x ? { ...x.kapitel, vor: true } : k; };
  function sicht(v) {
    const l = v.kapitel.map(k => mitVorschlag(v, k));
    for (const s of vorschlaege) if (s.video === v.id && !v.kapitel.some(k => k.id === s.kapitel.id)) l.push({ ...s.kapitel, vor: true });
    return l.sort((a, b) => a.t - b.t);
  }
  const tag = iso => iso ? new Date(iso + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : 'Ohne Datum';
  // Eintrag für den Player; Ende = Beginn des nächsten Kapitels. Die Liste zeigt dieselben Zeiten
  // Ist das Ende bekannt, spielt der Player etwas Ruhe mit: VOR und NACH in Sekunden, aber nie in den Nachbareintrag hinein. Ein gehörter Liedanfang (von) bleibt genau.
  const VOR = 2, NACH = 3;
  // Läuft die Übertragung noch? Der Laptop trägt die Dauer erst nach dem Ende ein.
  const istLive = v => !!v.chat && !v.dauer && !!v.seit && jetzt() - v.seit < 4 * 3600 && v.datum === K.tagHier(jetzt());
  function stueck(v, k, alle) { const i = alle.findIndex(x => x.id === k.id), n = alle[i + 1], p = alle[i - 1], e = n && n.t > k.t ? n.t : v.dauer > k.t ? v.dauer : 0, t = k.von && (!e || k.von < e) ? k.von : k.t, genau = k.bis > t && (!e || k.bis < e), bis = genau ? k.bis : e;
    const start = t !== k.t || (p ? !(p.bis <= t) : !k.bis) ? t : Math.max(p ? p.bis : 0, t - VOR);
    return { video: v.id, kid: k.id, t: start, ende: genau ? Math.min(bis + NACH, e || Infinity) : bis, titel: k.titel || anzeige(k.art) || 'Ohne Titel', art: k.titel ? anzeige(k.art) : '', kat: k.kat, musik: K.istMusik(k), live: istLive(v) && k.id !== 'ganz' || undefined, info: wann(v) }; }
  // Der ganze Gottesdienst am Stück, ohne Kapitelgrenzen. Live (jetzt): wie bei YouTube einfach am aktuellen Punkt mitlaufen
  const ganzerEintrag = v => ({ id: 'ganz', t: 0, titel: istLive(v) ? 'Live mithören' : 'Ganzer Gottesdienst' }), ganzStueck = v => ({ ...stueck(v, ganzerEintrag(v), [ganzerEintrag(v)]), jetzt: istLive(v) || undefined });
  // Mit Kapiteln: jedes ein Eintrag (ganz) mit seinen eigenen Zeiten, die Pausen dazwischen überspringt der Player. Live und ohne Kapitel bleibt es ein Stück.
  // gezeigt: die Einträge, die unter dem Gottesdienst stehen; mit Filter oder Suche werden nur diese gespielt
  function ganzeListe(v, gezeigt) {
    const alle = istLive(v) ? [] : sicht(v), l = []; for (const k of alle) { const s = stueck(v, k, alle); if (!l.length || s.t > l[l.length - 1].t) l.push(s); }
    const g = l.map((s, i) => ({ ...s, ende: i < l.length - 1 ? Math.min(s.ende || Infinity, l[i + 1].t) : s.ende, ganz: true })).filter(s => !gezeigt || gezeigt.some(k => k.id === s.kid));
    return g.length ? g : [ganzStueck(v)];
  }
  const ganzKnopf = (v, gezeigt) => spielknopf(v.id, 'ganz', ganzerEintrag(v).titel, () => { const l = ganzeListe(v, gezeigt); if (l[0].ganz && istZu(v.id)) { klappe().einzeln.set(v.id, false); zeigeKlappen(); } spieleReihe(l); });
  const spieleReihe = l => { folgtKapitel = ''; letzteGruppe = null; Spieler.spiele(l, 0, melde, true); };
  // Teilen bei YouTube: Link mit Startzeit und kurzem Text. Der Zugangscode geht nie mit.
  async function teile(text) {
    if (navigator.share) try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); melde('Kopiert. Du kannst den Text jetzt einfügen, z. B. in WhatsApp.'); } catch (e) { prompt('Zum Teilen kopieren:', text); }
  }
  const kurzlink = (id, t) => K.nurTon(id) ? '' : 'https://youtu.be/' + id + (t ? '?t=' + t : '');
  const tagKurz = iso => iso ? new Date(iso + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }).replace('.,', ',') : 'Ohne Datum';
  // Zeile unter dem Datum: Festtag, was der Titel über Ort und Datum hinaus sagt, und die Zahl der Einträge
  const unterzeile = (v, n) => K.unterzeile(v) + (n ? ', ' + n + (n === 1 ? ' Eintrag' : ' Einträge') : '');
  const vonBis = (t, ende) => K.zeit(t) + (ende > t ? '–' + K.zeit(ende) : ''), dauer = (t, ende) => 'Dauer: ' + K.zeit(ende - t);
  // Gottesdienste nur mit Ton: Der Abschnitt wird auf dem Gerät ausgeschnitten (schnitt.js) und als Datei verschickt. Es gelten nur Art und Zeiten aus den freigegebenen Daten, nie ein eigener Vorschlag.
  let tonDatei = null, tonAuftrag = null; const kannTeilen = f => { try { return !!navigator.canShare && navigator.canShare({ files: [f] }); } catch (e) { return false; } };
  // WhatsApp zeigt bei Audiodateien weder Dateiname noch Titel. Deshalb geht ein kurzer Text mit. Manche Apps lassen ihn bei Audiodateien weg, darum liegt er zusätzlich in der Zwischenablage.
  let tonText = '', tonLink = ''; const kopiere = async t => { try { await navigator.clipboard.writeText(t); return true; } catch (e) { return false; } };
  const appLink = (text, video, kid) => text + '\n\nIn der App öffnen (nur mit Zugang):\n' + heim() + '#g=' + video + (kid ? '.' + kid : '');
  // Bei YouTube zwei Links zur Wahl: zum Video oder zur App. Den Link zur App gibt es nur, wenn der Eintrag freigegeben ist, sonst finden ihn die anderen nicht
  let ytText = ''; const zeigeYt = an => { $('toYt').hidden = $('toYtInfo').hidden = !an; $('toStand').hidden = an; $('toNur').hidden = true; $('toLink').classList.remove('haupt'); };
  // Nur mit Ton und als Datei nicht erlaubt (Predigt, Gebet, ganzer Gottesdienst ...): nur der Link zur App, dazu der Grund
  function teileNurLink(titel, info, app) {
    teileYt(titel, info, '', '', app); zeigeYt(false); $('toStand').hidden = true; $('toLink').classList.add('haupt'); $('toNur').hidden = false;
    $('toNur').textContent = 'Audiodatei senden und Herunterladen sind nur bei diesen Beiträgen erlaubt: ' + K.KATEGORIEN.filter(kat => K.darfTeilen('ton20230319', { kat })).map(anzeige).join(', ') + '.';
  }
  function teileYt(titel, info, text, link, app) {
    zeigeYt(true); for (const b of ['toSenden', 'toText', 'toLaden', 'toNochmal']) $(b).hidden = true; $('toLink').hidden = $('toLinkInfo').hidden = !app;
    $('toTitel').textContent = titel; $('toInfo').textContent = info; ytText = [text, link].join('\n'); tonLink = app; if (!$('dTon').open) $('dTon').showModal();
  }
  function teileTon(s) {
    const v = daten.videos.find(x => x.id === s.video), k = v && v.kapitel.find(x => x.id === s.kid); if (s.kid === 'ganz') return teileVideo(sichtbare().find(x => x.id === s.video)); if (!k) return melde('Dieser Eintrag lässt sich erst teilen, wenn er freigegeben ist.');
    const x = stueck(v, k, [...v.kapitel].sort((a, b) => a.t - b.t)); tonText = [x.titel, [x.art, 'Gottesdienst vom ' + x.info].filter(Boolean).join(', '), x.ende > x.t && dauer(x.t, x.ende)].filter(Boolean).join('\n'); tonLink = appLink(tonText, v.id, k.id); if (!K.darfTeilen(v.id, k)) return teileNurLink(x.titel, [x.info, x.ende > x.t && dauer(x.t, x.ende)].filter(Boolean).join(' · '), tonLink); zeigeYt(false); $('toTitel').textContent = x.titel; $('toInfo').textContent = [x.info, x.ende > x.t && dauer(x.t, x.ende)].filter(Boolean).join(' · '); $('toNochmal').onclick = () => bereiteDatei(v, x); if (!$('dTon').open) $('dTon').showModal(); bereiteDatei(v, x);
  }
  async function bereiteDatei(v, x) {
    if (tonAuftrag) tonAuftrag.abort(); const a = tonAuftrag = new AbortController(), zeige = (text, ...knoepfe) => { $('toStand').textContent = text; for (const b of ['toSenden', 'toLaden', 'toNochmal']) $(b).hidden = !knoepfe.includes(b); $('toLink').hidden = $('toLinkInfo').hidden = !knoepfe.length; /* erst zeigen, wenn auch die Audiodatei fertig ist */ $('toText').hidden = !knoepfe.includes('toSenden'); $('toText').textContent = 'Bei der Audiodatei zeigt WhatsApp Titel und Datum nicht an. Sie werden beim Senden kopiert: Füge sie danach im Chat ein.'; }; tonDatei = null; zeige('Wird vorbereitet …'); let neu = false;
    const lies = async (von, bis) => { // Bytes von bis bis - 1
      for (;;) { if (!tonAdressen.get(v.id)) await bereiteTon(); const r = await fetch(tonAdressen.get(v.id), { headers: { Range: 'bytes=' + von + '-' + (bis - 1) }, signal: a.signal, cache: 'no-store' }); if (r.status === 206) return new Uint8Array(await r.arrayBuffer()); if (r.status !== 403 || neu) throw new Error('Fehler ' + r.status); neu = true; await bereiteTon(true); }
    };
    try {
      const b = await Schnitt.schneide(lies, x.t, x.ende, { titel: x.titel, von: 'Klosterkirche Hennef', album: 'Gottesdienst vom ' + x.info }, v.id); if (a.signal.aborted) return;
      const name = K.dateiname(v, x.titel); tonDatei = ['audio/x-m4a', 'audio/mp4'].map(type => new File([b], name, { type })).reduce((p, q) => kannTeilen(p) ? p : kannTeilen(q) ? q : p); zeige('Fertig, ' + (b.length / 1e6).toFixed(1).replace('.', ',') + ' MB', kannTeilen(tonDatei) && 'toSenden', 'toLaden');
    } catch (e) { if (!a.signal.aborted) zeige('Der Abschnitt lässt sich gerade nicht laden. Bitte Internetverbindung prüfen.', 'toNochmal'); }
  }
  $('dTon').addEventListener('close', () => { if (tonAuftrag) tonAuftrag.abort(); tonAuftrag = tonDatei = null; });
  $('toSenden').onclick = async () => { const kopiert = kopiere(tonText); /* nicht abwarten: Das Teilen-Fenster geht nur direkt nach dem Tippen auf */ try { await navigator.share({ files: [tonDatei], text: tonText }); $('dTon').close(); if (await kopiert) melde('Fehlen Titel und Datum im Chat? Sie sind kopiert, du kannst sie dort einfügen.'); } catch (e) { if (e.name !== 'AbortError') { $('toSenden').hidden = $('toText').hidden = true; $('toStand').textContent = 'Senden geht hier nicht. Bitte herunterladen und die Datei von dort verschicken.'; } } };
  $('toYt').onclick = () => { $('dTon').close(); teile(ytText); };
  $('toLink').onclick = () => { $('dTon').close(); teile(tonLink); };
  $('toLaden').onclick = () => { const l = el('a'), u = URL.createObjectURL(tonDatei); l.href = u; l.download = tonDatei.name; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); $('dTon').close(); };
  const eigen = s => { const v = s.ganz && daten.videos.find(x => x.id === s.video), alle = v && sicht(v), k = alle && alle.find(x => x.id === s.kid); return k ? stueck(v, k, alle) : v ? ganzStueck(v) : s; }; // Kapitel aus dem ganzen Gottesdienst mit seinen eigenen Zeiten
  const teileStueck = s => {
    if (K.nurTon(s.video)) return teileTon(s); const lang = s.ende > s.t ? dauer(s.t, s.ende) : 'ab ' + K.zeit(s.t), text = [s.titel, [s.art, s.info && 'Gottesdienst vom ' + s.info].filter(Boolean).join(', '), lang].filter(Boolean).join('\n'), v = daten.videos.find(x => x.id === s.video);
    const ganz = s.kid === 'ganz', da = ganz ? sichtbare().some(x => x.id === s.video) : v && v.kapitel.some(x => x.id === s.kid); teileYt(s.titel, [s.info, lang].filter(Boolean).join(' · '), text, kurzlink(s.video, s.t), da ? appLink(text, s.video, ganz ? '' : s.kid) : '');
  };
  const teileVideo = v => { const titel = v.datum ? 'Gottesdienst vom ' + wann(v) : v.titel, text = titel + '\nKlosterkirche Hennef'; if (K.nurTon(v.id)) teileNurLink(titel, 'Klosterkirche Hennef', appLink(text, v.id)); else teileYt(titel, 'Klosterkirche Hennef', text, kurzlink(v.id, 0), appLink(text, v.id)); };
  let gefunden = [], uebrige = []; // gefunden: was der große Play-Knopf und Zufall spielen, nur VORTRAG; uebrige Musik nur, wenn davon nichts in der Liste ist
  const VORTRAG = ['Chorlied', 'Gruppenlied', 'Kinderchor', 'Orchester'];
  function symbol(pfad, klasse) { const N = 'http://www.w3.org/2000/svg', s = document.createElementNS(N, 'svg'), p = document.createElementNS(N, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); if (klasse) s.setAttribute('class', klasse); p.setAttribute('d', pfad); s.append(p); return s; }
  // Drei Punkte: öffnet ein Menü. eintraege() liefert [Text, Aktion, Klasse] oder [Link]
  function punkte(titel, info, eintraege) {
    const b = el('button', null, 'punkte'); b.type = 'button'; b.setAttribute('aria-label', 'Mehr: ' + titel); b.append(symbol('M12 3.500a2 2 0 1 1 0 4 2 2 0 0 1 0-4M12 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4M12 16.500a2 2 0 1 1 0 4 2 2 0 0 1 0-4'));
    b.onclick = () => zeigeMenue(titel, info, eintraege()); return b;
  }
  const aktionen = (v, k, alle, extern) => [['In Playlist merken', () => oeffneMerken(v, k)], [verwaltet() ? 'Eintrag ändern' : 'Änderung vorschlagen', () => oeffneKapitel(v, k)], verwaltet() && k.unsicher && ['Stimmt so', () => bestaetige(v, k)], verwaltet() && ['Fehler merken', () => oeffneFehler(stueck(v, k, alle))], !K.nurTon(v.id) && [extern], ['Teilen', () => teileStueck(stueck(v, k, alle))]];
  // Drei Punkte im großen Player: dasselbe Menü wie in der Liste und der Weg zum Gottesdienst
  { const b = punkte('', '', () => []); b.id = 'sMehr'; b.title = 'Mehr'; b.setAttribute('aria-label', 'Mehr zum Eintrag im Player'); const d = el('div'); d.id = 'sSeite'; d.append(b); $('sText').after(d);
    b.onclick = () => {
      const s = Spieler.gezeigt(); if (!s) return; const v = daten.videos.find(x => x.id === s.video), alle = v && sicht(v), k = alle && alle.find(x => x.id === s.kid), extern = el('a', 'In YouTube oder Brave öffnen'); setzeLink(extern, s.video, s.t);
      zeigeMenue(s.titel, [s.info, K.zeit(s.t)].filter(Boolean).join(' · '), [sichtbare().some(x => x.id === s.video) && ['Gottesdienst anzeigen', () => zeigeGottesdienst(s)], ...(k ? aktionen(v, k, alle, extern) : [verwaltet() && ['Fehler merken', () => oeffneFehler(s)], !K.nurTon(s.video) && [extern], ['Teilen', () => teileStueck(s)]])]);
    }; }
  let gesucht = ''; // dieser Gottesdienst steht vollständig in der Liste, auch wenn Suche oder Filter ihn sonst ausblenden
  function zeigeGottesdienst(s) {
    gesucht = s.video; klappe().einzeln.set(s.video, false); const i = sichtbare().findIndex(v => v.id === s.video); zeigen = Math.max(zeigen, Math.ceil((i + 1) / SEITE) * SEITE);
    zeigeTab('liste'); zeichne(); const p = [...document.querySelectorAll('#videos .kapitel > .knoepfe > .spielknopf')], b = document.querySelector('[data-gottesdienst="' + s.video + '"]'); if (!b) return;
    let li = (p.find(x => x.dataset.video === s.video && x.dataset.kid === s.kid) || {}).parentElement; li = li && li.parentElement;
    if (li && li.hidden) { let g = li; while (g && !g.classList.contains('gruppenzeile')) g = g.previousElementSibling; if (g) g.querySelector('.eintrag').click(); }
    b.scrollIntoView({ block: 'start' }); if (!li) return;
    const oben = leisteUnten(), unten = $('unten').getBoundingClientRect().top, r = li.getBoundingClientRect(); if (r.bottom > unten) scrollBy(0, (r.top + r.bottom) / 2 - (oben + unten) / 2);
    li.classList.add('hier'); setTimeout(() => li.classList.remove('hier'), 4000);
  }
  function plus(name, tun) { const b = el('button', null, 'plus'); b.type = 'button'; b.title = 'Zur Playlist'; b.setAttribute('aria-label', 'Zur Playlist: ' + name); b.append(symbol('M12 5v14M5 12h14')); b.onclick = tun; return b; }
  function zeigeMenue(titel, info, eintraege) {
      $('meTitel').textContent = titel; $('meInfo').textContent = info;
      $('mePunkte').replaceChildren(...eintraege.filter(Boolean).map(([was, tun, klasse]) => { if (!tun) { was.className = 'knopf'; was.addEventListener('click', () => $('dMenue').close()); return was; } const x = el('button', was, klasse); x.type = 'button'; x.onclick = () => { $('dMenue').close(); tun(); }; return x; }));
      $('dMenue').showModal();
  }
  const PLAY = 'M8 4.500v15L20 12z';
  function spielknopf(video, kid, name, starte) {
    const p = el('button', null, 'spielknopf'); p.type = 'button'; Object.assign(p.dataset, { video, kid, name }); p.append(symbol(PLAY, 'iPlay'), symbol('M7 5h3.500v14H7zM13.500 5H17v14h-3.500z', 'iPause'));
    p.onclick = () => { const s = Spieler.aktuell(); if (s && s.video === video && passt(s, kid) && !(s.ganz && s.fertig)) Spieler.umschalten(); else starte(); }; return p;
  }
  const passt = (s, kid) => s.kid === kid || (kid === 'ganz' && s.ganz); // Knopf am Gottesdienst: gilt für alle seine Kapitel, wenn er ganz läuft
  // Play mit Anzahl und Zufallsknopf, gleich für Suche und Playlists
  let zufall = lies('zufall') === '1'; Spieler.setzeZufall(zufall);
  const zeigeZufall = () => document.querySelectorAll('.zufall').forEach(b => b.setAttribute('aria-pressed', zufall));
  function zufallsknopf() {
    const z = el('button', null, 'zufall'); z.type = 'button';     z.append(symbol('M4 7h3.500c5 0 5 10 10 10H20M4 17h3.500c1.800 0 3-1.300 4-3M13 9.500c.900-1.500 2.200-2.500 4.500-2.500H20M17.500 4.500 20 7l-2.500 2.500M17.500 14.500 20 17l-2.500 2.500')); z.title = 'Zufällige Reihenfolge'; z.setAttribute('aria-label', 'Zufällige Reihenfolge'); z.setAttribute('aria-pressed', zufall);
    z.onclick = () => { zufall = !zufall; schreib('zufall', zufall ? '1' : ''); Spieler.setzeZufall(zufall); zeigeZufall(); }; return z;
  }
  // liste(): die Lieder dieses Knopfs. Läuft genau diese Liste, wird daraus Pause und Weiter
  const spieltListe = l => { const s = Spieler.aktuell(); return s && !s.fertig && s.liste.length === l.length && l.every((x, i) => x.video === s.liste[i].video && x.kid === s.liste[i].kid) ? s : null; };
  function starter(anzahl, name, liste) {
    const p = el('button', null, 'pille haupt'); p.type = 'button'; p.append(symbol(PLAY, 'iPlay'), symbol('M7 5h3.500v14H7zM13.500 5H17v14h-3.500z', 'iPause'), el('span', anzahl)); p.dataset.name = name; p.setAttribute('aria-label', name); p.disabled = !anzahl; p.liste = liste;
    p.onclick = () => { if (spieltListe(liste())) Spieler.umschalten(); else Spieler.spiele(liste(), undefined, melde); }; return [p, zufallsknopf()];
  }
  $('sKnoepfe').prepend(zufallsknopf());
  { const b = el('button'); b.type = 'button'; b.id = 'sTeilen'; b.title = 'Teilen'; b.setAttribute('aria-label', 'Teilen'); b.append(symbol('M15.700 6.300 8.300 10.700M8.300 13.300l7.400 4.400M20.500 5a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0M8.500 12a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0M20.500 19a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0'));
    b.onclick = () => { const s = Spieler.gezeigt(); if (s) teileStueck(eigen(s)); }; $('sSeite').append(b); }
  // Plus in der Auto-Ansicht: merkt das laufende Lied. Ohne eigenes Kapitel (ganze Übertragung) gibt es nichts zu merken
  // Fähnchen: Fehler merken, im großen Player und im Auto, nur für Creator
  { const b = el('button'); b.type = 'button'; b.id = 'sFehler'; b.title = 'Fehler merken'; b.setAttribute('aria-label', 'Fehler merken'); b.append(symbol('M6 21V4h12l-3 4.500 3 4.500H6')); b.onclick = () => { const s = Spieler.gezeigt(); if (s) oeffneFehler(s); }; $('sSeite').append(b); }
  const gezeigtes = () => { const s = Spieler.gezeigt(), v = s && daten.videos.find(x => x.id === s.video), k = v && sicht(v).find(x => x.id === s.kid); return k ? [v, k] : null; };
  { const b = plus('laufendes Lied', () => { const x = gezeigtes(); if (x) oeffneMerken(...x); }); b.id = 'sMerken'; b.className = ''; $('sSeite').prepend(b); }
  function spielknoepfe() { $('sMerken').hidden = !gezeigtes(); $('sFehler').hidden = !verwaltet() || !Spieler.gezeigt(); /* auch nach dem Laden: Der Player steht schon vor den Aufnahmen da */ const s = Spieler.aktuell(); for (const b of document.querySelectorAll('.pille')) { const x = spieltListe(b.liste()), an = !!x && x.laeuft; b.classList.toggle('an', an); b.setAttribute('aria-label', (an ? 'Pause: ' : '') + b.dataset.name); } for (const b of document.querySelectorAll('.spielknopf')) { const da = !!s && s.video === b.dataset.video && (b.gruppe ? b.gruppe.includes(s.kid) : passt(s, b.dataset.kid)), an = da && s.laeuft; b.classList.toggle('an', an); b.closest('li, .vkopf').classList.toggle('aktiv', da); b.setAttribute('aria-label', (an ? 'Pause: ' : 'Abspielen: ') + b.dataset.name); } }
  document.addEventListener('spieler', () => { const s = Spieler.gezeigt(); $('sTeilen').hidden = !s; spielknoepfe(); folge(); });
  // Playlist der Reihe nach: Kommt ein anderer Titel dran oder geht die Playlist neu auf, springt die Liste zu ihm; darüber steht der Kopf der Playlist (.oben).
  // Scrollt man selbst, läuft alles normal mit, bis der nächste Titel kommt. Wird gerade gescrollt, wartet der Sprung, bis eine Sekunde Ruhe ist
  let selbst = 0, sprungZu = -1, warteUhr = 0; // selbst: wann zuletzt von Hand gescrollt wurde; sprungZu: Stelle des letzten eigenen Sprungs
  const gescrollt = () => { if (Math.abs(scrollY - sprungZu) < 3) return; sprungZu = -1; selbst = Date.now(); for (const x of document.querySelectorAll('.oben')) x.classList.remove('oben'); }; addEventListener('scroll', gescrollt, { passive: true });
  addEventListener('click', () => { selbst = 0; }, true); // wer tippt, scrollt nicht mehr
  let folgt = '', quelle = {}; // quelle: aus welcher Playlist gespielt wird; gilt weiter, wenn sie sich währenddessen ändert
  function folge() {
    const s = Spieler.aktuell(), alle = [...document.querySelectorAll('#lInhalt .pl')]; if (s && s.liste !== quelle.liste) quelle = { liste: s.liste };
    const gleich = s && !s.fertig ? alle.filter(d => spieltListe(d.querySelector('.pille').liste())) : [], d = gleich.find(x => x.offen()) || gleich[0] || alle.find(x => x.dataset.id === quelle.id); if (gleich.length) quelle.id = d.dataset.id;
    if ($('dListen').hidden) { folgt = ''; return folgeKapitel(s); } folgtKapitel = ''; if (sprungZu >= 0 && folgt) gescrollt(); // der Player kann sich melden, bevor das Scrollen gemeldet ist
    const li = s && !s.fertig && !zufall && d && d.offen() ? d.zeileVon(s) : null, was = li ? [d.dataset.id, s.video, s.kid].join(' ') : '';
    const neu = was !== folgt, kopf = li && d.querySelector('.plkopf'); for (const x of document.querySelectorAll('#lInhalt .oben')) if (neu || x !== kopf) x.classList.remove('oben');
    clearTimeout(warteUhr); const ruhe = 1000 - (Date.now() - selbst); if (li && neu && ruhe > 0) { warteUhr = setTimeout(folge, ruhe); return; }
    if (li && (neu || sprungZu >= 0)) { scrollBy(0, li.getBoundingClientRect().top - kopf.getBoundingClientRect().height); sprungZu = scrollY; kopf.classList.add('oben'); } folgt = was;
  }
  // Dasselbe bei den Aufnahmen, wenn ein ganzer Gottesdienst oder eine Gruppe läuft: Das Kapitel steht oben unter dem Kopf seines Gottesdienstes.
  // Liegt es in einer zugeklappten Gruppe, geht sie auf und danach wieder zu; von Hand Zugeklapptes bleibt zu. Bei der Suche springt nichts.
  let folgtKapitel = '', letzteGruppe = null, vonSelbst = null; // letzteGruppe: Gruppe des letzten Kapitels; vonSelbst: hier geöffnete
  function folgeKapitel(s) {
    clearTimeout(warteUhr); if ($('liste').hidden) { folgtKapitel = ''; return; } if (sprungZu >= 0 && folgtKapitel) gescrollt();
    const los = () => { for (const x of document.querySelectorAll('#videos .oben')) x.classList.remove('oben'); };
    if (!s || !s.reihe || s.fertig || !s.geladen || sucht()) return los();
    const b = document.querySelector('#videos > [data-gottesdienst="' + s.video + '"]'), was = s.video + ' ' + s.kid, neu = was !== folgtKapitel; if (!b || b.classList.contains('zu')) { folgtKapitel = ''; return los(); }
    const ruhe = 1000 - (Date.now() - selbst); if (neu && ruhe > 0) { los(); warteUhr = setTimeout(folge, ruhe); return; }
    const p = [...b.querySelectorAll('.kapitel > .knoepfe > .spielknopf')].find(x => x.dataset.kid === s.kid), li = p && p.closest('li'), g = li && li.gruppe, kopf = b.querySelector('.vkopf');
    if (neu && li) {
      const id = g ? g.gid : ''; if (vonSelbst && vonSelbst !== id) { const alt = [...b.querySelectorAll('.gruppenzeile')].find(x => x.gid === vonSelbst); if (alt) alt.klappe(false); vonSelbst = null; }
      if (g && li.hidden && letzteGruppe !== id) { g.klappe(true); vonSelbst = id; } letzteGruppe = id;
    }
    if (!li || li.hidden) { folgtKapitel = ''; return los(); }
    if (neu || sprungZu >= 0) { kopf.classList.add('oben'); scrollBy(0, li.getBoundingClientRect().top - leisteHoch() - kopf.getBoundingClientRect().height); sprungZu = scrollY; } folgtKapitel = was;
  }
  // Geschwindigkeit wählen, Stufen wie bei YouTube, 1x in der Mitte
  for (const b of document.querySelectorAll('.tempo')) b.onclick = () => {
    $('teListe').replaceChildren(...[2, 1.75, 1.5, 1.25, 1, 0.75, 0.5, 0.25].map(x => { const k = el('button', String(x).replace('.', ',') + 'x' + (x === 1 ? ' (normal)' : '')); k.type = 'button'; k.setAttribute('aria-pressed', x === Spieler.tempo()); k.onclick = () => { $('dTempo').close(); Spieler.setzeTempo(x); }; return k; }));
    $('dTempo').showModal(); const an = $('teListe').querySelector('[aria-pressed=true]'); if (an) an.focus();
  };
  $('dTempo').onclick = e => { if (e.target === $('dTempo')) $('dTempo').close(); };
  $('dMenue').onclick = e => { if (e.target === $('dMenue')) $('dMenue').close(); }; // Tippen daneben schließt
  // Gruppen zum Aufklappen (Regeln: K.gruppen). Neu geordnet wird ein Gottesdienst nur, wenn sich seine Einträge geändert haben.
  const umgeschaltet = new Map(), geordnet = new Map(), MEHRERE = { [K.GESANG]: 'Lieder', 'Gedichte/Anspiele': 'Beiträge' };
  function ordnung(v, alle) {
    const stand = JSON.stringify(alle.map(k => [k.id, k.kat, k.art, k.titel])); let x = geordnet.get(v.id);
    if (!x || x.stand !== stand) geordnet.set(v.id, x = { stand, gruppen: K.gruppen(alle) });
    return x.gruppen;
  }
  const kurzArt = k => k.kat === K.GESANG ? 'Lied' : /glaubensbekenntnis/i.test(k.titel) ? 'Glaubensbekenntnis' : k.kat === 'Psalm/Lesung' ? (/psalm/i.test(k.art + k.titel) ? 'Psalm' : 'Lesung') : k.kat === 'Gebet/Abschluss' ? (/schlussgebet/i.test(k.art + ' ' + k.titel) ? 'Schlussgebet' : 'Gebet') : k.kat === 'Begrüßung/Einleitung' ? 'Begrüßung' : k.kat === 'Abendmahl/Taufe/Segnung' ? k.titel.replace(/^Abendmahl: /, '') || k.art : k.kat;
  function gruppe(v, g, teil, zeilen, alle) {
    const art = g.art === 'Predigt' ? 'Predigt ' + g.nr + (g.stelle ? ': ' + g.stelle : '') : g.art, anzahl = MEHRERE[g.art] ? teil.length + ' ' + MEHRERE[g.art] : [...new Set(teil.map(kurzArt))].join(', '), id = v.id + g.art + (g.nr || (MEHRERE[g.art] ? teil[0].id : '')), li = el('li', null, 'kapitel gruppenzeile'), a = el('button', null, 'eintrag'), d = el('span'), kn = el('div', null, 'knoepfe'), lieder = teil.map(k => stueck(v, k, alle)), ende = lieder[lieder.length - 1].ende;
    const laeuft = istLive(v) && g.bis === alle.length - 1, istAuf = () => umgeschaltet.has(id) ? umgeschaltet.get(id) : laeuft; // was live gerade läuft, bleibt offen
    const klappe = () => { const auf = istAuf(); a.setAttribute('aria-expanded', auf); for (const z of zeilen) z.hidden = !auf; };
    for (const z of zeilen) { z.classList.add('ingruppe'); z.classList.toggle('gleich', !!MEHRERE[g.art]); z.gruppe = li; } klappe(); li.gid = id; li.klappe = auf => { umgeschaltet.set(id, auf); klappe(); };
    a.type = 'button'; a.onclick = () => { if (vonSelbst === id) vonSelbst = null; li.klappe(!istAuf()); folge(); };
    const info = el('span', null, 'leise'); info.append(el('time', vonBis(lieder[0].t, ende)), ' ' + anzahl); d.append(el('strong', art), info); if (teil.some(k => k.vor)) d.append(el('span', ' vorgeschlagen', 'neu')); a.append(d);
    const p = spielknopf(v.id, '', art + ', ' + anzahl, () => {}); p.gruppe = teil.map(k => k.id);
    p.onclick = () => { const s = Spieler.aktuell(); if (s && s.video === v.id && p.gruppe.includes(s.kid) && !s.fertig) Spieler.umschalten(); else spieleReihe(lieder); };
    // Pfeil rechts, wo sonst die drei Punkte sind: links steht nur der Pfeil des Gottesdienstes
    const pf = el('button', null, 'gauf'); pf.type = 'button'; pf.tabIndex = -1; pf.setAttribute('aria-hidden', 'true'); pf.append(symbol('M6 9l6 6 6-6')); pf.onclick = () => a.click();
    kn.append(p, pf); li.append(a, kn); return li;
  }
  // Gottesdienste ein- und ausklappen: anfangs alle zu, nur der neueste oder der laufende ist offen. Beim Suchen sind die Treffer offen, mit Filter nur bis WENIGE Einträge. Suche und Filter haben je einen eigenen Zustand.
  // alle: mit dem Knopf gewählt (true = zu), null = Voreinstellung; einzeln: von Hand umgeschaltete
  const WENIGE = 30, frisch = () => ({ alle: null, einzeln: new Map() }); let aktuelle = [], gefiltert = false, wenige = false, suchKlappe = frisch(), filterKlappe = frisch(); const listenKlappe = frisch(), neueSuche = () => { suchKlappe = frisch(); }, neuerFilter = () => { filterKlappe = frisch(); };
  const sucht = () => !!($('q').value.trim() || $('fehlt').checked || (!$('lUnsicher').hidden && $('unsicher').checked)), klappe = () => sucht() ? suchKlappe : gefiltert ? filterKlappe : listenKlappe;
  const alleZu = () => klappe().alle ?? !(sucht() || (gefiltert && wenige)), istZu = id => { const k = klappe(); return k.einzeln.has(id) ? k.einzeln.get(id) : alleZu() && !(k.alle === null && aktuelle.includes(id)); };
  // Ist etwas gefiltert, bleibt die Filterleiste (.steht) beim Scrollen unter der Suche stehen, damit man es nicht übersieht. Ein offenes Filterfenster hält sie fest, bis es zu ist.
  // --suche: Höhe der Suche; --unter: alles, was oben stehen bleibt, darunter kommt der Kopf des offenen Gottesdienstes
  const steht = () => $('filterZeile').classList.contains('steht'), leisteHoch = () => $('qFeld').offsetHeight + (steht() ? $('filterZeile').offsetHeight : 0), leisteUnten = () => $(steht() ? 'filterZeile' : 'qFeld').getBoundingClientRect().bottom;
  const passeLeiste = () => { const z = $('filterZeile'), s = document.documentElement.style; z.classList.toggle('steht', z.classList.contains('filtert') || (steht() && !!z.querySelector('.klapp[open]'))); s.setProperty('--suche', $('qFeld').offsetHeight + 'px'); s.setProperty('--unter', leisteHoch() + 'px'); };
  { const w = new ResizeObserver(passeLeiste); w.observe($('qFeld')); w.observe($('filterZeile')); }
  function zeigeKlappen() {
    for (const b of document.querySelectorAll('#videos .video')) {
      const zu = istZu(b.dataset.gottesdienst), k = b.querySelector('.vpfeil'); if (!zu && b.fuelle) { b.fuelle(); b.fuelle = null; } b.classList.toggle('zu', zu); b.querySelector('ul').hidden = zu; k.setAttribute('aria-expanded', !zu);
    }
    const a = $('alleKlappen'), was = alleZu() ? 'Alle Gottesdienste ausklappen' : 'Alle Gottesdienste einklappen'; a.classList.toggle('zu', alleZu()); a.title = was; a.setAttribute('aria-label', was); a.disabled = !document.querySelector('#videos .video');
  }
  function klappZeichen() { return [symbol('M7 4l5 5 5-5M7 20l5-5 5 5', 'iEin'), symbol('M7 9l5-5 5 5M7 15l5 5 5-5', 'iAus')]; } $('alleKlappen').append(...klappZeichen()); $('alleKlappen').onclick = () => { const k = klappe(); k.alle = !alleZu(); k.einzeln.clear(); zeigen = SEITE; zeichne(); };
  // Ende der Liste: lädt beim Scrollen von selbst nach und sagt immer, ob noch etwas kommt
  let rest = [], ladeUhr, nachSprung = () => {}; const fuss = el('div', null, 'leise'); fuss.id = 'ende';
  const waechter = new IntersectionObserver(l => {
    clearTimeout(ladeUhr); if (!rest.length || !l[l.length - 1].isIntersecting) return;
    const sieht = fuss.getBoundingClientRect().top < $('unten').getBoundingClientRect().top; // steht man schon davor, bleibt die Zeile kurz lesbar
    ladeUhr = setTimeout(() => { zeigen += SEITE; fuss.before(...rest.splice(0, SEITE).map(baue => baue())); zeigeKlappen(); spielknoepfe(); zeigeEnde(); if (sieht) nachSprung(); }, sieht ? 300 : 0);
  }, { rootMargin: '0px 0px 800px' });
  let schluss = ''; function zeigeEnde() {
    clearTimeout(ladeUhr); waechter.disconnect(); fuss.classList.toggle('laedt', !!rest.length); fuss.textContent = rest.length ? 'Ältere werden geladen, noch ' + rest.length : schluss; if (rest.length) waechter.observe(fuss); if (nahBox) nahBox.hidden = !!rest.length; // erst ganz am Ende
  }
  // Ähnliche Treffer: höchstens 20, die besten zuerst. Zugeklappt, wenn es genaue gibt, sonst offen; von Hand umgeschaltet gilt es für diese Suche
  let nahBox = null, nahWahl = { q: '', auf: false };
  function aehnlicheTreffer(l, treffer, baue) {
    nahBox = null; if (!l.length) return null; const suche = $('q').value, jeVideo = new Map(); l = l.sort((a, b) => b.wert - a.wert).slice(0, 20);
    for (const x of l) jeVideo.set(x.v, (jeVideo.get(x.v) || []).concat(x));
    const box = nahBox = el('div'), k = el('button', null, 'nahkopf'), text = el('span'), hinweis = el('p', treffer ? 'Hier passt nicht jedes Wort.' : 'Genau so steht es nirgends. Hier passt das meiste.', 'leise'), inhalt = el('div'); box.id = 'aehnlich'; k.type = 'button'; k.append(symbol('M6 9l6 6 6-6'), text);
    const zeige = auf => {
      k.setAttribute('aria-expanded', auf); text.textContent = auf ? 'Ähnliche Treffer' : l.length === 1 ? '1 ähnlichen Treffer anzeigen' : l.length + ' ähnliche Treffer anzeigen'; hinweis.hidden = inhalt.hidden = !auf;
      if (auf && !inhalt.children.length) inhalt.append(...[...jeVideo].map(([v, m]) => baue(v, m[0].alle, m[0].alle.filter(x => m.some(y => y.k === x)), suche)()));
    };
    k.onclick = () => { nahWahl = { q: suche, auf: k.getAttribute('aria-expanded') !== 'true' }; zeige(nahWahl.auf); zeigeKlappen(); spielknoepfe(); };
    box.append(k, hinweis, inhalt); zeige(nahWahl.q === suche ? nahWahl.auf : !treffer); return box;
  }
  // Klappe beschriften: ohne Auswahl nur der Name, sonst nur die Auswahl; Vorleseprogramme hören beides
  function beschrifte(id, name, wahl, knapp = wahl) {
    const s = $(id); s.textContent = knapp || name; s.setAttribute('aria-label', name + ': ' + (wahl || 'alle')); s.parentNode.classList.toggle('gewaehlt', !!wahl); s.parentNode.classList.toggle('lang', knapp.length > 12); s.parentNode.classList.toggle('fest', / von \d/.test(wahl));
  }
  const auswahl = (an, von) => an.length === 1 ? an[0] : an.length + ' von ' + von; // eine Auswahl beim Namen nennen
  function zeichne() {
    gefunden = []; uebrige = [];
    const zugang = !!lies('code') || verwaltet();
    $('willkommen').hidden = zugang; $('suchTeil').hidden = !zugang; $('zuNeu').hidden = $('sonst').hidden = !verwaltet();
    if (!verwaltet()) $('fehlt').checked = $('unsicher').checked = false; // „Sonstige“ nur für den Creator: unsichtbar darf der Filter nichts ausblenden
    $('lUnsicher').hidden = !daten.videos.some(v => v.kapitel.some(k => k.unsicher)); const nurUnsicher = () => !$('lUnsicher').hidden && $('unsicher').checked;
    // Was nach Suche und Sonstige übrig bleibt, noch ohne Zeit und Inhalte: daraus kommen die Zahlen in beiden Klappen
    const vorab = new Map(sichtbare().map(v => { const alle = sicht(v), ohne = !!v.wartet && !$('fehlt').checked && !nurUnsicher() && K.passt($('q').value, v, v.such); return [v.id, { alle, ohne, passend: alle.filter(k => (!$('fehlt').checked || K.titelFehlt(k)) && (!nurUnsicher() || k.unsicher) && K.passt($('q').value, v, k)) }]; })), jeTag = new Map();
    for (const v of sichtbare()) { const { alle, ohne, passend } = vorab.get(v.id), z = passend.filter(k => !aus.includes(k.kat)).length + (ohne && !aus.includes(OHNE) ? 1 : 0); if (v.datum && (z || (!v.wartet && !alle.length && !sucht()))) jeTag.set(v.datum, (jeTag.get(v.datum) || 0) + z); }
    fuelleZeit(jeTag); const [ab, bis, ztext, zkurz] = zeitraum(); beschrifte('zText', 'Zeit', ab || bis ? ztext : '', ab || bis ? zkurz : '');
    if (!$('kats').children.length) $('kats').append(...INHALTE.map((x, i) => { const l = el('label', null, 'haken'), c = el('input'); c.type = 'checkbox'; c.id = 'f' + i; c.value = x; c.onchange = () => setzeAus(c.checked ? aus.filter(y => y !== x) : [...aus, x]); l.append(c, el('span'), el('small', '', 'leise')); return l; }));
    const zahl = {}; for (const v of daten.videos) for (const k of v.kapitel) zahl[k.kat] = (zahl[k.kat] || 0) + 1; if (daten.ohne.length) zahl[OHNE] = daten.ohne.length;
    const reihe = [...$('kats').children].sort((a, b) => (zahl[b.children[0].value] || 0) - (zahl[a.children[0].value] || 0)); // häufigste zuerst
    if (reihe.some((l, i) => l !== $('kats').children[i])) $('kats').append(...reihe);
    for (const l of $('kats').children) { const x = l.children[0].value; l.children[0].checked = !aus.includes(x); l.children[1].textContent = anzeige(x); l.hidden = !zahl[x]; }
    const da = INHALTE.filter(x => zahl[x]), an = da.filter(x => !aus.includes(x)); // leere Gruppen nicht zeigen
    beschrifte('fText', 'Inhalte', an.length < da.length ? auswahl(an.map(anzeige), da.length) : '');
    const sonst = [$('fehlt').checked && 'Titel fehlt', nurUnsicher() && 'Unsicher'].filter(Boolean); beschrifte('oText', 'Sonstige', sonst.length ? auswahl(sonst, 2) : '');
    const irgendein = !!(ab || bis || an.length < da.length || sonst.length); $('filterWeg').hidden = !irgendein; $('filterZeile').classList.toggle('filtert', irgendein); passeLeiste();
    let n = 0, treffer = 0; const enger = !!(ab || bis || an.length < da.length); const filtert = !!($('q').value.trim() || $('fehlt').checked || nurUnsicher());
    const imZeitraum = v => (!ab && !bis) || (v.datum && v.datum >= ab && (!bis || v.datum <= bis));
    const baue = (v, alle, l, suche) => () => {
      const b = el('section', null, 'video'); b.dataset.gottesdienst = v.id; const kopfz = el('div', null, 'vkopf'), t = el('div'), ul = el('ul');
      t.append(el('h2', tagKurz(v.datum))); const unter = el('p', unterzeile(v, l.length), 'leise vunter'); // steht unter dem Kopf: Beim Scrollen bleibt nur die Zeile mit dem Datum stehen
      const pfeil = el('button', null, 'vpfeil'); pfeil.type = 'button'; pfeil.append(symbol('M6 9l6 6 6-6')); pfeil.setAttribute('aria-label', 'Inhalte: ' + tag(v.datum));
      pfeil.onclick = t.onclick = unter.onclick = () => {
        klappe().einzeln.set(v.id, !istZu(v.id)); zeigeKlappen(); spielknoepfe(); folge();
        const hoch = b.getBoundingClientRect().top - leisteUnten(); if (istZu(v.id) && hoch < 0) scrollBy(0, hoch); // mitten drin zugeklappt: bei diesem Gottesdienst bleiben
      }; const pk = ganzKnopf(v, l); if (istLive(v)) { pk.classList.add('live'); pk.append(el('span', 'Live')); } kopfz.append(pfeil, t, pk);
      kopfz.append(punkte(tag(v.datum), v.titel, () => [verwaltet() && !K.nurTon(v.id) && ['Mit YouTube abgleichen', () => aktualisiere([v.id])], !v.wartet && [verwaltet() ? 'Eintrag ergänzen' : 'Eintrag vorschlagen', () => oeffneKapitel(v, null)], v.wartet && !K.nurTon(v.id) && [setzeLink(el('a', 'In YouTube oder Brave öffnen'), v.id, 0)], ['Teilen', () => teileVideo(v)], verwaltet() && ['Aufnahme entfernen', () => entferne(v), 'gefahr']]));
      const zeile = k => {
        const i = alle.findIndex(x => x.id === k.id), { t: start, ende } = stueck(v, k, alle), li = el('li', null, 'kapitel'), a = el('button', null, 'eintrag'), d = el('span'), z = el('time', vonBis(start, ende));
        a.type = 'button'; a.onclick = () => p.click(); // Tippen auf die Zeile spielt ab oder pausiert
        const kopf = el('strong', k.titel || anzeige(k.art) || 'Ohne Bezeichnung'); d.append(kopf);
        if (suche && k.titel) kopf.replaceChildren(...K.abweichend(suche, k.titel).map(([t, ab]) => ab ? el('span', t, 'anders') : t));
        // Die Art nur, wenn der Titel sie nicht schon sagt; unter „Gemeinsamer Gesang“ blendet die Gruppe sie aus
        const art = anzeige(k.art) || '', doppelt = !k.titel || (k.art === 'Psalm' && k.titel.startsWith('Psalm')) || art.split('/').includes(k.titel), mehr = [K.titelFehlt(k) ? 'Titel fehlt' : '', k.notiz].filter(Boolean).join(', '), info = el('span', null, 'leise');
        info.append(z); if (art && !doppelt) info.append(el('span', ' ' + art + (mehr ? ',' : ''), 'art')); if (mehr) info.append(' ' + mehr); d.append(info); if (k.vor) info.append(el('span', ' vorgeschlagen', 'neu')); if (k.unsicher) info.append(' ', el('span', 'unsicher', 'unsicher'));
        a.append(d); const name = k.titel || anzeige(k.art), kn = el('div', null, 'knoepfe');
        // Lieder: danach geht es mit den nächsten gefundenen weiter; anderes einzeln
        const p = spielknopf(v.id, k.id, name, () => { const ab = gefunden.findIndex(x => x.video === v.id && x.kid === k.id); if (ab >= 0) Spieler.spiele(gefunden, ab, melde); else Spieler.spiele([stueck(v, k, alle)], 0, melde); });
        const extern = el('a', 'In YouTube oder Brave öffnen'); setzeLink(extern, v.id, start);
        kn.append(plus(name, () => oeffneMerken(v, k)));
        kn.append(p, punkte(name, tag(v.datum) + ', ' + K.zeit(start), () => aktionen(v, k, alle, extern)));
        li.append(a, kn); return li;
      };
      b.fuelle = () => {
      // Gruppen nur in der vollständigen Liste: Treffer von Suche und Filter verschwinden nie in einer zugeklappten Zeile
      const zeilen = l.map(zeile), gr = l.length === alle.length && !filtert ? ordnung(v, alle) : [];
      for (let i = 0; i < l.length;) { const g = gr.find(x => x.von === i), j = g ? g.bis + 1 : i + 1, z = zeilen.slice(i, j); if (g) ul.append(gruppe(v, g, l.slice(i, j), z, alle)); ul.append(...z); i = j; }
      if (v.wartet) { // noch keine Kapitel: eine Zeile mit Hinweis, sonst wäre der Gottesdienst leer
        const live = istLive(v), li = el('li', null, 'kapitel'), a = el('button', null, 'eintrag'), d = el('span'), kn = el('div', null, 'knoepfe'), p = ganzKnopf(v);
        a.type = 'button'; a.onclick = () => p.click(); const info = el('span', null, 'leise'); if (live) info.append(el('time', 'Live'), ' '); info.append(live ? 'Kapitel kommen nach und nach' : K.wartetNoch(v, jetzt()) ? 'Kapitel folgen' : 'Ohne Kapitel'); d.append(el('strong', ganzerEintrag(v).titel), info); a.append(d); kn.append(p); li.append(a, kn); ul.prepend(li);
      }
      };
      b.append(kopfz, unter, ul); return b;
      };
    const worte = K.woerter($('q').value), aehnliche = [], gezeigte = [], bleibt = {}; // bleibt: Zahl je Inhalt nach Suche, Zeit und Sonstige, ohne die Auswahl der Inhalte selbst
    const bloecke = sichtbare().filter(v => v.id === gesucht || imZeitraum(v)).map(v => {
      const { alle, ohne, passend: vor } = vorab.get(v.id), ganz = v.id === gesucht, passend = imZeitraum(v) ? vor : [], trifft = k => !aus.includes(k.kat) && passend.includes(k), l = ganz ? alle : alle.filter(trifft);
      for (const k of passend) bleibt[k.kat] = (bleibt[k.kat] || 0) + 1; if (ohne && imZeitraum(v)) bleibt[OHNE] = (bleibt[OHNE] || 0) + 1;
      if (!ganz && worte.length > 1) for (const k of alle) if (!aus.includes(k.kat) && (!$('fehlt').checked || K.titelFehlt(k)) && (!nurUnsicher() || k.unsicher) && !l.includes(k)) { const wert = K.aehnlich(worte, v, k); if (wert) aehnliche.push({ v, alle, k, wert }); }
      if (!ganz && !l.length && (v.wartet ? aus.includes(OHNE) || $('fehlt').checked || nurUnsicher() || !K.passt($('q').value, v, v.such) : filtert || alle.length)) return null;
      n += v.wartet ? 1 : l.length; for (const k of l) if (K.istMusik(k) && (!ganz || trifft(k))) (VORTRAG.includes(k.kat) ? gefunden : uebrige).push(stueck(v, k, alle)); treffer++; gezeigte.push(v);
      return baue(v, alle, l);
    }).filter(Boolean);
    { const live = gezeigte.filter(istLive); aktuelle = (live.length ? live : gezeigte.slice(0, 1)).map(v => v.id); gefiltert = enger; wenige = n <= WENIGE; }
    for (const l of $('kats').children) { const x = bleibt[l.children[0].value] || 0; l.children[2].textContent = x; l.classList.toggle('keine', !x); }
    rest = alleZu() ? [] : bloecke.slice(zeigen); const zeilenAlle = (alleZu() ? bloecke : bloecke.slice(0, zeigen)).map(baue => baue());
    const nah = zugang ? aehnlicheTreffer(aehnliche, treffer, baue) : null;
    if (treffer) zeilenAlle.push(fuss, ...(nah ? [nah] : [])); else if (nah) zeilenAlle.push(nah); else if (zugang) zeilenAlle.push(el('p', sichtbare().length ? 'Nichts gefunden. Versuche ein anderes Wort oder ändere oben die Filter.' : verwaltet() ? 'Noch keine Aufnahmen. Tippe oben auf „+“.' : ''));
    schluss = nah ? 'Keine weiteren genauen Treffer' : filtert || enger ? 'Keine weiteren Treffer' : 'Das ist der älteste Gottesdienst';
    $('videos').replaceChildren(...zeilenAlle); zeigeKlappen(); zeigeEnde(); $('anzahl').replaceChildren(el('b', n), n === 1 ? ' Eintrag' : ' Einträge');
    if (!gefunden.length) gefunden = uebrige;
    $('tKnoepfe').hidden = !gefunden.length; $('tKnoepfe').querySelector('.pille span').textContent = gefunden.length; $('tKnoepfe').querySelector('.pille small').textContent = gefunden.length === 1 ? 'Lied' : 'Lieder'; $('tKnoepfe').querySelector('.pille').disabled = !gefunden.length; $('tKnoepfe').querySelector('.pille').dataset.name = zahlLieder(gefunden.length) + ' abspielen'; Spieler.bereit(gefunden);
    { const nach = new Map(daten.videos.map(v => [v.id, v])), sichten = new Map(), ganze = new Map(); Spieler.erneuere(s => { if (s.ganz) { const w = nach.get(s.video); if (!w) return null; if (!ganze.has(w)) ganze.set(w, ganzeListe(w)); return ganze.get(w).find(x => x.ganz && x.kid === s.kid) || null; } if (s.kid === 'ganz') { const w = sichtbare().find(x => x.id === s.video); return w ? ganzStueck(w) : null; } const v = nach.get(s.video); if (!v) return null; if (!sichten.has(v)) sichten.set(v, sicht(v)); const alle = sichten.get(v), k = alle.find(x => x.id === s.kid); return k ? stueck(v, k, alle) : null; }); } // Änderungen gelten auch für das, was schon im Player steht
    { const z = Spieler.zustand(); if (z && !Spieler.aktuell().geladen && z.basis.length === 1 && z.basis[0].kid === 'ganz') { // noch als ein Stück gemerkt (vor Version 4.7 oder live gehört): an derselben Stelle auf Kapitel umstellen
      const v = daten.videos.find(x => x.id === z.basis[0].video), l = v ? ganzeListe(v) : []; if (l.length && l[0].ganz) { const n = l.findIndex(s => !s.ende || s.ende - 1 > z.zeit); Spieler.stelleHer({ basis: l, liste: l, nr: n < 0 ? l.length - 1 : n, zeit: z.zeit, reihe: true }); } } }
    if (!$('dListen').hidden) zeigeListen();
    sendeleiste(); if (!$('dEinst').hidden) zeigeFehler(); spielknoepfe(); if ($('dListen').hidden) folge(); gezeichnet = lage();
  }

  // ---------- Eintrag ändern oder vorschlagen ----------
  $('iKat').append(new Option('Automatisch nach Bezeichnung', ''), ...K.KATEGORIEN.map(x => new Option(anzeige(x), x)));
  function oeffneKapitel(v, k) {
    offen = { von: k && k.von, bis: k && k.bis, t: k ? k.t : undefined, fest: !!k && !!(k.hand || k.auto), video: v.id, id: k ? k.id : 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), neu: !k };
    $('kTitel').textContent = k ? 'Eintrag ändern' : 'Eintrag ergänzen'; $('kVideo').textContent = tag(v.datum);
    $('iTitel').value = k ? k.titel : ''; $('iArt').value = k ? anzeige(k.art) : ''; offen.art = k ? k.art : ''; $('iZeit').value = k ? K.zeit(k.t) : ''; $('iBis').value = k && k.bis ? K.zeit(k.bis) : ''; $('iNotiz').value = k ? k.notiz : ''; $('iWorte').value = ''; websuche();
    $('iKat').value = k ? k.kat : ''; katFolgt = !!k && k.kat === autoKat();
    $('bekannt').replaceChildren(...[...new Set(daten.videos.flatMap(x => x.kapitel).filter(x => x.titel && K.istMusik(x)).map(x => x.titel))].sort().map(x => new Option(x)));
    $('finden').open = !!k && K.titelFehlt(k); $('kFehler').textContent = '';
    $('kSpeichern').textContent = verwaltet() ? 'Speichern' : 'Änderung vorschlagen'; $('kLoeschen').hidden = !verwaltet() || !k;
    $('dKapitel').showModal();
  }
  // Inhalt wandert mit der Bezeichnung mit, solange er nicht von Hand gewählt ist
  let katFolgt = false; const autoKat = () => K.sauberKapitel({ id: 'x', t: 0, art: $('iArt').value, titel: $('iTitel').value, kat: '' }).kat;
  $('iArt').oninput = $('iTitel').oninput = () => { if (katFolgt) $('iKat').value = autoKat(); }; $('iKat').onchange = () => { katFolgt = false; };
  const websuche = () => { $('websuche').href = 'https://www.google.com/search?q=' + encodeURIComponent('"' + $('iWorte').value.trim().replace(/"/g, '') + '" Liedtext christlich'); };
  $('iWorte').oninput = websuche; $('websuche').onclick = e => { if (!$('iWorte').value.trim()) { e.preventDefault(); $('iWorte').focus(); } };
  const setzeKapitel = l => d => { for (const s of l) { const v = d.videos.find(x => x.id === s.video); if (v) v.kapitel = v.kapitel.filter(k => k.id !== s.kapitel.id).concat(s.kapitel); } return d; };
  async function mach(knopf, feld, arbeit) {
    if (beschaeftigt) return; beschaeftigt = true; $(knopf).disabled = true; $(feld).textContent = '';
    try { await arbeit(); } catch (e) { $(feld).textContent = e.message; } finally { beschaeftigt = false; $(knopf).disabled = false; }
  }
  $('fKapitel').onsubmit = e => { e.preventDefault(); mach('kSpeichern', 'kFehler', async () => {
    const t = K.sekunden($('iZeit').value.trim()), art = $('iArt').value.trim() === anzeige(offen.art) ? offen.art : $('iArt').value.trim(), titel = $('iTitel').value.trim();
    if (t === null) throw fehler('Bitte den Beginn als 7:30 oder 1:33:12 eintragen.');
    const ende = $('iBis').value.trim(), bis = ende ? K.sekunden(ende) : undefined; if (ende && (bis === null || bis <= t)) throw fehler('Das Ende muss eine Zeit nach dem Beginn sein, z. B. 11:20.');
    if (!art && !titel) throw fehler('Bitte einen Titel oder eine Bezeichnung eintragen.');
    const s = K.sauberVorschlaege([{ video: offen.video, kapitel: { id: offen.id, t, art, titel, kat: $('iKat').value || K.kategorie(art), notiz: $('iNotiz').value, von: offen.von, bis, hand: offen.fest || (!offen.neu && (t !== offen.t || bis !== offen.bis)) } }]);
    if (verwaltet()) await speichere(setzeKapitel(s));
    else { vorschlaege = vorschlaege.filter(x => x.video !== offen.video || x.kapitel.id !== offen.id).concat(s); merke(); zeichne(); }
    $('dKapitel').close();
  }); };
  async function bestaetige(v, k) { try { await speichere(d => { const x = (d.videos.find(x => x.id === v.id) || { kapitel: [] }).kapitel.find(x => x.id === k.id); if (x) { delete x.unsicher; delete x.auto; } return d; }); melde('Bestätigt.'); } catch (e) { melde(e.message); } }
  schreib('vorTabelle', ''); // Rest der früheren Funktion „Tabelle einlesen“: Tabellen kommen nur noch über pruefer/tabelle.js
  $('kLoeschen').onclick = () => { if (confirm('Diesen Eintrag für alle löschen?')) mach('kLoeschen', 'kFehler', async () => { await speichere(d => { const v = d.videos.find(x => x.id === offen.video); if (v) v.kapitel = v.kapitel.filter(k => k.id !== offen.id); return d; }); $('dKapitel').close(); }); };
  async function entferne(v) { if (!confirm('Aufnahme vom ' + tag(v.datum) + ' für alle entfernen? Auch deine Ergänzungen gehen verloren.')) return; try { await speichere(d => { d.videos = d.videos.filter(x => x.id !== v.id); d.ohne = d.ohne.filter(x => x.id !== v.id); return d; }); melde('Aufnahme entfernt.'); } catch (e) { melde(e.message); } }

  // ---------- Playlists (nur auf diesem Gerät) ----------
  let listen = []; try { listen = JSON.parse(lies('listen') || '[]').filter(l => l && l.id && typeof l.name === 'string' && Array.isArray(l.lieder)); } catch (e) { /* leer lassen */ }
  let merkt = null;
  const merkeListen = () => { if (!schreib('listen', listen.length ? JSON.stringify(listen) : '')) melde('Dieser Browser erlaubt kein Speichern.'); };
  const drin = (l, s) => l.lieder.some(x => x.v === s.v && x.k === s.k);
  const zahlLieder = n => n + (n === 1 ? ' Lied' : ' Lieder');
  // merkt: ein Lied (Haken setzen und entfernen) oder alle gefundenen (nur hinzufügen, nie entfernen)
  const oeffneMerken = (v, k) => zeigeMerken([{ v: v.id, k: k.id }], k.titel || anzeige(k.art));
  $('tKnoepfe').append(...starter(0, '', () => gefunden)); { const z = $('tKnoepfe').querySelector('.pille span'), w = el('b'); z.replaceWith(w); w.append(z, el('small')); } // Zahl, darunter Lied oder Lieder; Playlists nur mit Zahl
  $('tKnoepfe').append(plus('alle gefundenen Lieder', () => zeigeMerken(gefunden.map(s => ({ v: s.video, k: s.kid })), zahlLieder(gefunden.length) + ' hinzufügen', true)));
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
    merkeListen(); $('dMerken').close(); if (!$('dListen').hidden) zeigeListen(); if (merkt.alle) melde(dazu ? zahlLieder(dazu) + ' hinzugefügt.' : 'Alle Lieder waren schon in der Playlist.'); };
  const aufloesen = s => { const v = daten.videos.find(x => x.id === s.v), alle = v && sicht(v), k = alle && alle.find(x => x.id === s.k); return k ? stueck(v, k, alle) : null; };
  // Voreingestellte Playlists: stehen unter den eigenen, entstehen bei jedem Zeigen neu aus den Kategorien und enthalten Neues damit von selbst. Neueste Gottesdienste zuerst
  const FESTE = [['Gruppenlieder', 'Gruppenlied'], ['Chorlieder', 'Chorlied'], ['Kinderchor', 'Kinderchor'], ['Orchester', 'Orchester'], ['Gedichte/Anspiele', 'Gedichte/Anspiele'], ['Predigten', 'Predigt']];
  function festeListen() {
    const je = new Map(FESTE.map(([name, kat]) => [kat, { id: 'fest ' + kat, name, fest: true, lieder: [], st: [] }]));
    for (const v of daten.videos) { const alle = sicht(v); for (const k of alle) { const l = je.get(k.kat); if (l) { l.lieder.push({ v: v.id, k: k.id }); l.st.push(stueck(v, k, alle)); } } }
    return [...je.values()].filter(l => l.lieder.length);
  }
  // Lange Playlists stückweise aufbauen: PL Zeilen, weitere beim Scrollen
  const offene = new Set(), PL = 60, gezeigt = new Map(), mehrPl = new IntersectionObserver(l => { for (const x of l) if (x.isIntersecting && x.target.mehr) x.target.mehr(); }, { rootMargin: '0px 0px 800px' });
  // Alle ein- oder ausklappen wie unter Aufnahmen; anfangs ist alles zu. Ist etwas offen, klappt der Knopf erst alles ein
  let plIds = []; function zeigeAllePl() { const zu = !plIds.some(x => offene.has(x)), was = zu ? 'Alle Playlists ausklappen' : 'Alle Playlists einklappen', b = $('allePl'); b.classList.toggle('zu', zu); b.title = was; b.setAttribute('aria-label', was); b.disabled = !plIds.length; }
  $('allePl').append(...klappZeichen()); $('allePl').onclick = () => { const auf = !plIds.some(x => offene.has(x)); offene.clear(); gezeigt.clear(); if (auf) for (const x of plIds) offene.add(x); zeigeListen(); };
  function zeigeListen(auf) {
    if (auf) offene.add(auf);
    const neu = () => { merkeListen(); zeigeListen(); };
    mehrPl.disconnect(); const beide = [...listen, ...festeListen()]; plIds = beide.map(l => l.id);
    $('lInhalt').replaceChildren(...(beide.length ? beide.map(l => {
      const d = el('section', null, 'pl zu'), st = l.st || l.lieder.map(aufloesen), da = st.filter(Boolean), r = el('div', null, 'plkopf'), ol = el('ol'), n = el('button', null, 'plname'), anzahl = da.every(x => x.musik) ? zahlLieder(l.lieder.length) : l.lieder.length + (l.lieder.length === 1 ? ' Eintrag' : ' Einträge'); n.type = 'button';
      n.append(symbol('M6 9l6 6 6-6', 'gpfeil'), el('strong', l.name)); n.setAttribute('aria-label', l.name + ', ' + anzahl); /* die Zahl steht sichtbar im Abspielknopf */ const zu = () => { ol.hidden = !offene.has(l.id); if (!ol.hidden && !ol.children.length) fuelle(gezeigt.get(l.id) || PL); n.setAttribute('aria-expanded', !ol.hidden); d.classList.toggle('zu', ol.hidden); }; n.onclick = () => { if (!offene.delete(l.id)) offene.add(l.id); zu(); zeigeAllePl(); spielknoepfe(); folge(); const hoch = d.getBoundingClientRect().top; if (ol.hidden && hoch < 0) scrollBy(0, hoch); }; // mittendrin zugeklappt: bei dieser Playlist bleiben
      r.append(n, ...starter(da.length, 'Abspielen: ' + l.name, () => da), punkte(l.name, anzahl, () => l.fest ? [['In eigene Playlist übernehmen', () => zeigeMerken(l.lieder, anzahl + ' hinzufügen', true)]] : [
        ['Umbenennen', () => { const x = prompt('Name der Playlist', l.name); if (x && x.trim()) { l.name = x.trim().slice(0, 60); neu(); } }],
        ['Playlist löschen', () => { if (confirm('Playlist „' + l.name + '“ löschen?')) { listen = listen.filter(y => y !== l); neu(); } }, 'gefahr']]));
      const zeile = (s, i) => {
        const li = el('li'), k = st[i], name = k ? k.titel : 'Nicht mehr vorhanden', t = el('button', null, 'lied'), kn = el('div', null, 'knoepfe'), schiebe = j => { l.lieder.splice(j, 0, ...l.lieder.splice(i, 1)); neu(); };
        t.append(el('strong', name), el('span', k ? k.info : '', 'leise')); t.type = 'button'; t.disabled = !k;
        if (k) { const p = spielknopf(k.video, k.kid, name, () => Spieler.spiele(da, da.indexOf(k), melde)); t.onclick = () => p.click(); kn.append(p); }
        kn.append(punkte(name, l.name, () => { const extern = el('a', 'In YouTube oder Brave öffnen'); if (k) setzeLink(extern, k.video, k.t);
          if (l.fest) return [['Zu Playlist hinzufügen', () => zeigeMerken([{ ...s }], name)], !K.nurTon(k.video) && [extern], ['Teilen', () => teileStueck(k)]];
          return [i > 0 && ['Nach oben', () => schiebe(i - 1)], i < l.lieder.length - 1 && ['Nach unten', () => schiebe(i + 1)], i > 1 && ['Ganz nach oben', () => schiebe(0)], k && !K.nurTon(k.video) && [extern], k && ['Teilen', () => teileStueck(k)], ['Aus Playlist entfernen', () => { l.lieder.splice(i, 1); neu(); }, 'gefahr']]; }));
        li.append(t, kn); return li;
      };
      const fuelle = bis => {
        const von = ol.querySelectorAll('li').length; mehrPl.unobserve(ol.lastChild || ol); ol.append(...l.lieder.slice(von, bis).map((s, j) => zeile(s, von + j))); gezeigt.set(l.id, bis);
        if (bis < l.lieder.length) { const e = ol.lastChild; e.mehr = () => { e.mehr = null; fuelle(bis + PL); spielknoepfe(); }; mehrPl.observe(e); }
      };
      d.dataset.id = l.id; d.offen = () => !ol.hidden;
      d.zeileVon = x => { const i = st.findIndex(k => k && k.video === x.video && k.kid === x.kid); if (i >= ol.children.length) { fuelle(Math.ceil((i + 1) / PL) * PL); spielknoepfe(); } return ol.children[i] || null; };
      zu(); d.append(r, ol); return d;
    }) : [el('p', 'Noch keine Playlist. Tippe bei einem Eintrag auf das Plus.')]));
    zeigeAllePl(); spielknoepfe(); folge();
  }


  // ---------- Fehler merken (nur Creator, nur auf diesem Gerät) ----------
  // Beim Hören festhalten, was nicht stimmt; berichtigt wird später über „Eintrag ändern“ oder mit der kopierten Liste
  const FEHLER = ['Nur Stelle merken', 'Titel falsch', 'Filter falsch', 'Zeitmarke falsch'];
  let gemerkt = []; try { gemerkt = JSON.parse(lies('fehler') || '[]').filter(x => x && typeof x.v === 'string' && typeof x.k === 'string'); } catch (e) { /* leer lassen */ }
  let fehlerBei = null;
  // Die Zeitmarke gibt es nur, wenn genau dieser Eintrag gerade im Player steht
  function oeffneFehler(s) {
    const g = Spieler.gezeigt(), z = g && g.video === s.video && g.kid === s.kid && Spieler.zustand();
    fehlerBei = { v: s.video, k: s.kid, titel: s.titel, info: s.info, ...(z && { zeit: Math.floor(z.zeit) }) };
    $('feInfo').textContent = [s.titel, s.info, z && 'bei ' + K.zeit(fehlerBei.zeit)].filter(Boolean).join(' · '); $('feText').value = ''; $('feFehler').textContent = ''; $('dFehler').showModal();
  }
  const merkeFehler = l => { if (!schreib('fehler', l.length ? JSON.stringify(l) : '')) return false; gemerkt = l; zeigeFehler(); return true; };
  function sichereFehler(was) {
    const text = $('feText').value.trim().slice(0, 500); if (!was && !text) { $('feFehler').textContent = 'Bitte oben etwas auswählen oder einen eigenen Text eintragen.'; $('feText').focus(); return; }
    if (!merkeFehler([...gemerkt, { ...fehlerBei, was, text }])) { $('feFehler').textContent = 'Dieser Browser erlaubt kein Speichern.'; return; }
    $('dFehler').close(); melde('Fehler gemerkt. Die Liste steht in den Einstellungen.');
  }
  $('feWahl').append(...FEHLER.map(x => { const b = el('button', x); b.type = 'button'; b.onclick = () => sichereFehler(x === FEHLER[0] ? 'Stelle gemerkt' : x); return b; }));
  $('fFehler').onsubmit = e => { e.preventDefault(); sichereFehler(''); };
  function zeigeFehler() {
    $('gFehler').hidden = !verwaltet(); $('feZahl').textContent = gemerkt.length ? ' (' + gemerkt.length + ')' : ''; $('feLeer').hidden = !!gemerkt.length; $('feKopieren').hidden = !gemerkt.length;
    $('feListe').replaceChildren(...gemerkt.map(x => {
      const li = el('li'), r = el('div', null, 'reihe'), v = daten.videos.find(y => y.id === x.v), alle = v ? sicht(v) : [], k = alle.find(y => y.id === x.k), s = k ? stueck(v, k, alle) : x.k === 'ganz' && v ? ganzStueck(v) : null;
      const knopf = (name, tun) => { const b = el('button', name); b.type = 'button'; b.onclick = tun; r.append(b); };
      // 10 Sekunden vor der gemerkten Stelle beginnen, aber nie vor dem Eintrag
      if (s) knopf('Nachhören', () => Spieler.spiele([{ ...s, t: Math.max(s.t, (x.zeit || 0) - 10) }], 0, melde)); if (k) knopf('Eintrag ändern', () => oeffneKapitel(v, k)); knopf('Erledigt', () => merkeFehler(gemerkt.filter(y => y !== x)));
      li.append(el('strong', s ? s.titel : x.titel), el('span', [x.info, x.zeit !== undefined && 'bei ' + K.zeit(x.zeit), !s && 'nicht mehr vorhanden'].filter(Boolean).join(' · '), 'leise'), el('span', [x.was, x.text].filter(Boolean).join(': ')), r); return li;
    }));
  }
  $('feKopieren').onclick = async () => {
    const t = 'Gemerkte Fehler in KKH Aufnahmen:\n\n' + gemerkt.map((x, i) => [(i + 1) + '. ' + x.titel + (x.info ? ', ' + x.info : ''), 'Fehler: ' + [x.was, x.text].filter(Boolean).join(': '), x.zeit !== undefined && 'Gemerkt bei ' + K.zeit(x.zeit), heim() + '#g=' + x.v + (x.k === 'ganz' ? '' : '.' + x.k)].filter(Boolean).join('\n')).join('\n\n');
    $('feKopieren').textContent = await kopiere(t) ? 'Kopiert' : 'Kopieren nicht möglich'; setTimeout(() => { $('feKopieren').textContent = 'Liste kopieren'; }, 2500);
  };

  // ---------- Vorschläge ----------
  const merke = () => schreib('vorschlaege', vorschlaege.length ? JSON.stringify(vorschlaege) : '');
  function raeumeVorschlaege() { // übernommene verschwinden von selbst
    vorschlaege = vorschlaege.filter(s => { const v = daten.videos.find(x => x.id === s.video), k = v && v.kapitel.find(x => x.id === s.kapitel.id); return v && JSON.stringify(k) !== JSON.stringify(s.kapitel); }); merke();
  }
  let zaehler = 0;
  async function sendeleiste() {
    const n = vorschlaege.length, zeig = n > 0 && !verwaltet() && !!lies('code'), meine = ++zaehler;
    $('sendeleiste').hidden = !zeig; document.body.classList.toggle('sammelt', zeig); if (!zeig) return;
    $('sendeText').textContent = n === 1 ? '1 Vorschlag' : n + ' Vorschläge';
    const link = heim() + '#v=' + await K.verschluessle(vorschlaege, lies('code'));
    if (meine === zaehler) $('senden').href = 'https://wa.me/?text=' + encodeURIComponent('Vorschläge für KKH Aufnahmen (' + n + '): ' + link);
  }
  $('verwerfen').onclick = () => { if (confirm('Alle eigenen Vorschläge verwerfen?')) { vorschlaege = []; merke(); zeichne(); } };
  // vonYt: Unterschiede zu YouTube statt Vorschläge anderer
  function zeigeEingang(vonYt) {
    if (!eingang) return;
    if (!verwaltet()) { melde('Dieser Link enthält Vorschläge. Übernehmen kann sie nur, wer die App verwaltet.'); eingang = null; return; }
    const bekannte = eingang.filter(s => daten.videos.some(v => v.id === s.video));
    const was = k => k ? [K.zeit(k.t), anzeige(k.art), k.titel, anzeige(k.kat), k.notiz].filter(Boolean).join(' | ') : '';
    $('vListe').replaceChildren(...bekannte.map((s, i) => {
      const v = daten.videos.find(x => x.id === s.video), alt = v.kapitel.find(k => k.id === s.kapitel.id), d = el('div', null, 'vor'), l = el('label', null, 'haken'), c = el('input'); c.type = 'checkbox'; c.checked = !vonYt || s.art === 'neu'; c.dataset.i = i; l.append(c, tag(v.datum)); d.append(l);
      const p = el('p', 'Bisher: '); p.append(alt ? el('del', was(alt)) : 'kein Eintrag'); const q = el('p', vonYt ? 'YouTube: ' : 'Neu: '); q.append(el('strong', s.art === 'weg' ? 'nicht mehr vorhanden, entfernen' : was(s.kapitel))); d.append(p, q); return d;
    }));
    $('vTitel').textContent = vonYt ? 'Unterschiede zu YouTube' : 'Vorgeschlagene Änderungen'; if (vonYt) $('vListe').prepend(el('p', 'Nur was du ankreuzt, wird geändert. Alles andere bleibt, wie es ist.'));
    if (!bekannte.length) $('vListe').append(el('p', 'Diese Vorschläge gehören zu keiner vorhandenen Aufnahme.'));
    eingang = bekannte; $('vJa').hidden = !bekannte.length; $('vFehler').textContent = ''; $('dVorschlag').showModal();
  }
  $('vJa').onclick = () => mach('vJa', 'vFehler', async () => { const l = [...$('vListe').querySelectorAll('input:checked')].map(c => eingang[+c.dataset.i]); if (l.length) await speichere(d => { setzeKapitel(l.filter(s => s.art !== 'weg'))(d); for (const s of l) if (s.art === 'weg') { const v = d.videos.find(x => x.id === s.video); if (v) v.kapitel = v.kapitel.filter(k => k.id !== s.kapitel.id); } return d; }); eingang = null; $('dVorschlag').close(); melde(l.length ? 'Übernommen: ' + l.length : ''); });

  // ---------- Hinzufügen ----------
  function zeigeOhne() {
    $('ohne').replaceChildren(); const alle = [...daten.videos, ...daten.ohne];
    if (lies('yt') && alle.length) { const b = el('button', 'Alle mit YouTube abgleichen'); b.type = 'button'; b.id = 'alleAkt'; b.onclick = () => { $('dNeu').close(); aktualisiere(alle.filter(v => !v.chat).map(v => v.id)); }; $('ohne').append(el('h3', 'Vorhandene Aufnahmen'), el('p', 'Ergänzt fehlende Kapitel und Titel von YouTube. Deine eigenen Änderungen und die Kapitel vom Laptop bleiben erhalten.', 'leise'), b); }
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
    const warten = !f && neue.length <= 10; await speichere(fuegeEin(neue, warten)); $('fNeu').reset(); handModus(); zeigeOhne();
    const text = ['Hinzugefügt: ' + mit, ohne ? (warten ? 'Kapitel folgen: ' : 'ohne Kapitel: ') + ohne : '', neue.fehlt ? 'bei YouTube nicht gefunden: ' + neue.fehlt : ''].filter(Boolean).join(', ') + '.';
    melde(text); if (!neue.fehlt) $('dNeu').close(); else $('nFehler').textContent = text;
  }); };

  // ---------- Einstellungen ----------
  $('version').textContent = 'Version ' + VERSION;
  const einladung = () => heim() + '#e=' + lies('code');
  // Gespeicherte Schlüssel ansehen oder kopieren: nur für Creator, zuerst immer verdeckt, nach 30 Sekunden wieder
  const SCHLUESSEL = [['ePat', 'pat', 'GitHub-Schlüssel'], ['eYt', 'yt', 'YouTube-Schlüssel'], ['eCode', 'code', 'Zugangscode']].map(([feld, n, name]) => {
    const reihe = el('div', null, 'reihe schluessel'), text = el('code'), zeig = el('button', 'Anzeigen'), kopie = el('button', 'Kopieren'); text.id = feld + 'Text'; text.hidden = true;
    for (const [b, was] of [[zeig, 'anzeigen'], [kopie, 'kopieren']]) { b.type = 'button'; b.setAttribute('aria-label', name + ' ' + was); }
    zeig.onclick = () => { const an = text.hidden; verdecke(); if (an) decke(); };
    const decke = () => { text.textContent = lies(n); text.hidden = false; zeig.textContent = 'Verbergen'; zeig.setAttribute('aria-label', name + ' verbergen'); verdeckUhr = setTimeout(verdecke, 30000); };
    kopie.onclick = async () => { try { await navigator.clipboard.writeText(lies(n)); kopie.textContent = 'Kopiert'; setTimeout(() => { kopie.textContent = 'Kopieren'; }, 2500); } catch (e) { verdecke(); decke(); getSelection().selectAllChildren(text); } }; // dann von Hand kopieren
    reihe.append(zeig, kopie, text); $(feld).after(reihe);
    return { n, reihe, zu: () => { text.textContent = ''; text.hidden = true; zeig.textContent = 'Anzeigen'; zeig.setAttribute('aria-label', name + ' anzeigen'); } };
  });
  let verdeckUhr = 0; const verdecke = () => { clearTimeout(verdeckUhr); for (const s of SCHLUESSEL) s.zu(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) verdecke(); }); $('verwalten').addEventListener('toggle', verdecke);
  function zeigeEinst() {
    verdecke(); for (const s of SCHLUESSEL) s.reihe.hidden = !verwaltet() || !lies(s.n);
    $('eOeffnen').value = ziel[lies('oeffnen')] ? lies('oeffnen') : 'fragen'; for (const i of ['ePat', 'eYt', 'eCode', 'eFehler']) $(i).value !== undefined ? $(i).value = '' : $(i).textContent = '';
    $('patStand').textContent = lies('pat') ? '(gespeichert)' : ''; $('ytStand').textContent = lies('yt') ? '(gespeichert)' : ''; $('codeStand').textContent = lies('code') ? '(gespeichert)' : '';
    zeigeFehler(); $('pruefen').hidden = !verwaltet() || !daten.videos.length; $('pText').hidden = true;
    $('einladung').hidden = !verwaltet() || !lies('code'); $('abmelden').hidden = !lies('pat') && !lies('yt'); zeigePush();
  }
  const zeigeHinweis = an => { $('lHinweis').hidden = !an; $('lInfo').setAttribute('aria-expanded', an); }; $('lInfo').onclick = () => zeigeHinweis($('lHinweis').hidden);
  function zeigeTab(id) {
    verdecke();
    for (const x of ['liste', 'dListen', 'dEinst']) $(x).hidden = x !== id;
    document.querySelectorAll('[data-tab]').forEach(b => b.dataset.tab === id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
    if (id === 'dListen') { gezeigt.clear(); zeigeListen(); } zeigeHinweis(false); if (id === 'dEinst') { zeigeEinst(); $('sMeldung').textContent = ''; document.querySelectorAll('#dEinst details').forEach(d => { d.open = false; }); } scrollTo(0, 0); folgt = ''; folge();
  }
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => zeigeTab(b.dataset.tab)); zeigeTab('liste');
  $('fEinst').onsubmit = e => { e.preventDefault(); mach('eSpeichern', 'eFehler', async () => {
    const c = $('eCode').value.trim().replace(/^.*#e=/, '');
    if (c && !K.codeGueltig(c)) throw fehler('Der Zugangscode ist unvollständig.');
    if (c) schreib('code', c);
    for (const [f, n] of [['ePat', 'pat'], ['eYt', 'yt']]) if ($(f).value.trim() && !schreib(n, $(f).value.trim())) throw fehler('Dieser Browser erlaubt kein Speichern.');
    if ($('ePat').value.trim() || c) { if (verwaltet()) { const s = await holeStand(); if (!s.sha && !lies('code')) await speichere(d => d); } }
    zeigeEinst(); zeichne(); zeigeTab('liste'); await lade();
  }); };
  $('eOeffnen').onchange = () => { const w = $('eOeffnen').value; schreib('oeffnen', w === 'fragen' ? '' : w); zeichne(); };
  $('pKopieren').onclick = async () => {
    const t = K.pruefliste(daten);
    try { await navigator.clipboard.writeText(t); $('pKopieren').textContent = 'Kopiert'; setTimeout(() => { $('pKopieren').textContent = 'Liste kopieren'; }, 2500); }
    catch (e) { $('pText').value = t; $('pText').hidden = false; $('pText').focus(); $('pText').select(); } // dann von Hand kopieren
  };
  $('kopieren').onclick = async () => { try { await navigator.clipboard.writeText(einladung()); $('kopieren').textContent = 'Kopiert'; } catch (e) { prompt('Einladungslink:', einladung()); } setTimeout(() => { $('kopieren').textContent = 'Einladungslink kopieren'; }, 2500); };
  $('neuerCode').onclick = () => { if (confirm('Alle brauchen danach einen neuen Einladungslink. Fortfahren?')) mach('neuerCode', 'eFehler', async () => { await speichere(d => d, K.neuerCode()); await pushNeuVerschliessen(); zeigeEinst(); $('eFehler').textContent = 'Neuer Code gilt. Verschicke jetzt den neuen Einladungslink und trage den Code auch bei GitHub als ZUGANGSCODE ein, sonst werden Kapitel nicht mehr automatisch gesucht.'; }); };
  $('abmelden').onclick = () => { if (confirm('GitHub- und YouTube-Schlüssel von diesem Gerät löschen? Lesen geht weiter.')) { schreib('pat', ''); schreib('yt', ''); zeigeEinst(); zeichne(); } };

  // ---------- Benachrichtigungen ----------
  // Das Gerät trägt sich selbst in das private Repo kkh-aufnahmen-geraete ein. Der Schlüssel dafür darf nur dieses eine Repo ändern und liegt mit dem Zugangscode verschlossen in benachrichtigung.txt: { token, oeffentlich, frei }.
  // frei: für alle eingeschaltet; vorher sehen nur Creator etwas davon. Gesendet wird von pruefer/nachricht.js.
  const GERAETE = 'https://api.github.com/repos/edjasrepos/kkh-aufnahmen-geraete/contents/', INHALT = 'https://api.github.com/repos/' + REPO + '/contents/', PUSHDATEI = 'benachrichtigung.txt';
  const pushKann = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const pushStand = () => json(lies('push') || 'null') || {}; // { wahl: 'tage' | 'alle' | 'aus', endpoint, zeit }
  const zu64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), pause = ms => new Promise(f => setTimeout(f, ms));
  let push = null, gewuenscht = null;
  function zeigeGewuenscht() { const g = gewuenscht; if (!g || !sichtbare().length) return; /* noch kein Zugang: nach der Eingabe des Codes */ gewuenscht = null; if (sichtbare().some(x => x.id === g.video)) zeigeGottesdienst(g);
    if (!g.kid) return; const v = daten.videos.find(x => x.id === g.video), alle = v && sicht(v), k = alle && alle.find(x => x.id === g.kid); if (!k) return melde('Der geteilte Eintrag ist in der App nicht mehr da.');
    // Geteilter Link: gleich von vorn abspielen. Verlangt der Browser erst ein Tippen, steht der Eintrag im Player bereit
    const ab = gefunden.findIndex(x => x.video === v.id && x.kid === k.id); if (ab >= 0) Spieler.spiele(gefunden, ab, melde); else Spieler.spiele([stueck(v, k, alle)], 0, melde); }
  // Datei über die Schnittstelle: aendere(alter Text oder null) liefert den neuen Text, null löscht
  async function legeDatei(url, token, aendere) {
    const k = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' };
    for (let n = 0; n < 6; n++) {
      const a = await hole(url, { headers: k }); if (!a.ok && a.status !== 404) return a; const j = a.ok ? json(a.text) : null, neu = aendere(j && atob(j.content.replace(/\s/g, ''))); if (neu === null && !j) return { ok: true, status: 200 };
      const r = await hole(url, { method: neu === null ? 'DELETE' : 'PUT', headers: k, body: JSON.stringify({ message: 'Aktualisiert', ...(neu !== null && { content: btoa(neu) }), ...(j && { sha: j.sha }) }) });
      if (r.status !== 409 && r.status !== 422) return r; await pause(400 * (n + 1) * (1 + Math.random())); // jemand hat gleichzeitig gespeichert
    }
    throw fehler('GitHub ist gerade beschäftigt. Bitte noch einmal versuchen.');
  }
  async function holePush() {
    if (!lies('code')) return; let t = '';
    if (verwaltet()) { const a = await hole(INHALT + PUSHDATEI, { headers: kopf() }); if (a.ok) t = atob(json(a.text).content.replace(/\s/g, '')); else if (a.status !== 404) return; }
    else { const a = await hole('https://raw.githubusercontent.com/' + REPO + '/main/' + PUSHDATEI); if (a.ok) t = a.text; else if (a.status !== 404) return; }
    let e = null; if (t) try { e = await K.entschluessle(t, lies('code')); } catch (x) { /* anderer Zugangscode */ } push = e && e.token && e.oeffentlich ? e : null;
  }
  async function speicherePush(neu) { const t = await K.verschluessle(neu, lies('code')); pruefe(await legeDatei(INHALT + PUSHDATEI, lies('pat'), () => t)); push = neu; }
  async function pushNeuVerschliessen() { if (push) await speicherePush(push); }
  function eigenesGeraet() { let id = lies('geraet'); if (!/^[\w-]{22}$/.test(id)) { id = zu64(crypto.getRandomValues(new Uint8Array(16))); schreib('geraet', id); } return id; }
  // An- und Abmelden nie gleichzeitig: Die Prüfung im Hintergrund darf nichts überholen, was gerade jemand antippt
  let schlange = Promise.resolve(); const nacheinander = f => { const p = schlange.then(f); schlange = p.catch(() => {}); return p; };
  const meldeAn = wahl => nacheinander(() => traegtEin(wahl)), meldeAb = () => nacheinander(traegtAus);
  // Lehnt der Push-Dienst das Handy ab, löscht GitHub es aus der Liste. Das Handy erfährt davon nichts und hält die tote Adresse weiter für gültig: Fehlt es in der Liste, holt es eine neue. Liefert dann true
  async function traegtEin(wahl) {
    const reg = await Promise.race([navigator.serviceWorker.ready, pause(15000).then(() => { throw fehler('Die App ist noch nicht bereit. Bitte neu laden und noch einmal versuchen.'); })]);
    let s = await reg.pushManager.getSubscription(); if (s && s.options && s.options.applicationServerKey && zu64(s.options.applicationServerKey) !== push.oeffentlich) { await s.unsubscribe(); s = null; }
    const alt = pushStand(), url = GERAETE + 'geraete/' + eigenesGeraet() + '.json', bekannt = !!s && alt.endpoint === s.endpoint, creator = verwaltet(); let neu = false; // creator: bekommt auch Nachrichten über eingespielte ältere Gottesdienste
    if (bekannt) {
      const a = await hole(url, { headers: { Authorization: 'Bearer ' + push.token, Accept: 'application/vnd.github+json' } }); if (!a.ok && a.status !== 404) throw fehler('Die Anmeldung ließ sich nicht prüfen (Fehler ' + a.status + '). Bitte später noch einmal versuchen.');
      if (!a.ok) { await s.unsubscribe(); s = null; neu = true; }
      else { let g = null; try { g = json(atob(json(a.text).content.replace(/\s/g, ''))); } catch (e) { /* unlesbar: neu eintragen */ } if (g && g.wahl === wahl && !!g.creator === creator && g.sub && g.sub.endpoint === s.endpoint && alt.wahl === wahl && Date.now() - alt.zeit < 14 * 864e5) return false; }
    }
    if (!s) try { s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: push.oeffentlich }); } catch (e) { throw fehler('Dieser Browser lässt keine Benachrichtigungen zu. Am besten klappt es mit Chrome oder der installierten App.'); }
    const { endpoint, keys } = s.toJSON(), a = await legeDatei(url, push.token, () => JSON.stringify({ wahl, ...(creator && { creator }), sub: { endpoint, keys } }));
    if (!a.ok) throw fehler('Die Anmeldung hat nicht geklappt (Fehler ' + a.status + '). Bitte sag einem Creator Bescheid.');
    schreib('push', JSON.stringify({ wahl, endpoint, zeit: Date.now() })); return neu;
  }
  async function traegtAus() {
    const war = pushStand(); if (war.endpoint) {
      if (push) { const a = await legeDatei(GERAETE + 'geraete/' + eigenesGeraet() + '.json', push.token, () => null); if (!a.ok) throw fehler('Das Abmelden hat nicht geklappt (Fehler ' + a.status + '). Bitte später noch einmal versuchen.'); }
      const reg = await navigator.serviceWorker.getRegistration(), s = reg && await reg.pushManager.getSubscription(); if (s) await s.unsubscribe();
    }
    schreib('push', JSON.stringify({ wahl: 'aus' }));
  }
  async function schalteEin(wahl) { // die Erlaubnis zuerst: Safari verlangt sie direkt beim Tippen
    if (await Notification.requestPermission() !== 'granted') throw fehler('Das Handy erlaubt dieser App keine Benachrichtigungen. Ändern kannst du das in den Einstellungen des Geräts oder Browsers.');
    await meldeAn(wahl);
  }
  const ohneErlaubnis = () => pushKann && !['', 'aus'].includes(pushStand().wahl || '') && Notification.permission !== 'granted'; // eingeschaltet, aber das Handy lässt nichts mehr durch
  function zeigePush() {
    $('pErlaubnis').hidden = !ohneErlaubnis();
    const c = verwaltet() && !!lies('code'), w = pushStand().wahl || 'aus', ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    $('gPush').hidden = !c && !(push && push.frei); $('pAuswahl').hidden = !pushKann || !push; $('pGehtNicht').hidden = pushKann;
    $('pGehtNicht').textContent = ios ? 'Auf dem iPhone und iPad geht das nur in der installierten App, ab iOS 16.4. Wie das geht, steht oben unter „App installieren“.' : 'Dieser Browser kann keine Benachrichtigungen empfangen.';
    document.querySelector('[name=pWahl][value=' + w + ']').checked = true; $('pTest').hidden = !c || w === 'aus'; $('pCreator').hidden = !c; $('pFrei').hidden = $('pNeu').hidden = !push;
    $('pStand').textContent = !push ? 'Noch nicht eingerichtet.' : push.frei ? 'Freigeschaltet: Die App fragt alle Nutzer.' : 'Testbetrieb: Nur Creator sehen die Benachrichtigungen.';
    $('pFrei').textContent = push && push.frei ? 'Zurück in den Testbetrieb' : 'Für alle freischalten'; $('pLos').textContent = push ? 'Schlüssel ersetzen' : 'Einrichten';
  }
  const meldeKurz = t => { melde(t); setTimeout(() => { if ($('meldung').textContent === t) melde(''); }, 6000); };
  const pushMach = (knopf, arbeit) => { $('pMeldung').textContent = ''; return mach(knopf, 'pFehler', async () => { try { await arbeit(); } finally { zeigePush(); } }); };
  $('pSpeichern').onclick = () => { const w = document.querySelector('[name=pWahl]:checked').value; pushMach('pSpeichern', async () => { if (w === 'aus') await meldeAb(); else await schalteEin(w); $('pMeldung').textContent = w === 'aus' ? 'Benachrichtigungen sind aus.' : 'Benachrichtigungen sind an.'; }); };
  // Die Testnachricht geht denselben Weg wie die echte: GitHub schickt sie und räumt die Bestellung danach weg
  $('pTest').onclick = () => pushMach('pTest', async () => {
    await meldeAn(pushStand().wahl); const t = await K.verschluessle({ geraet: eigenesGeraet(), zeit: Date.now() }, lies('code')), url = INHALT + 'tabellen/probe.txt';
    pruefe(await legeDatei(url, lies('pat'), () => t)); $('pMeldung').textContent = 'Bestellt. Die Nachricht kommt meist in unter einer Minute, du kannst die App solange schließen.';
    (async () => { for (let n = 0; n < 18; n++) { await pause(10000); let a = null; try { a = await hole(url, { headers: kopf() }); } catch (e) { continue; } if (a.status === 404) { $('pMeldung').textContent = 'Testnachricht verschickt. Kommt nichts an, prüfe am Handy die Benachrichtigungen und „Nicht stören“.'; return; } } $('pMeldung').textContent = ''; $('pFehler').textContent = 'GitHub hat die Testnachricht nicht verschickt. Der Grund steht bei GitHub in kkh-aufnahmen-daten unter „Actions“.'; })();
  });
  $('pFrei').onclick = () => { if (confirm(push.frei ? 'Zurück in den Testbetrieb? Neue Nutzer werden dann nicht mehr gefragt. Schon angemeldete Geräte bekommen weiter Nachrichten.' : 'Alle Nutzer werden beim nächsten Öffnen gefragt. Freischalten?')) pushMach('pFrei', () => speicherePush({ ...push, frei: !push.frei })); };
  async function neuesPaar() {
    const p = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    return { oeffentlich: zu64(await crypto.subtle.exportKey('raw', p.publicKey)), geheim: (await crypto.subtle.exportKey('jwk', p.privateKey)).d };
  }
  const zeigeGeheim = g => { $('pGeheim').value = g; $('pGeheimTeil').hidden = false; };
  $('pLos').onclick = () => pushMach('pLos', async () => {
    const token = $('pToken').value.trim(); if (!/^github_pat_\w{20,}$/.test(token)) throw fehler('Das ist kein eingeschränkter GitHub-Schlüssel. Er beginnt mit github_pat_.'); if (token === lies('pat')) throw fehler('Das ist dein Schlüssel zum Verwalten. Erstelle einen eigenen, der nur kkh-aufnahmen-geraete ändern darf.');
    // Alle mit Zugang können diesen Schlüssel benutzen: Darf er auch die Aufnahmen ändern, ist er zu mächtig. Die falsche Prüfsumme verhindert, dass hier wirklich etwas gespeichert wird
    const zuViel = await hole(INHALT + 'README.md', { method: 'PUT', headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' }, body: JSON.stringify({ message: 'Aktualisiert', content: btoa('x'), sha: '0'.repeat(40) }) });
    if (zuViel.status === 401) throw fehler('GitHub kennt diesen Schlüssel nicht. Bitte noch einmal kopieren.'); if (![403, 404].includes(zuViel.status)) throw fehler('Dieser Schlüssel darf auch die Aufnahmen ändern. Wähle bei GitHub nur kkh-aufnahmen-geraete aus.');
    if (!(await legeDatei(GERAETE + 'pruefung.txt', token, () => 'Eingerichtet ' + new Date().toISOString())).ok) throw fehler('Der Schlüssel darf in kkh-aufnahmen-geraete nicht schreiben. Er braucht „Contents: Read and write“.');
    const p = push ? null : await neuesPaar(); await speicherePush({ frei: false, ...push, token, ...(p && { oeffentlich: p.oeffentlich }) }); $('pToken').value = ''; if (p) zeigeGeheim(p.geheim); $('pMeldung').textContent = p ? 'Fast fertig: Trage noch den geheimen Schlüssel bei GitHub ein.' : 'Schlüssel ersetzt.';
  });
  $('pNeu').onclick = () => { if (confirm('Nur nötig, wenn der geheime Schlüssel verloren ging. Alle Geräte bekommen erst wieder Nachrichten, wenn die App dort einmal geöffnet wurde. Fortfahren?')) pushMach('pNeu', async () => { const p = await neuesPaar(); await speicherePush({ ...push, oeffentlich: p.oeffentlich }); zeigeGeheim(p.geheim); }); };
  $('pGeheimKopie').onclick = async () => { try { await navigator.clipboard.writeText($('pGeheim').value); $('pGeheimKopie').textContent = 'Kopiert'; setTimeout(() => { $('pGeheimKopie').textContent = 'Kopieren'; }, 2500); } catch (e) { $('pGeheim').focus(); $('pGeheim').select(); } };
  // Einmal fragen. „Jetzt nicht“ gilt, bis es jemand in den Einstellungen ändert
  $('fPush').onsubmit = e => { e.preventDefault(); const w = document.querySelector('[name=puWahl]:checked').value; mach('puJa', 'puFehler', async () => { await schalteEin(w); $('dPush').close(); meldeKurz('Benachrichtigungen sind an.'); }); };
  $('dPush').addEventListener('close', () => { if (!pushStand().wahl) schreib('push', JSON.stringify({ wahl: 'aus' })); zeigePush(); });
  let geprueft = 0, gewarnt = false, warWeg = false, geholt = false; const dialogOffen = () => !!document.querySelector('dialog[open]');
  const warneGesperrt = () => { if (!gewarnt) { gewarnt = true; melde($('pErlaubnis').textContent); } };
  // Hat das Handy die Erlaubnis zurückgesetzt, gilt die gemerkte Auswahl weiter: gleich wieder einschalten, ohne eigene Rückfrage. Höchstens das Handy selbst fragt noch, einmal je Öffnen
  async function holeErlaubnis() {
    try {
      const e = await Notification.requestPermission(); if (e === 'denied') warneGesperrt(); if (e !== 'granted') return; warWeg = false;
      if (await nacheinander(async () => { const w = pushStand().wahl; if (!w || w === 'aus') return false; await traegtEin(w); return true; })) meldeKurz('Benachrichtigungen sind wieder an.');
    } catch (e) { /* beim nächsten Öffnen wieder */ } finally { zeigePush(); }
  }
  async function pushStart() {
    geprueft = Date.now(); const erstes = !push; try { await holePush(); } catch (e) { return; } if (erstes || !dialogOffen()) zeigePush(); /* sonst spränge eine gerade angetippte Auswahl zurück */ if (!push || !pushKann) return; const w = pushStand().wahl, weg = warWeg = ohneErlaubnis();
    if (w && w !== 'aus' && !weg) { // steht das Handy noch in der Liste? Sonst neu anmelden
      try { if (await nacheinander(() => { const jetzt = pushStand().wahl; return jetzt && jetzt !== 'aus' && traegtEin(jetzt); })) meldeKurz('Dein Handy war abgemeldet. Benachrichtigungen sind jetzt wieder an.'); } catch (e) { /* beim nächsten Öffnen wieder */ } return;
    }
    if (weg) {
      if (Notification.permission === 'denied') return warneGesperrt(); if (geholt || document.hidden) return; geholt = true;
      if (navigator.userAgentData) holeErlaubnis(); else document.addEventListener('click', () => { if (ohneErlaubnis()) holeErlaubnis(); }, { once: true, capture: true }); return; // Safari und Firefox erlauben die Anfrage nur beim Tippen
    }
    if (!w && (push.frei || verwaltet()) && Notification.permission !== 'denied' && daten.videos.length && !document.hidden && !dialogOffen()) $('dPush').showModal();
  }
  // Die installierte App bleibt oft lange im Speicher: auch beim Zurückkommen prüfen, höchstens alle 10 Minuten. Wurde die Erlaubnis gerade am Handy zurückgegeben, sofort
  document.addEventListener('visibilitychange', () => { if (!document.hidden && geprueft && (Date.now() - geprueft > 6e5 || (warWeg && Notification.permission === 'granted')) && !beschaeftigt && !dialogOffen()) pushStart(); });
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', async e => { const id = (e.data || {}).zeige; if (!id) return; gewuenscht = { video: id }; await lade(); zeigeGewuenscht(); });

  // ---------- Player-Stand merken ----------
  // Wiedergabeliste nur bei Änderung, Stelle laufend. Nur auf diesem Gerät; ändert sich allein durch Bedienung des Players.
  let ladePlayer;
  { let b = null, l = null, alt = '';
    const merkePlayer = () => {
      const z = Spieler.zustand(); if (!z) return;
      if (z.basis !== b || z.liste !== l) { b = z.basis; l = z.liste; const platz = new Map(b.map((s, i) => [s, i])); schreib('playerliste', JSON.stringify({ b, o: l.map(s => platz.get(s)), ...(z.reihe && { r: 1 }) })); }
      const s = JSON.stringify([z.nr, z.zeit, ...(z.weg.length ? [z.weg.map(x => b.indexOf(x))] : [])]); if (s !== alt) schreib('player', alt = s);
    };
    ladePlayer = (pl, stelle) => { try {
      const p = JSON.parse(pl), [nr, zeit, weg] = JSON.parse(stelle), zahl = x => Number.isInteger(x) && x >= 0;
      const gut = p.b.length && p.b.every(s => K.ID.test(s.video) && typeof s.kid === 'string' && zahl(s.t) && zahl(s.ende) && typeof s.titel === 'string') && p.o.length === p.b.length && new Set(p.o).size === p.b.length && p.o.every(i => p.b[i]) && p.b[p.o[nr]] && zahl(zeit);
      if (gut) p.b.forEach(s => { s.info = mitAnlass(s.info); }); // früher anders oder ohne Feiertag gemerkt
      if (gut) Spieler.stelleHer({ basis: p.b, liste: p.o.some((x, i) => x !== i) ? p.o.map(i => p.b[i]) : p.b, nr, zeit, reihe: !!p.r, weg: Array.isArray(weg) ? weg.map(i => p.b[i]).filter(Boolean) : [] });
    } catch (e) { /* nichts gemerkt */ } };
    if (lies('code') || verwaltet()) ladePlayer(lies('playerliste'), lies('player'));
    document.addEventListener('spieler', merkePlayer); setInterval(merkePlayer, 2000);
    addEventListener('pagehide', merkePlayer); document.addEventListener('visibilitychange', merkePlayer); }

  // ---------- Installieren ----------
  // Sicher erkennbar ist nur, ob die Seite gerade als App läuft. Android teilt den Speicher mit dem Browser, dort merkt er sich die Installation mit; am iPhone nicht.
  { const alsApp = matchMedia('(display-mode: standalone), (display-mode: minimal-ui)').matches || navigator.standalone === true, ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), android = /Android/.test(ua); let frage = null;
    const zeigeInst = () => { $('instZeile').hidden = alsApp || !(ios || android) || !!lies('installiert') || !!lies('instAus'); $('iJetzt').hidden = !frage; };
    if (alsApp) schreib('installiert', '1'); $('gInstall').hidden = alsApp; $('iAndroid').hidden = ios; $('iIos').hidden = android; zeigeInst();
    addEventListener('beforeinstallprompt', e => { e.preventDefault(); frage = e; schreib('installiert', ''); zeigeInst(); }); // kommt nur, solange nichts installiert ist
    addEventListener('appinstalled', () => { frage = null; schreib('installiert', '1'); zeigeInst(); });
    const anleitung = () => { zeigeTab('dEinst'); $('gInstall').open = true; };
    // Bietet der Browser das Installieren selbst an, geht gleich sein Fenster auf (je Ereignis nur einmal), sonst die Anleitung
    $('iLos').onclick = $('instZu').onclick = async () => { const f = frage; frage = null; zeigeInst(); if (!f) return anleitung(); try { await f.prompt(); } catch (e) { anleitung(); } };
    $('instWeg').onclick = () => { schreib('instAus', '1'); zeigeInst(); }; }
  $('fZugang').onsubmit = async e => { e.preventDefault(); const c = $('wLink').value.trim().replace(/^.*#e=/, ''); if (!K.codeGueltig(c)) { $('wFehler').textContent = 'Der Einladungslink ist unvollständig. Kopiere ihn bitte ganz.'; return; } $('wFehler').textContent = ''; $('wLink').value = ''; schreib('code', c); await lade(); zeigeGewuenscht(); };

  // ---------- Sicherung ----------
  // Datei ohne Schlüssel und Zugangscode. Wiederherstellen ergänzt nur; ein vorhandener Player-Stand bleibt.
  { const zeigeGesichert = () => document.querySelectorAll('.gesichert').forEach(p => { p.textContent = 'Zuletzt gesichert: ' + (lies('gesichert') || 'noch nie'); }); zeigeGesichert();
    $('zuSichern').onclick = () => { zeigeTab('dEinst'); $('gSichern').open = true; $('gSichern').scrollIntoView({ block: 'nearest' }); $('sichern').focus({ preventScroll: true }); };
    $('sichern').onclick = () => {
      const j = new Date(), zwei = x => String(x).padStart(2, '0'), t = [j.getFullYear(), zwei(j.getMonth() + 1), zwei(j.getDate())];
      const a = el('a'), u = URL.createObjectURL(new Blob([JSON.stringify({ kkhSicherung: 1, listen, playerliste: lies('playerliste'), player: lies('player') })], { type: 'application/json' }));
      a.href = u; a.download = 'KKH-Sicherung-' + t.join('-') + '.json'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000);
      schreib('gesichert', t.reverse().join('.')); zeigeGesichert(); $('sMeldung').textContent = 'Gesichert: ' + a.download + ', normalerweise unter „Downloads“.';
    };
    $('zurueckholen').onclick = () => { $('sDatei').value = ''; $('sDatei').click(); };
    $('sDatei').onchange = async () => {
      const f = $('sDatei').files[0]; if (!f) return; let s = null; try { if (f.size < 5e6) s = JSON.parse(await f.text()); } catch (e) { /* unten gemeldet */ }
      if (!s || s.kkhSicherung !== 1 || !Array.isArray(s.listen)) { $('sMeldung').textContent = 'Das ist keine Sicherung von KKH Aufnahmen. Es wurde nichts geändert.'; return; }
      let neu = 0, dazu = 0;
      for (const l of s.listen) {
        if (!l || typeof l.id !== 'string' || !l.id || typeof l.name !== 'string' || !Array.isArray(l.lieder)) continue;
        const lieder = l.lieder.filter(x => x && K.ID.test(x.v) && typeof x.k === 'string').map(x => ({ v: x.v, k: x.k })); let da = listen.find(x => x.id === l.id);
        if (!da) { da = { id: l.id, name: l.name.slice(0, 200), lieder: [] }; listen.push(da); neu++; }
        for (const x of lieder) if (!drin(da, x)) { da.lieder.push(x); dazu++; }
      }
      merkeListen(); if (!Spieler.zustand() && (lies('code') || verwaltet())) ladePlayer(s.playerliste, s.player); zeichne();
      $('sMeldung').textContent = neu || dazu ? 'Wiederhergestellt. Playlists neu: ' + neu + ', Lieder ergänzt: ' + dazu + '.' : 'Es war schon alles da.';
    }; }

  // ---------- Start ----------
  async function anker() {
    const h = location.hash; if (!h) return; const e = /^#e=([\w-]{43})$/.exec(h), v = /^#v=([\w.-]+)$/.exec(h), o = /^#o=([\w-]{11})\.(\d{1,6})$/.exec(h), g = /^#g=([\w-]{11})(?:\.([\w-]{1,40}))?$/.exec(h);
    history.replaceState(null, '', location.pathname); // Code nicht in der Adresse stehen lassen
    if (e) { if (verwaltet() && lies('code') && lies('code') !== e[1]) melde('Dieser Einladungslink passt nicht zu deinem Zugang und wurde ignoriert.'); else { schreib('code', e[1]); return true; } }
    if (v) try { eingang = K.sauberVorschlaege(await K.entschluessle(v[1], lies('code'))); } catch (x) { melde('Die Vorschläge lassen sich nicht lesen. Vielleicht wurde der Zugangscode geändert.'); }
    if (g) gewuenscht = { video: g[1], kid: g[2] }; // aus einer Benachrichtigung oder einem geteilten Link zu einem Eintrag
    if (o) waehle(o[1], +o[2], 'Brave wurde nicht gefunden.');
  }
  const setzeAus = l => { aus = l; neuerFilter(); schreib('filter', JSON.stringify(aus)); schreib('filterOhne', '1'); gesucht = ''; zeigen = SEITE; zeichne(); };
  $('fAlle').onclick = () => setzeAus([]); $('fNichts').onclick = () => setzeAus([...INHALTE]); $('fLieder').onclick = () => setzeAus(INHALTE.filter(x => !K.MUSIK.includes(x) || x === K.GESANG));
  const leereFilter = () => { $('zVon').value = $('zBis').value = ''; $('fehlt').checked = $('unsicher').checked = false; document.querySelector('[name=zArt][value=""]').checked = true; };
  // Trichter: Inhalte, Zeit und Sonstige zurücksetzen; das Suchwort bleibt, dafür gibt es das x. Mit der Tastatur nicht ins Leere fallen, der Knopf verschwindet ja
  $('filterWeg').onclick = e => { leereFilter(); neueSuche(); setzeAus([]); if (!e.detail) $('fText').focus(); };
  document.addEventListener('click', e => { for (const d of document.querySelectorAll('.klapp[open]')) if (!d.contains(e.target)) d.open = false; });
  // Griff am Player: runterziehen verkleinert auf eine Zeile, hochziehen vergrößert, Tippen wechselt. Das Video bleibt sichtbar, YouTube verlangt das.
  const mini = an => { $('spieler').classList.toggle('klein', an); $('sGriff').setAttribute('aria-expanded', !an); $('sGriff').setAttribute('aria-label', an ? 'Player vergrößern' : 'Player verkleinern'); schreib('klein', an ? '1' : ''); };
  mini(lies('klein') === '1');
  { let y = null, gezogen = false; const g = $('sGriff');
    g.onpointerdown = e => { y = e.clientY; gezogen = false; g.setPointerCapture(e.pointerId); };
    g.onpointermove = e => { if (y !== null && Math.abs(e.clientY - y) > 16) { mini(e.clientY > y); y = null; gezogen = true; } };
    g.onpointerup = g.onpointercancel = () => { y = null; };
    g.onclick = () => { if (!gezogen) mini(!$('spieler').classList.contains('klein')); gezogen = false; }; }
  // ---------- Im Auto ----------
  // Derselbe Player, nur bildschirmfüllend mit großen Knöpfen. Das Video bleibt dabei an seinem Platz im Dokument, sonst würde es neu laden.
  { const s = $('spieler'), an = () => document.body.classList.contains('auto');
    const setze = ja => { document.body.classList.toggle('auto', ja); s.classList.toggle('auto', ja); $('sAuto').setAttribute('aria-pressed', ja); s.classList.toggle('klein', !ja && lies('klein') === '1'); Spieler.wachbleiben(); };
    // kein Vollbild: Chrome blendet dabei unten eine Meldung über den Knöpfen ein. „Zurück“ am Handy schließt ebenso, statt die App zu verlassen
    $('sAuto').onclick = () => { if (an()) return history.back(); history.pushState({ auto: 1 }, ''); setze(true); };
    addEventListener('popstate', () => { if (an()) setze(false); }); }
  // ---------- Tippschutz ----------
  // Schwarzes Fenster über allem fängt Berührungen ab; die Musik läuft weiter. Entsperrt wird durch Nachfahren des Viertelkreises unten rechts.
  { const d = $('dSperre'); let weg = -1, hell = 0, frei = false; // weg: gefüllter Teil in Grad, -1 = kein Finger auf dem Bogen
    const fuelle = g => { $('spVoll').style.strokeDasharray = Math.max(0, g) / 90 * 100 + ' 200'; };
    const zeigeKurz = () => { d.classList.add('hell'); clearTimeout(hell); hell = setTimeout(() => { d.classList.remove('hell'); info(false); }, $('spText').hidden ? 4000 : 25000); };
    const info = an => { $('spText').hidden = !an; $('spInfo').setAttribute('aria-expanded', an); };
    $('spInfo').onclick = () => { info($('spText').hidden); zeigeKurz(); };
    const titel = () => { if (!d.open) return; for (const [ziel, quelle] of [['spTitel', 'sTitel'], ['spZeit', 'sZeit']]) if ($(ziel).textContent !== $(quelle).textContent) $(ziel).textContent = $(quelle).textContent; };
    new MutationObserver(() => titel()).observe($('sZeit'), { childList: true, characterData: true, subtree: true });
    const ort = e => { const r = $('spBogen').getBoundingClientRect(), x = r.left + 212 - e.clientX, y = r.top + 212 - e.clientY; return { grad: Math.atan2(y, x) * 180 / Math.PI, radius: Math.hypot(x, y) }; };
    const entsperre = () => { weg = -1; frei = true; if (d.open) d.close(); };
    // Chrome blendet beim Vollbild unten kurz eine Meldung ein; der Bogen sitzt deshalb höher
    $('sSperre').onclick = async () => {
      try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch (e) { /* geht auch ohne Vollbild */ }
      if (d.open) return; frei = false; fuelle(0); info(false); d.showModal(); titel(); zeigeKurz();
    };
    d.onpointerdown = e => { zeigeKurz(); const o = ort(e); if (e.isPrimary && o.grad > -14 && o.grad < 18 && o.radius > 105 && o.radius < 195) { weg = Math.max(0, o.grad); fuelle(weg); d.setPointerCapture(e.pointerId); } };
    d.onpointermove = e => { if (weg < 0 || !e.isPrimary) return; const o = ort(e);
      if (o.radius < 90 || o.radius > 215 || o.grad > weg + 30) { weg = -1; return fuelle(0); } // Bogen verlassen oder abgekürzt
      weg = Math.max(weg, o.grad); fuelle(weg); if (weg >= 84) entsperre(); };
    d.onpointerup = d.onpointercancel = () => { weg = -1; fuelle(0); };
    d.oncontextmenu = e => e.preventDefault(); d.oncancel = e => { e.preventDefault(); zeigeKurz(); };
    d.addEventListener('close', () => { if (!frei) { d.showModal(); return zeigeKurz(); } // mehrfaches „Zurück“ schließt Dialoge sonst trotzdem
      clearTimeout(hell); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); });
    $('spBogen').onclick = e => { if (e.detail === 0) entsperre(); }; // Tastatur und Vorlesehilfe
    document.addEventListener('spieler', () => setTimeout(titel)); }
  // Filterfenster endet immer über dem Player und scrollt in sich
  const passeFilter = () => { for (const f of document.querySelectorAll('.klapp[open] .klappfeld')) f.style.maxHeight = Math.max(120, $('unten').getBoundingClientRect().top - f.getBoundingClientRect().top - 8) + 'px'; };
  document.querySelectorAll('.klapp').forEach(d => d.addEventListener('toggle', () => { passeLeiste(); passeFilter(); })); addEventListener('scroll', passeFilter, { passive: true }); addEventListener('resize', passeFilter);
  new ResizeObserver(() => { document.body.style.setProperty('--unten', $('unten').offsetHeight + 'px'); passeFilter(); }).observe($('unten'));
  addEventListener('hashchange', async () => { if (!location.hash) return; const neu = await anker(); if (neu || gewuenscht) await lade(); zeigeGewuenscht(); zeigeEingang(); });
  document.querySelectorAll('[data-zu]').forEach(b => b.onclick = () => b.closest('dialog').close());
  $('q').oninput = $('fehlt').onchange = $('unsicher').onchange = () => { neueSuche(); gesucht = ''; zeigen = SEITE; zeichne(); };
  // Ganz nach oben und unten: nur beim Scrollen und nur der in Scrollrichtung, kurz danach ausgeblendet; nicht dort, wo man schon ist
  { let uhr, zuletzt = scrollY, ab = true; const hoch = $('ganzHoch'), runter = $('ganzRunter'), weg = () => { hoch.classList.remove('da'); runter.classList.remove('da'); }, bleib = () => { clearTimeout(uhr); uhr = setTimeout(weg, 1500); };
    const pruefe = nachSprung = () => {
      const platz = $('unten').getBoundingClientRect().top - leisteUnten(), seite = document.documentElement;
      if (Math.abs(scrollY - zuletzt) > 3) { ab = scrollY > zuletzt; zuletzt = scrollY; } // kleines Zittern des Fingers zählt nicht
      hoch.classList.toggle('da', !ab && scrollY > 300 && platz > 60); runter.classList.toggle('da', ab && seite.scrollHeight - innerHeight - scrollY > 300 && platz > 60); bleib();
    }; addEventListener('scroll', pruefe, { passive: true });
    hoch.onpointerdown = runter.onpointerdown = bleib; hoch.onclick = () => scrollTo(0, 0); runter.onclick = () => scrollTo(0, document.documentElement.scrollHeight); }
  for (const s of document.querySelectorAll('details:not(.klapp) > summary')) s.prepend(symbol('M6 9l6 6 6-6', 'gpfeil')); // überall derselbe Klapp-Pfeil vor dem Text
  // x zum Leeren: Tastatur bleibt, wie sie war (offen oder zu)
  $('qLeer').onpointerdown = $('qLeer').onmousedown = e => e.preventDefault();
  $('qLeer').onclick = e => { $('q').value = ''; $('q').oninput(); if (!e.detail) $('q').focus(); };
  // eine Auswahl oder ein Datum anfassen wählt die passende Zeile gleich mit
  $('zeit').addEventListener('change', e => { const art = e.target.dataset.art; if (art) document.querySelector('[name=zArt][value=' + art + ']').checked = true; neuerFilter(); gesucht = ''; zeigen = SEITE; zeichne(); });
  // Zurück in der App, auch aus dem Arbeitsspeicher, oder wieder im Netz: sofort nachsehen. Ist gerade etwas geöffnet, holt frische() es danach nach
  const zurueck = () => { if (document.hidden) return; if (beschaeftigt || document.querySelector('dialog[open]')) gesehen = 0; else lade(true); };
  document.addEventListener('visibilitychange', zurueck); addEventListener('pageshow', e => { if (e.persisted) zurueck(); }); addEventListener('online', zurueck);
  // Von Hand neu geladen: alles wieder anzeigen. Hat das Handy die App nur aus dem Speicher geworfen, bleiben die Filter. Der Player bleibt immer.
  const neuGeladen = () => { const n = performance.getEntriesByType('navigation')[0]; return !!n && n.type === 'reload' && !document.wasDiscarded; };
  if (neuGeladen()) {
    const leere = () => { $('q').value = ''; leereFilter(); };
    leere(); aus = []; schreib('filter', '[]'); schreib('filterOhne', '1'); addEventListener('DOMContentLoaded', () => { leere(); if (daten.videos.length) zeichne(); }); // der Browser trägt alte Eingaben sonst wieder ein
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  (async () => { await anker(); await lade(neuGeladen()); zeigeGewuenscht(); zeigeEingang(); await pushStart(); })();
})();
