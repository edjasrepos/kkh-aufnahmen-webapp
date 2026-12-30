// Durchlauf 2, ohne Claude: macht aus den Liedern von Durchlauf 1 den ganzen Gottesdienst. Rechnet nichts doppelt: Pegel, gelesene Folien, Lieder und Gehörtes kommen aus arbeit/ID/einzelheiten.json.
// Reihenfolge: Folien (Bibeltext = Predigt), Pausen (Grenzen, lange Ruhe fällt weg), üblicher Ablauf, zuletzt kurz hören, und nur wo Art oder Titel unklar sind.
// node gruendlich.js nachrechnen DATEI   vergleicht mit fertigen Kapiteln (schnell-holen.sh), nie bei GitHub: nennt Titel und Zeiten
'use strict';
const fs = require('node:fs'), K = require('../kern.js'), S = require('./schnell.js');
const JE = S.JE, GEBET = 'Gebet/Abschluss', BEITRAG = 'Berichte/Beiträge', ANFANG = 'Begrüßung/Einleitung', LESUNG = 'Psalm/Lesung', GEDICHT = 'Gedichte/Anspiele', FEIER = 'Abendmahl/Taufe/Segnung';
const RUHE = 15, KURZ = 8, ZWISCHEN = 45, PREDIGT = 420, HOERE = 27; // Sekunden: so lange Ruhe fällt heraus; kürzere Reste zählen nicht; so kurz ist zwischen Liedern meist nur eine Ansage; ab hier wohl Predigt; so viel wird je Stelle gehört

// ---------- Bibelstelle auf der Folie ----------
const BUECHER = ['1. Mose', '2. Mose', '3. Mose', '4. Mose', '5. Mose', 'Josua', 'Richter', 'Ruth', '1. Samuel', '2. Samuel', '1. Könige', '2. Könige', '1. Chronik', '2. Chronik', 'Esra', 'Nehemia', 'Esther', 'Hiob', 'Psalm', 'Sprüche', 'Prediger', 'Hohelied', 'Jesaja', 'Jeremia', 'Klagelieder', 'Hesekiel', 'Daniel', 'Hosea', 'Joel', 'Amos', 'Obadja', 'Jona', 'Micha', 'Nahum', 'Habakuk', 'Zephanja', 'Haggai', 'Sacharja', 'Maleachi',
  'Matthäus', 'Markus', 'Lukas', 'Johannes', 'Apostelgeschichte', 'Römer', '1. Korinther', '2. Korinther', 'Galater', 'Epheser', 'Philipper', 'Kolosser', '1. Thessalonicher', '2. Thessalonicher', '1. Timotheus', '2. Timotheus', 'Titus', 'Philemon', '1. Petrus', '2. Petrus', '1. Johannes', '2. Johannes', '3. Johannes', 'Hebräer', 'Jakobus', 'Judas', 'Offenbarung'];
// Der erste Buchstabe fehlt manchmal (Schmuckschrift). Bücher mit Zahl zuerst, sonst würde „1. Johannes“ zu „Johannes“
// Mit Zahl davor genügen zwei Buchstaben: „2.Kö 13, 21 - 22“ (14.11.2021)
// Abgekürzt mit Punkt: „Apostelgesch. 8, 26-38“, „1. Kor. 10, 16“
const kurz = name => (name === 'Apostelgeschichte' ? '|Apg\\.?' : '') + (name.length < 6 ? '' : Array.from({ length: name.length - 3 }, (_, i) => '|' + name.slice(0, i + 3) + '\\.').join(''));
const MUSTER = [...BUECHER].sort((a, b) => /^\d/.test(b) - /^\d/.test(a)).map(b => { const [, n, name] = /^(?:(\d)\. )?(.+)$/.exec(b); return [b, new RegExp((n ? '(?<!\\d)' + n + '\\s?\\.?\\s*' : '(?<![\\p{L}])') + '(?:' + name[0] + '?' + name.slice(1) + (name === 'Psalm' ? 's?' : '') + kurz(name) + (n ? '|' + name.slice(0, 2) + '\\p{L}{0,3}\\.?' : '') + ')\\s+(\\d{1,3})\\s*[,.: ]\\s*(\\d{1,3})(?:\\s*[-–]\\s*(\\d{1,3})?(?:\\s*,\\s*(\\d{1,3}))?)?', 'iu')]; });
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
  const psalm = titel ? null : texte.map(t => /(?:^|\n)[^\p{L}\d\n]*Psalm (\d{1,3})[^\p{L}\d\n]*\n/u.exec(t)).find(Boolean); if (psalm && Math.max(v, ...texte.map(t => new Set([...t.matchAll(/(?<![\d,.-])(\d{1,3}) ?(?=\p{L}{2})/gu)].map(m => m[1])).size)) >= 3) return { titel: 'Psalm ' + psalm[1] }; // ganzer Psalm, ohne Verse genannt
  if (titel && !titel.includes('-') && !v && !(d && d.kat === 'Predigt')) return null; // ein einzelner Spruch ohne Versnummern im Text steht auf der neutralen Folie dazwischen
  return d && d.kat === 'Predigt' || titel || v >= 3 && lang >= 40 ? { titel: (titel || (d && d.titel) || '').replace(/^([1-5]) (?=\p{Lu})/u, '$1. ') } : null; // „1 Korinther 13“ steht manchmal ohne Punkt da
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
function pause(b, grenze, stelle, vor, nach, spaetestens = nach) { // spaetestens: so weit nach der Stelle darf die Pause beginnen
  let best = null, a = null; for (let i = Math.max(0, Math.round((stelle - vor - 10) * JE)); i < Math.min(b.length, (stelle + nach + 10) * JE); i++) if (b[i] >= grenze) { if (a === null) a = i; } else if (a !== null) { const n = i - a, t = i / JE; if (n >= JE * .8 && t >= stelle - vor && t <= stelle + nach && a / JE <= stelle + spaetestens && (!best || n > best.n)) best = { n, a: a / JE, e: t }; a = null; }
  return best && [best.a, best.e];
}

// ---------- Üblicher Ablauf ----------
const OHNE_ZAHL = /^(?:Samuel|Könige|Chronik|Korinther|Thessalonicher|Timotheus|Petrus) /; // die Zahl davor wurde nicht gelesen
// lieder: Kapitel aus Durchlauf 1; liefert alles dazwischen. kritisch: Art oder Titel unklar, dort wird zuletzt gehört
function ablauf(lieder, ton, folien, dauer, datum = '') {
  const w = S.deutlich(ton), B = folien.filter(f => f.bibel), luecken = [], m = [...lieder].sort((x, y) => x.von - y.von); let a = 0; for (const k of [...m, { von: dauer, bis: dauer }]) { if (k.von - a > KURZ) luecken.push({ a, e: k.von, stuecke: hoerbar(ton.b, w.grenze, a, k.von) }); a = Math.max(a, k.bis); }
  const mitFolie = B.length > 0; for (const g of luecken) {
    g.predigt = []; for (const f of B) { if (f.von >= g.e - 60 || f.bis <= g.a + 20 || Math.min(f.bis, g.e) - Math.max(f.von, g.a) < 45) continue; const v = g.predigt[g.predigt.length - 1]; if (v && f.von - v.bis < 60) { v.bis = f.bis; v.titel = v.titel || f.bibel.titel; } else g.predigt.push({ von: f.von, bis: f.bis, titel: f.bibel.titel }); }
    // Kurze Bibelfolie vor der ersten Predigt, mit einem Psalm oder ohne lesbare Stelle: Eröffnung mit Psalm, Gebet und Glaubensbekenntnis
    const p1 = g.predigt[0]; if (g.predigt.length === 1 && g.e - g.a <= 480 && p1.bis - p1.von <= 360 && /^(?:Psalm|$)/.test(p1.titel) && !luecken.some(x => x.e < g.a + 1 && x !== g && x.predigt && x.predigt.length) && B.some(f => f.von > g.e - 60)) { g.predigt = []; g.psalm = p1; }
    // Kein Bibeltext, aber eine lange Rede mit Folienwechsel nach dem Gebet: Dort beginnt die Predigt
    if (mitFolie && !g.predigt.length && g.e - g.a > PREDIGT) { const f = folien.find(f => !f.gedicht && !f.kinder && f.von >= g.a + 40 && f.von <= g.a + 300 && Math.min(f.bis, g.e) - f.von >= 240); if (f) g.predigt.push({ von: f.von, bis: f.bis, titel: '' }); }
    // Folie da: Die Predigt beginnt nach der längsten Pause um den Wechsel
    for (const p of g.predigt) { const q = p.von > g.a + 15 && pause(ton.b, w.grenze, p.von, 6, 13); p.schnitt = p.von <= g.a + 15 ? null : q || [p.von, p.von]; }
    // Die Bibelfolie bleibt bis zum Ende der Predigt stehen (17 von 17, höchstens 24 s länger). Spricht danach noch jemand, ist es etwas anderes: Taufe, Gebet, Einleitung
    for (const p of g.predigt) if ((p.titel || folien.some(f => f.gedicht && f.von >= p.bis - 5 && f.von - p.bis <= 60)) && p.bis < g.e - 45) { const q = pause(ton.b, w.grenze, p.bis, 28, 25, 4); if (q && hoerbar(ton.b, w.grenze, q[1], g.e).length) p.ende = q; }
    g.teile = []; let stuecke = g.stuecke; for (const p of g.predigt) if (p.schnitt) stuecke = stuecke.flatMap(([x, y]) => p.schnitt[1] > x + 5 && p.schnitt[1] < y - 5 ? [[x, Math.max(x, Math.min(y, p.schnitt[0]))], [p.schnitt[1], y]] : [[x, y]]);
    for (const p of g.predigt) if (p.ende) stuecke = stuecke.flatMap(([x, y]) => p.ende[1] > x + 60 && p.ende[1] < y - 20 ? [[x, p.ende[0]], [p.ende[1], y]] : [[x, y]]);
    const G = folien.filter(f => f.gedicht && Math.min(f.bis, g.e) - Math.max(f.von, g.a) >= 20 && !g.predigt.some(p => Math.min(f.bis, p.bis) - Math.max(f.von, p.von) > 10)); for (const f of G) for (const kante of [f.von, f.bis]) { const q = pause(ton.b, w.grenze, kante, 13, 13); if (q) stuecke = stuecke.flatMap(([x, y]) => q[1] > x + 5 && q[1] < y - 5 ? [[x, q[0]], [q[1], y]] : [[x, y]]); }
    for (const [x, y] of stuecke) { const unter = G.find(f => Math.min(f.bis, y) - Math.max(f.von, x) >= (y - x) * .6); if (unter) { g.teile.push({ von: x, bis: y, gedicht: true }); continue; } const p = g.predigt.find(p => x >= (p.schnitt ? p.schnitt[1] : g.a) - 3 && x < (p.ende ? p.ende[1] - 1 : p.bis)); g.teile.push({ von: x, bis: y, ...(p ? { predigt: true, titel: p.titel } : {}) }); }
    g.teile.forEach((t, j) => { if (t.predigt && t.bis - t.von >= 90 && t.bis - t.von <= 900 && g.teile.slice(0, j).some(v => v.predigt && v.titel === t.titel && v.bis - v.von >= PREDIGT)) t.nachsatz = true; });
    g.teile = g.teile.filter((t, j) => { const n = g.teile[j + 1]; if (!j || !t.predigt || !n || !n.nachsatz || n.titel !== t.titel || t.bis - t.von >= 90 || n.von - t.bis > 25) return true; n.von = t.von; return false; }); // der kurze Beginn davor gehört dazu
    // Die Bibelfolie blieb stehen, aber nach langer Ruhe kommt noch etwas: oft die Taufe
    g.laenge = g.teile.reduce((n, t) => n + t.bis - t.von, 0);
  }
  // Lange Rede ohne Bibelfolie: Predigt, wenn sonst Predigten da sind oder keine Beiträge auf Folien; sonst unklar
  // Ganz ohne Bibelfolien: Eine lange Rede zwischen zwei Teilen desselben Gemeindeliedes ist die Predigt
  const ohneFolien = /^\d{4}-/.test(datum || '') && new Date(datum).getUTCDay() === 4 && folien.every(f => !f.bibel && !f.kinder && !f.gedicht) && !lieder.some(k => k.quelle === 'folie'); // Donnerstag, und die Folien zeigen gar nichts (31.03.2022): zwei Predigten. Sonst kann es ein Missionsbericht sein
  const buchnummer = k => k && k.kat === K.GESANG && /^(?:GB|GL) \d+:/.test(k.titel || '') ? k.titel.split(':')[0] : '', gerahmt = g => { const j = m.findIndex(k => k.von >= g.e - 1), v = buchnummer(m[j - 1]); return j > 0 && !!v && v === buchnummer(m[j]); };
  for (const g of luecken) if (!g.predigt.length) for (const t of g.teile) if (t.bis - t.von >= PREDIGT) { t.lang = true; if (mitFolie || gerahmt(g) || ohneFolien && t.bis - t.von >= 900) t.predigt = true; }
  // Nach dem Gottesdienst: Beginnt eine lange Rede ohne Bibelfolie mehr als 85 Minuten nach der ersten Predigt, ist es ein Bericht (das Schlussgebet kommt sonst nach 79 bis 93 Minuten)
  const beginn = luecken.flatMap(g => g.teile).find(t => t.predigt || t.lang); let danach = luecken.length; luecken.forEach((g, i) => { for (const t of g.teile) if (t.lang && beginn && t.von - beginn.von > 5100) { delete t.predigt; delete t.lang; t.bericht = true; danach = Math.min(danach, i); } });
  // Beichte: rund 2:20 Rede zwischen zwei kurzen Versen, bald nach einer Predigt. Dann folgt später das Abendmahl
  const kurzvers = k => k && k.bis - k.von <= 65; let beichte = -1; luecken.forEach((g, i) => { const vor = m[m.findIndex(k => k.von >= g.e - 1) - 1], nach = m.find(k => k.von >= g.e - 1), t = g.teile.length === 1 && g.teile[0]; if (beichte < 0 && t && vor && vor.beichteDanach) { beichte = i; delete t.lang; t.beichte = vor.beichteDanach; } else if (beichte < 0 && t && !t.predigt && t.bis - t.von >= 95 && t.bis - t.von <= 175 && kurzvers(vor) && kurzvers(nach) && luecken[i - 1] && luecken[i - 1].teile.some(x => x.predigt || x.lang)) { beichte = i; t.beichte = true; } });
  let zuletzt = -9; const erste = luecken.findIndex(g => g.teile.some(t => t.predigt || t.lang)), letzte = luecken.findLastIndex(g => g.teile.some(t => t.predigt || t.lang)), r = [];
  // Vor dem kurzen Schlussvers kommt das Schlussgebet (410 von 425); was danach kommt, sind Grüße oder das Tischgebet
  const letztes = m[m.length - 1], vorVers = letztes && letztes.bis - letztes.von <= 95 ? luecken.findLastIndex((g, i) => i > letzte && i < danach && Math.abs(g.e - letztes.von) < 1 && g.laenge >= 60) : -1, schluss = vorVers >= 0 ? vorVers : luecken.findLastIndex((g, i) => i < danach && g.laenge >= 60), laut = g => { let n = 0; for (let x = Math.round(g.a * JE); x < Math.min(ton.b.length, g.e * JE); x++) if (ton.b[x] < w.grenze) n++; return n / JE; };
  // Stilles Gebet nach dem Lied hinter der ersten Predigt: rund 2 bis 3 Minuten, davon höchstens 25 Sekunden Geräusche (14 von 14)
  luecken.forEach((g, i) => { const v = luecken[i - 1]; g.still = i > erste && i < letzte && g.e - g.a >= 115 && g.e - g.a <= 200 && v && v.teile.some(t => t.predigt || t.lang) && laut(g) <= 25; });
  luecken.forEach((g, i) => { if (g.still) return r.push({ von: g.a, bis: g.e, kat: GEBET, art: 'Gebet', titel: '', unsicher: true }); let nachPredigt = false; const abstand = i - zuletzt; g.teile.forEach((t, j) => {
    const n = t.bis - t.von, neu = (kat, art, titel = '', kritisch = false) => r.push({ von: t.von, bis: t.bis, kat, art, titel, unsicher: kritisch, kritisch });
    if (g.laenge < ZWISCHEN && !t.predigt) { if (i === erste - 1 || i > schluss && i > letzte) r.push({ von: t.von, bis: t.bis, kat: i < erste ? ANFANG : BEITRAG, art: i < erste ? 'Begrüßung' : BEITRAG, titel: '', kritisch: true, nurWenn: true }); return; } // nur, wenn wirklich begrüßt oder gegrüßt wird
    if (n < 20 && !t.predigt && g.teile.length > 1 && i < schluss) return; // Reste neben anderem
    if (t.gedicht) return r.push({ von: t.von, bis: t.bis, kat: GEDICHT, art: 'Gedichte', titel: 'Gedicht' }); // so steht es auf der Folie; auch ein Gedicht spricht zu Gott; gehört würde daraus ein Gebet
    if (!t.predigt && S.unterKinder(folien, t.von, t.bis)) return r.push({ von: t.von, bis: t.bis, kat: GEDICHT, art: 'Gedichte', titel: 'Kindergedichte', unsicher: true }); // die Folie sagt genug, kein Hören
    if (!t.predigt && !t.lang && i < schluss && i > 0 && !g.teile.slice(j + 1).some(x => x.predigt) && S.wechselnd({ b: ton.b, grenze: w.grenze }, t.von, t.bis)) return neu(GEDICHT, 'Gedichte', 'Gedichte', true);
    if (!t.predigt && (nachPredigt || i > 0 && zuletzt === i - 1) && i <= letzte && n >= 240) { neu(BEITRAG, BEITRAG, '', true); r[r.length - 1].feier = true; return; } // so lange nach der Predigt: oft Taufe
    // Die Übertragung beginnt mitten im ersten Lied: Eine Eröffnung mit Psalm oder Gebet steht nie vor zwei Liedern ganz am Anfang (31.12.2025)
    if (!t.predigt && !t.lang && i === 0 && t.von < 60 && n >= 60 && erste > 1 && m.slice(0, 2).every(x => x.kat === K.GESANG)) return r.push({ von: t.von, bis: t.bis, kat: K.GESANG, art: K.GESANG, titel: '', unsicher: true });
    if (!t.predigt && !t.lang && i <= erste && n >= 100 && n <= 420 && !r.some(x => x.kat === 'Predigt' || x.eroeffnung && x.bis - x.von >= 175) && (i < erste || g.teile.slice(j + 1).some(x => x.predigt || x.lang))) { neu(n > 150 || i === erste ? GEBET : ANFANG, n > 150 || i === erste ? 'Gebet' : 'Begrüßung', '', true); r[r.length - 1].eroeffnung = true; if (folien.length < 2) { r[r.length - 1].ohneFolien = true; Object.assign(r[r.length - 1], { kat: ANFANG, art: 'Begrüßung' }); } if (g.psalm && g.psalm.titel && g.psalm.von < t.bis && g.psalm.bis > t.von) r[r.length - 1].psalm = g.psalm.titel; return; }
    // Die Bibelfolie kam zu spät: Vor der Predigt wird nur rund 70 Sekunden gebetet (95 von 100 unter 125)
    if (!t.predigt && !t.lang && n > 150 && (g.teile[j + 1] || {}).predigt && g.teile[j + 1].von - t.bis < 15) { neu(GEBET, 'Gebet', '', true); r[r.length - 1].spaet = true; return; }
    // Gleich nach der Predigt, dann ein kurzer Vers: Vers und Beichte
    if (!t.predigt && !t.lang && nachPredigt && beichte < 0 && j === g.teile.length - 1 && n >= 150 && n <= 240 && kurzvers(m.find(k => k.von >= g.e - 1))) { neu(FEIER, 'Beichte', 'Beichte und Absolution', true); r[r.length - 1].versDavor = true; return; }
    if (!t.predigt && !t.lang && nachPredigt && i > erste && j === g.teile.length - 1 && n >= 105 && n <= 260) { neu(GEBET, 'Gebet', '', true); r[r.length - 1].mahl = true; return; } // so lange wird nach der zweiten Predigt selten gebetet: Abendmahl?
    if (t.beichte) { neu(FEIER, 'Beichte', 'Beichte und Absolution', t.beichte !== 'sicher'); return; }
    if (t.bericht) { neu(BEITRAG, 'Bericht', '', true); return; } if (i > danach) { neu(n >= 45 ? GEBET : BEITRAG, n >= 45 ? 'Gebet' : BEITRAG, '', true); return; }
    if (t.predigt) { neu('Predigt', 'Predigt', t.titel || '', !t.titel || !!t.nachsatz || OHNE_ZAHL.test(t.titel)); if (t.nachsatz) r[r.length - 1].nachsatz = true; if (!t.titel && i > erste && t.von <= g.a + 15 && n > PREDIGT) r[r.length - 1].gebetDavor = true; nachPredigt = true; zuletzt = i; }
    else if (t.lang) neu(BEITRAG, BEITRAG, '', true);
    else if (i === schluss && i > letzte && n >= 60) { neu(GEBET, 'Gebet', 'Schlussgebet, Vaterunser und Segen'); r[r.length - 1].unsicher = n > 290; } // sonst 3 bis gut 4 Minuten; länger steckt noch etwas anderes darin
    else if (i > schluss && i > letzte || i > letzte && letzte >= 0) neu(BEITRAG, BEITRAG, '', true); // nach der letzten Predigt: Grüße, Bekanntmachungen, Beiträge
    else if (i < erste) n > 150 ? neu(GEBET, 'Gebet', '', true) : neu(ANFANG, 'Begrüßung', '', n > 90);
    else if (g.teile.slice(j + 1).some(x => x.predigt)) neu(GEBET, 'Gebet', '', n > 240); // vor der Predigt
    else if (nachPredigt || mitFolie && abstand === 1) { neu(GEBET, 'Gebet', '', n > 200 || nachPredigt && n < 75); if (nachPredigt && n < 75) r[r.length - 1].gebetFraglich = true; } // kurz vor einem Lied ist es auch oft nur eine Einleitung // nach der Predigt oder zwischen zwei Liedern dazwischen
    else neu(i === erste && j === 0 ? ANFANG : BEITRAG, i === erste && j === 0 ? 'Begrüßung' : BEITRAG, '', true);
  }); });
  if (beichte >= 0) for (const k of r) if (k.von > luecken[beichte].e && k.kat !== 'Predigt' && r.some(x => x.kat === 'Predigt' && x.von > luecken[beichte].e && x.bis <= k.von + 1 && k.von - x.bis < 120)) { k.kritisch = k.unsicher = true; k.abendmahl = true; } // Gebet und Einsetzungsworte nach der zweiten Predigt
  return r.sort((x, y) => x.von - y.von);
}

// ---------- Eröffnung vor der ersten Predigt ----------
// Aus 398 fertigen Sonntagen und Donnerstagen (2023–2026): Uhrzeiten schwanken, Reihenfolge und Dauer kaum. Lesung (nur sonntags, fest seit Juli 2024), Gebet, Glaubensbekenntnis, dann Lied oder Predigt
const UEBLICH = { lesung: 64, gebet: 72, glaube: 85, vorPredigt: 88 }, PSALM_AB = '2024-07-01';
const mitPsalm = datum => /^\d{4}-\d\d-\d\d$/.test(datum || '') && datum >= PSALM_AB && new Date(datum).getUTCDay() !== 4; // Sonntage und Feiertage, auch wenn vorher Chor oder Orchester war
const schnitt = (ton, stelle, vor, nach) => pause(ton.b, S.deutlich(ton).grenze, stelle, vor, nach) || [stelle, stelle];
const TEIL = { begruessung: [ANFANG, 'Begrüßung', ''], lesung: [LESUNG, 'Psalm', ''], gebet: [GEBET, 'Gebet', ''], glaube: [GEBET, 'Gebet', 'Glaubensbekenntnis'] };
// Teilt [k.von, k.bis] an Stellen [{ was, a (Ende davor), e (Beginn), titel }]
function teile(k, l, ende = k.bis) { return l.map((x, i) => { const [kat, art, titel] = TEIL[x.was]; return { von: x.e, bis: i + 1 < l.length ? l[i + 1].a : ende, kat, art, titel: x.titel || titel, unsicher: !!x.unsicher }; }).filter(x => x.bis - x.von >= KURZ); }
// Nach dem Psalm sagt der Prediger „Amen“ oder „Wir beten“: Die Zeile danach ist der Beginn des Gebets, auch wenn sie Gott nicht deutlich anredet
function betenNach(l, p) {
  if (p < 0) return -1; const m = l.findIndex((x, j) => j > p && x[0] >= l[p][0] + 15 && x[0] <= l[p][0] + 150 && /(?<!\p{L})amen\W*$|(?<!\p{L})(?:wir (?:wollen )?beten|lass(?:t|e)? uns (?:noch |nun |gemeinsam )*beten)\W*$/iu.test(x[2])); if (m < 0) return -1;
  let i = m + 1; while (l[i] && l[i][0] - l[m][1] < 12 && S.wortliste(l[i][2]).length <= 5 && /beten|amen|erheben|aufstehen/i.test(l[i][2])) i++; return l[i] && l[i][0] - l[m][1] <= 20 && !/glauben.{0,20}bekennen/i.test(l[i][2]) ? i : -1;
}
function eroeffnung(k, saetze, ton, datum) {
  const n = k.bis - k.von, l = saetze.filter(x => x[1] > k.von && x[0] < k.bis).sort((x, y) => x[0] - y[0]), ab = (x, was, rest = {}) => { const [a, e] = x[0] <= k.von + 6 ? [k.von, k.von] : schnitt(ton, x[0], 6, 4); return { was, a, e, ...rest }; };
  const nach = (i, re) => l.findIndex((x, j) => j > i && re.test(x[2])), g = l.findIndex((x, i) => /glauben? an gott/i.test(x[2]) || /glauben?\W*$/i.test(x[2]) && /^\W*an gott/i.test((l[i + 1] || [])[2])), vorG = g < 0 ? l : l.slice(0, g), fund = [];
  const b = vorG.findIndex(x => /geschehe im namen|im namen (?:gottes,? )?des vaters|herzlich willkommen|begrüßen?\b/i.test(x[2])), p = vorG.findIndex((x, j) => j >= b && /(?<!\p{L})(?:eingangs)?psalm/iu.test(x[2])), nachPsalm = betenNach(vorG, p), a = nachPsalm >= 0 ? nachPsalm : vorG.findIndex((x, j) => j > p && (p < 0 || x[0] >= vorG[p][0] + 15) && ANREDE.test(x[2]) && !/geschehe im namen/i.test(x[2]));
  if (b >= 0) fund.push({ was: 'begruessung', a: k.von, e: k.von }); if (p >= 0 && (a < 0 || p < a)) fund.push(ab(l[p], 'lesung', { titel: bibelstelle([l[p][2], l.slice(p, p + 3).map(x => x[2]).join(' ')].map(gesprochen)) || (/(?<!\p{L})Psalm \d{1,3}(?!\d)/iu.exec(gesprochen(l[p][2])) || [''])[0].replace(/^p/, 'P') })); if (a >= 0) fund.push(ab(l[a], 'gebet')); if (g >= 0) fund.push(ab(l[g], 'glaube'));
  if (g < 0 && a >= 0) { const m = nach(a, /(?<!\p{L})amen/iu); if (m >= 0) { const rest = k.bis - l[m][1]; if (rest >= 65 && rest <= 105) { const [x, y] = schnitt(ton, l[m][1], 2, 8); fund.push({ was: 'glaube', a: x, e: y, unsicher: true }); } } } // nach dem Amen bleibt genau die Länge des Glaubensbekenntnisses
  const glaube = () => { const [x, y] = schnitt(ton, k.bis - UEBLICH.glaube - 2, 12, 12); return { was: 'glaube', a: x, e: y, unsicher: true }; }, eins = was => ({ was, a: k.von, e: k.von, unsicher: true });
  if (g < 0 && a >= 0 && fund[fund.length - 1].was === 'gebet') { const z = fund[fund.length - 1], x = glaube(), rest = k.bis - z.e; if (rest >= 130 && rest <= 230 && !l.some(t => t[0] > x.e + 8 && t[1] < x.e + 60)) fund.push(x); } // lang genug für beides, und dort ist nichts anderes zu verstehen
  if (fund.length > 1 && fund[fund.length - 1].was === 'glaube' && fund[fund.length - 1].e - fund[fund.length - 2].e < 25) { const x = fund.pop(), v = fund.pop(); fund.push({ ...x, a: v.a, e: v.e }); } // „Lasst uns den Glauben bekennen“ gehört schon dazu
  if (fund.length) { const letzt = fund[fund.length - 1], ende = letzt.was === 'glaube' && k.bis - letzt.e > UEBLICH.glaube + 20 ? schnitt(ton, letzt.e + UEBLICH.glaube, 12, 12)[0] : k.bis; if (fund[0].e - k.von >= 30) fund.unshift({ was: b < 0 && a >= 0 && p < 0 ? 'begruessung' : 'gebet', a: k.von, e: k.von, unsicher: true });
    // Die Bibelfolie kam zu spät: Nach dem Glaubensbekenntnis wird schon der Bibeltext angesagt
    const an = letzt.was === 'glaube' && l.find(x => x[0] >= letzt.e + 60 && x[0] <= letzt.e + 130 && /(?<!\p{L})(?:bibeltext|predigttext|predigt|kapitel|verse?)(?!\p{L})/iu.test(x[2])); if (an && k.bis - an[0] >= 25) { const [x, y] = schnitt(ton, an[0], 6, 4), r = teile(k, fund, x); if (r.length) r[r.length - 1].dann = y; return r; } return teile(k, fund, ende); }
  // Nichts gehört: nach der üblichen Dauer, unsicher
  if (mitPsalm(datum) && n >= 190 && n <= 290) { const [x, y] = schnitt(ton, k.von + UEBLICH.lesung, 20, 20); return teile(k, [eins('lesung'), { was: 'gebet', a: x, e: y, unsicher: true }, glaube()]); }
  if (n >= 130 && n <= 230) return teile(k, [eins('gebet'), glaube()]); return null;
}

// ---------- Hören: nur an kritischen Stellen, zuletzt ----------
const stellen = l => l.filter(k => k.kritisch).map(k => [Math.max(0, Math.floor(k.von) - 2), Math.min(Math.ceil(k.bis), Math.floor(k.von) + (k.kat === 'Predigt' ? 2 : 1) * HOERE)]);
const ANREDE = /\b(?:lieber|treuer|ewiger|himmlischer|geliebter|barmherziger|großer|herr|ja,? du)\b[^.?!]{0,40}\b(?:vater|jesus|jesu|gott|heiland|herr)\b|\b(?:ich|wir) (?:möchten? dir |danken? dir)|\bim namen jesu/i;
// Reime: Enden von Zeilen, die eine oder zwei Zeilen weiter gleich klingen. Zeilen trennt die Spracherkennung mit Satzzeichen
// Verglichen wird ab dem betonten Vokal, nach dem Klang: „her“ und „Mär“, „spitzen“ und „sitzen“
const klangEnde = z => { const w = S.wortliste(z).pop() || '', k = w.replace(/ß/g, 'ss').replace(/äu/g, 'eu').replace(/ä|ö/g, 'e').replace(/ü|y/g, 'i').replace(/ie/g, 'i').replace(/([aeiou])h(?=[aeiou])/g, '$1j').replace(/([aeiou])h/g, '$1').replace(/(.)\1/g, '$1').replace(/ck/g, 'k').replace(/dt|d$/g, 't').replace(/b$/, 'p').replace(/g$/, 'k'), g = [...k.matchAll(/[aeiou]+/g)]; if (!g.length) return null; const l = g[g.length - 1], ab = g.length > 1 && /^e[nrsmt]{0,2}$/.test(k.slice(l.index)) ? g[g.length - 2] : l, ende = k.slice(ab.index); return ende.length >= 2 ? { w, ende } : null; };
function reime(text) {
  const z = String(text).split(/[,;.:!?\n]+/).filter(x => S.wortliste(x).length >= 3).map(klangEnde); let n = 0; z.forEach((x, i) => { if (x && [1, 2].some(d => z[i + d] && z[i + d].w !== x.w && z[i + d].ende === x.ende)) n++; }); return { n, zeilen: z.length };
}
const gereimt = text => { const r = reime(text); return r.n >= 2 && r.n / r.zeilen >= .2; }; // in 184 Redestellen höchstens .13
// Gesprochene Bibelstelle: „Lukas-Evangelium, Kapitel 18, die Verse 1 bis 8“
const gesprochen = t => t.replace(/(?<!\p{L})(?:eingangs)?psalm(?: aus)?(?: dem)? kapitel (?=\d)/giu, 'Psalm ').replace(/(Verse?n? )(\d{1,3}) und (\d{1,3})(?!\d)/gi, (g, v, a, b) => +b === +a + 1 ? v + a + '-' + b : g).replace(/(\p{Lu}\p{Ll}{3,})brief(?!\p{L})/gu, '$1').replace(/,? ab ?vers /gi, ', ').replace(/(\d)[,.] (?=[1-5]\. ?\p{Lu})/gu, '$1; ').replace(/(\d)\. (?=[A-ZÄÖÜ])/g, '$1. ').replace(/,? also (?:das )?Evangelium/gi, '').replace(/[- ]Evangelium/gi, '').replace(/,? (?:im |das )?Kapitel /gi, ' ').replace(/,? (?:die |ab |von |den )*Verse?n? /gi, ', ').replace(/ bis (?:Vers )?(?=\d)/g, '-');
const BETET = /(?<!\p{L})(?:amen|beten|gebet|betet)(?!\p{L})/iu;
// Beichte, Abendmahl, Taufe, Segnung: feste Worte der Liturgie
const BEICHTE = /absolution|vergebung (?:all )?(?:eurer|deiner|unserer) sünden|bekenne(?:n)? .{0,60}sünde|(?<!\p{L})beicht/iu;
// Fester Wortlaut im Abendmahlsgottesdienst (docs/BEICHTE.md): Vers „Wir knien hier …“, Beichte mit gesungenem „Herr, erbarme dich“, dann „Christi Blut und Gerechtigkeit“
const WORTLAUT = [/worten,? werken und gedanken/i, /zeitliche und ewige strafe/i, /von herzen leid|vom herzen leid|reuen mich sehr/i, /grundlose barmherzigkeit/i, /bittere leiden und sterben/i, /sünden aus gnaden/i, /zu meiner besserung/i, /erbarme dich/i, /ja,? mit gottes hilfe/i, /bekenntnis und gebet/i, /vergebung aller eurer sünden/i];
const KNIEN = 'Wir knien hier zu deinen Füßen', BLUT = 'GB 329: Christi Blut und Gerechtigkeit (Str. 1)', wortlaut = t => WORTLAUT.filter(x => x.test(t)).length, istBeichte = t => BEICHTE.test(t) || wortlaut(t) >= 2;
// Fügt die Beichte zusammen, wenn das gesungene „Herr, erbarme dich“ sie zerteilt hat, und benennt die Verse davor und danach
function beichtablauf(lieder, text) {
  const l = [...lieder].sort((a, b) => a.von - b.von), kurz = k => k.bis - k.von >= 25 && k.bis - k.von <= 65, sagt = (a, e) => text.filter(x => x[1] > a && x[0] < e).map(x => x[2]).join(' ');
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length && l[j].von - l[i].bis <= 175; j++) {
    const v = l[i], n = l[j], innen = l.slice(i + 1, j), t = sagt(v.bis, n.von); if (n.von - v.bis < 100 || !kurz(v) || !kurz(n) || innen.some(k => k.bis - k.von > 45 || k.quelle === 'folie' && k.titel)) continue;
    const knien = /knien hier|neue gnade fließen|ohne? bu(?:ß|ss?) und glauben/i.test(v.titel + ' ' + sagt(v.von, v.bis)), blut = /christi blut und gerecht/i.test(n.titel + ' ' + sagt(n.von, n.bis)), klar = istBeichte(t); if (knien + blut + klar < (innen.length ? 2 : 1)) continue;
    const g = (k, titel, da) => ({ ...k, kat: K.GESANG, art: K.GESANG, ...(k.quelle !== 'folie' || !k.titel ? { titel, unsicher: !da } : {}) }); l[i] = { ...g(v, KNIEN, knien || klar), beichteDanach: klar || knien && blut ? 'sicher' : 'vielleicht' }; l[j] = g(n, BLUT, blut || klar); l.splice(i + 1, j - i - 1); return l;
  }
  return l;
}
// Vier Verse beschließen vier von fünf Gottesdiensten; hier auch an späteren Zeilen erkannt
const SCHLUSSVERS = [['GB 9: Laß mich dein sein und bleiben', [/dein(?:e)? sein? und bleiben/i, /treuer gott und herr/i, /lass mich nichts treiben/i, /halt mich bei reine/i, /lass mich niemals/i]], ['GB 21: Höchster Gott, wir danken dir (letzter Vers: Gib uns, eh wir gehn nach Haus)', [/väterlichen segen/i, /breite deine händ/i, /leite uns auf deinen wegen/i, /gesegnet auferstehen/i, /im segen gehe?n|segen gehe?n,? (?:gott|dort)/i, /eh wir gehn nach haus/i]],
  ['GB 20: Nun Gott Lob, es ist vollbracht (letzter Vers: Unsern Ausgang segne Gott)', [/ausgang segne gott/i, /eingang gleichermaßen/i, /segne unser täglich/i, /segne unser tun und lassen/i]], ['GB 149: O Lamm Gottes, unschuldig (Str. 1)', [/lamm gottes,? unschuldig/i, /all'? sünde? hast du getragen/i, /müssten wir verzagen/i, /stamm des kreuzes/i, /allzeit erfunden geduldig/i]],
  ['GL 282: Segne und behüte uns mit Deiner Güte (letzter Vers: Amen, Amen, lobet all den Namen)', [/lobe\S* (?:er |all |alle )?den namen/i, /amen.{0,20}lobe\S* (?:er |all |alle )?den namen/i, /der erste? und (?:der )?letzte/i]]];
function schlussvers(k, text) {
  if (!k || k.kat !== K.GESANG || k.bis - k.von > 95 || k.quelle === 'folie' && k.titel) return k; const t = text.filter(x => x[1] > k.von && x[0] < k.bis).map(x => x[2]).join(' '), l = SCHLUSSVERS.map(([titel, m]) => [titel, m.filter(x => x.test(t)).length]).sort((a, b) => b[1] - a[1]);
  return l[0][1] >= 1 && l[0][1] > l[1][1] ? { ...k, titel: l[0][0], unsicher: l[0][1] < 2 } : k;
}
// Russische Predigt: Auf Deutsch gehört kommen kyrillische Wörter oder dieselben Wörter immer wieder heraus
const unverstanden = t => { const w = S.wortliste(t); return /[а-яё]{3}/i.test(t) || w.length >= 40 && new Set(w).size < w.length * .45; };
const RUSSISCH = [['Matthäus', 'матфе'], ['Markus', 'марк'], ['Lukas', 'лук[иае]'], ['Apostelgeschichte', 'деяни'], ['Römer', 'римлян'], ['Korinther', 'коринф'], ['Galater', 'галат'], ['Epheser', 'ефес'], ['Philipper', 'филиппи'], ['Kolosser', 'колосс'], ['Thessalonicher', 'фессалони'], ['Timotheus', 'тимоф'], ['Titus', 'титу'], ['Hebräer', 'евре'], ['Jakobus', 'иаков|яков'], ['Petrus', 'петр'], ['Offenbarung', 'откровени'], ['Psalm', 'псал'], ['Jesaja', 'исаи'], ['Jeremia', 'иереми'], ['Johannes', 'иоанн|ивана']];
// „Евангелие от Луки, 2 глава, с 25 по 35 стих“: liefert Buch, Kapitel und Verse; bei Briefen mit Zahl nur, wenn sie dabeisteht
function russischeStelle(t) {
  let best = null; for (const [buch, re] of RUSSISCH) { const m = new RegExp('(?:(\\d|перв|втор|трет)[^\\d\\s]*\\s+(?:послани\\S*\\s+)?(?:к\\s+|апостола\\s+)?)?(?<![а-яё])(?:' + re + ')[а-яё]*[^\\d]{0,40}(\\d{1,3})(?:[^\\d]{0,14}глав\\S*)?[^\\d]{0,25}(?:(\\d{1,3})(?:[^\\d]{1,12}(\\d{1,3}))?[^\\d]{0,10}стих)?', 'iu').exec(t); if (m && (/глав|псал/i.test(m[0])) && (!best || m.index < best.m.index)) best = { buch, m }; }
  if (!best) return ''; const { buch, m } = best, nr = { перв: '1', втор: '2', трет: '3' }[(m[1] || '').toLowerCase()] || (/\d/.test(m[1] || '') ? m[1] : ''); return (/Korinther|Thessalonicher|Timotheus|Petrus/.test(buch) && nr ? nr + '. ' : '') + buch + ' ' + m[2] + (m[3] ? ', ' + m[3] + (m[4] && +m[4] > +m[3] ? '-' + m[4] : '') : '');
}
const EINSETZUNG = /in der nacht,? (?:da|als|in der) er verraten|nahm er das brot|das ist mein leib|kelch.{0,40}neue testament/i;
function feierlich(t, k) { t = t.replace(/(?<!\p{L})(?:wir|ihr|sie)(?: \p{L}+){0,3} getauft|getauft (?:sind|seid)/giu, ' '); /* „nicht, dass wir getauft sind“ sagt auch eine Predigt (05.12.2021) */
  if (EINSETZUNG.test(t)) return ['Abendmahl', 'Abendmahl: Einsetzungsworte']; if (istBeichte(t) && k.bis - k.von >= 90 && k.bis - k.von <= 200) return ['Beichte', 'Beichte und Absolution'];
  if (/ich taufe dich|(?<!\p{L})(?:täufling|taufspruch|heiligen? taufe|zur taufe|taufeltern|taufpaten|getauft)/iu.test(t) && k.bis - k.von >= 90 && k.bis - k.von <= 900) return ['Taufe', 'Taufe']; if (/einsegn|segnung|schulkinder.{0,80}segnen|konfirm(?:ation|anden)/i.test(t)) return ['Segnung', /konfirm/i.test(t) ? 'Konfirmation' : 'Segnung', true]; return null;
}
function deuteGehoertes(k, text) {
  const t = text.replace(/\s+/g, ' ').trim(), mit = (kat, art, titel = '', unsicher = false) => ({ ...k, kat, art, titel, unsicher }); if (!t) return k;
  if (k.kat === 'Predigt' && k.bis - k.von <= 600 && /vermeld(?:ung|en)|bekanntmachung|geburtstagskind|zum schlussgebet/i.test(t.slice(0, 400))) return mit(BEITRAG, BEITRAG, 'Grüße und Bekanntmachungen'); // der Vers zum Geburtstag ist kein Predigttext
  if (k.kat === 'Predigt' && k.bis - k.von <= 600 && /(?:^|[.?!] )\W*(?:(?:das|hier|es) (?:ist|sind|kommt) |wir haben )?(?:auch |noch |zuerst )*(?:ein(?:en?)? |viele |herzliche )*gr(?:uß|üße)(?!\p{L})/iu.test(t.slice(0, 120))) return mit(BEITRAG, BEITRAG, 'Grüße und Bekanntmachungen'); // „Das ist ein Gruß aus dem Propheten Jesaja, Kapitel 57“ (07.12.2025)
  if (k.kat === 'Predigt') { const s = bibelstelle([gesprochen(t)]); return s && !(OHNE_ZAHL.test(k.titel) && !s.includes(k.titel.split(' ')[0])) ? { ...k, titel: s } : k; }
  const kopf = t.slice(0, 220), name = /Missionswerk[s]? ((?:[A-ZÄÖÜ][\p{L}-]+ ?){1,3})/u.exec(t), arbeit = /(?:Bericht|Arbeit|Dienst)[^.?!]{0,40}? ((?:im|in der|in|unter|bei) (?:den |dem )?[A-ZÄÖÜ][\p{L}-]{3,})/u.exec(t);
  if (k.kat !== 'Predigt' && k.bis - k.von < 120 && /gottesdienst[^?!]{0,90}(?<!\p{L})(?:beg[ia]nn|geschehe|eröffn)\p{L}*[^?!]{0,20} im namen (?:gottes|des vaters)/iu.test(t.slice(0, 220))) return mit(ANFANG, 'Begrüßung');
  if (k.kat !== 'Predigt' && (/(?<!\p{L})gedichte?(?!\p{L})/iu.test(t.slice(0, 220)) || gereimt(t))) return mit(GEDICHT, 'Gedichte', /(?<!\p{L})(?:kinder|jungschar|sonntagsschule)/iu.test(t.slice(0, 220)) ? 'Kindergedichte' : k.kat === GEDICHT ? 'Gedichte' : 'Gedicht', true); // auch Erwachsene tragen Gedichte vor
  const feier = feierlich(t, k); if (feier) return mit(FEIER, ...feier);
  if (/(?<!\p{L})gr(?:uß|üße|üßen)(?!\p{L})|vermeld(?:ung|en)|von meldung|geburtstagskind|bekanntmach|einladung|(?<!\p{L})mitteil(?:en|ung)/iu.test(t) && (k.bis - k.von < 240 || k.bis - k.von < 600 && /vermeld(?:ung|en)|bekanntmach/i.test(t.slice(0, 250)))) return mit(BEITRAG, BEITRAG, 'Grüße und Bekanntmachungen');
  if (k.kat === GEDICHT && k.unsicher && /^(?:amen\W+)?wir (?:singen|hören)(?!\p{L})/iu.test(t)) return mit(BEITRAG, BEITRAG, '', true); // Ansage, kein Gedicht
  if (/glauben? an gott/i.test(kopf)) return mit(GEBET, 'Gebet', 'Glaubensbekenntnis'); if (/geschehe im namen|begrüßen?\b|herzlich willkommen/i.test(kopf)) return mit(ANFANG, 'Begrüßung');
  if (name) return mit(BEITRAG, 'Missionsbeitrag', 'Missionswerk ' + name[1].trim()); if (/\bbericht/i.test(t)) return mit(BEITRAG, 'Bericht', 'Bericht' + (arbeit ? ' über die Arbeit ' + arbeit[1] : ''), !arbeit);
  if (ANREDE.test(kopf) && k.bis - k.von < 480) return mit(GEBET, 'Gebet'); if (k.kat !== GEDICHT && /mein name ist|zeugnis|erzählen/i.test(t)) return mit(BEITRAG, /zeugnis/i.test(t) ? 'Zeugnis' : BEITRAG, '', true);
  return k;
}
// hoere(von, bis) liefert [[von, bis, text], …]. Fortsetzungen derselben Predigt werden benannt
async function nachhoeren(l, hoere, ton = null, datum = '') {
  const sagt = x => x.map(y => y[2]).join(' '), rang = k => k.nachsatz || k.spaet || k.versDavor || k.mahl || k.abendmahl || k.feier ? 0 : k.kat === 'Predigt' || k.eroeffnung ? 1 : k.nurWenn ? 3 : 2, je = new Map();
  // Reicht die Zeit nicht, fehlt das Unwichtigste. Danach kommt alles wieder in seine Reihenfolge
  for (const k of [...l].sort((a, b) => rang(a) - rang(b))) { const r = []; je.set(k, r);
    if (!k.kritisch) { r.push(k); continue; } const { nurWenn, eroeffnung: auf, gebetDavor, gebetFraglich, feier, abendmahl, psalm, ohneFolien, nachsatz, spaet, versDavor, mahl, ...x } = k;
    if (nachsatz) { const a = Math.floor(k.von), g = await hoere(a, Math.min(Math.ceil(k.bis), a + 87)), f = feierlich(sagt(g), k); r.push(f ? { ...x, kat: FEIER, art: f[0], titel: f[1], unsicher: false } : k.tauf ? { ...x, kat: FEIER, art: 'Taufe', titel: 'Taufe' } : x); continue; }
    if (spaet && ton) { // das Amen vor der Predigt suchen
      const a = Math.floor(k.von) + 40, g = await hoere(a, a + 58), amen = g.find(z => /(?<!\p{L})amen/iu.test(z[2])), q = amen ? schnitt(ton, amen[1], 2, 8) : pause(ton.b, S.deutlich(ton).grenze, k.von + 70, 35, 45); if (q && (amen || k.bis - k.von > 180)) r.push({ ...x, bis: q[0], unsicher: !amen, dann: q[1] }); else r.push(x); continue;
    }
    if (versDavor && ton) { const g = await hoere(Math.max(k.von, Math.ceil(k.bis) - 58), Math.ceil(k.bis)), da = istBeichte(sagt(g)), q = pause(ton.b, S.deutlich(ton).grenze, k.von + 50, 22, 18); if (!da && S.wortliste(sagt(g)).length >= 20) r.push(deuteGehoertes({ ...x, kat: GEBET, art: 'Gebet', titel: '' }, sagt(g))); else r.push(...(q ? [{ ...x, bis: q[0], kat: K.GESANG, art: K.GESANG, titel: da ? KNIEN : '', unsicher: !da }] : []), { ...x, von: q ? q[1] : k.von, unsicher: !da }); continue; }
    if (mahl && ton && !abendmahl) { const g = await hoere(Math.floor(k.bis) - 105, Math.floor(k.bis) - 47), e = g.find(z => EINSETZUNG.test(z[2]) || /einsetzungsworte/i.test(z[2])); if (e) { const q = schnitt(ton, e[0], 8, 3); r.push({ ...x, bis: q[0], unsicher: false }, { ...x, von: q[1], kat: FEIER, art: 'Abendmahl', titel: 'Abendmahl: Einsetzungsworte', unsicher: false }); } else r.push(g.length ? deuteGehoertes(x, sagt(g)) : x); continue; }
    if (abendmahl && ton) { // Gebet, dann die Einsetzungsworte (60 bis 103 s)
      // Das Gebet davor dauert 32 bis 125 s: ab dort in Stücken hören und aufhören, sobald die Worte kommen
      const g = [], sucht = z => EINSETZUNG.test(z[2]) || /einsetzungsworte/i.test(z[2]), bis = Math.min(Math.ceil(k.bis), Math.floor(k.von) + 260); for (let a = Math.max(0, Math.floor(k.von) + (k.bis - k.von >= 130 ? 25 : -2)); a < bis && bis - a > 5 && !g.some(sucht); a += 58) g.push(...await hoere(a, Math.min(bis, a + 58)));
      const e = g.find(sucht), worte = { kat: FEIER, art: 'Abendmahl', titel: 'Abendmahl: Einsetzungsworte' };
      if (e && e[0] - k.von > 25) { const q = schnitt(ton, e[0], 8, 3); r.push({ ...x, bis: q[0], kat: GEBET, art: 'Gebet', titel: '', unsicher: false }, { ...x, ...worte, von: q[1], bis: k.bis - q[1] > 110 ? schnitt(ton, q[1] + 70, 10, 35)[0] : k.bis, unsicher: false }); continue; } if (e) { r.push({ ...x, ...worte, unsicher: false }); continue; }
      if (!g.length && k.bis - k.von >= 105 && k.bis - k.von <= 240) { const q = schnitt(ton, k.bis - 72, 15, 12); r.push({ ...x, bis: q[0], kat: GEBET, art: 'Gebet', titel: '' }, { ...x, ...worte, von: q[1] }); continue; } r.push(deuteGehoertes(x, sagt(g))); continue;
    }
    if (feier) { const a = Math.floor(k.von) - 2, g = await hoere(Math.max(0, a), Math.min(Math.ceil(k.bis), a + 85)); r.push(deuteGehoertes(x, sagt(g))); continue; }
    if (auf && ton) { const g = await hoere(Math.max(0, Math.floor(k.von) - 2), Math.ceil(k.bis)), t = ohneFolien && !/glauben? an gott|(?<!\p{L})psalm/iu.test(sagt(g)) ? null : eroeffnung(x, g, ton, datum); /* ganz ohne Folien, etwa Weihnachtsmarkt: den üblichen Ablauf nur, wenn man ihn hört */ if (t && t.length) { r.push(...t.map(y => psalm && y.kat === 'Psalm/Lesung' && (!/\d/.test(y.titel) || y.unsicher || psalm.startsWith(y.titel + ',')) ? { ...y, titel: psalm } : y)); continue; } r.push(deuteGehoertes(x, sagt(g))); continue; }
    if (k.kat === 'Predigt' && ton) { // ohne Bibelfolie: zuerst 85 Sekunden, nur ohne Bibelstelle noch einmal so viel. Vor der zweiten und dritten Predigt wird fast immer gebetet
      const a = Math.max(0, Math.floor(k.von) - 2), m = Math.min(Math.ceil(k.bis), a + 85), e = Math.min(Math.ceil(k.bis), a + 170), g = await hoere(a, m); let y = deuteGehoertes(x, sagt(g)); if (!y.titel && e - m > 20) { g.push(...await hoere(m, e)); y = deuteGehoertes(x, sagt(g)); }
      if (!y.titel && unverstanden(sagt(g))) { let st = russischeStelle(sagt(await hoere(a, m, 'ru'))); if (!st && e - m > 20) st = russischeStelle(sagt(await hoere(m, e, 'ru'))); /* zuerst wurde gebetet */ if (st) { r.push({ ...x, titel: st, unsicher: true }); continue; } }
      // Ohne Folien steckt vor der ersten Predigt manchmal noch das Glaubensbekenntnis
      const gl = g.find(z => /glauben? an gott/i.test(z[2]) && z[0] < k.von + 150), amen1 = gl ? g.findIndex(z => z[0] - gl[0] >= 45 && z[0] - gl[0] <= 110 && /(?<!\p{L})amen/iu.test(z[2])) : -1, nachGl = amen1 < 0 ? null : /^[\s.,!]*(?:amen[\s.,!]*)+$/i.test((g[amen1 + 1] || [])[2] || '') ? g[amen1 + 1] : g[amen1];
      if (nachGl && k.bis - nachGl[1] > 300) { const p = schnitt(ton, gl[0], 6, 4), q = schnitt(ton, nachGl[1], 3, 10), davor = p[0] - k.von >= 20; if (davor) r.push({ von: k.von, bis: p[0], kat: GEBET, art: 'Gebet', titel: '', unsicher: !ANREDE.test(sagt(g).slice(0, 260)) }); r.push({ von: davor ? p[1] : k.von, bis: q[0], kat: GEBET, art: 'Gebet', titel: 'Glaubensbekenntnis' }, { ...y, von: q[1], unsicher: !y.titel || OHNE_ZAHL.test(y.titel) }); continue; }
      const amen = ANREDE.test(sagt(g).slice(0, 260)) ? g.find(z => z[1] > k.von + 20 && /(?<!\p{L})amen/iu.test(z[2])) : null, q = amen ? schnitt(ton, amen[1], 2, 8) : !g.length && gebetDavor ? pause(ton.b, S.deutlich(ton).grenze, k.von + UEBLICH.vorPredigt, 40, 40) : null;
      if (q && q[0] - k.von >= 20 && k.bis - q[1] > 60) { r.push({ von: k.von, bis: q[0], kat: GEBET, art: 'Gebet', titel: '', unsicher: !amen }); y = { ...y, von: q[1] }; } const f = !y.titel && k.bis - k.von <= 700 && feierlich(sagt(g), k); if (OHNE_ZAHL.test(y.titel)) { r.push({ ...y, unsicher: true }); continue; } r.push(f ? { ...x, kat: FEIER, art: f[0], titel: f[1], unsicher: false } : y.titel ? { ...y, unsicher: false } : y); continue;
    }
    const [[a, e]] = stellen([k]), g = sagt(await hoere(a, e)); let y = deuteGehoertes(x, g); if (gebetFraglich) y = !g || y !== x ? { ...y } : BETET.test(g) || ANREDE.test(g) ? { ...x, unsicher: false } : { ...x, kat: BEITRAG, art: BEITRAG, titel: '', unsicher: true };
    if (k.bis - k.von < 15 && (nurWenn || k.kat === BEITRAG) && !/Grüße/.test(y.titel)) continue; // „Wir gehen zum Schlussgebet“ ist kein Kapitel
    if ((k.bis - k.von < 60 && y.kat === BEITRAG && !y.titel || k.bis - k.von <= 75 && k.kat === GEDICHT && k.unsicher && !/gedicht/i.test(g) && !gereimt(g)) && /(?<!\p{L})(?:singen|hören)(?!\p{L})/iu.test(g) && /(?<!\p{L})(?:lied|nummer|strophen?|vers)/iu.test(g)) continue; // nur die Ansage zum nächsten Lied
    if (!nurWenn || y !== x && y.kat === k.kat) r.push(y);
  }
  const r = l.flatMap(k => je.get(k)); r.forEach((k, i) => { const n = r[i + 1]; if (k.dann && n && n.kat === 'Predigt') n.von = k.dann; }); const da = new Set(); return r.map(({ kritisch, dann, ...k }) => { if (k.kat !== 'Predigt' || !k.titel) return k; const s = da.has(k.titel); da.add(k.titel); return s ? { ...k, titel: k.titel + ' (Fortsetzung)' } : k; });
}
const runde = (l, dauer) => l.map(k => ({ ...k, von: Math.floor(k.von), bis: Math.min(dauer, Math.ceil(k.bis)) })).map((k, i, alle) => alle[i + 1] && k.bis > alle[i + 1].von ? { ...k, bis: alle[i + 1].von } : k);
// d: Einzelheiten aus Durchlauf 1 { b, stet, folien, gelesen, ist (Lieder) }
// nachlesen(Folie) versucht eine unlesbare Bibelstelle noch einmal
// Gebet gleich nach der Predigt, während die Bibelfolie noch steht. Weder Folie noch Pausen verraten es (geprüft an 26 Predigten), deshalb kurz den Schluss hören. In der Gesamtdatei folgt es auf 6 von 100 Predigten, auf die mittlere am Sonntag auf 17, am Donnerstag sonst fast nie; meist 36 bis 83 Sekunden
const ZU_GOTT = /(?<!\p{L})(?:(?:danken?|bitten?|loben|preisen|rufen|flehen)(?: wir)? (?:dir|dich|zu dir)|(?:lieber|treuer|himmlischer|barmherziger|guter) (?:vater|gott|heiland|herr)|herr,? (?:jesus?|hilf|segne|sei|wir|du)|(?:hilf|segne|vergib|schenke?|gib|bewahre|stärke|führe|sei) (?:du )?(?:uns|mit uns)|in deinem namen|im namen jesu|deine (?:gnade|liebe|hand|güte)|dein (?:wort|segen))(?!\p{L})/giu;
// Zahl der Hinweise. In Predigten steht „du“ oft für den Hörer, „du … uns“ und „danke, dass du“ fast nur im Gebet
const DU_UNS = /(?<!\p{L})du (?:selbst |auch )*uns(?!\p{L})|(?<!\p{L})uns(?:er\p{L}*)?[^.?!]{0,30} (?:hast|willst|wolltest|möchtest|wirst|bist) du|(?<!\p{L})du,? herr(?!\p{L})|(?<!\p{L})dank(?:e|en)?,? (?:sei dir|dass du|lieber)|(?<!\p{L})(?:zu|mit) dir (?:beten|kommen|bringen)|(?<!\p{L})(?:wolltest|möchtest|mögest) (?:du )?(?:selbst|uns|segnen|dazu|auch)/giu;
const betet = t => new Set([...(t.match(ZU_GOTT) || []), ...(t.match(DU_UNS) || [])].map(x => x.toLowerCase())).size, AUFRUF = /(?<!\p{L})(?:(?:lasst uns|wollen wir|wir wollen|möchten wir)[^.?!]{0,30} (?:beten|gebet)|(?:zum|im) gebet)(?!\p{L})/iu;
async function schlussgebete(l, hoere, ton, datum = '', darf = () => true) {
  const predigten = l.filter(k => k.kat === 'Predigt'), do_ = /^\d{4}-/.test(datum || '') && new Date(datum).getUTCDay() === 4, mitte = k => k !== predigten[0] && k !== predigten[predigten.length - 1], neu = new Map();
  for (const k of [...predigten].sort((x, y) => mitte(y) - mitte(x))) {
    const nach = l.find(x => x.von >= k.bis - 1); if (k.bis - k.von < 240 || do_ && !mitte(k) || !nach || !K.istMusik(nach) || !darf()) continue;
    let a = k.bis - 34, t = await hoere(a, k.bis - 5); if (betet(t.map(x => x[2]).join(' ')) < 2) continue;
    // rückwärts, bis das Amen der Predigt, der Aufruf zum Gebet oder wieder Predigt kommt
    let beginn = null, sicher = false; for (let i = 0; i < 5 && beginn === null; i++) {
      const v = t.filter(x => x[1] <= k.bis - 20), amen = v.findLast(x => /(?<!\p{L})amen(?!\p{L})/iu.test(x[2])), auf = v.findLast(x => AUFRUF.test(x[2])); if (amen && !(auf && auf[0] < amen[0] && k.bis - amen[1] < 30)) { beginn = amen[1]; sicher = true; break; } if (auf) { beginn = auf[0]; sicher = true; break; }
      const teil = t.filter(x => x[0] < a + 29); if (i && !betet(teil.map(x => x[2]).join(' '))) { const e = t.find(x => x[0] >= a + 28 && betet(x[2])); beginn = e ? e[0] : a + 29; break; } if (i === 4 || a - 29 < k.von + 120 || !darf()) break; a -= 29; t = [...await hoere(a, a + 29), ...t].sort((x, y) => x[0] - y[0]);
    }
    const q = schnitt(ton, beginn === null ? k.bis - 64 : beginn, beginn === null ? 40 : 6, beginn === null ? 30 : 8); if (k.bis - q[1] >= 20 && q[0] - k.von >= 120) neu.set(k, [{ ...k, bis: Math.round(q[0]) }, { von: Math.round(q[1]), bis: k.bis, kat: GEBET, art: 'Gebet', titel: '', unsicher: !sicher }]);
  } return l.flatMap(k => neu.get(k) || [k]);
}
// Auf der Folie steht nur „Gedicht“
const gedichtfolie = g => ['deubalken', 'deu3', 'deu6'].some(n => { const t = (g && g[n]) || ''; return t.length < 90 && /(?:^|\n)[^\p{L}\n]*(?:kinder)?gedichte?[^\p{L}\n]*(?:\n|$)/iu.test(t); });
async function gottesdienst(d, hoere, nachlesen = async () => '') {
  const folien = []; for (const f of d.folien) { const x = await S.liesBild(async (s, a) => (d.gelesen[f.bild] || {})[s + a] || '', new Map()); folien.push({ ...f, bibel: bibelfolie(d.gelesen[f.bild], x), kinder: !!(x && x.kinder), gedicht: gedichtfolie(d.gelesen[f.bild]) }); }
  // Derselbe einzelne Vers immer wieder ist die neutrale Folie, keine Predigt
  const einzeln = f => f.bibel && f.bibel.titel && !f.bibel.titel.includes('-') ? f.bibel.titel : '', neutral = folien.map(einzeln).filter((t, i, l) => t && l.filter(x => x === t).length >= 3); for (const f of folien) if (neutral.includes(einzeln(f))) f.bibel = null;
  // Kurzer Bibeltext mit nur einem oder zwei Versen: Er steht mindestens 5 Minuten da, die neutrale Folie nennt dagegen den Gottesdienst
  for (const f of folien) { const t = ['deu6', 'deu3'].map(n => (d.gelesen[f.bild] || {})[n] || ''); if (!f.bibel && !f.gedicht && !f.kinder && f.bis - f.von >= 300 && !d.gelesen[f.bild]?.deubalken && t.some(x => /(?:^|\n)[^\p{L}\d\n]*\d{1,3}\p{Lu}\p{L}/u.test(x) && (x.match(/\p{L}{3,}/gu) || []).length >= 8) && !t.some(x => /gottesdienst|klosterkirche|hennef/i.test(x))) f.bibel = { titel: '' }; }
  const tauf = folien.some(f => ['deu6', 'deu3'].some(n => /(?<!\p{L})Tauf-?\s*(?:\n[^\n]*)?\n?[^\n]*gottesdienst/i.test((d.gelesen[f.bild] || {})[n] || ''))); // „Tauf-Gottesdienst“ steht dann auf der neutralen Folie
  for (const f of folien) if (f.bibel && !f.bibel.titel) f.bibel.titel = await nachlesen(f);
  // Kurz vor dem Schlussvers klingt das gemeinsam gesprochene Amen manchmal wie ein Lied
  const n = d.ist.length, vorletztes = d.ist[n - 2], keins = vorletztes && vorletztes.quelle && vorletztes.quelle !== 'folie' && vorletztes.bis - vorletztes.von <= 45 && d.ist[n - 1].bis - d.ist[n - 1].von <= 95 && d.ist[n - 1].von - vorletztes.bis <= 30 ? vorletztes : null, ist = beichtablauf(d.ist.filter(k => k !== keins), d.text || []);
  const dauer = Math.floor(d.b.length / JE), l = ablauf(ist, d, folien, dauer, d.datum).map(k => { const n = k.nachsatz && ist.find(x => x.von >= k.bis - 1); return k.nachsatz && (tauf || n && n.von - k.bis <= 60 && /ich bin getauft auf deinen/i.test(n.titel || '')) ? { ...k, tauf: true } : k; }), mit = async (a, e, sprache) => { const t = await hoere(a, e, sprache); zahl.push(e - a); alles.push(...t); return t; }, zahl = [], alles = [...(d.text || [])], fertig = await nachhoeren(l, mit, d, d.datum);
  // „Aus dem Lied 42, die Strophen 1 bis 3“, und nach der Predigt steht GB 42 auf der Folie: Es ist dasselbe Lied
  for (const [i, k] of ist.entries()) { if (k.kat !== K.GESANG || k.titel) continue; const m = [...alles.filter(t => t[1] > k.von - 50 && t[0] < k.von + 2).map(t => t[2]).join(' ').matchAll(/(?<!\d)(\d{1,4}),? (?:die )?(?:Strophen?|Verse?) (\d{1,2})(?:(?: bis |\s?[-–]\s?)(\d{1,2}))?/gi)].pop(), q = m && ist.find(x => x !== k && !x.unsicher && (x.titel || '').startsWith('GB ' + m[1] + ':')); if (q) { ist[i] = { ...k, titel: q.titel.replace(/ \((?:Str|letzter).*\)$/, '') + ' (Str. ' + m[2] + (m[3] ? '-' + m[3] : '') + ')', quelle: 'ansage' }; delete ist[i].unsicher; } }
  // Die Folie nennt nur die Nummer oder die Strophen unlesbar („442, 1724748“), angesagt sind „442 die Strophen 1, 2, 7 und 8“ (30.12.2021)
  for (const [i, k] of ist.entries()) { const n = k.kat === K.GESANG && (!k.unsicher || k.von > 60) && (/^GB (\d+): [^(]*$/.exec(k.titel || '') || [])[1]; if (!n) continue; const m = S.gesagteStrophen(alles.filter(t => t[1] > k.von - 50 && t[0] < k.von + 2).map(t => t[2]).join(' '), n); if (m.length && new Set(m).size === 1) { ist[i] = { ...k, titel: k.titel + m[0] }; if (m.length > 1) delete ist[i].unsicher; } } // mit Strophen zweimal angesagt: sicher
  // Steht „Evangelisation“ auf der neutralen Folie, sind die langen Ansprachen ohne Bibelfolie Predigten
  if (folien.some(f => ['deu6', 'deu3'].some(n => /(?:^|\n)\W*Evangelisation\W*(?:\n|$)/.test((d.gelesen[f.bild] || {})[n] || '')))) { let n = 0; for (const [i, k] of fertig.entries()) if ((k.kat === BEITRAG || k.kat === 'Predigt') && !k.titel && k.bis - k.von >= 600) fertig[i] = { ...k, kat: 'Predigt', art: 'Predigt', titel: 'Evangelisation' + (n++ ? ' (Fortsetzung)' : ''), unsicher: false }; }
  // Ein kurzer Rest derselben Predigt nach einer Pause („Wir singen zum Schluss …“) ist kein eigenes Kapitel
  // Nur die Bibelfolie ist schon weg, und der Prediger zählt weiter („Viertens …“): Es ist noch dieselbe Predigt (17.03.2022)
  // Ebenso, wenn die Bibelfolie nur kurz stand und der Prediger mit eigenen Bildern lange weiterspricht (14.11.2021)
  const zaehltWeiter = (v, k) => v.kat === 'Predigt' && k.kat === BEITRAG && !k.titel && k.unsicher && k.von - v.bis <= 3 && (v.titel && v.bis - v.von < 300 && k.bis - k.von >= 900 || /(?<!\p{L})(?:zweitens|drittens|viertens|fünftens)(?!\p{L})/iu.test(alles.filter(t => t[0] >= k.von - 3 && t[1] <= k.bis + 3).map(t => t[2]).join(' ')));
  // „Gnade sei mit euch und Friede …“ ist der Gruß am Anfang der Predigt (14.11.2021)
  const gesagt = k => alles.filter(t => t[0] >= k.von - 25 && t[1] <= k.bis + 2).map(t => t[2]).join(' ');
  for (const k of [...fertig]) { if (k.kat !== GEBET || k.titel) continue; const t = gesagt(k), n = fertig.find(x => x.kat === 'Predigt' && x.titel && x.von >= k.bis - 1 && x.von - k.bis <= 3);
    if (n && /^\W*(?:liebe )?gnade sei mit euch/i.test(t)) { fertig.splice(fertig.indexOf(k), 1); fertig[fertig.indexOf(n)] = { ...n, von: k.von }; } }
  const ganz = []; for (const k of [...ist, ...fertig].sort((a, b) => a.von - b.von)) { const v = ganz[ganz.length - 1]; if (v && zaehltWeiter(v, k)) ganz[ganz.length - 1] = { ...v, bis: k.bis }; else if (v && k.kat === 'Predigt' && v.kat === 'Predigt' && k.titel === v.titel.replace(/ \(Fortsetzung\)$/, '') + ' (Fortsetzung)' && (k.bis - k.von < 60 || v.bis - v.von < 120) && k.von - v.bis <= 30) ganz[ganz.length - 1] = { ...v, bis: k.bis }; else ganz.push(k); }
  // Die Übertragung beginnt mitten im Lied, und ein leiser Anfang davon wurde für ein Gebet gehalten: ohne Pause dazwischen ist alles das erste Lied (03.04.2022)
  if (ganz.length > 1 && ganz[0].von < 60 && !K.istMusik(ganz[0]) && !ganz[0].titel && ganz[0].bis - ganz[0].von <= 180 && ganz[1].kat === K.GESANG && ganz[1].von - ganz[0].bis < 2 && ganz[1].bis - ganz[1].von < 60) ganz.splice(0, 2, { ...ganz[1], von: 0, titel: '', unsicher: true });
  return { kapitel: runde(ganz, dauer), gehoert: zahl.reduce((n, x) => n + x, 0), stellen: zahl.length };
}

// ---------- Vergleich ----------
const sek = x => typeof x === 'number' ? x : K.sekunden(String(x));
function vergleiche(ist, soll, ton) {
  const g = S.deutlich(ton).grenze, laut = (a, e) => { let n = 0; for (let i = Math.max(0, Math.round(a * JE)); i < Math.min(ton.b.length, e * JE); i++) if (ton.b[i] < g) n++; return n / JE; }, y = soll.filter(k => !K.istMusik(k) && k.bis).map(k => ({ ...k, a: sek(k.von), e: sek(k.bis) })), x = ist.filter(k => !K.istMusik(k)), zahl = {}, zeilen = [];
  const plus = (n, w = 1) => zahl[n] = (zahl[n] || 0) + w, w = t => S.wortliste(t || '').join(' ');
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
module.exports = { schlussvers, unverstanden, russischeStelle, beichtablauf, istBeichte, bibelstelle, bibelfolie, hoerbar, pause, ablauf, reime, deuteGehoertes, eroeffnung, nachhoeren, schlussgebete, gottesdienst, vergleiche };
if (require.main === module) nachrechnen(process.argv[3]).catch(x => { console.log('FEHLER: ' + x.stack); process.exitCode = 1; });
