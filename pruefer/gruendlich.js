// Durchlauf 2, ohne Claude: macht aus den Liedern von Durchlauf 1 den ganzen Gottesdienst. Rechnet nichts doppelt: Pegel, gelesene Folien, Lieder und Gehörtes kommen aus arbeit/ID/einzelheiten.json.
// Reihenfolge: Folien (Bibeltext = Predigt), Pausen (Grenzen, lange Ruhe fällt weg), üblicher Ablauf, zuletzt kurz hören, und nur wo Art oder Titel unklar sind.
// node gruendlich.js nachrechnen DATEI   vergleicht mit fertigen Kapiteln (schnell-holen.sh), nie bei GitHub: nennt Titel und Zeiten
'use strict';
const fs = require('node:fs'), K = require('../kern.js'), S = require('./schnell.js');
const JE = S.JE, GEBET = 'Gebet/Abschluss', BEITRAG = 'Berichte/Beiträge', ANFANG = 'Begrüßung/Einleitung', LESUNG = 'Psalm/Lesung', GEDICHT = 'Gedichte/Anspiele';
const RUHE = 15, KURZ = 8, ZWISCHEN = 45, PREDIGT = 420, HOERE = 45; // Sekunden: so lange Ruhe fällt heraus; kürzere Reste zählen nicht; so kurz ist zwischen Liedern meist nur eine Ansage; ab hier wohl Predigt; so viel wird je Stelle gehört

// ---------- Bibelstelle auf der Folie ----------
const BUECHER = ['1. Mose', '2. Mose', '3. Mose', '4. Mose', '5. Mose', 'Josua', 'Richter', 'Ruth', '1. Samuel', '2. Samuel', '1. Könige', '2. Könige', '1. Chronik', '2. Chronik', 'Esra', 'Nehemia', 'Esther', 'Hiob', 'Psalm', 'Sprüche', 'Prediger', 'Hohelied', 'Jesaja', 'Jeremia', 'Klagelieder', 'Hesekiel', 'Daniel', 'Hosea', 'Joel', 'Amos', 'Obadja', 'Jona', 'Micha', 'Nahum', 'Habakuk', 'Zephanja', 'Haggai', 'Sacharja', 'Maleachi',
  'Matthäus', 'Markus', 'Lukas', 'Johannes', 'Apostelgeschichte', 'Römer', '1. Korinther', '2. Korinther', 'Galater', 'Epheser', 'Philipper', 'Kolosser', '1. Thessalonicher', '2. Thessalonicher', '1. Timotheus', '2. Timotheus', 'Titus', 'Philemon', '1. Petrus', '2. Petrus', '1. Johannes', '2. Johannes', '3. Johannes', 'Hebräer', 'Jakobus', 'Judas', 'Offenbarung'];
// Der erste Buchstabe fehlt manchmal (Schmuckschrift). Bücher mit Zahl zuerst, sonst würde „1. Johannes“ zu „Johannes“
const MUSTER = [...BUECHER].sort((a, b) => /^\d/.test(b) - /^\d/.test(a)).map(b => { const [, n, name] = /^(?:(\d)\. )?(.+)$/.exec(b); return [b, new RegExp((n ? '(?<!\\d)' + n + '\\s?\\.?\\s*' : '(?<![\\p{L}])') + name[0] + '?' + name.slice(1) + (name === 'Psalm' ? 's?' : '') + '\\s+(\\d{1,3})\\s*[,.: ]\\s*(\\d{1,3})(?:\\s*[-–]\\s*(\\d{1,3})?(?:\\s*,\\s*(\\d{1,3}))?)?', 'iu')]; });
// Versnummern kleben am Text: „12Ihr Lieben“, „13sondern“
const verse = t => [...String(t).matchAll(/(?<![\d,.-])(\d{1,3})(?=\p{L}{2})/gu)].map(m => +m[1]).filter(n => n < 177);
function bibelstelle(texte) {
  for (const t of texte) for (const [buch, re] of MUSTER) {
    const m = re.exec(t); if (!m) continue; const von = +m[2], v = verse(t).filter(n => n > von && n < von + 60); let bis = m[4] ? m[3] + ', ' + m[4] : m[3]; if (!bis && /[-–]\s*$/.test(m[0]) && v.length) bis = String(Math.max(...v)); if (bis && !m[4] && +bis <= von) bis = '';
    return buch + ' ' + m[1] + ', ' + von + (m[4] ? ' - ' : bis ? '-' : '') + (bis || '');
  } return '';
}
// { bibel, titel } je Bild: Bibeltext hat viele Versnummern; einzelne Sprüche an der Wand nicht
function bibelfolie(g, d) {
  const texte = ['deu6', 'deu3'].map(n => (g && g[n]) || ''), titel = bibelstelle(texte), v = Math.max(...texte.map(t => new Set(verse(t)).size)), lang = Math.max(...texte.map(t => (t.match(/\p{L}{3,}/gu) || []).length)); if (d && K.MUSIK.includes(d.kat)) return null;
  if (titel && !titel.includes('-') && !v && !(d && d.kat === 'Predigt')) return null; // ein einzelner Spruch ohne Versnummern im Text steht auf der neutralen Folie dazwischen
  return d && d.kat === 'Predigt' || titel || v >= 3 && lang >= 40 ? { titel: titel || (d && d.titel) || '' } : null;
}

// ---------- Grenzen ----------
// Hörbare Stücke zwischen a und e (Sekunden), ohne lange Ruhe. Ein Räuspern in der Ruhe zählt nicht als Ton
function hoerbar(b, grenze, a, e) {
  const l = []; let v = null, z = 0; const auf = Math.round(a * JE), zu = Math.min(b.length, Math.round(e * JE)); let laut = [];
  for (let i = auf; i < zu; i++) if (b[i] < grenze) laut.push(i); if (!laut.length) return l;
  // nur Ton, um den herum in 6 Sekunden mindestens 0,4 Sekunden Ton sind; leise Gebete erreichen nicht mehr
  const s = new Uint32Array(zu - auf + 1); for (let i = auf; i < zu; i++) s[i - auf + 1] = s[i - auf] + (b[i] < grenze ? 1 : 0); laut = laut.filter(i => s[Math.min(zu, i + 3 * JE) - auf] - s[Math.max(auf, i - 3 * JE) - auf] >= JE * .4);
  for (const i of laut) { if (v === null) v = z = i; else if (i - z >= RUHE * JE) { l.push([v / JE, (z + 1) / JE]); v = i; } z = i; } if (v !== null) l.push([v / JE, (z + 1) / JE]); return l.filter(x => x[1] - x[0] >= KURZ);
}
// Beste Sprechpause um eine Stelle: die längste, die zwischen vor und nach endet; liefert [Ende davor, Beginn danach]
function pause(b, grenze, stelle, vor, nach) {
  let best = null, a = null; for (let i = Math.max(0, Math.round((stelle - vor - 10) * JE)); i < Math.min(b.length, (stelle + nach + 10) * JE); i++) if (b[i] >= grenze) { if (a === null) a = i; } else if (a !== null) { const n = i - a, t = i / JE; if (n >= JE * .8 && t >= stelle - vor && t <= stelle + nach && (!best || n > best.n)) best = { n, a: a / JE, e: t }; a = null; }
  return best && [best.a, best.e];
}

// ---------- Üblicher Ablauf ----------
// lieder: Kapitel aus Durchlauf 1; liefert alles dazwischen. kritisch: Art oder Titel unklar, dort wird zuletzt gehört
function ablauf(lieder, ton, folien, dauer) {
  const w = S.deutlich(ton), B = folien.filter(f => f.bibel), luecken = [], m = [...lieder].sort((x, y) => x.von - y.von); let a = 0; for (const k of [...m, { von: dauer, bis: dauer }]) { if (k.von - a > KURZ) luecken.push({ a, e: k.von, stuecke: hoerbar(ton.b, w.grenze, a, k.von) }); a = Math.max(a, k.bis); }
  const mitFolie = B.length > 0; for (const g of luecken) {
    g.predigt = []; for (const f of B) { if (f.von >= g.e - 60 || f.bis <= g.a + 20 || Math.min(f.bis, g.e) - Math.max(f.von, g.a) < 45) continue; const v = g.predigt[g.predigt.length - 1]; if (v && f.von - v.bis < 60) { v.bis = f.bis; v.titel = v.titel || f.bibel.titel; } else g.predigt.push({ von: f.von, bis: f.bis, titel: f.bibel.titel }); }
    // Kein Bibeltext, aber eine lange Rede mit Folienwechsel nach dem Gebet: Dort beginnt die Predigt
    if (mitFolie && !g.predigt.length && g.e - g.a > PREDIGT) { const f = folien.find(f => f.von >= g.a + 40 && f.von <= g.a + 300 && Math.min(f.bis, g.e) - f.von >= 240); if (f) g.predigt.push({ von: f.von, bis: f.bis, titel: '' }); }
    // Folie da: Die Predigt beginnt nach der längsten Pause um den Wechsel
    for (const p of g.predigt) { const q = p.von > g.a + 15 && pause(ton.b, w.grenze, p.von, 6, 13); p.schnitt = p.von <= g.a + 15 ? null : q || [p.von, p.von]; }
    g.teile = []; let stuecke = g.stuecke; for (const p of g.predigt) if (p.schnitt) stuecke = stuecke.flatMap(([x, y]) => p.schnitt[1] > x + 5 && p.schnitt[1] < y - 5 ? [[x, Math.max(x, Math.min(y, p.schnitt[0]))], [p.schnitt[1], y]] : [[x, y]]);
    for (const [x, y] of stuecke) { const p = g.predigt.find(p => x >= (p.schnitt ? p.schnitt[1] : g.a) - 3 && x < p.bis); g.teile.push({ von: x, bis: y, ...(p ? { predigt: true, titel: p.titel } : {}) }); }
    g.laenge = g.teile.reduce((n, t) => n + t.bis - t.von, 0);
  }
  // Lange Rede ohne Bibelfolie: Predigt, wenn sonst Predigten da sind oder keine Beiträge auf Folien; sonst unklar
  for (const g of luecken) if (!g.predigt.length) for (const t of g.teile) if (t.bis - t.von >= PREDIGT) { t.lang = true; if (mitFolie) t.predigt = true; }
  let zuletzt = -9; const erste = luecken.findIndex(g => g.teile.some(t => t.predigt || t.lang)), letzte = luecken.findLastIndex(g => g.teile.some(t => t.predigt || t.lang)), schluss = luecken.findLastIndex(g => g.laenge >= 60), r = [];
  luecken.forEach((g, i) => { let nachPredigt = false; const abstand = i - zuletzt; g.teile.forEach((t, j) => {
    const n = t.bis - t.von, neu = (kat, art, titel = '', kritisch = false) => r.push({ von: t.von, bis: t.bis, kat, art, titel, unsicher: kritisch, kritisch });
    if (g.laenge < ZWISCHEN && !t.predigt) { if (i === erste - 1 || i > schluss && i > letzte) r.push({ von: t.von, bis: t.bis, kat: i < erste ? ANFANG : BEITRAG, art: i < erste ? 'Begrüßung' : BEITRAG, titel: '', kritisch: true, nurWenn: true }); return; } // nur, wenn wirklich begrüßt oder gegrüßt wird
    if (n < 20 && !t.predigt && g.teile.length > 1 && i < schluss) return; // Reste neben anderem
    if (!t.predigt && S.unterKinder(folien, t.von, t.bis)) return r.push({ von: t.von, bis: t.bis, kat: GEDICHT, art: 'Gedichte', titel: 'Kindergedichte', unsicher: true }); // die Folie sagt genug, kein Hören
    if (!t.predigt && !t.lang && i < schluss && i > 0 && S.wechselnd({ b: ton.b, grenze: w.grenze }, t.von, t.bis)) return neu(GEDICHT, 'Gedichte', 'Gedichte', true);
    if (t.predigt) { neu('Predigt', 'Predigt', t.titel || '', !t.titel); nachPredigt = true; zuletzt = i; }
    else if (t.lang) neu(BEITRAG, BEITRAG, '', true);
    else if (i === schluss && i > letzte && n >= 60) neu(GEBET, 'Gebet', 'Schlussgebet, Vaterunser und Segen');
    else if (i > schluss && i > letzte || i > letzte && letzte >= 0) neu(BEITRAG, BEITRAG, '', true); // nach der letzten Predigt: Grüße, Bekanntmachungen, Beiträge
    else if (i < erste) n > 150 ? neu(GEBET, 'Gebet', '', true) : neu(ANFANG, 'Begrüßung', '', n > 90);
    else if (g.teile.slice(j + 1).some(x => x.predigt)) neu(GEBET, 'Gebet', '', n > 240); // vor der Predigt
    else if (nachPredigt || mitFolie && abstand === 1) neu(GEBET, 'Gebet', '', n > 200); // nach der Predigt oder zwischen zwei Liedern dazwischen
    else neu(i === erste && j === 0 ? ANFANG : BEITRAG, i === erste && j === 0 ? 'Begrüßung' : BEITRAG, '', true);
  }); }); return r;
}

// ---------- Hören: nur an kritischen Stellen, zuletzt ----------
const stellen = l => l.filter(k => k.kritisch).map(k => [Math.max(0, Math.floor(k.von) - 2), Math.min(Math.ceil(k.bis), Math.floor(k.von) + (k.kat === 'Predigt' ? 2 : 1) * HOERE)]);
const ANREDE = /\b(?:lieber|treuer|ewiger|himmlischer|geliebter|barmherziger|großer|herr|ja,? du)\b[^.?!]{0,40}\b(?:vater|jesus|jesu|gott|heiland|herr)\b|\b(?:ich|wir) (?:möchten? dir |danken? dir)|\bim namen jesu/i;
// Reime: Enden von Zeilen, die eine oder zwei Zeilen weiter gleich klingen. Zeilen trennt die Spracherkennung mit Satzzeichen
// Verglichen wird ab dem betonten Vokal, nach dem Klang: „her“ und „Mär“, „spitzen“ und „sitzen“
const klangEnde = z => { const w = K.woerter(z).pop() || '', k = w.replace(/ß/g, 'ss').replace(/äu/g, 'eu').replace(/ä|ö/g, 'e').replace(/ü|y/g, 'i').replace(/ie/g, 'i').replace(/([aeiou])h/g, '$1').replace(/(.)\1/g, '$1').replace(/ck/g, 'k').replace(/dt|d$/g, 't').replace(/b$/, 'p').replace(/g$/, 'k'), g = [...k.matchAll(/[aeiou]+/g)]; if (!g.length) return null; const l = g[g.length - 1], ab = g.length > 1 && /^e[nrsmt]{0,2}$/.test(k.slice(l.index)) ? g[g.length - 2] : l, ende = k.slice(ab.index); return ende.length >= 2 ? { w, ende } : null; };
function reime(text) {
  const z = String(text).split(/[,;.:!?\n]+/).filter(x => K.woerter(x).length >= 3).map(klangEnde); let n = 0; z.forEach((x, i) => { if (x && [1, 2].some(d => z[i + d] && z[i + d].w !== x.w && z[i + d].ende === x.ende)) n++; }); return { n, zeilen: z.length };
}
const gereimt = text => { const r = reime(text); return r.n >= 2 && r.n / r.zeilen >= .2; }; // in 184 Redestellen höchstens .13
function deuteGehoertes(k, text) {
  const t = text.replace(/\s+/g, ' ').trim(), mit = (kat, art, titel = '', unsicher = false) => ({ ...k, kat, art, titel, unsicher }); if (!t) return k;
  if (k.kat === 'Predigt') { const s = bibelstelle([t.replace(/(\d)\. (?=[A-ZÄÖÜ])/g, '$1. ').replace(/,? (?:im |das )?Kapitel /gi, ' ').replace(/,? (?:die |ab |von |den )*Verse?n? /gi, ', ').replace(/ bis (?:Vers )?(?=\d)/g, '-')]); return s ? { ...k, titel: s } : k; }
  const kopf = t.slice(0, 220), name = /Missionswerk[s]? ((?:[A-ZÄÖÜ][\p{L}-]+ ?){1,3})/u.exec(t), arbeit = /(?:Bericht|Arbeit|Dienst)[^.?!]{0,40}? ((?:im|in der|in|unter|bei) (?:den |dem )?[A-ZÄÖÜ][\p{L}-]{3,})/u.exec(t);
  if (k.kat !== 'Predigt' && (/(?<!\p{L})gedichte?(?!\p{L})/iu.test(t.slice(0, 220)) || gereimt(t))) return mit(GEDICHT, 'Gedichte', /(?<!\p{L})(?:kinder|jungschar|sonntagsschule)/iu.test(t.slice(0, 220)) ? 'Kindergedichte' : k.kat === GEDICHT ? 'Gedichte' : 'Gedicht', true); // auch Erwachsene tragen Gedichte vor
  if (/(?<!\p{L})gr(?:uß|üße|üßen)(?!\p{L})|vermeldung|bekanntmach|einladung/iu.test(t) && k.bis - k.von < 240) return mit(BEITRAG, BEITRAG, 'Grüße und Bekanntmachungen');
  if (/glauben? an gott/i.test(kopf)) return mit(GEBET, 'Gebet', 'Glaubensbekenntnis'); if (/geschehe im namen|begrüßen?\b|herzlich willkommen/i.test(kopf)) return mit(ANFANG, 'Begrüßung');
  if (name) return mit(BEITRAG, 'Missionsbeitrag', 'Missionswerk ' + name[1].trim()); if (/\bbericht/i.test(t)) return mit(BEITRAG, 'Bericht', 'Bericht' + (arbeit ? ' über die Arbeit ' + arbeit[1] : ''), !arbeit);
  if (ANREDE.test(kopf) && k.bis - k.von < 480) return mit(GEBET, 'Gebet'); if (k.kat !== GEDICHT && /mein name ist|zeugnis|erzählen/i.test(t)) return mit(BEITRAG, /zeugnis/i.test(t) ? 'Zeugnis' : BEITRAG, '', true);
  return k;
}
// hoere(von, bis) liefert [[von, bis, text], …]. Fortsetzungen derselben Predigt werden benannt
async function nachhoeren(l, hoere) {
  const r = []; for (const k of l) { if (!k.kritisch) { r.push(k); continue; } const [[a, e]] = stellen([k]); const { nurWenn, ...x } = k, y = deuteGehoertes(x, (await hoere(a, e)).map(x => x[2]).join(' ')); if (!nurWenn || y !== x && y.kat === k.kat) r.push(y); }
  const da = new Set(); return r.map(({ kritisch, ...k }) => { if (k.kat !== 'Predigt' || !k.titel) return k; const s = da.has(k.titel); da.add(k.titel); return s ? { ...k, titel: k.titel + ' (Fortsetzung)' } : k; });
}
const runde = (l, dauer) => l.map(k => ({ ...k, von: Math.floor(k.von), bis: Math.min(dauer, Math.ceil(k.bis)) })).map((k, i, alle) => alle[i + 1] && k.bis > alle[i + 1].von ? { ...k, bis: alle[i + 1].von } : k);
// d: Einzelheiten aus Durchlauf 1 { b, stet, folien, gelesen, ist (Lieder) }
// nachlesen(Folie) versucht eine unlesbare Bibelstelle noch einmal
async function gottesdienst(d, hoere, nachlesen = async () => '') {
  const folien = []; for (const f of d.folien) { const x = await S.liesBild(async (s, a) => (d.gelesen[f.bild] || {})[s + a] || '', new Map()); folien.push({ ...f, bibel: bibelfolie(d.gelesen[f.bild], x), kinder: !!(x && x.kinder) }); }
  // Derselbe einzelne Vers immer wieder ist die neutrale Folie, keine Predigt
  const einzeln = f => f.bibel && f.bibel.titel && !f.bibel.titel.includes('-') ? f.bibel.titel : '', neutral = folien.map(einzeln).filter((t, i, l) => t && l.filter(x => x === t).length >= 3); for (const f of folien) if (neutral.includes(einzeln(f))) f.bibel = null;
  for (const f of folien) if (f.bibel && !f.bibel.titel) f.bibel.titel = await nachlesen(f);
  const dauer = Math.floor(d.b.length / JE), l = ablauf(d.ist, d, folien, dauer), s = stellen(l), fertig = await nachhoeren(l, hoere);
  return { kapitel: runde([...d.ist, ...fertig].sort((a, b) => a.von - b.von), dauer), gehoert: s.reduce((n, x) => n + x[1] - x[0], 0), stellen: s.length };
}

// ---------- Vergleich ----------
const sek = x => typeof x === 'number' ? x : K.sekunden(String(x));
function vergleiche(ist, soll, ton) {
  const g = S.deutlich(ton).grenze, laut = (a, e) => { let n = 0; for (let i = Math.max(0, Math.round(a * JE)); i < Math.min(ton.b.length, e * JE); i++) if (ton.b[i] < g) n++; return n / JE; }, y = soll.filter(k => !K.istMusik(k) && k.bis).map(k => ({ ...k, a: sek(k.von), e: sek(k.bis) })), x = ist.filter(k => !K.istMusik(k)), zahl = {}, zeilen = [];
  const plus = (n, w = 1) => zahl[n] = (zahl[n] || 0) + w, w = t => K.woerter(t || '').join(' ');
  for (const k of y) {
    const da = x.filter(q => Math.min(q.bis, k.e) - Math.max(q.von, k.a) > 0).sort((p, q) => Math.min(q.bis, k.e) - Math.max(q.von, k.a) - Math.min(p.bis, k.e) + Math.max(p.von, k.a)), q = da[0]; plus(k.kat); if (laut(k.a, k.e) < 10) { plus('fast nur Ruhe'); if (!q) continue; }
    const fehlt = laut(k.a, k.e) - da.reduce((n, p) => n + laut(Math.max(p.von, k.a), Math.min(p.bis, k.e)), 0), gut = q && q.kat === k.kat, titel = q && k.titel && w(q.titel) === w(k.titel), weg = fehlt > 5;
    if (gut) plus(k.kat + ': Art richtig'); if (k.kat === 'Predigt' && titel) plus('Predigt: Titel richtig'); if (weg) plus('mehr als 5 s Ton fehlt'); if (q && Math.abs(da.map(p => p.von).sort((p, r) => p - r)[0] - k.a) <= 5) plus('Anfang auf 5 s gleich');
    if (!gut || weg || k.titel && !titel) zeilen.push(k.von + '–' + k.bis + ' ' + k.kat + ' | ' + k.titel + '  =>  ' + (q ? K.zeit(q.von) + '–' + K.zeit(q.bis) + ' ' + q.kat + ' | ' + q.titel + (q.unsicher ? ' ?' : '') : 'FEHLT') + (weg ? '  Ton fehlt: ' + Math.round(fehlt) + ' s' : ''));
  }
  for (const q of x) { if (!y.some(k => Math.min(q.bis, k.e) - Math.max(q.von, k.a) > 0)) { plus('zusätzlich'); zeilen.push('ZUSÄTZLICH ' + K.zeit(q.von) + '–' + K.zeit(q.bis) + ' ' + q.kat + ' | ' + q.titel); } if (q.unsicher) plus('unsicher'); plus('Kapitel ohne Lieder'); }
  let ruhe = 0, a = null; for (const q of x) { a = null; for (let i = q.von * JE; i <= q.bis * JE; i++) if (i < q.bis * JE && ton.b[i] >= g) { if (a === null) a = i; } else if (a !== null) { if (i - a >= RUHE * JE) ruhe++; a = null; } } plus('Ruhe ab 15 s in Kapiteln', ruhe); return { zahl, zeilen };
}
async function nachrechnen(datei) {
  const V = S.buch(''), summe = {}; for (const [i, g] of JSON.parse(fs.readFileSync(datei, 'utf8')).entries()) {
    const F = { folien: g.folien }, je = new Map(); for (const [n, t] of Object.entries(g.gelesen)) je.set(+n, await S.liesBild(async (s, a) => t[s + a] || '', V)); const ist = S.kapitel(S.lieder({ b: g.b, stet: g.stet }, S.folge(F, je)), F, je, g.text, V);
    const r = await gottesdienst({ ...g, ist }, async (a, e) => g.text.filter(t => t[1] > a && t[0] < e)), v = vergleiche(r.kapitel, g.soll, g); console.log('=== ' + i + ', gehört: ' + r.stellen + ' Stellen, ' + r.gehoert + ' s'); for (const z of v.zeilen) console.log('  ' + z); for (const [n, w] of Object.entries({ ...v.zahl, 'gehörte Sekunden': r.gehoert })) summe[n] = (summe[n] || 0) + w;
  } console.log(summe);
}
module.exports = { bibelstelle, bibelfolie, hoerbar, pause, ablauf, reime, deuteGehoertes, nachhoeren, gottesdienst, vergleiche };
if (require.main === module) nachrechnen(process.argv[3]).catch(x => { console.log('FEHLER: ' + x.stack); process.exitCode = 1; });
