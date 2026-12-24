// Reine Logik ohne Oberfläche: Links, Kapitel, Kategorien, Suche, Verschlüsselung. Läuft im Browser und in Node (Tests).
'use strict';
(function (ziel) {
  const KATEGORIEN = ['Chorlied', 'Gruppenlied', 'Kinder', 'Orchester', 'Weitere Lieder', 'Gemeinsamer Gesang', 'Predigt', 'Psalm/Lesung', 'Gedicht', 'Begrüßung/Einleitung', 'Gebet/Abschluss', 'Abendmahl/Taufe/Segnung', 'Berichte/Beiträge'];
  const MUSIK = KATEGORIEN.slice(0, 6), GESANG = 'Gemeinsamer Gesang';
  const ID = /^[\w-]{11}$/;

  // ---------- Links ----------
  function videoIds(text) {
    const r = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^\s#]*?&)?v=|live\/|embed\/|shorts\/))([\w-]{11})(?![\w-])/gi;
    return [...new Set([...String(text).matchAll(r)].map(m => m[1]))];
  }
  const ytLink = (id, t) => 'https://www.youtube.com/watch?v=' + id + (t ? '&t=' + t + 's' : '');
  // Android: Paket gezielt starten; fehlt es, öffnet der Browser die Ausweichadresse
  // YouTube über das eigene Schema: https-Links bekommt die App nur, wenn sie in Android dafür freigegeben ist
  const YT_APP = 'com.google.android.youtube';
  const intent = (id, t, paket, ausweich) => 'intent://' + ytLink(id, t).slice(8) + '#Intent;scheme=' + (paket === YT_APP ? 'vnd.youtube' : 'https') + ';action=android.intent.action.VIEW;package=' + paket + ';S.browser_fallback_url=' + encodeURIComponent(ausweich) + ';end';

  // ---------- Zeit und Datum ----------
  const zeit = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), z = x => String(x).padStart(2, '0'); return h ? h + ':' + z(m) + ':' + z(s % 60) : m + ':' + z(s % 60); };
  const sekunden = v => /^\d{1,3}(:[0-5]\d){1,2}$/.test(v) ? v.split(':').reduce((a, b) => a * 60 + +b, 0) : null;
  function datumAus(text) {
    const m = /(?:^|\D)(\d{1,2})\.\s?(\d{1,2})\.\s?(20\d\d|\d\d)(?!\d)/.exec(text || '');
    if (!m) return '';
    const j = m[3].length === 2 ? '20' + m[3] : m[3], iso = j + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'), d = new Date(iso + 'T00:00:00Z');
    return !isNaN(d) && d.toISOString().slice(0, 10) === iso ? iso : '';
  }

  // ---------- Kapitel ----------
  // genau eine Kategorie je Eintrag, damit An- und Abwählen im Filter eindeutig ist
  function kategorie(art) {
    const a = art.toLowerCase(), chor = /chor(?!al)/.test(a), lied = chor || /lied|gesang|singen|hymne|choral|solo|duett/.test(a);
    if (/predigt|andacht|botschaft/.test(a)) return 'Predigt';
    if (lied && /gemeinsam|gemeinde/.test(a)) return 'Gemeinsamer Gesang';
    if (!lied && /gedicht/.test(a)) return 'Gedicht'; // auch von Kindern: kein Lied, soll nicht in der Musik laufen
    if (!lied && /abendmahl|tauf|beichte|segnung|konfirmation|trauung/.test(a)) return 'Abendmahl/Taufe/Segnung';
    if (/kinder|jungschar|sonntagsschul/.test(a)) return 'Kinder';
    if (/orchester|bläser|posaune|instrumental|musikstück/.test(a)) return 'Orchester';
    if (chor) return 'Chorlied';
    if (/gruppe/.test(a)) return 'Gruppenlied';
    if (lied) return 'Weitere Lieder';
    if (/psalm|lesung/.test(a)) return 'Psalm/Lesung';
    if (/begrüßung|begrüssung|einleitung|beginn|anfang|eröffnung/.test(a)) return 'Begrüßung/Einleitung';
    if (/gebet|segen|abschlu|vermeldung|bekanntmachung|ansage/.test(a)) return 'Gebet/Abschluss';
    return 'Berichte/Beiträge'; // auch alles Unbekannte, z. B. nur ein Name
  }
  // Chorlied "Titel" oder Chorlied „Titel“ (Zusatz): Art und Titel trennen
  function ausAnfuehrung(s) { const m = /^([^:"„“”«»]{2,40}?)[\s,–—-]*["„“”«»]\s*([^"„“”«»]+?)\s*["„“”«»]\s*(.*)$/.exec(s); return m && { art: m[1].trim(), titel: (m[2] + ' ' + m[3]).trim() }; }
  const BUCH = /^(?:[1-5]\.?\s*)?(?:Mose|Josua|Richter|Rut|Samuel|Könige|Chronik|Esra|Nehemia|Ester|Hiob|Sprüche|Prediger|Hohelied|Jesaja|Jeremia|Klagelieder|Hesekiel|Daniel|Hosea|Joel|Amos|Obadja|Jona|Micha|Nahum|Habakuk|Zefanja|Haggai|Sacharja|Maleachi|Matthäus|Markus|Lukas|Johannes|Apostelgeschichte|Römer|Korinther|Galater|Epheser|Philipper|Kolosser|Thessalonicher|Timotheus|Titus|Philemon|Petrus|Hebräer|Jakobus|Judas|Offenbarung)\s*\d/;
  // Schreibweisen vereinheitlichen: Tippfehler, "1.Predigt", "Galater 4,21"
  const glatt = s => s.replace(/\s+/g, ' ').replace(/^(\d)\.(?=[A-ZÄÖÜ])/, '$1. ').trim();
  const glattArt = s => glatt(s).replace(/^[.:]\d\d\s+/, '').replace(/\bGe\w*sam(er?|es) Ges+ang\b/gi, 'Gemeinsamer Gesang').replace(/\bAbschlus\b/g, 'Abschluss').replace(/\bJungscher\b/g, 'Jungschar').replace(/^Predigt\s*(\d)\.$/, 'Predigt $1');
  const glattTitel = s => { s = glatt(s); return BUCH.test(s) || /^psalm\s*\d/i.test(s) ? s.replace(/(\d),(?=\d)/g, '$1, ') : s; };
  // eine Kapitelzeile ohne Zeit in Art und Titel zerlegen
  function erkenne(zeile) {
    const z = glatt(zeile), q = ausAnfuehrung(z); let m, art = z, titel = '';
    if (q) ({ art, titel } = q);
    else if ((m = /^([^:]{2,40}):(?:\s+|(?=\D))(.+)$/.exec(z))) { art = m[1]; titel = m[2]; }
    else if (/^psalm\s*\d/i.test(z)) { art = 'Psalm'; titel = z; }
    else if (BUCH.test(z)) { art = 'Predigt'; titel = z; } // nur die Bibelstelle steht da
    else if ((m = /^((?:\d\. )?Predigt(?: \d)?)\s*(\S.*)$/.exec(z)) && BUCH.test(m[2])) { art = m[1]; titel = m[2]; }
    else if ((m = /^(Gruppenlied|Chorlied|Chor) ([A-ZÄÖÜ].*\s.*)$/.exec(z))) { art = m[1]; titel = m[2]; } // Trennzeichen vergessen
    return { art: glattArt(art), titel: glattTitel(titel) };
  }
  function kapitelAus(beschreibung) {
    const liste = [], da = new Set();
    for (const zeile of String(beschreibung || '').split(/\r?\n/)) {
      const m = /^\s*[([]?((?:\d{1,2}:)?\d{1,3}:[0-5]\d)[)\]]?\s*[-–—|:]?\s*(\S.*?)\s*$/.exec(zeile);
      if (!m) continue;
      const t = sekunden(m[1]);
      if (t === null || da.has(t)) continue;
      da.add(t);
      const { art, titel } = erkenne(m[2]);
      liste.push({ id: 'k' + t, t, art, titel, kat: kategorie(art), notiz: '' });
    }
    return liste.sort((a, b) => a.t - b.t);
  }
  const istMusik = k => MUSIK.includes(k.kat);
  const titelFehlt = k => !k.titel && istMusik(k) && k.kat !== GESANG && !/gedicht|vortrag|aufführung|anspiel/i.test(k.art);

  // Übersicht aller Schreibweisen zum Durchsehen, bewusst ohne Video-IDs, Links und Notizen
  function pruefliste(d) {
    const arten = new Map(), titel = new Set(), alle = d.videos.flatMap(v => v.kapitel); let fehlt = 0;
    for (const k of alle) {
      const s = k.kat + ' | ' + k.art + (k.titel ? '' : ' | ohne Titel'), x = arten.get(s) || { n: 0, bsp: k.titel }; x.n++; arten.set(s, x); if (titelFehlt(k)) fehlt++;
      if (k.titel && /["„“”«»|:]|\s[-–—]\s|^\W|^\d+\.?\s|\d:\d\d|^.{0,2}$|.{70}/.test(k.titel) && !['Predigt', 'Psalm/Lesung'].includes(k.kat)) titel.add(k.art + ' | ' + k.titel);
    }
    return ['KKH Prüfliste', d.videos.length + ' Aufnahmen, ' + alle.length + ' Einträge, ' + fehlt + ' ohne Titel, ' + d.ohne.length + ' Videos ohne Kapitel', '', 'Anzahl | Kategorie | Bezeichnung | Beispiel',
      ...[...arten].sort((a, b) => a[0].localeCompare(b[0], 'de')).map(([s, x]) => x.n + ' | ' + s + (x.bsp ? ' | ' + x.bsp : '')), '', 'Auffällige Titel', ...titel].join('\n');
  }

  // ---------- Prüfung fremder oder geladener Daten ----------
  const text = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n) : '';
  function sauberKapitel(k) {
    if (!k || typeof k.id !== 'string' || !/^[\w-]{1,40}$/.test(k.id) || !Number.isInteger(k.t) || k.t < 0 || k.t > 359999) return null;
    let art = text(k.art, 100), titel = text(k.titel, 200), kat = KATEGORIEN.includes(k.kat) ? k.kat : kategorie(art);
    const q = !titel && ausAnfuehrung(art); // auch bei schon gespeicherten Einträgen; eine selbst gewählte Kategorie bleibt
    if (q) { if (kat === kategorie(art)) kat = kategorie(q.art); art = q.art; titel = q.titel; }
    if (kat === 'Begrüßung/Einleitung' && /^psalm\s*\d/i.test(titel)) kat = 'Psalm/Lesung'; // z. B. Begrüßung: Psalm 147
    const r = { id: k.id, t: k.t, art, titel, kat, notiz: text(k.notiz, 500) };
    // von/bis: wo es wirklich losgeht und aufhört; nur vorhanden, wenn markiert
    if (Number.isInteger(k.von) && k.von > k.t && k.von <= 359999) r.von = k.von;
    if (Number.isInteger(k.bis) && k.bis > (r.von || k.t) && k.bis <= 359999) r.bis = k.bis;
    return r;
  }
  function sauberVideo(v) {
    if (!v || !ID.test(v.id) || !Array.isArray(v.kapitel)) return null;
    return { id: v.id, titel: text(v.titel, 200), datum: /^\d{4}-\d\d-\d\d$/.test(v.datum) ? v.datum : '', dauer: Number.isInteger(v.dauer) && v.dauer > 0 ? v.dauer : 0, kapitel: v.kapitel.map(sauberKapitel).filter(Boolean).sort((a, b) => a.t - b.t) };
  }
  function sauberDaten(d) {
    if (!d || !Array.isArray(d.videos)) throw new Error('Die Daten sind beschädigt.');
    const einmal = l => [...new Map(l.filter(Boolean).map(v => [v.id, v])).values()];
    const videos = einmal(d.videos.map(sauberVideo));
    const ohne = einmal((Array.isArray(d.ohne) ? d.ohne : []).map(v => sauberVideo({ ...v, kapitel: [] }))).filter(o => !videos.some(v => v.id === o.id)).map(({ id, titel, datum }) => ({ id, titel, datum }));
    return { v: 1, videos: videos.sort((a, b) => b.datum.localeCompare(a.datum)), ohne };
  }
  // Vorschlag: { video, kapitel: { id, t, art, titel, kat, notiz, von?, bis? } }
  function sauberVorschlaege(l) {
    return (Array.isArray(l) ? l : []).slice(0, 400).map(x => { const k = x && sauberKapitel(x.kapitel); return k && ID.test(x.video) ? { video: x.video, kapitel: k } : null; }).filter(Boolean);
  }

  // ---------- Feiertage ----------
  const festtage = new Map(); // je Jahr: Datum -> Name
  function feiertag(iso) {
    if (!/^\d{4}-\d\d-\d\d$/.test(iso)) return ''; const j = +iso.slice(0, 4);
    if (!festtage.has(j)) {
      const f = {}, d = (m, t) => Date.UTC(j, m - 1, t), T = 864e5, setze = (ms, n) => { f[new Date(ms).toISOString().slice(0, 10)] = n; };
      const a = j % 19, b = Math.floor(j / 100), c = j % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), x = h + l - 7 * m + 114;
      const ostern = d(Math.floor(x / 31), x % 31 + 1), ab = (ms, tag) => ms + (tag - new Date(ms).getUTCDay() + 7) % 7 * T; // erster Wochentag ab einem Datum
      const advent = ab(d(11, 27), 0); // 1. Advent
      // Spätere Einträge gewinnen, wenn zwei auf denselben Tag fallen
      for (const [ms, n] of [[d(1, 6), 'Heilige Drei Könige'], [d(5, 1), 'Tag der Arbeit'], [d(10, 3), 'Tag der Deutschen Einheit'], [d(10, 31), 'Reformationstag'], [d(11, 1), 'Allerheiligen'], [ab(d(10, 1), 0) - T, 'Erntedank'], [ab(d(10, 1), 0), 'Erntedank'], // in der Gemeinde auch am Samstag davor
       
        [advent - 11 * T, 'Buß- und Bettag'], [advent - 7 * T, 'Totensonntag'], ...[0, 1, 2, 3].map(i => [advent + i * 7 * T, (i + 1) + '. Advent']),
        [ostern - 7 * T, 'Palmsonntag'], [ostern - 3 * T, 'Gründonnerstag'], [ostern - 2 * T, 'Karfreitag'], [ostern - T, 'Karsamstag'], [ostern, 'Ostersonntag'], [ostern + T, 'Ostermontag'], [ostern + 39 * T, 'Christi Himmelfahrt'], [ostern + 49 * T, 'Pfingstsonntag'], [ostern + 50 * T, 'Pfingstmontag'], [ostern + 60 * T, 'Fronleichnam'],
        [d(1, 1), 'Neujahr'], [d(12, 24), 'Heiligabend'], [d(12, 25), '1. Weihnachtstag'], [d(12, 26), '2. Weihnachtstag'], [d(12, 31), 'Silvester']]) setze(ms, n);
      festtage.set(j, f);
    }
    return festtage.get(j)[iso] || '';
  }
  // auch unter dem Namen des ganzen Festes zu finden; ohne Zahl, sonst träfe „Mt 3“ den 3. Advent
  const festworte = n => n.replace(/^\d\. /, '') + (/^Oster/.test(n) ? ' Ostern' : /^Pfingst/.test(n) ? ' Pfingsten' : /Weihnacht|Heiligabend/.test(n) ? ' Weihnachten' : '');

  // ---------- Suche ----------
  const falte = s => String(s).toLowerCase().replace(/ß/g, 'ss').replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const woerter = s => falte(s).split(/[^a-z0-9]+/).filter(Boolean);
  const KURZ = { mt: 'matthaus', mk: 'markus', lk: 'lukas', joh: 'johannes', apg: 'apostelgeschichte', rom: 'romer', kor: 'korinther', gal: 'galater', eph: 'epheser', phil: 'philipper', kol: 'kolosser', thess: 'thessalonicher', tim: 'timotheus', hebr: 'hebraer', jak: 'jakobus', petr: 'petrus', offb: 'offenbarung', ps: 'psalm', jes: 'jesaja', jer: 'jeremia', mo: 'mose' };
  function abstand(a, b, max) { // Tippfehler; bricht über max ab
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let v = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const n = [i];
      for (let j = 1; j <= b.length; j++) n[j] = Math.min(v[j] + 1, n[j - 1] + 1, v[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (Math.min(...n) > max) return max + 1;
      v = n;
    }
    return v[b.length];
  }
  function wortPasst(q, w) {
    if (/^\d+$/.test(q)) return w === q;
    if (w.includes(q)) return true;
    if (KURZ[q]) return w === KURZ[q];
    const max = q.length >= 9 ? 2 : q.length >= 5 ? 1 : 0;
    return max > 0 && !/^\d/.test(w) && (abstand(q, w, max) <= max || (w.length > q.length && abstand(q, w.slice(0, q.length), max) <= max));
  }
  const deutsch = iso => iso ? iso.split('-').reverse().map(x => String(+x)).join('.') + ' ' + iso.split('-').reverse().join('.') : '';
  const gemerkt = new WeakMap(); // Wörter je Eintrag nur einmal zerlegen
  function passt(anfrage, video, k) {
    const q = woerter(anfrage); if (!q.length) return true;
    let w = gemerkt.get(k);
    if (!w) gemerkt.set(k, w = [...new Set(woerter([k.art, k.titel, k.notiz, k.kat, video.titel, deutsch(video.datum), festworte(feiertag(video.datum))].join(' ')))]);
    return q.every(q => w.some(x => wortPasst(q, x)));
  }

  // ---------- Verschlüsselung (AES-GCM, 256 Bit; der Zugangscode ist der Schlüssel) ----------
  const zu64 = b => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const von64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const neuerCode = () => zu64(crypto.getRandomValues(new Uint8Array(32)));
  const codeGueltig = c => /^[\w-]{43}$/.test(c);
  const schluessel = c => crypto.subtle.importKey('raw', von64(c), 'AES-GCM', false, ['encrypt', 'decrypt']);
  // gepackt bleibt die Datei auch bei vielen hundert Videos weit unter der 1-MB-Grenze von GitHub
  const strom = async (b, s) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(s)).arrayBuffer());
  async function verschluessle(obj, code) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const g = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await schluessel(code), await strom(new TextEncoder().encode(JSON.stringify(obj)), new CompressionStream('gzip'))));
    return zu64(iv) + '.' + zu64(g);
  }
  async function entschluessle(t, code) {
    try {
      const [iv, g] = String(t).trim().split('.');
      let b = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: von64(iv) }, await schluessel(code), von64(g)));
      if (b[0] === 0x1f && b[1] === 0x8b) b = await strom(b, new DecompressionStream('gzip')); // ältere Stände sind ungepackt
      return JSON.parse(new TextDecoder().decode(b));
    } catch (e) { throw Object.assign(new Error('Der Zugangscode passt nicht zu den Daten.'), { art: 'code' }); }
  }

  const K = { KATEGORIEN, MUSIK, GESANG, istMusik, ID, videoIds, ytLink, YT_APP, intent, erkenne, zeit, sekunden, datumAus, feiertag, kategorie, kapitelAus, titelFehlt, pruefliste, sauberKapitel, sauberVideo, sauberDaten, sauberVorschlaege, passt, neuerCode, codeGueltig, verschluessle, entschluessle };
  if (typeof module !== 'undefined') module.exports = K; else ziel.Kern = K;
})(typeof self !== 'undefined' ? self : this);
