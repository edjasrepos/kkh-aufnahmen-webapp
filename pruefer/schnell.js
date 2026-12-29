// Schneller erster Lauf ohne Claude: findet die Lieder eines Gottesdienstes aus Lautstärke und Folien, mit genauem Anfang und Ende. Noch im Test, trägt nichts ein.
// node schnell.js test [ANZAHL]   läuft bei GitHub im Daten-Repo: vergleicht mit den fertigen Kapiteln schon eingetragener Gottesdienste, die jüngsten zuerst
// Gelesen werden nur arbeit/ID/ergebnis.tgz, arbeit/ID/eingetragen.json und der Ton. Geschrieben wird nur mit einem AUFTRAG { offenAn }: probe/schnell.json mit den Einzelheiten; die Adressen zum Abholen und Löschen gibt es nur verschlossen.
// Die Ausgaben sind öffentlich: nur Zahlen, nie Kennungen, Titel, Zeiten oder Text.
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process'), K = require('../kern.js');
const panne = t => Object.assign(new Error(t), { offen: true });

// ---------- Lautstärke ----------
// Ein Wert je 50 ms, wie überall hier: hohe Zahl = leise. 20 Werte sind eine Sekunde
const JE = 20, RATE = 16000, BLOCK = RATE / JE;
const REGEL = {
  still: 33,        // so viel leiser als die lauten Stellen des Gottesdienstes gilt als Stille
  kern: 9,          // sicherer Gesang: höchstens so viel leiser als die lauten Stellen
  kernLang: 30,     // und mindestens so viele Sekunden
  luft: .22,        // Anteil kurzer Einbrüche, ab dem es Rede ist
  stet: .5,         // gleiten die Töne stärker als so, ist es Rede
  einbruch: 14,     // ein Einbruch ist so viel leiser als die lauten Teile ringsum
  pauseVor: 5,      // so lange darf es zwischen Vorspiel und Gesang still sein
  pauseNach: 7,     // so lange zwischen zwei Strophen
  musik: 3,         // hinter einer Pause muss mindestens so lange Musik kommen, sonst war es ein Geräusch
  rede: 3,          // so viele Sekunden Rede am Stück beenden das Lied
  rand: 0           // keine Zugabe: Die App spielt schon 2 Sekunden davor und danach mit
};
const anteil = (l, p) => { const s = [...l].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
// Betrag des Spektrums eines Blocks bis 2500 Hz, davon nur, was aus der Umgebung herausragt: die einzelnen Töne
const N = 1024, HANN = Float64Array.from({ length: BLOCK }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / BLOCK)), COS = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos(2 * Math.PI * i / N)), SIN = Float64Array.from({ length: N / 2 }, (_, i) => Math.sin(2 * Math.PI * i / N)), DREH = Uint16Array.from({ length: N }, (_, i) => { let r = 0; for (let k = 0; k < 10; k++) r |= (i >> k & 1) << 9 - k; return r; });
const VON = 10, BIS = 160, WEIT = 6;
function toene(x) {
  const re = new Float64Array(N), im = new Float64Array(N); for (let i = 0; i < BLOCK; i++) re[DREH[i]] = x[i] * HANN[i];
  for (let l = 2; l <= N; l *= 2) for (let h = l / 2, st = N / l, a = 0; a < N; a += l) for (let k = 0; k < h; k++) { const c = COS[k * st], d = -SIN[k * st], p = a + k, q = p + h, u = re[q] * c - im[q] * d, v = re[q] * d + im[q] * c; re[q] = re[p] - u; im[q] = im[p] - v; re[p] += u; im[p] += v; }
  const m = new Float64Array(BIS + WEIT + 1); for (let i = VON - WEIT; i < m.length; i++) m[i] = Math.sqrt(Math.hypot(re[i], im[i])); const r = new Float64Array(BIS - VON); let q = 0;
  for (let i = VON; i < BIS; i++) { let s = 0; for (let k = i - WEIT; k <= i + WEIT; k++) s += m[k]; const v = Math.max(0, m[i] - s / (2 * WEIT + 1)); r[i - VON] = v; q += v * v; } q = Math.sqrt(q) || 1; for (let i = 0; i < r.length; i++) r[i] /= q; return r;
}
// Puffer mit 16-Bit-Ton, 16 kHz, mono. b: Lautstärke, stet: wie ähnlich die Töne denen von vor 200 ms sind (0 bis 1). Musik hält Töne, beim Sprechen gleiten sie
function klang(stuecke) {
  const b = [], stet = [], x = new Float64Array(BLOCK), alt = []; let q = 0, n = 0, rest = null;
  for (let d of stuecke) {
    if (rest) { d = Buffer.concat([rest, d]); rest = null; } if (d.length % 2) { rest = Buffer.from(d.subarray(-1)); d = d.subarray(0, -1); }
    for (let o = 0; o < d.length; o += 2) { const s = d.readInt16LE(o) / 32768; x[n] = s; q += s * s; if (++n === BLOCK) { b.push(Math.round(-100 * Math.log10(q / n + 1e-10)) / 10); q = n = 0; const t = toene(x); let g = 0; if (alt.length === 4) { const v = alt.shift(); for (let i = 0; i < t.length; i++) g += t[i] * v[i]; } alt.push(t); stet.push(Math.round(g * 100) / 100); } }
  }
  return { b, stet };
}
// Je Sekunde: S still, M Musik (gleichmäßig), R Rede (viele kurze Einbrüche oder gleitende Töne). Längere Stille daneben zählt nicht mit, sonst sähe jeder Rand nach Rede aus
function arten(b, stet = null, R = REGEL) {
  const n = Math.floor(b.length / JE), spitze = anteil(b, .1), grenze = spitze + R.still, lang = new Uint8Array(b.length); let a = null;
  for (let i = 0; i <= b.length; i++) { if (i < b.length && b[i] >= grenze) { if (a === null) a = i; } else if (a !== null) { if (i - a >= JE * .8) lang.fill(1, a, i); a = null; } }
  const je = []; for (let s = 0; s < n; s++) {
    let stille = 0; for (let i = s * JE; i < (s + 1) * JE; i++) stille += lang[i]; if (stille > JE * .6) { je.push('S'); continue; }
    const l = [], t = []; for (let i = Math.max(0, (s - 1.5) * JE); i < Math.min(b.length, (s + 2.5) * JE); i++) if (!lang[i]) { l.push(b[i]); if (stet && b[i] < grenze) t.push(stet[i]); } const oben = anteil(l, .2); je.push(l.filter(x => x > oben + R.einbruch).length / l.length >= R.luft || t.length && anteil(t, .5) < R.stet ? 'R' : 'M');
  }
  return { je, spitze, grenze, n };
}
// Sicherer Gesang: laut und über eine halbe Minute gleichmäßig
function kerne(b, w, R = REGEL) {
  const mitte = []; for (let s = 0; s < w.n; s++) mitte.push(anteil(b.slice(s * JE, (s + 1) * JE), .5)); const r = []; let a = null;
  const gut = s => { const l = mitte.slice(Math.max(0, s - 7), s + 8), m = anteil(l, .5), z = w.je.slice(Math.max(0, s - 7), s + 8); return m <= w.spitze + R.kern && z.filter(x => x === 'M').length >= z.length * .7; };
  for (let s = 0; s <= w.n; s++) { if (s < w.n && gut(s)) { if (a === null) a = s; } else if (a !== null) { if (s - a >= R.kernLang) r.push([a, s]); a = null; } } return r;
}
// Von einer sicheren Stelle aus in eine Richtung bis zum letzten Ton, der noch zum Lied gehört. Sekunde des letzten Tons
function rand(w, ab, richtung, pause, R = REGEL, stopp = richtung < 0 ? -1 : w.n) {
  let letzte = ab, still = 0, rede = 0, musik = 0, neu = null;
  for (let s = ab; s !== stopp && s >= 0 && s < w.n; s += richtung) {
    const x = w.je[s];
    if (x === 'S') { still++; rede = 0; musik = 0; neu = null; if (still > pause) break; continue; }
    if (x === 'R') { musik = 0; if (++rede >= R.rede) break; continue; }
    rede = 0; if (!still) { letzte = s; continue; } // läuft einfach weiter
    neu = s; if (++musik >= R.musik) { letzte = neu; still = 0; }
  }
  return letzte;
}
// Auf 50 ms genau: der erste (oder letzte) Ton in der gefundenen Sekunde und gleich daneben
function genau(b, w, s, richtung, tief) {
  let i = richtung < 0 ? (s + 1) * JE - 1 : s * JE, fund = i, leise = 0; const halt = richtung < 0 ? Math.max(0, tief, s - 1) * JE : Math.min(w.n, tief, s + 2) * JE - 1; // nie weiter, sonst liefe es in die Ansage hinein
  for (; richtung < 0 ? i >= halt : i <= halt; i += richtung) { if (b[i] < w.grenze) { fund = i; leise = 0; } else if (++leise >= JE * .8) break; }
  return richtung < 0 ? fund / JE : (fund + 1) / JE;
}
// wechsel: Zeiten, zu denen eine Folie mit einem anderen Lied kommt. Folien sind nur auf einige Sekunden genau: geteilt wird an der leisesten Stelle in der Nähe
function lieder(b, wechsel = [], stet = null, R = REGEL) {
  if (!b.length) return []; const w = arten(b, stet, R), l = [];
  for (const [a, e] of kerne(b, w, R)) { const m = Math.floor((a + e) / 2); if (l.length && m < l[l.length - 1].e) continue; l.push({ a: rand(w, m, -1, R.pauseVor, R, l.length ? l[l.length - 1].e : -1), e: rand(w, m, 1, R.pauseNach, R) }); }
  const teile = []; for (const x of l) {
    let a = x.a; for (const t of wechsel.filter(t => t > x.a + 20 && t < x.e - 20).sort((p, q) => p - q)) {
      let ort = null, best = 0; for (let i = Math.max(a + 15, t - 25) * JE, n = 0; i < Math.min(x.e - 10, t + 25) * JE; i++) { n = b[i] >= w.grenze ? n + 1 : 0; if (n > best) { best = n; ort = i; } }
      if (ort !== null && best >= JE * .8) { teile.push({ a, e: Math.floor((ort - best) / JE) }); a = Math.floor((ort + 1) / JE); }
    }
    teile.push({ a, e: x.e });
  }
  const r = teile.map((x, i) => ({ ton: genau(b, w, x.a, -1, i ? teile[i - 1].e + 1 : 0), aus: genau(b, w, x.e, 1, i + 1 < teile.length ? teile[i + 1].a : w.n) })).filter(x => x.aus - x.ton >= 20);
  return r.map((x, i) => ({ ...x, von: Math.max(0, i ? Math.ceil(r[i - 1].aus) : 0, Math.floor(x.ton - R.rand)), bis: Math.min(w.n, i + 1 < r.length ? Math.floor(r[i + 1].ton) : w.n, Math.ceil(x.aus + R.rand)) }));
}

// ---------- Folien ----------
const schlicht = s => s.replace(/[|_~=<>{}\[\]\\]+/g, ' ').replace(/\s+/g, ' ').trim(), wort = s => (s.match(/\p{L}{2,}/gu) || []).length;
function buch(text) { // Zeilen „GL 291: Titel“
  const m = new Map(); for (const z of String(text).split('\n')) { const x = /^\W*(GB|GL|Песнь возрождения) (\d{1,4}): (.+?)\s*$/.exec(z); if (x) m.set(x[1] + ' ' + x[2], x[3]); } return m;
}
// Angesagte oder eingeblendete Nummer. Die Texterkennung liest G gern als 6 und B als 8
function nummer(text, verzeichnis = new Map()) {
  const m = /(?:^|[^\p{L}\d])[G6]\s?([BL8])\.?\s*(?:Nr\.?\s*)?(\d{1,3})(?!\d)/u.exec(text), r = /Песнь\s+возрождения\D{0,5}(\d{1,4})/i.exec(text); if (!m && !r) return null;
  const n = m ? (m[1] === 'L' ? 'GL ' : 'GB ') + +m[2] : 'Песнь возрождения ' + +r[1], t = verzeichnis.get(n); return { kat: K.GESANG, art: K.GESANG, titel: n + (t ? ': ' + t : ''), sicher: !!t };
}
// Was steht auf der Folie? { kat, art, titel, sicher } oder null
function deute(text, verzeichnis) {
  const z = String(text).split('\n').map(schlicht).filter(x => /[\p{L}\d]{2}/u.test(x)), nr = nummer(z.join('\n'), verzeichnis); if (nr) return nr;
  for (let i = 0; i < z.length; i++) {
    if (z[i].length > 90) continue; const x = K.erkenne(z[i]), kat = K.kategorie(x.art); if (kat === 'Berichte/Beiträge' || !x.titel && x.art.length > 40) continue;
    const dazu = z.slice(i + 1).find(q => wort(q) && !/\d{1,2}[.:]\d\d|klosterkirche|gottesdienst|herzlich willkommen/i.test(q)), titel = (x.titel || dazu || '').replace(/^["„“”«»'\s]+|["„“”«»'\s]+$/g, '').slice(0, 200); return { kat, art: x.art, titel, sicher: !!titel };
  }
  return null;
}
function ruf(prog, args, stuecke) { return new Promise((gut, schlecht) => { const p = spawn(prog, args, { stdio: ['ignore', 'pipe', 'ignore'], env: { PATH: process.env.PATH, OMP_THREAD_LIMIT: '1', ...(process.env.TESSDATA_PREFIX && { TESSDATA_PREFIX: process.env.TESSDATA_PREFIX }) } }), l = stuecke || []; p.stdout.on('data', x => l.push(x)); p.on('error', () => schlecht(panne('Ein Hilfsprogramm fehlt.'))); p.on('close', c => c === 0 ? gut(l) : schlecht(panne('Ein Hilfsprogramm ist gescheitert.'))); }); }
const lesen = async (bild, sprache) => Buffer.concat(await ruf('tesseract', [bild, '-', '-l', sprache, '--psm', '11'])).toString('utf8');
async function liesFolien(F, ordner, verzeichnis) { // Map: Foliennummer -> Deutung oder null
  const je = new Map(), offen = [], gelesen = {}; for (const q of F.folien) if (!offen.some(x => x.nr === q.nr)) offen.push(q);
  await Promise.all(Array.from({ length: Math.max(1, os.cpus().length) }, async () => { for (let q; (q = offen.shift());) {
    const bild = path.join(ordner, 'bilder', String(q.bild).padStart(5, '0') + '.jpg'); let d = null; if (fs.existsSync(bild)) try { const t = gelesen[q.nr] = [await lesen(bild, 'deu')]; d = deute(t[0], verzeichnis); if (!d) { t.push(await lesen(bild, 'rus')); d = nummer(t[1], verzeichnis); } } catch (x) { if (x.message.includes('fehlt')) throw x; } je.set(q.nr, d);
  } })); je.gelesen = gelesen; return je;
}
const schluessel = d => d && K.MUSIK.includes(d.kat) ? d.kat + '|' + K.woerter(d.titel).join(' ') : null;
function wechselAus(F, je) { const r = []; let v = null; for (const q of F.folien) { const s = schluessel(je.get(q.nr)); if (s && v && s !== v) r.push(q.von); if (s) v = s; } return r; }
// Lieder, Folien und der schon erkannte Text zusammen. Unklares ist unsicher, unklare Art wird „Weitere Lieder“
function kapitel(l, F, je, text = [], verzeichnis = new Map()) {
  return l.map(x => {
    const z = F.folien.map(q => ({ q, d: je.get(q.nr), n: Math.min(q.bis, x.bis - 5) - Math.max(q.von, x.von - 20) })).filter(y => y.n > 0 && schluessel(y.d)).sort((p, q) => q.n - p.n)[0], alt = z && z.q === F.folien[0]; // die erste Folie kann noch vom letzten Mal sein
    const an = text.filter(t => t[1] > x.von - 40 && t[0] < x.von + 5).map(t => t[2]).join(' '), sag = nummer(an, verzeichnis) || gesagt(an, verzeichnis), k = { von: x.von, bis: x.bis, ton: x.ton, aus: x.aus };
    if (z && !(alt && sag && sag.titel !== z.d.titel)) return { ...k, kat: z.d.kat, art: z.d.art, titel: z.d.titel, quelle: 'folie', ...((alt || !z.d.sicher) && { unsicher: true }) };
    if (sag) return { ...k, kat: sag.kat, art: sag.art, titel: sag.titel, quelle: 'ansage', unsicher: true }; return { ...k, kat: 'Weitere Lieder', art: 'Weitere Lieder', titel: '', quelle: 'keine', unsicher: true };
  });
}
// „Wir singen Lied 291“ ohne Buch: nur, wenn die Nummer in genau einem Buch steht
function gesagt(text, verzeichnis) { const m = [...String(text).matchAll(/(?:lied|nummer|nr\.?)\s+(?:nummer\s+)?(\d{1,3})(?!\d)/gi)].pop(); if (!m) return null; const l = ['GL ', 'GB '].map(b => b + +m[1]).filter(n => verzeichnis.has(n)); return { kat: K.GESANG, art: K.GESANG, titel: l.length === 1 ? l[0] + ': ' + verzeichnis.get(l[0]) : '', sicher: false }; }

// ---------- Vergleich ----------
const sek = x => typeof x === 'number' ? x : K.sekunden(String(x));
// soll: fertige Kapitel. Es zählt, was „Nur Lieder“ in der App zeigt, also Musik ohne Gemeinsamen Gesang
function vergleiche(ist, soll) {
  const s = soll.filter(k => K.istMusik(k) && k.bis !== undefined).map(k => ({ ...k, a: sek(k.von), e: sek(k.bis) })), nurLieder = k => K.istMusik(k) && k.kat !== K.GESANG, benutzt = new Set(), l = [];
  const schnitt = (x, y) => Math.min(x.bis, y.e) - Math.max(x.von, y.a);
  for (const y of s) { const x = ist.filter(x => !benutzt.has(x)).sort((p, q) => schnitt(q, y) - schnitt(p, y))[0], da = x && schnitt(x, y) >= (y.e - y.a) / 2 && x.bis - x.von <= 2 * (y.e - y.a) + 20; if (da) benutzt.add(x); if (nurLieder(y)) l.push({ soll: y, ist: da ? x : null }); else if (da) x.gemeinsam = true; }
  const da = l.filter(x => x.ist), n = f => da.filter(f).length, w = t => K.woerter(t || '').join(' ');
  return { paare: l, zahlen: { lieder: l.length, gefunden: da.length, vorspielWeg: n(x => x.ist.von - x.soll.a > 2), ruheDavor: n(x => x.soll.a - x.ist.von > 3), endeWeg: n(x => x.soll.e - x.ist.bis > 2), ruheDanach: n(x => x.ist.bis - x.soll.e > 3), artGleich: n(x => x.ist.kat === x.soll.kat), sichtbar: n(x => nurLieder(x.ist)), titelSoll: n(x => x.soll.titel), titelGleich: n(x => x.soll.titel && w(x.ist.titel) === w(x.soll.titel)), titelFolie: n(x => x.ist.quelle === 'folie'), titelLeer: n(x => !x.ist.titel), titelFalsch: n(x => x.soll.titel && x.ist.titel && !x.ist.unsicher && w(x.ist.titel) !== w(x.soll.titel)), zuviel: ist.filter(x => !benutzt.has(x) && nurLieder(x)).length, gemeinsamDrin: ist.filter(x => x.gemeinsam && nurLieder(x)).length } };
}
const TEXT = [['lieder', 'Lieder nach den fertigen Kapiteln'], ['gefunden', 'davon gefunden'], ['sichtbar', 'davon bei „Nur Lieder“ zu sehen'], ['vorspielWeg', 'Anfang mehr als 2 s zu spät'], ['ruheDavor', 'Anfang mehr als 3 s zu früh'], ['endeWeg', 'Ende mehr als 2 s zu früh'], ['ruheDanach', 'Ende mehr als 3 s zu spät'], ['artGleich', 'Art gleich'], ['titelFolie', 'Titel oder Art von der Folie'], ['titelSoll', 'Lieder mit bekanntem Titel'], ['titelGleich', 'Titel gleich'], ['titelLeer', 'ohne Titel'], ['titelFalsch', 'als sicher markiert, aber anderer Titel'], ['zuviel', 'Lieder zu viel'], ['gemeinsamDrin', 'Gemeinsamer Gesang nicht erkannt']];
const summe = l => Object.fromEntries(TEXT.map(([n]) => [n, l.reduce((s, x) => s + x[n], 0)]));

// ---------- Test bei GitHub ----------
async function test(anzahl) {
  const e = process.env, O = require('./offline.js'), C = require('./kapitel.js'), U = require('./umschlag.js'), offenAn = e.AUFTRAG ? U.oeffne(e.AUFTRAG, e.ZUGANGSCODE || '').offenAn : '', l = await C.liste('kkh-eingang', 'arbeit/');
  const zeit = n => (l.find(x => x.name === n) || { zeit: 0 }).zeit, ids = l.map(x => (/^arbeit\/([^/]+)\/eingetragen\.json$/.exec(x.name) || [])[1]).filter(id => id && K.nurTon(id) && zeit('arbeit/' + id + '/ergebnis.tgz')).sort((a, b) => zeit('arbeit/' + b + '/eingetragen.json') - zeit('arbeit/' + a + '/eingetragen.json')).slice(0, anzahl);
  if (!ids.length) throw panne('Kein fertiger Gottesdienst mit Messwerten da.'); const V = buch(await C.gibVerzeichnis()), alle = [], genaues = [], stetMusik = [], stetRede = []; console.log('Gottesdienste im Test: ' + ids.length + ', Titel im Verzeichnis: ' + V.size);
  for (const id of ids) {
    const o = fs.mkdtempSync(path.join(e.RUNNER_TEMP || os.tmpdir(), 'kkh-schnell-')), f = n => path.join(o, n);
    try {
      await O.hole('arbeit/' + id + '/ergebnis.tgz', f('e.tgz')); O.prog('tar', ['-xzf', f('e.tgz'), '-C', o]); await O.hole('arbeit/' + id + '/eingetragen.json', f('soll.json')); await O.hole('/' + K.tonDatei(id), f('ton.m4a'));
      let uhr = Date.now(); const dauer = () => { const s = Math.round((Date.now() - uhr) / 1000); uhr = Date.now(); return s; }, F = O.lies(f('folien.json')), T = O.lies(f('text.json'));
      const { b, stet } = klang(await ruf('ffmpeg', ['-v', 'error', '-nostdin', '-i', f('ton.m4a'), '-map', '0:a:0', '-af', 'aresample=async=1:first_pts=0', '-ar', String(RATE), '-ac', '1', '-f', 's16le', 'pipe:1'])), t1 = dauer(), je = await liesFolien(F, o, V), t2 = dauer();
      const ist = kapitel(lieder(b, wechselAus(F, je), stet), F, je, T.teile, V), t3 = dauer(), v = vergleiche(ist, O.lies(f('soll.json')).gottesdienste[0].kapitel); alle.push(v.zahlen); const grenze = anteil(b, .1) + REGEL.still; for (const k of O.lies(f('soll.json')).gottesdienste[0].kapitel) { const w = K.istMusik(k) ? stetMusik : k.kat === 'Predigt' ? stetRede : null; if (w && k.bis) for (let i = sek(k.von) * JE; i < sek(k.bis) * JE && i < b.length; i++) if (b[i] < grenze) w.push(stet[i]); } genaues.push({ id, ist, soll: O.lies(f('soll.json')).gottesdienste[0].kapitel, folien: F.folien, gelesen: je.gelesen, text: T.teile, b, stet });
      console.log('Gottesdienst ' + alle.length + ': gefunden ' + v.zahlen.gefunden + ' von ' + v.zahlen.lieder + '; Sekunden für Lautstärke ' + t1 + ', Folien ' + t2 + ' (' + je.size + ' Stück), Lieder ' + t3);
    } finally { fs.rmSync(o, { recursive: true, force: true }); }
  }
  const s = summe(alle); for (const [n, t] of TEXT) console.log(t + ': ' + s[n]);
  const reihe = l => l.length ? [.1, .5, .9].map(p => anteil(l, p)).join(' / ') : '-'; console.log('Stehende Töne (wenig / Mitte / viel): Musik ' + reihe(stetMusik) + ', Predigt ' + reihe(stetRede)); // zum Einstellen von REGEL.stet
  if (offenAn) { await O.ruf('PUT', 'probe/schnell.json', JSON.stringify(genaues)); console.log('VERSCHLOSSEN ' + U.verschliesse({ url: await O.adresse('probe/schnell.json', 'GET', 21600), weg: await O.adresse('probe/schnell.json', 'DELETE', 21600) }, offenAn)); }
}
module.exports = { JE, REGEL, klang, arten, kerne, lieder, buch, nummer, gesagt, deute, liesFolien, wechselAus, kapitel, vergleiche, summe };
if (require.main === module) (async () => { if (process.argv[2] !== 'test') throw panne('Unbekannter Schritt.'); const n = Number(process.argv[3] || 3); if (!Number.isInteger(n) || n < 1 || n > 20) throw panne('Die Anzahl muss zwischen 1 und 20 liegen.'); await test(n); })().catch(x => { console.log('::error::' + (x.offen ? x.message : 'Unerwarteter Fehler.')); process.exitCode = 1; });
