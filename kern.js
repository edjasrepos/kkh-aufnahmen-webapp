// Reine Logik ohne Oberfläche: Links, Kapitel, Kategorien, Suche, Verschlüsselung. Läuft im Browser und in Node (Tests).
'use strict';
(function (ziel) {
  const KATEGORIEN = ['Chorlied', 'Gruppenlied', 'Kinderchor', 'Orchester', 'Weitere Lieder', 'Gemeinsamer Gesang', 'Predigt', 'Psalm/Lesung', 'Gedichte/Anspiele', 'Begrüßung/Einleitung', 'Gebet/Abschluss', 'Abendmahl/Taufe/Segnung', 'Berichte/Beiträge'];
  const MUSIK = KATEGORIEN.slice(0, 6), GESANG = 'Gemeinsamer Gesang';
  const ID = /^[\w-]{11}$/;
  // Gottesdienste nur mit Ton, ohne YouTube-Video: eigene Kennung aus dem Datum, ton20230319, der zweite am selben Tag to220230319
  const NURTON = /^(?:ton|to[2-9])(20\d\d)(\d\d)(\d\d)$/, nurTon = id => NURTON.test(id), tonId = (datum, nr) => (nr > 1 ? 'to' + nr : 'ton') + datum.replace(/-/g, '');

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
  const SPIELE = 'Gedichte/Anspiele', SPIEL = /gedicht|anspiel|theater|krippenspiel|weihnachtsspiel/i, KIND = /kinder|jungschar|sonntagsschul/i;
  const KINDERLIEDER = ['jesus lebt, er hat gesiegt']; // Bezeichnung nur „Jungschar“ oder „Kinder“, am Titel aber als Lied bekannt
  // genau eine Kategorie je Eintrag, damit An- und Abwählen im Filter eindeutig ist
  function kategorie(art) {
    const a = art.toLowerCase(), chor = /chor(?!al)/.test(a), lied = chor || /lied|gesang|singen|hymne|choral|solo|duett/.test(a);
    if (/predigt|andacht|botschaft/.test(a)) return 'Predigt';
    if (lied && /gemeinsam|gemeinde/.test(a)) return 'Gemeinsamer Gesang';
    if (!lied && SPIEL.test(a)) return SPIELE; // auch von Kindern: kein Lied, soll nicht in der Musik laufen
    if (!lied && /abendmahl|tauf|beichte|segnung|konfirmation|trauung/.test(a)) return 'Abendmahl/Taufe/Segnung';
    if (KIND.test(a) && (lied || /gruppe/.test(a))) return 'Kinderchor'; // nur Lieder; alles andere von Kindern fällt unten zu den Beiträgen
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
  // eine Schreibweise je Bezeichnung; gilt auch für schon gespeicherte Einträge
  const einheitlich = s => {
    s = s.replace(/^Chor$/, 'Chorlied').replace(/^(\d)\. Predigt$/, 'Predigt $1').replace(/^(Gemeindelied|Gemeinsames Lied|Gemeinsame Lieder)$/, 'Gemeinsamer Gesang').replace(/^Begrüßung\/Beginn$/, 'Begrüßung');
    return /^(Gemeinsamer Gesang|Abschluss|Vermeldung)\b/.test(s) ? s.replace(/\s*(?:&|\+|\bund\b)\s*/g, ' + ').replace(/, Gottesdienst Abschluss$/, ' + Abschluss').replace(/\bAbschluss Gebet\b/g, 'Abschlussgebet') : s;
  };
  // „GB 95“, „GL 102“ oder nur „95“: Nummer im Liederbuch, die Gemeinde singt
  const NUMMER = /^(?:G[BL]\.?\s*\d|\d{1,3}$)/;
  const liederbuch = (art, titel) => NUMMER.test(art) ? ['Gemeinsamer Gesang', titel ? art + ': ' + titel : art] : [art, titel];
  const glattArt = s => einheitlich(glattRoh(s)), glattRoh = s => glatt(s).replace(/^[.:]\d\d\s+/, '').replace(/\bGe\w*sam(er?|es) Ges+ang\b/gi, 'Gemeinsamer Gesang').replace(/\bAbschlus\b/g, 'Abschluss').replace(/\bJungscher\b/g, 'Jungschar').replace(/^Predigt\s*(\d)\.$/, 'Predigt $1');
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
    [art, titel] = liederbuch(glattArt(art), glattTitel(titel)); return { art, titel };
  }
  // Zeit und Text stehen in einer Zeile oder in zwei: meist erst die Zeit, sonst erst der Text
  const ZEILE = /^\s*[([]?((?:\d{1,2}:)?\d{1,3}:[0-5]\d)(?![:\d])[)\]]?\s*[-–—|:]?\s*(.*?)\s*$/;
  function kapitelAus(beschreibung) {
    const liste = [], enden = [], da = new Set(), zeilen = String(beschreibung || '').split(/\r?\n/).map(z => { const m = ZEILE.exec(z); return { t: m ? sekunden(m[1]) : null, text: m ? m[2] : z.trim() }; });
    const nackt = zeilen.map((z, i) => i).filter(i => zeilen[i].t !== null && !zeilen[i].text), voll = zeilen.filter(z => z.t !== null || z.text);
    const neben = (i, d) => { const z = voll[voll.indexOf(zeilen[i]) + d]; return z && z.t === null ? z.text : ''; }; // Leerzeilen zählen nicht
    const bekannt = s => !!s && kategorie(erkenne(s).art) !== 'Berichte/Beiträge';
    const davor = nackt.length > 0 && bekannt(neben(nackt[0], -1)) && !bekannt(neben(nackt[nackt.length - 1], 1));
    const wortZu = (z, i) => z.t === null ? '' : z.text || neben(i, davor ? -1 : 1);
    zeilen.forEach((z, i) => {
      const t = z.t, wort = wortZu(z, i); if (t !== null && !wort) enden.push(t); // eine Zeit ohne Text ist kein Eintrag, sondern das Ende des vorherigen
      if (!wort || da.has(t)) return;
      da.add(t);
      const { art, titel } = erkenne(wort);
      liste.push({ id: 'k' + t, t, art, titel, kat: kategorie(art), notiz: '' });
    });
    liste.sort((a, b) => a.t - b.t).forEach((k, i) => { const e = Math.min(...enden.filter(e => e > k.t && !(liste[i + 1] && e >= liste[i + 1].t))); if (e < Infinity) k.bis = e; });
    return liste;
  }
  const istMusik = k => MUSIK.includes(k.kat);
  // Gottesdienste nur mit Ton: Teilen nur bei Musik, Psalm/Lesung und Gedichten, nie bei Predigt, Gebet und Ähnlichem oder dem ganzen Gottesdienst (k fehlt). Bei YouTube wird nur ein Link geteilt, dort ist alles erlaubt.
  const TEILBAR = [...MUSIK, 'Psalm/Lesung', 'Gedichte/Anspiele'], darfTeilen = (id, k) => !nurTon(id) || !!k && TEILBAR.includes(k.kat);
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
    let art = text(k.art, 100), titel = text(k.titel, 200), kat = KATEGORIEN.includes(k.kat) ? k.kat : k.kat === 'Kinder' && !KIND.test(art) ? 'Kinderchor' : kategorie(art); // „Kinder“: frühere Gruppe, von Hand gewählt bleibt sie
    const q = !titel && ausAnfuehrung(art); // auch bei schon gespeicherten Einträgen; eine selbst gewählte Kategorie bleibt
    if (q) { if (kat === kategorie(art)) kat = kategorie(q.art); art = q.art; titel = q.titel; }
    [art, titel] = liederbuch(einheitlich(art), titel); if (kat === 'Berichte/Beiträge' && NUMMER.test(titel) && art === 'Gemeinsamer Gesang') kat = kategorie(art);
    if (['Berichte/Beiträge', 'Kinderchor'].includes(kat) && (kategorie(art) === SPIELE || (kategorie(art) === 'Berichte/Beiträge' && SPIEL.test(titel)))) kat = SPIELE; // z. B. Jungschar: Anspiel
    if (kat === 'Berichte/Beiträge' && KIND.test(art) && KINDERLIEDER.includes(titel.toLowerCase())) kat = 'Kinderchor';
    if (kat === 'Berichte/Beiträge' && /^(chorlied|gruppenlied|orchester|kinderchor|kinderlied|jungscharchor)$/i.test(art)) kat = kategorie(art); // Bezeichnung geändert, Gruppe war stehen geblieben
    if (kat === 'Begrüßung/Einleitung' && /^psalm\s*\d/i.test(titel)) kat = 'Psalm/Lesung'; // z. B. Begrüßung: Psalm 147
    const r = { id: k.id, t: k.t, art, titel, kat, notiz: text(k.notiz, 500) };
    // von/bis: wo es wirklich losgeht und aufhört; nur vorhanden, wenn markiert
    if (Number.isInteger(k.von) && k.von > k.t && k.von <= 359999) r.von = k.von;
    if (Number.isInteger(k.bis) && k.bis > (r.von || k.t) && k.bis <= 359999) r.bis = k.bis;
    // auto: aus einer Tabelle; unsicher: dort nicht klar erkennbar; hand: Zeit von Hand gesetzt, eine Tabelle ändert sie nicht mehr
    for (const f of ['auto', 'unsicher', 'hand']) if (k[f] === true) r[f] = true;
    return r;
  }
  function sauberVideo(v) {
    if (!v || !ID.test(v.id) || !Array.isArray(v.kapitel)) return null;
    const r = { id: v.id, titel: text(v.titel, 200), datum: /^\d{4}-\d\d-\d\d$/.test(v.datum) ? v.datum : '', dauer: Number.isInteger(v.dauer) && v.dauer > 0 ? v.dauer : 0, kapitel: v.kapitel.map(sauberKapitel).filter(Boolean).sort((a, b) => a.t - b.t) };
    // seit: Link eingestellt; fund: Kapitel gefunden, Kontrolle steht aus (Sekunden); yt: zuletzt bei YouTube gelesene Kapitel
    for (const f of ['seit', 'fund']) if (Number.isInteger(v[f]) && v[f] > 0) r[f] = v[f];
    if (v.chat === true) r.chat = true; // Link kam über den Laptop-Chat: der erstellt die Kapitel selbst, die Automatik holt keine von YouTube
    if (Array.isArray(v.yt)) r.yt = v.yt.filter(x => Array.isArray(x) && /^[\w-]{1,40}$/.test(x[0]) && Number.isInteger(x[1])).map(x => [x[0], x[1], ...liederbuch(einheitlich(text(x[2], 100)), text(x[3], 200))]);
    return r;
  }
  function sauberDaten(d) {
    if (!d || !Array.isArray(d.videos)) throw new Error('Die Daten sind beschädigt.');
    const einmal = l => [...new Map(l.filter(Boolean).map(v => [v.id, v])).values()];
    const videos = einmal(d.videos.map(sauberVideo));
    const ohne = einmal((Array.isArray(d.ohne) ? d.ohne : []).map(v => sauberVideo({ ...v, kapitel: [] }))).filter(o => !videos.some(v => v.id === o.id)).map(({ id, titel, datum, seit, chat }) => ({ id, titel, datum, ...(seit && { seit }), ...(chat && { chat }) }));
    return { v: 1, videos: videos.sort((a, b) => b.datum.localeCompare(a.datum)), ohne };
  }
  // Vorschlag: { video, kapitel: { id, t, art, titel, kat, notiz, von?, bis? } }
  function sauberVorschlaege(l) {
    return (Array.isArray(l) ? l : []).slice(0, 400).map(x => { const k = x && sauberKapitel(x.kapitel); return k && ID.test(x.video) ? { video: x.video, kapitel: k } : null; }).filter(Boolean);
  }

  // ---------- Aktualisieren aus YouTube ----------
  function ausYoutube(x) { // ein Video aus der Antwort der YouTube Data API
    const s = x.snippet || {}, m = /^P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec((x.contentDetails || {}).duration || '') || [];
    return { id: x.id, titel: s.title || '', datum: datumAus(s.title) || String(s.publishedAt || '').slice(0, 10), dauer: (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0), kapitel: kapitelAus(s.description) };
  }
  const alsYt = l => l.map(k => [k.id, k.t, k.art, k.titel]);
  const eigenesT = k => !/^k\d/.test(k.id);
  // Neue Kapitel in ein vorhandenes Video einarbeiten. Eigene Änderungen gewinnen; was unklar ist, kommt als Frage zurück.
  // Ohne gemerkten YouTube-Stand (ältere Aufnahmen) ist nicht erkennbar, was von Hand geändert wurde: dann wird mehr gefragt.
  function mische(v, neuRoh) {
    const neu = neuRoh.map(sauberKapitel).filter(Boolean), alt = !v.yt, fragen = [], frage = (art, k) => fragen.push({ video: v.id, art, kapitel: k });
    const basis = alt ? v.kapitel.filter(k => /^k\d+$/.test(k.id)).map(k => ({ id: k.id, t: +k.id.slice(1), art: k.art, titel: k.titel })) : v.yt.map(([id, t, art, titel]) => ({ id, t, art, titel }));
    const worte = k => woerter(k.art + ' ' + k.titel).join(' '), frei = new Set(basis), paar = new Map();
    const suche = passt => { for (const n of neu) { if (paar.has(n)) continue; const b = [...frei].filter(b => passt(n, b)).sort((x, y) => Math.abs(x.t - n.t) - Math.abs(y.t - n.t))[0]; if (b) { paar.set(n, b); frei.delete(b); } } };
    suche((n, b) => n.t === b.t && worte(n) === worte(b)); suche((n, b) => n.titel && worte(n) === worte(b)); suche((n, b) => n.t === b.t); suche((n, b) => worte(n) === worte(b) && Math.abs(n.t - b.t) <= 300);
    const belegt = new Set([...v.kapitel, ...basis].map(k => k.id)), stand = [];
    // Eigene Einträge (vom Laptop, aus einer Tabelle oder von Hand) nur verbessern: fehlende oder unsichere Titel, nie Zeiten oder gute Titel
    const gleich = new Map(), eigene = v.kapitel.filter(eigenesT).sort((x, y) => x.t - y.t);
    for (const n of neu) {
      const abstand = x => Math.abs(x.t - n.t); // ohne Ende gilt nur die nähere Umgebung, sonst verschwände das nächste Lied
      const x = eigene.filter(x => x.kat === n.kat && (abstand(x) <= (x.auto ? 60 : 15) || (x.bis && n.t > x.t - 120 && n.t < x.bis))).sort((x, y) => abstand(x) - abstand(y))[0]; if (x) gleich.set(n, x);
    }
    for (const x of eigene) {
      const n = neu.filter(n => gleich.get(n) === x && n.titel).sort((p, q) => Math.abs(p.t - x.t) - Math.abs(q.t - x.t))[0]; if (!n) continue;
      if (!x.titel) { x.titel = n.titel; delete x.unsicher; } else if (x.auto && x.unsicher && istMusik(x) && Math.abs(n.t - x.t) <= 60) { x.titel = n.titel; delete x.unsicher; }
    }
    for (const n of neu) {
      const b = paar.get(n);
      if (!b) {
        let id = 'k' + n.t; while (belegt.has(id)) id += 'a'; belegt.add(id); const k = { ...n, id }; stand.push(k);
        if (gleich.has(n) || v.kapitel.some(x => eigenesT(x) && Math.abs(x.t - n.t) <= (x.auto ? 60 : 15))) continue; // steht schon von Hand da
        if (alt) frage('neu', k); else v.kapitel.push(k); continue;
      }
      stand.push({ ...n, id: b.id });
      const k = v.kapitel.find(x => x.id === b.id); if (!k) continue; // von Hand gelöscht: bleibt gelöscht
      if (n.t !== b.t && k.t === b.t) { k.t = n.t; delete k.von; delete k.bis; }
      if (n.bis > k.t && !k.bis && !k.hand && k.t === n.t) k.bis = n.bis;
      if (n.art === b.art && n.titel === b.titel) continue;
      const auto = k.kat === sauberKapitel({ ...b, kat: '', notiz: '' }).kat, ganz = () => ({ ...k, art: n.art, titel: n.titel, kat: auto ? n.kat : k.kat });
      if (alt) {
        const art = woerter(n.art).join() === woerter(k.art).join();
        if (worte(n) === worte(k) || (art && k.titel && !n.titel)) continue; // nur andere Schreibweise oder Titel von Hand ergänzt
        if (art && !k.titel) k.titel = n.titel; else frage('anders', ganz());
      } else if (k.art === b.art && k.titel === b.titel) Object.assign(k, ganz());
      else if (worte(k) !== worte(n) && n.titel) frage('anders', ganz());
    }
    for (const b of frei) { // bei YouTube nicht mehr da
      const k = v.kapitel.find(x => x.id === b.id); if (!k) continue;
      if (alt) frage('weg', k); else if (k.t === b.t && k.art === b.art && k.titel === b.titel && !k.notiz) v.kapitel = v.kapitel.filter(x => x !== k);
    }
    v.kapitel.sort((a, b) => a.t - b.t); v.yt = alsYt(stand); return fragen;
  }
  // Gelesene Videos in die Daten übernehmen
  function wendeAn(d, gelesen, jetzt) {
    const erg = { gefunden: 0, geaendert: 0, fragen: [] };
    for (const n of gelesen) {
      const o = d.ohne.find(x => x.id === n.id), v = d.videos.find(x => x.id === n.id);
      if (v) {
        if (n.dauer) v.dauer = n.dauer; if (n.titel) v.titel = n.titel; if (!n.kapitel.length) continue; // nie alles leeren
        const vorher = JSON.stringify(v.kapitel); erg.fragen.push(...mische(v, n.kapitel)); if (JSON.stringify(v.kapitel) !== vorher) erg.geaendert++;
      } else if (o && n.kapitel.length) { d.ohne = d.ohne.filter(x => x !== o); const s = sauberVideo(n); d.videos.push({ ...s, yt: alsYt(s.kapitel), fund: jetzt, ...(o.seit && { seit: o.seit }) }); erg.gefunden++; }
      else if (o) { o.titel = n.titel || o.titel; o.datum = n.datum || o.datum; }
    }
    return erg;
  }
  // ---------- Tabelle mit Einträgen einlesen (YouTube bleibt unverändert) ----------
  // { kkhTabelle: 1, gottesdienste: [{ datum, id?, kapitel: [{ von: '0:25', bis: '4:43', kat, art?, titel, unsicher? }] }] }
  // Vorhandene Einträge behalten Kennung, Titel und Inhalt und bekommen nur Beginn und Ende; frühere Tabelleneinträge werden ersetzt.
  function liesTabelle(t) {
    if (!t || t.kkhTabelle !== 1 || !Array.isArray(t.gottesdienste)) return null;
    const l = t.gottesdienste.slice(0, 1000).map(g => g && Array.isArray(g.kapitel) ? { id: ID.test(g.id) ? g.id : '', datum: text(g.datum, 10), ...(/^\d{4}-\d\d-\d\d$/.test(g.richtig) && { richtig: g.richtig }), ...(g.neu === true && ID.test(g.id) && /^\d{4}-\d\d-\d\d$/.test(g.datum) && { neu: true, name: text(g.name, 200) }), ...(Number.isInteger(g.dauer) && g.dauer > 0 && { dauer: g.dauer }), kapitel: g.kapitel.slice(0, 200).map(z => {
      if (!z || !KATEGORIEN.includes(z.kat)) return null;
      const t = sekunden(text(z.von, 9)), bis = sekunden(text(z.bis, 9)); if (t === null) return null;
      const k = sauberKapitel({ id: 'a' + t, t, ...(bis !== null && { bis }), kat: z.kat, art: text(z.art, 100) || z.kat, titel: z.titel, notiz: z.notiz, auto: true, unsicher: z.unsicher === true }); if (k && z.fest === true) k.fest = true; return k; // fest: geprüfte Berichtigung, ersetzt auch Art und Titel
    }).filter(Boolean).sort((a, b) => a.t - b.t) } : null).filter(g => g && (g.kapitel.length || g.neu));
    return l.length ? l : null;
  }
  // neu: true (mit id, datum, name) legt einen noch unbekannten Gottesdienst an, auch ganz ohne Kapitel; so beginnt eine Liveübertragung
  function wendeTabelleAn(d, tabelle, jetzt) {
    const erg = { geaendert: [], fehlt: [], vorher: [] };
    for (const g of tabelle) {
      const legeAn = g.neu && ![...d.videos, ...d.ohne].some(v => v.id === g.id);
      if (legeAn) d.ohne.push({ id: g.id, titel: g.name, datum: g.datum, ...(jetzt && { seit: jetzt }) });
      if (!g.kapitel.length) { const v = [...d.videos, ...d.ohne].find(v => v.id === g.id); erg.vorher.push(legeAn ? { id: g.id, weg: true } : structuredClone(v)); v.chat = true; delete v.fund; erg.geaendert.push(v.datum); continue; } // nie vorhandene Einträge leeren
      const da = [...d.videos, ...d.ohne].filter(v => g.id ? v.id === g.id : v.datum === g.datum); if (da.length !== 1) { erg.fehlt.push(g.datum || g.id); continue; }
      let v = da[0]; erg.vorher.push(legeAn ? { id: v.id, weg: true } : structuredClone(v));
      if (d.ohne.includes(v)) { d.ohne = d.ohne.filter(x => x !== v); v = { ...v, dauer: 0, kapitel: [], yt: [] }; d.videos.push(v); }
      if (g.dauer) v.dauer = g.dauer; if (g.neu) { v.chat = true; delete v.fund; } // auch wenn der Link schon in der App stand: ab jetzt gelten die Kapitel aus dem Chat
      const alt = v.kapitel.filter(k => k.auto), fest = v.kapitel.filter(k => !k.auto), frei = new Set(fest), paar = new Map(), worte = k => woerter(k.titel).join(' ');
      const stelle = k => (/^((?:\d\.\s*)?\p{L}+\s*\d+)/u.exec(k.titel) || ['', ''])[1].replace(/\s/g, '').toLowerCase(); // Buch und Kapitel, die Verse sind oft verschieden angegeben
      const suche = passt => { for (const z of g.kapitel) { if (paar.has(z)) continue; const k = [...frei].filter(k => passt(z, k)).sort((x, y) => Math.abs(x.t - z.t) - Math.abs(y.t - z.t))[0]; if (k) { paar.set(z, k); frei.delete(k); } } };
      suche((z, k) => z.kat === k.kat && z.titel && worte(z) === worte(k) && Math.abs(z.t - k.t) <= 300); suche((z, k) => z.kat === k.kat && Math.abs(z.t - k.t) <= 120); suche((z, k) => z.kat === k.kat && z.titel && worte(z) === worte(k) && Math.abs(z.t - k.t) <= 900); suche((z, k) => z.kat === 'Predigt' && k.kat === 'Predigt' && !k.titel && Math.abs(z.t - k.t) <= 900); suche((z, k) => z.kat === 'Predigt' && k.kat === 'Predigt' && stelle(z) && stelle(z) === stelle(k) && Math.abs(z.t - k.t) <= 900); suche((z, k) => Math.abs(z.t - k.t) <= 20);
      const belegt = new Set(fest.map(k => k.id)); // Zeiten ohne Text bei YouTube markieren meist nur ein Ende: ohne Gegenstück in der Tabelle entfallen sie
      v.kapitel = fest.filter(k => !(frei.has(k) && !k.titel && !k.hand && !eigenesT(k) && (k.art === 'Gemeinsamer Gesang' || g.kapitel.some(z => z.kat === k.kat && z.titel))));
      for (const z of g.kapitel) {
        const k = paar.get(z);
        if (k && z.fest) { k.art = z.art; k.kat = z.kat; if (z.titel) k.titel = z.titel; }
        if (k) { if (!k.hand) { k.t = z.t; delete k.von; delete k.bis; if (z.bis) k.bis = z.bis; } if (!k.titel && z.titel && worte(z) !== woerter(k.art).join(' ')) { k.titel = z.titel; if ((z.kat !== k.kat && (v.yt || []).some(y => y[0] === k.id && y[2] === k.art)) || /[&+]|\bund\b/.test(k.art)) { k.art = z.art; k.kat = z.kat; } if (z.unsicher) k.unsicher = true; } continue; } // Sammelkapitel wie „Gemeinsamer Gesang & Abschluss“ werden aufgeteilt
        const a = alt.find(x => x.kat === z.kat && Math.abs(x.t - z.t) <= 60 && !belegt.has(x.id)); let id = a ? a.id : z.id; while (belegt.has(id)) id += 'a'; belegt.add(id); v.kapitel.push({ ...z, id }); // gleiche Kennung: Playlists bleiben heil
      }
      if (g.id && g.richtig) v.datum = g.richtig; // falsches Datum im Videotitel berichtigen, nur mit eindeutiger Kennung
      v.kapitel.sort((a, b) => a.t - b.t); erg.geaendert.push(v.datum);
    }
    return erg;
  }
  // Geprüfte Berichtigungen: [{ video, id, alt: { art, titel }, neu: { art?, kat?, titel?, unsicher? } }]; hat jemand den Eintrag inzwischen geändert, bleibt er
  function berichtige(d, liste) {
    const erg = { geaendert: 0, bleibt: 0, vorher: [] };
    for (const b of Array.isArray(liste) ? liste.slice(0, 5000) : []) {
      const v = b && d.videos.find(x => x.id === b.video), k = v && v.kapitel.find(x => x.id === b.id);
      if (!k || !b.alt || !b.neu || k.art !== b.alt.art || k.titel !== b.alt.titel) { erg.bleibt++; continue; }
      if (!erg.vorher.some(x => x.id === v.id)) erg.vorher.push(structuredClone(v));
      if (b.neu.art) k.art = text(b.neu.art, 100); if (KATEGORIEN.includes(b.neu.kat)) k.kat = b.neu.kat; if (b.neu.titel) k.titel = text(b.neu.titel, 200); if (b.neu.unsicher === false) delete k.unsicher; else if (b.neu.unsicher === true) k.unsicher = true; erg.geaendert++;
    }
    return erg;
  }
  // Lieder, die nur mit Nummer dastehen („GB 758 (Str. 1–3)“), bekommen den Titel, den dieselbe Nummer anderswo hat; nur wenn er sicher und eindeutig ist
  function trageTitelNach(d) {
    const form = /^(GB|GL|Песнь возрождения) (\d+)(?:: ([^(]*?))?\s*(\([^)]*\))?$/, bekannt = new Map(), erg = { geaendert: 0, vorher: [] };
    const alle = f => { for (const v of d.videos) for (const k of v.kapitel) { const m = form.exec(k.titel || ''); if (m) f(v, k, m, m[1] + ' ' + m[2]); } };
    alle((v, k, m, nr) => { if (m[3] && !k.unsicher) bekannt.set(nr, (bekannt.get(nr) || new Set()).add(m[3])); });
    alle((v, k, m, nr) => {
      const t = bekannt.get(nr); if (m[3] || !t || t.size !== 1) return;
      if (!erg.vorher.some(x => x.id === v.id)) erg.vorher.push(structuredClone(v));
      k.titel = nr + ': ' + [...t][0] + (m[4] ? ' ' + m[4] : ''); erg.geaendert++;
    });
    return erg;
  }
  // Stand vor der Tabelle zurückholen
  function nimmZurueck(d, vorher) { for (const v of vorher) { d.videos = d.videos.filter(x => x.id !== v.id); d.ohne = d.ohne.filter(x => x.id !== v.id); if (!v.weg) (Array.isArray(v.kapitel) ? d.videos : d.ohne).push(v); } return d; }
  const SCHNELL = 2.5 * 3600, LANGE = 14.5 * 86400; // erst alle 10 Minuten, dann täglich zwei Wochen lang
  const tagHier = s => new Date(s * 1000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  // auch nach dem Fund bis zum Ende der Frist: die Kapitel werden oft nach und nach eingetragen
  const schnellFaellig = (d, jetzt) => [...d.ohne, ...d.videos].filter(v => !v.chat && v.seit && jetzt - v.seit < SCHNELL).map(v => v.id);
  // täglich: noch ohne Kapitel; oder am Tag nach dem Fund einmal zur Kontrolle
  const taeglichFaellig = (d, jetzt) => [...d.ohne.filter(v => !v.chat && v.seit && jetzt - v.seit < LANGE), ...d.videos.filter(v => !v.chat && v.fund && tagHier(v.fund) < tagHier(jetzt))].map(v => v.id);
  const wartetNoch = (v, jetzt) => !!v.seit && jetzt - v.seit < LANGE;

  // ---------- Feiertage ----------
  // Nur evangelische und allgemeine, keine rein katholischen; dazu Muttertag (zweiter Sonntag im Mai, Pfingsten geht vor)
  const festtage = new Map(); // je Jahr: Datum -> Name
  function feiertag(iso) {
    if (!/^\d{4}-\d\d-\d\d$/.test(iso)) return ''; const j = +iso.slice(0, 4);
    if (!festtage.has(j)) {
      const f = {}, d = (m, t) => Date.UTC(j, m - 1, t), T = 864e5, setze = (ms, n) => { f[new Date(ms).toISOString().slice(0, 10)] = n; };
      const a = j % 19, b = Math.floor(j / 100), c = j % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), x = h + l - 7 * m + 114;
      const ostern = d(Math.floor(x / 31), x % 31 + 1), ab = (ms, tag) => ms + (tag - new Date(ms).getUTCDay() + 7) % 7 * T; // erster Wochentag ab einem Datum
      const advent = ab(d(11, 27), 0); // 1. Advent
      const gebet = ab(d(1, 7), 0); // Gebetswoche: 1. Sonntag nach Epiphanias (6. Januar) bis zum Sonntag danach (2027: 10. bis 17.)
      // Spätere Einträge gewinnen, wenn zwei auf denselben Tag fallen
      for (const [ms, n] of [[d(1, 6), 'Epiphanias'], ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => [gebet + i * T, 'Gebetswoche']), [ab(d(5, 8), 0), 'Muttertag'], [d(5, 1), 'Tag der Arbeit'], [d(10, 3), 'Tag der Deutschen Einheit'], [d(10, 31), 'Reformationstag'], [ab(d(10, 1), 0) - T, 'Erntedank'], [ab(d(10, 1), 0), 'Erntedank'], // in der Gemeinde auch am Samstag davor
       
        [advent - 11 * T, 'Buß- und Bettag'], [advent - 7 * T, 'Totensonntag'], ...[0, 1, 2, 3].map(i => [advent + i * 7 * T, (i + 1) + '. Advent']),
        [ostern - 7 * T, 'Palmsonntag'], [ostern - 3 * T, 'Gründonnerstag'], [ostern - 2 * T, 'Karfreitag'], [ostern - T, 'Karsamstag'], [ostern, 'Ostersonntag'], [ostern + T, 'Ostermontag'], [ostern + 39 * T, 'Christi Himmelfahrt'], [ostern + 49 * T, 'Pfingstsonntag'], [ostern + 50 * T, 'Pfingstmontag'],
        [d(1, 1), 'Neujahr'], [d(12, 24), 'Heiligabend'], [d(12, 25), '1. Weihnachtstag'], [d(12, 26), '2. Weihnachtstag'], [d(12, 31), 'Silvester']]) setze(ms, n);
      festtage.set(j, f);
    }
    return festtage.get(j)[iso] || '';
  }
  // Datum mit Wochentag und Anlass: „Do. 14.05.2026 · Christi Himmelfahrt · Rainer Wagner“
  const wann = v => /^\d{4}-\d\d-\d\d$/.test(v.datum || '') ? TAGE[new Date(v.datum + 'T12:00:00Z').getUTCDay()].slice(0, 2) + '. ' + v.datum.split('-').reverse().join('.') + [anlass(v)].filter(Boolean).map(x => ' · ' + x).join('') : '';
  // Anlass: Feiertag, dann was der Videotitel außer Gemeinde, Datum und „Gottesdienst“ noch sagt („Rainer Wagner“, „Jugendgottesdienst“), dann Taufe und Missionsbericht aus den Kapiteln
  const MONATE = 'Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember', TAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
  const FLOSKEL = new RegExp('^((live|gottesdienst|livestream|stream|aufnahme|übertragung|uhr|hennef|klosterkirche|kkh|der|vom|am|um|in|im|aus|' + TAGE.join('|') + '|(so|mo|di|mi|do|fr|sa)\\.?)([\\s-]+|$))*$', 'i');
  function anlass(v) {
    if (!/^\d{4}-\d\d-\d\d$/.test(v.datum || '')) return ''; const fest = feiertag(v.datum);
    const teile = (v.titel || '').normalize('NFC').replace(/klosterkirche(\s+in)?\s+hennef/gi, '|').replace(new RegExp('\\d{1,2}\\.\\s?(\\d{1,2}\\.|(' + MONATE + ')(?![a-zäöü]))\\s?(\\d{4}|\\d\\d(?!\\d))?|\\d{4}-\\d\\d-\\d\\d|\\d{1,2}[:.]\\d\\d\\s*Uhr', 'gi'), '|')
      .split(/[|,;•·()]|\s[-–—:]+\s|\s*:\s+/).map(x => x.trim().replace(/^[-–—:\s]+|[-–—:\s]+$/g, '').replace(/(\s+(vom|am|um|in|im|aus|der|den|dem))+$/i, '').replace(/\s+/g, ' ')).filter(x => !FLOSKEL.test(x));
    const nr = teile.find(x => /^\d$/.test(x)), name = fest && festRegel(fest); // „(2)“: zweiter Gottesdienst am selben Tag
    const rest = teile.filter(x => !/^\d$/.test(x)).map(x => (name ? x.replace(name, '$1') : x).replace(/^Gottesdienst\s+((mit|zur|zum|und)\s+)?/i, '').trim()).filter(x => !FLOSKEL.test(x));
    for (const k of v.kapitel || []) { const t = (k.art === k.kat ? '' : k.art) + ' ' + k.titel, n = k.kat === 'Abendmahl/Taufe/Segnung' && /\btaufe/i.test(t) ? 'Taufe' : k.kat === 'Berichte/Beiträge' && /mission/i.test(t) ? 'Missionsbericht' : ''; if (n && !rest.some(x => x.toLowerCase().includes(n.slice(0, 7).toLowerCase()))) rest.push(n); }
    return [[fest, ...new Set(rest)].filter(Boolean).join(' · '), nr && '(' + nr + ')'].filter(Boolean).join(' ');
  }
  // Zeile unter dem Datum: Feiertag und was der Titel über Ort und Datum hinaus sagt. Nennt der Titel denselben Feiertag noch einmal („Erntedankfest“, „Weihnachten“), fällt er dort weg
  const FESTNAMEN = [[/Weihnachtstag$/, '(?:\\d\\.\\s*)?Weihnacht(?:en|stag|sfest)'], [/^Heiligabend$/, 'Heiligabend|Heiliger Abend|Weihnachten'], [/^Erntedank$/, 'Erntedank(?:fest)?'], [/Himmelfahrt$/, '(?:Christi\\s*)?Himmelfahrt'], [/^Pfingst/, 'Pfingst(?:en|sonntag|montag|fest)'], [/^Oster/, 'Oster(?:n|sonntag|montag|fest)'], [/^Gebetswoche$/, '(?:Allianz)?Gebetswoche']];
  const festRegel = fest => new RegExp('(^|[^\\p{L}\\d])(?:' + (FESTNAMEN.find(([r]) => r.test(fest)) || [0, fest.replace(/\./g, '\\.')])[1] + ')(?!\\p{L})', 'giu');
  function unterzeile(v) {
    const sauber = t => t.replace(/\s+/g, ' ').replace(/^[\s,|:–-]+|[\s,|:–-]+$/g, ''), fest = feiertag(v.datum || ''), t = sauber((v.titel || '').normalize('NFC').replace(/(Klosterkirche )?Hennef/i, '').replace(/\b\d{1,2}\.\d{1,2}\.\d{2,4}\b/g, '')) || 'Gottesdienst'; if (!fest) return t;
    const ohne = sauber(t.replace(festRegel(fest), '$1').replace(/\(\s*\)/g, '')), rest = sauber(ohne.replace(/^Gottesdienst(?=\s*(?:\(\d\))?$)/, ''));
    return fest + (rest ? (/^\(\d\)$/.test(rest) ? ' ' : ', ') + rest : '');
  }
  // auch unter dem Namen des ganzen Festes zu finden; ohne Zahl, sonst träfe „Mt 3“ den 3. Advent
  const festworte = n => n.replace(/^\d\. /, '') + (/^Oster/.test(n) ? ' Ostern' : /^Pfingst/.test(n) ? ' Pfingsten' : /Weihnacht|Heiligabend/.test(n) ? ' Weihnachten' : '');

  // ---------- Benachrichtigungen ----------
  // Auswahl „tage“: jeder Tag außer dem gewöhnlichen Donnerstag. Fronleichnam und Allerheiligen stehen nicht unter den Festen der App, sind in NRW aber Feiertage
  const tagePlus = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const pushTag = (wahl, iso) => wahl === 'alle' || new Date(iso + 'T12:00:00Z').getUTCDay() !== 4 || !!feiertag(iso) || iso.slice(5) === '11-01' || feiertag(tagePlus(iso, -10)) === 'Pfingstmontag';
  const pushText = v => { const n = v.kapitel ? v.kapitel.length : 0; return { titel: 'Gottesdienst ist fertig', text: (feiertag(v.datum) || new Date(v.datum + 'T12:00:00Z').toLocaleDateString('de-DE', { weekday: 'long', timeZone: 'UTC' })) + ', ' + v.datum.split('-').reverse().join('.') + (n ? ' · ' + n + (n === 1 ? ' Eintrag' : ' Kapitel') : ''), id: v.id }; };
  // Nur vom selben Tag; bis 6 Uhr zählt noch der Vortag, falls ein Gottesdienst erst nach Mitternacht fertig wird (Silvester). Die Dauer steht erst nach dem Ende fest
  const frisch = (v, jetzt) => v.datum === tagHier(jetzt) || v.datum === tagHier(jetzt - 6 * 3600);
  const pushFertig = (d, jetzt) => d.videos.filter(v => v.dauer && v.kapitel.length && frisch(v, jetzt));
  // Ältere, die mit einer Tabelle neu in die App gekommen sind: nur für Creator. vorher: Stand vor der Tabelle. Kommen die Kapitel nach und nach (chat), steht die Dauer erst am Ende fest
  const pushAlt = (d, vorher, jetzt) => d.videos.filter(v => { const a = v.kapitel.length && !frisch(v, jetzt) && vorher.find(x => x.id === v.id); return !!a && ((a.kapitel || []).length ? !!v.chat && !a.dauer && !!v.dauer : !v.chat || !!v.dauer); });
  // Noch nicht fertig: abends bei YouTube nachfragen. Dem Laptop bleiben 4 Stunden
  const pushOffen = (d, jetzt) => [...d.ohne, ...d.videos].filter(v => frisch(v, jetzt) && !(v.dauer && v.kapitel.length) && !(v.chat && v.seit && jetzt - v.seit < 4 * 3600));

  // ---------- Suche ----------
  const falte = s => String(s).toLowerCase().replace(/ß/g, 'ss').replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const woerter = s => falte(s).split(/[^a-z0-9\u0400-\u04ff]+/).filter(Boolean); // auch kyrillisch; ё zählt wie е, й wie и
  const russisch = k => /[\u0400-\u04ff]/.test(k.titel + ' ' + (k.notiz || '')) ? 'russisch' : ''; // „russisch“ findet alles mit kyrillischem Titel oder Notiz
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
    if (!w) gemerkt.set(k, w = [...new Set(woerter([k.art, k.titel, k.notiz, k.kat, video.titel, deutsch(video.datum), festworte(feiertag(video.datum)), russisch(k)].join(' ')))]);
    return q.every(q => w.some(x => wortPasst(q, x)));
  }

  // Ähnliche Treffer: Titel mit falsch erkannten Wörtern. Anteil der Suchwörter, die passen (0 bis 1); kleine Wörter zählen wenig,
  // Zahlen müssen stimmen, mindestens ein wichtiges Wort muss im Titel stehen, zusammen oder getrennt geschrieben ist egal
  const FUELL = new Set('der die das den dem des ein eine einen einem einer und ist in im am an auf zu zum zur von vom mit o so wie ich du er sie es wir ihr mir dir mich dich uns euch bin was wer wo wann fur nicht kein keine als hat habe hast haben bei beim bist sind war wird aus nach um dass da doch nur noch auch sich sein seine seinem seinen ihn ihm ja ach oh nun denn и в во на с со к ко о об у а но не ни по за из от до для же бы что как где кто я ты он она мы вы они мне меня мои моя мое тебе тебя твои твоя твое нас нам наш вас вам его ее их это все есть'.split(' ')), AEHNLICH = 0.6;
  const buch = new Map(); // Suchwort -> Wort -> passt; dieselben Wörter kommen in vielen Einträgen vor
  const passtSchnell = (q, w) => { let m = buch.get(q); if (!m) { if (buch.size > 40) buch.clear(); buch.set(q, m = new Map()); } let x = m.get(w); if (x === undefined) m.set(w, x = wortPasst(q, w)); return x; };
  const paare = (l, i) => [i > 0 && !/^\d/.test(l[i - 1]) && l[i - 1] + l[i], i < l.length - 1 && !/^\d/.test(l[i + 1]) && l[i] + l[i + 1]].filter(p => p && p.length > 4);
  const titelwoerter = new WeakMap();
  function aehnlich(anfrage, video, k) {
    const q = Array.isArray(anfrage) ? anfrage : woerter(anfrage); if (q.length < 2) return 0;
    let t = titelwoerter.get(k); if (!t) { const l = woerter(k.titel + ' ' + (k.notiz || '')); titelwoerter.set(k, t = { l, eng: l.join('') }); }
    let da = 0, alle = 0, stark = false; const offen = [], schon = new Set();
    for (let i = 0; i < q.length; i++) {
      const x = q[i], g = FUELL.has(x) ? 0.3 : 1, zahl = /^\d+$/.test(x); if (schon.has(x)) continue; schon.add(x); alle += g; // doppelte Wörter zählen einmal
      if (t.l.some(w => passtSchnell(x, w)) || (!zahl && paare(q, i).some(p => t.eng.includes(p)))) { da += g; if (g === 1 && !zahl) stark = true; } else offen.push([x, g, zahl]);
    }
    if (!stark) return 0;
    const rest = offen.length ? woerter([k.art, k.kat, deutsch(video.datum), festworte(feiertag(video.datum || ''))].join(' ')) : [];
    for (const [x, g, zahl] of offen) if (rest.some(w => passtSchnell(x, w))) da += g; else if (zahl) return 0;
    return da / alle >= AEHNLICH ? da / alle : 0;
  }
  // Titel in Stücke [Text, weicht ab]; was erst nach dem letzten passenden Wort kommt, ist nur länger und keine Abweichung
  function abweichend(anfrage, titel) {
    const q = woerter(anfrage), eng = q.join(''), teile = String(titel).split(/([^\p{L}\p{N}\p{M}]+)/u), l = teile.map((x, i) => i % 2 ? '' : woerter(x).join('')), w = l.filter(Boolean);
    let n = -1; const gut = l.map(x => { if (!x) return true; n++; return /^(\d+|gb|gl)$/.test(x) || q.some(y => passtSchnell(y, x)) || paare(w, n).some(p => eng.includes(p)) || (x.length > 4 && eng.includes(x)); });
    let ende = -1; l.forEach((x, i) => { if (x && gut[i]) ende = i; });
    return teile.map((x, i) => [x, i < ende && !gut[i]]).filter(([x]) => x);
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

  // ---------- Tonspeicher (Cloudflare R2, Schnittstelle S3) ----------
  // Unterschriebene Adresse (AWS Signature V4), gilt sek Sekunden. z: { host, id, geheim }; kopf: Kopfzeilen, die genau so mitgeschickt werden müssen
  async function signiere(z, pfad, { methode = 'GET', sek = 43200, kopf = {}, ms = Date.now(), region = 'auto', dazu = [] } = {}) {
    const roh = t => new TextEncoder().encode(t), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), q = t => encodeURIComponent(t).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
    const hmac = async (k, t) => new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', k, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), roh(t)));
    const zeit = new Date(ms).toISOString().replace(/[-:]|\.\d+/g, ''), tag = zeit.slice(0, 8), bereich = [tag, region, 's3', 'aws4_request'].join('/'), k = Object.entries({ host: z.host, ...kopf }).sort((a, b) => a[0] < b[0] ? -1 : 1), namen = k.map(x => x[0]).join(';');
    const weg = '/' + pfad.split('/').map(q).join('/'), frage = [['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'], ['X-Amz-Credential', z.id + '/' + bereich], ['X-Amz-Date', zeit], ['X-Amz-Expires', String(sek)], ['X-Amz-SignedHeaders', namen], ...dazu].map(([a, b]) => a + '=' + q(b)).join('&');
    const text = [methode, weg, frage, ...k.map(([a, b]) => a + ':' + b), '', namen, 'UNSIGNED-PAYLOAD'].join('\n'), an = ['AWS4-HMAC-SHA256', zeit, bereich, hex(await crypto.subtle.digest('SHA-256', roh(text)))].join('\n');
    let s = roh('AWS4' + z.geheim); for (const t of [tag, region, 's3', 'aws4_request', an]) s = await hmac(s, t);
    return 'https://' + z.host + weg + '?' + frage + '&X-Amz-Signature=' + hex(s);
  }
  // Name der verschickten Datei: „2023-03-19 Laetare - GL 7 - Titel.m4a“, ohne Zeichen, die Windows nicht erlaubt
  const dateiname = (v, titel) => (v.datum + ' ' + anlass(v) + ' - ' + titel).normalize('NFC').replace(/:\s*/g, ' - ').replace(/[\\/*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120).replace(/[. ]+$/, '') + '.m4a';
  const TON = 'kkh-aufnahmen', tonDatei = id => TON + '/' + id + '.m4a';

  // ---------- Einklappen ----------
  // Fasst einen Gottesdienst zu Gruppen zusammen: [{ art, von, bis }], bei Predigten auch nr, mehrere, stelle, mit Stellen in der nach Zeit sortierten Liste. Wird nie gespeichert.
  // Vortragslieder, Grüße, Bekanntmachungen und Berichte kommen nie in eine Gruppe, sie sollen immer zu sehen sein.
  const KURZ_ART = { 'Gemeinsamer Gesang': 'g', Predigt: 'P', 'Psalm/Lesung': 'p', 'Gedichte/Anspiele': 'd', 'Begrüßung/Einleitung': 'b', 'Gebet/Abschluss': 'a', 'Abendmahl/Taufe/Segnung': 'T' };
  const NEUIGKEIT = /gruß|grüße|bekanntmach|vermeldung|ansage|hinweis|bericht|einladung/i; // steckt auch unter „Gebet/Abschluss“ oder „Begrüßung“
  const liedName = k => { const m = /^(GB|GL)\s?(\d+)/.exec(k.titel); return m ? m[1] + m[2] : k.titel.replace(/\s*\(.*/, '').toLowerCase(); };
  const ohneNummer = s => String(s || '').replace(/^(?:\d+\. Predigt|Predigt \d+)\s*:\s*/, ''); // die Nummer steht im Titel, hier zählt nur die Bibelstelle
  function gruppen(l) {
    const worte = k => k.art + ' | ' + k.titel, s = l.map(k => k.kat !== GESANG && k.kat !== 'Predigt' && NEUIGKEIT.test(worte(k)) ? 'x' : KURZ_ART[k.kat] || 'x').join(''), n = l.length, belegt = Array(n).fill(false), erg = [];
    const frei = (i, arten) => i >= 0 && i < n && !belegt[i] && arten.includes(s[i]);
    const setze = (art, von, bis, mehr) => { if (bis <= von) return; for (let i = von; i <= bis; i++) belegt[i] = true; erg.push({ art, von, bis, ...mehr }); };
    const erste = s.indexOf('P'), letzte = s.lastIndexOf('P');
    // Abschluss: Schlussgebet nach der letzten Predigt, ein gemeinsames Lied davor, alles danach
    for (let i = n - 1; i > letzte; i--) if (s[i] === 'a' && /schlussgebet|vaterunser.*segen/i.test(worte(l[i]))) { let a = i, b = i; if (frei(a - 1, 'g')) a--; while (frei(b + 1, 'ga')) b++; setze('Abschluss', a, b); break; }
    // Lied und Gebet direkt vor einer Predigt (docs/PLAN-GRUPPEN.md). Vor der ersten auch ein Lied ohne Gebet, wenn es gleich danach weitergeht.
    const weiter = i => i === erste && s[i + 1] === 'g' && !!l[i + 1].titel && i > 0 && !!l[i - 1].titel && liedName(l[i - 1]) === liedName(l[i + 1]);
    const vorlauf = (i, ab) => { let a = i; while (a - 1 > ab && frei(a - 1, 'a')) a--; if ((a < i || weiter(i)) && a - 1 > ab && frei(a - 1, 'g')) a--; return a; };
    // Einleitung: ab Psalm oder Gebet bis vor die erste Predigt (samt Lied und Gebet davor) oder das erste Vortragslied
    { const i = s.search(/[pa]/); if (i >= 0 && i < erste) { let a = i, b = i; while (frei(a - 1, 'b')) a--; while (frei(b + 1, 'pabg')) b++; if (/[pa].*[pa]/.test(s.slice(a, b + 1))) { const v = vorlauf(erste, a); if (b === erste - 1 && s[v] === 'g' && !l.slice(v, erste).some(k => /glaubensbekenntnis/i.test(worte(k)))) b = v - 1; setze('Einleitung', a, b); } } }
    // Predigt: mit Fortsetzungen, Lied und Gebet davor und danach; stehen zwei Predigten ohne Vortrag nebeneinander, gehört das letzte „Lied, Gebet“ zur nächsten
    const bloecke = [];
    for (let i = 0; i < n; i++) if (s[i] === 'P') { let e = i; for (;;) { let j = e + 1; while (frei(j, 'ga')) j++; if (j > e + 1 && s[j] === 'P' && /Fortsetzung/i.test(l[j].titel)) e = j; else break; } bloecke.push([i, e]); i = e; }
    bloecke.forEach(([i, e], nr) => {
      const a = vorlauf(i, -1); let r = e + 1, b = e, lieder = 0; while (frei(r, 'ga')) r++; if (s[r] === 'P') r = vorlauf(r, e);
      for (let j = e + 1; j < r; j++) if (s[j] === 'g') lieder++; else if (lieder <= 2) b = j;
      const davor = l.slice(Math.max(0, a - 1), i).filter(k => k.kat === GESANG && k.titel).map(liedName);
      if (b === e && r > e + 1 && s[e + 1] === 'g' && davor.includes(liedName(l[e + 1]))) b++; // letzte Strophen desselben Liedes
      setze('Predigt', a, b, { nr: nr + 1, mehrere: bloecke.length > 1, stelle: ohneNummer(l[i].titel) });
    });
    // Abendmahl oder Beichte mit den gemeinsamen Liedern dazu
    for (let i = 0; i < n; i++) if (frei(i, 'T') && /abendmahl|beichte/i.test(worte(l[i]))) { let a = i, b = i; while (frei(a - 1, 'gaT')) a--; while (frei(b + 1, 'gaT')) b++; setze(l.slice(a, b + 1).some(k => /abendmahl/i.test(worte(k))) ? 'Abendmahl' : 'Beichte', a, b); }
    // Übriges: gemeinsame Lieder oder Gedichte direkt hintereinander
    for (let i = 0; i < n; i++) if (frei(i, 'gd')) { let b = i; while (frei(b + 1, s[i])) b++; setze(l[i].kat, i, b); i = b; }
    return erg.sort((x, y) => x.von - y.von);
  }

  const K = { nurTon, tonId, tonDatei, dateiname, signiere, pushTag, pushText, pushFertig, pushAlt, pushOffen, gruppen, ohneNummer, liesTabelle, wendeTabelleAn, berichtige, trageTitelNach, nimmZurueck, KATEGORIEN, MUSIK, GESANG, istMusik, darfTeilen, ID, videoIds, ytLink, YT_APP, intent, erkenne, zeit, sekunden, datumAus, feiertag, anlass, wann, unterzeile, kategorie, kapitelAus, titelFehlt, pruefliste, sauberKapitel, sauberVideo, sauberDaten, sauberVorschlaege, ausYoutube, alsYt, mische, wendeAn, schnellFaellig, taeglichFaellig, tagHier, wartetNoch, passt, aehnlich, abweichend, woerter, neuerCode, codeGueltig, verschluessle, entschluessle };
  if (typeof module !== 'undefined') module.exports = K; else ziel.Kern = K;
})(typeof self !== 'undefined' ? self : this);
