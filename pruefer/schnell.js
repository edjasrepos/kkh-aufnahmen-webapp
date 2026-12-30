// Durchlauf 1, ohne Claude: findet die Lieder eines Gottesdienstes aus Lautstärke und Folien, mit genauem Anfang und Ende, dazu grobe Kapitel für den Rest. Läuft bei GitHub im Daten-Repo („Durchlauf 1“).
// Aufgerufen wird es von zwei.js.
// node schnell.js test [ANZAHL]   läuft bei GitHub im Daten-Repo: vergleicht mit den fertigen Kapiteln schon eingetragener Gottesdienste, die jüngsten zuerst
// node schnell.js nachrechnen DATEI   rechnet mit geholten Einzelheiten nach (schnell-holen.sh), nie bei GitHub: nennt Titel und Zeiten
// Gelesen werden nur arbeit/ID/ergebnis.tgz, arbeit/ID/eingetragen.json und der Ton. Geschrieben wird nur mit einem AUFTRAG { offenAn }: probe/schnell.json mit den Einzelheiten; die Adressen zum Abholen und Löschen gibt es nur verschlossen.
// Die Ausgaben sind öffentlich: nur Zahlen, nie Kennungen, Titel, Zeiten oder Text.
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process'), K = require('../kern.js');
const panne = t => Object.assign(new Error(t), { offen: true });

// ---------- Lautstärke ----------
// Ein Wert je 50 ms, wie überall hier: hohe Zahl = leise. 20 Werte sind eine Sekunde
const JE = 20, RATE = 16000, BLOCK = RATE / JE;
// Wie K.woerter, aber auch mit russischen Buchstaben; dort fallen sie weg
const wortliste = t => /[а-яё]/i.test(t) ? String(t).toLowerCase().replace(/ё/g, 'е').split(/[^\p{L}\d]+/u).filter(Boolean) : K.woerter(t);
const REGEL = {
  still: 33,        // so viel leiser als die lauten Stellen des Gottesdienstes gilt als Stille
  verklungen: 22,   // ab so viel leiser ist am Ende eines Liedes nur noch Nachhall
  einbruch: 14,     // ein kurzer Einbruch ist so viel leiser als die lauten Teile ringsum
  wechsel: 12,      // so deutlich muss es sein, dass Musik beginnt oder endet; höher = weniger, längere Stücke
  mindest: 25,      // kürzere Stücke sind kein Lied (Sekunden)
  klar: 3,          // Stücke, die im Mittel weniger nach Musik klingen, fallen weg
  geraeusch: 12,    // so viele Sekunden ganz ohne Töne am Anfang sind kein Vorspiel, sondern Geräusche vor dem Orchester
  vorspiel: 12,     // so weit vor dem klaren Beginn wird nach den ersten Tönen nach einer Ruhe gesucht
  zuLang: 10,       // so lange Stille trennt immer
  pause: 7,         // so lange Stille trennt zwei Lieder, wenn die Folie nichts anderes sagt
  // Gewichte für „ist Musik“, eingestellt am 29.12.2026 an 8 Gottesdiensten mit fertigen Kapiteln. Je Fenster (3 und 10 Sekunden): Lautstärke, Streuung, Einbrüche, stehende Töne; zuletzt der Grundwert
  gewichte: [1.26, .12, -4.93, 1.51, -5.84, -.92, -1.63, 25.97, -7.81]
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
// Je Sekunde: still (längere Stille) und punkte (größer als 0 = eher Musik, kleiner = eher Rede)
const GERECHNET = new WeakMap(); // derselbe Ton wird oft gebraucht
function deutlich(ton, R = REGEL) { const da = R === REGEL && GERECHNET.get(ton.b); if (da && da.stet === ton.stet) return da.w; const w = rechne(ton, R); if (R === REGEL) GERECHNET.set(ton.b, { stet: ton.stet, w }); return w; }
function rechne({ b, stet }, R) {
  const n = Math.floor(b.length / JE), spitze = anteil(b, .1), grenze = spitze + R.still, lang = new Uint8Array(b.length), still = [], punkte = []; let a = null;
  for (let i = 0; i <= b.length; i++) { if (i < b.length && b[i] >= grenze) { if (a === null) a = i; } else if (a !== null) { if (i - a >= JE * .8) lang.fill(1, a, i); a = null; } }
  for (let s = 0; s < n; s++) {
    let leise = 0, z = R.gewichte[8]; for (let i = s * JE; i < (s + 1) * JE; i++) leise += lang[i]; still.push(leise > JE * .6);
    [1.5, 5].forEach((h, k) => {
      const l = [], t = []; for (let i = Math.max(0, Math.floor((s + .5 - h) * JE)); i < Math.min(b.length, (s + .5 + h) * JE); i++) if (!lang[i]) { l.push(b[i]); t.push(stet[i]); } if (l.length < 8) return; l.sort((p, q) => p - q); const q = p => l[Math.min(l.length - 1, Math.floor(l.length * p))];
      [(q(.5) - spitze) / 10, (q(.8) - q(.2)) / 10, l.filter(x => x > q(.2) + R.einbruch).length / l.length, anteil(t, .5)].forEach((x, i) => { z += x * R.gewichte[k * 4 + i]; });
    }); punkte.push(z);
  }
  const mitte = still.map((_, s) => anteil(b.slice(s * JE, (s + 1) * JE), .5)); return { still, punkte, mitte, spitze, grenze, lang, n };
}
// Die beste Aufteilung in Musik und anderes; jeder Wechsel kostet etwas. [[von, bis], …] in Sekunden
function stuecke(w, R = REGEL) {
  const zurueck = []; let ja = 0, nein = 0; for (let s = 0; s < w.n; s++) { const p = w.still[s] ? -.3 : Math.max(-4, Math.min(4, w.punkte[s])), vj = nein - R.wechsel > ja, vn = ja - R.wechsel > nein, j = (vj ? nein - R.wechsel : ja) + p, m = (vn ? ja - R.wechsel : nein) - p; zurueck.push([vj, vn]); ja = j; nein = m; }
  const art = Array(w.n); let x = ja > nein; for (let s = w.n - 1; s >= 0; s--) { art[s] = x; if (zurueck[s][x ? 0 : 1]) x = !x; }
  const r = []; for (let s = 0, a = null; s <= w.n; s++) if (s < w.n && art[s]) { if (a === null) a = s; } else if (a !== null) { r.push([a, s]); a = null; } return r;
}
// Ränder säubern, auf 50 ms genau: Stille und einzelne Geräusche weg, ebenso Rede, die hinter (oder vor) einer Pause noch daran hängt. Das Vorspiel bleibt
function saubere(w, a, e, R = REGEL) {
  let vor = 0, z0 = 0; for (let i = 1; i <= R.vorspiel && a - i >= 0; i++) { if (w.still[a - i]) { if (z0 / Math.max(1, i - 1) > -5) vor = i - 1; break; } z0 += w.punkte[a - i]; } a -= vor; // die ersten Töne nach einer Pause klingen oft noch nicht klar nach Musik
  while (e - a > R.mindest && !w.still[e - 1] && w.mitte[e - 1] >= w.spitze + R.verklungen && w.mitte[e - 2] >= w.spitze + R.verklungen) e--; // Nachhall und Geräusche nach dem letzten Ton
  const inseln = []; let v = null; const ende = Math.min(w.n, e + 1) * JE, anfang = Math.max(0, a - 2) * JE; for (let i = anfang; i <= ende; i++) if (i < ende && !w.lang[i]) { if (v === null) v = i; } else if (v !== null) { inseln.push([v / JE, i / JE]); v = null; }
  const mittel = l => { let z = 0, n = 0; for (const [x, y] of l) for (let s = Math.floor(x); s < Math.ceil(y) && s < w.n; s++) if (!w.still[s]) { z += w.punkte[s]; n++; } return n ? z / n : 0; };
  while (inseln.length > 1) { const x = inseln[0], ruhe = inseln[1][0] - x[1], lang = x[1] - x[0]; if (ruhe >= 2 && lang < 5 || ruhe >= 4 && lang < 12) inseln.shift(); else break; }
  while (inseln.length > 1) { const x = inseln[inseln.length - 1], ruhe = x[0] - inseln[inseln.length - 2][1]; if (ruhe >= 2 && x[1] - x[0] < 3) inseln.pop(); else break; }
  for (let i = inseln.length - 1; i > 0; i--) if (inseln[i][0] - inseln[i - 1][1] >= 3 && mittel(inseln.slice(i)) < R.klar) inseln.length = i;
  for (let i = 1; i < inseln.length; i++) if (inseln[i][0] - inseln[i - 1][1] >= 3 && mittel(inseln.slice(0, i)) < R.klar) { inseln.splice(0, i); i = 0; }
  if (!inseln.length || mittel(inseln) < R.klar) return null; const l = inseln[inseln.length - 1], von = inseln[0][0], bis = l[1]; // ohne Pause am Rand gilt der Wechsel selbst
  return [von === anfang / JE && von < a && a > 0 ? a : von, bis === ende / JE ? Math.min(w.n, e) : bis];
}
// folien: [{ von, bis, lied }], lied nennt das Lied auf der Folie oder ist leer. Dieselbe Folie hält Strophen zusammen, eine andere trennt an der längsten Pause in der Nähe
function lieder(ton, folien = [], R = REGEL) {
  if (!ton.b.length) return []; const w = deutlich(ton, R), auf = s => (folien.find(q => s >= q.von && s < q.bis) || {}).lied || '';
  const pause = (a, e) => { let best = null; for (let i = Math.floor(a * JE), v = null; i <= e * JE; i++) if (i < e * JE && w.lang[i]) { if (v === null) v = i; } else if (v !== null) { if (!best || i - v > best[1] - best[0]) best = [v, i]; v = null; } return best && best.map(x => x / JE); };
  let l = []; for (const [a, e] of stuecke(w, R)) {
    let von = a; for (let s = a + 1; s < e; s++) if (w.still[s] && !w.still[s - 1]) { let z = s; while (z < e && w.still[z]) z++; if (z - s >= R.zuLang || z - s >= R.pause && !(auf(s - 3) && auf(s - 3) === auf(z + 3))) { l.push([von, s]); von = z; } s = z; } l.push([von, e]);
  }
  // Ein kurzer Vers gleich nach dem Lied: Pause ab 4 Sekunden, und die Folie des Liedes verschwindet kurz nach seinem Beginn
  l = l.flatMap(([a, e]) => { const q = folien.find(q => q.lied && q.von < a + 20 && q.bis > a + 60 && q.bis < e - 20), p = q && pause(Math.max(a + 60, q.bis - 20), q.bis); return p && p[1] - p[0] >= 4 && e - p[1] >= R.mindest && e - p[1] <= 65 ? [[a, p[0]], [p[1], e]] : [[a, e]]; });
  l = l.flatMap(([a, e]) => { const r = []; let v = auf(a + 10); for (const q of folien) if (q.lied && q.von > a + 15 && q.von < e - 15) { if (v && q.lied !== v) { const p = pause(Math.max(a + 10, q.von - 30), Math.min(e - 10, q.von + 30)); if (p) { r.push([a, p[0]]); a = p[1]; } } v = q.lied; } return [...r, [a, e]]; });
  l = l.map(([a, e]) => saubere(w, a, e, R)).filter(Boolean);
  // Orchester spielt auch Stellen, die nach Rede klingen: unter derselben Folie ohne Pause ist es ein Stück, und es beginnt an der letzten Pause um den Folienwechsel
  const orchester = s => folien.find(q => /^Orchester\|/.test(q.lied || '') && s >= q.von && s < q.bis), ruhig = (a, e) => { const p = pause(a, e); return !p || p[1] - p[0] < 2; };
  const geraeusch = (a, e) => { let s = Math.ceil(a); while (s < e && w.punkte[s] < 0) s++; return s - a >= R.geraeusch; }; const ersterTon = t => { let s = Math.floor(t); const klar = s => { const q = ton.stet.slice(s * JE, (s + 1) * JE); return q.reduce((x, y) => x + y, 0) / q.length >= .55; }; for (let i = 0; i < 10 && s > 0 && klar(s - 1); i++) s--; return Math.min(t, s); }; // Stühle, Noten, Stimmen: gehört nicht zum Stück
  l = l.reduce((r, x) => { const v = r[r.length - 1], q = orchester(x[0] + 3); if (v && q && orchester(v[1] - 3) === q && x[0] - v[1] < 25 && ruhig(v[1] - 1, x[0] + 1)) v[1] = x[1]; else r.push(x); return r; }, []);
  l.forEach((x, i) => { const q = orchester(x[0] + 3); if (!q || x[0] - q.von < 3 || x[0] - q.von > 40 || i && l[i - 1][1] > q.von - 12) return; const p = pause(Math.max(0, q.von - 12), x[0] + 1); if (p && p[1] < x[0] && p[1] - p[0] >= 2 && ruhig(p[1], x[0])) x[0] = geraeusch(p[1], x[0]) ? ersterTon(x[0]) : p[1]; }); l.forEach((x, i) => { if (i && x[0] < l[i - 1][1]) x[0] = l[i - 1][1]; });
  l = l.filter(([a, e]) => e - a >= R.mindest);
  return l.map(([a, e], i) => ({ ton: a, aus: e, von: Math.max(i ? Math.ceil(l[i - 1][1]) : 0, Math.floor(a)), bis: Math.min(w.n, Math.ceil(e)) })); // keine Zugabe: Die App spielt schon 2 Sekunden davor und danach mit
}

// ---------- Folien ----------
const schlicht = s => s.replace(/[|_~=<>{}\[\]\\]+/g, ' ').replace(/\s+/g, ' ').trim(), wort = s => (s.match(/\p{L}{2,}/gu) || []).length;
function buch(text) { // Zeilen „GL 291: Titel“
  const m = new Map(); for (const z of String(text).split('\n')) { const x = /^\W*(GB|GL|Песнь возрождения) (\d{1,4}): (.+?)\s*$/.exec(z); if (x) m.set(x[1] + ' ' + x[2], x[3]); } return m;
}
// Nummer in der Ansage oder auf der Folie: „Liederschatz 141“ (GL), „Wolga Gesangbuch 10, 1-5“ (GB). Die Texterkennung verstümmelt „Gesangbuch“ gern
const strophen = t => { // „, 1-3+8“ wird „ (Str. 1-3, 8)“, „, 4+5“ wird „ (Str. 4-5)“
  const m = /^\s*,\s*(\d{1,2}(?:\s*[-+–,]\s*\d{1,2})*)(?!\d)/.exec(t); if (!m) return ''; const l = m[1].split(/[+,]/).map(x => x.split(/[-–]/).map(Number)).reduce((r, x) => { const v = r[r.length - 1]; if (v && x[0] === v[v.length - 1] + 1) r[r.length - 1] = [v[0], x[x.length - 1]]; else r.push(x); return r; }, []); return ' (Str. ' + l.map(x => x.length > 1 ? x[0] + '-' + x[x.length - 1] : x[0]).join(', ') + ')';
};
// Angesagte Strophen zu einer Nummer, jede Ansage einzeln: „442 die Strophen 1, 2, 7 und 8“, „81, die ersten drei Verse“. „27, Vers 1, 27, Vers 1“ nennt die Nummer nur zweimal. „… und die letzte“ sagt keine Zahl
const gesagteStrophen = (sag, n) => [...sag.replace(/die ersten \p{L}+ (?:Strophen|Versen?),? und (?:die|den) (?:\p{L}+ )?letzten?/giu, '').replace(/(?:Strophen?|Versen?) \d[\d ,]*(?:und |bis )?(?:die|den) (?:\p{L}+ )?letzten?/giu, '').replace(/ und die (?=\d{1,2}(?!\d))/g, ' und ').replace(/die ersten (zwei|beiden|drei|vier|fünf|sechs) (Strophen|Verse)/gi, (g, z, v) => v + ' 1-' + { zwei: 2, beiden: 2, drei: 3, vier: 4, 'fünf': 5, sechs: 6 }[z.toLowerCase()]).matchAll(new RegExp('(?<!\\d)' + n + '[.,]? (?:Wir singen )?(?:die )?(?:Strophen?|Verse?) (\\d{1,2}(?:(?:, | und | bis |, und |-)(?!' + n + '(?!\\d))\\d{1,2})*)(?!\\d)', 'gi'))].map(x => strophen(', ' + x[1].replace(/ bis /g, '-').replace(/,? und /g, ', ')));
const mitKomma = t => { const s = String(t).replace(/(\d) (?=\d{1,2}[-–+,]\d)/g, '$1, '); return /schatz|хспа|зспа|сспа|гспа|Песнь/i.test(s) ? s : s.replace(/(\d{3}) (?=\d{1,2}(?![\d,+–-]))/g, '$1, '); }; // auch „216 1,3“ und „216 1“; // „330 1-2“: Vor den Strophen fehlt das Komma
function nummer(text, verzeichnis = new Map()) {
  const t = mitKomma(String(text).replace(/\s+/g, ' ')); let m, b; if ((m = /Песнь\s+возрождения\D{0,5}(\d{1,4})/i.exec(t))) b = 'Песнь возрождения '; else if ((m = /lieders*c?hatz\D{0,12}(\d(?: ?\d){0,3})(?!\d)/i.exec(t))) b = 'GL '; else if ((m = /(?:wolga|gesan(?!g(?!\p{L}))\p{L}+|gbuch)[^\d]{0,25}(\d{1,4})(?!\d)/iu.exec(t))) b = 'GB ';
  else if ((m = /(?:^|[^\p{L}\d])[G6]\s?([BL8])\.?\s*(?:Nr\.?\s*)?(\d{1,4})(?!\d)/u.exec(t))) { b = m[1] === 'L' ? 'GL ' : 'GB '; m[1] = m[2]; } if (!m) return null;
  const n = b + +m[1].replace(/ /g, ''), v = verzeichnis.get(n); return { kat: K.GESANG, art: K.GESANG, titel: n + (v ? ': ' + v : '') + (v ? strophen(t.slice(m.index + m[0].length)) : ''), sicher: !!v };
}
// Im roten Balken ist die Schrift schräg: Aus der 7 wird „/“, „7/“ oder „/7“. Alle Nummern, die gemeint sein können und die es im Buch gibt
const lesarten = (t, buch, verzeichnis) => {
  const m = /(?:^|[^\d/])([\d/]{1,6})(?=[^\d/]*$)/.exec(String(t).split('\n')[0].replace(/,.*$/, '')); if (!m) return []; let l = ['']; for (let i = 0; i < m[1].length;) { const paar = /^(?:7\/|\/7)/.test(m[1].slice(i)), z = m[1][i] === '/' ? '7' : m[1][i]; if (paar) { const rest = m[1].slice(i + 2); l = l.flatMap(x => [x + '7\u0000', x + '77']); i += 2; if (!rest) break; } else { l = l.map(x => x + z); i++; } }
  return [...new Set(l.map(x => +x.replace(/\u0000/g, '')))].filter(n => n && verzeichnis.has(buch + n));
};
// Deutsche und russische Zeile nennen dieselbe Nummer. Passen sie zusammen, ist sie sicher; sonst bleiben beide zur Wahl, und das Gehörte entscheidet
function balkenNummer(deu, rus, verzeichnis) {
  deu = mitKomma(deu); rus = mitKomma(rus);
  const PV = 'Песнь возрождения ', d = nummer(String(deu).replace(/(lieders*c?hat)z?(?=\s)/i, '$1z'), verzeichnis), r = nummer(String(rus).replace(/\//g, '7'), verzeichnis), buch = r && /^П/.test(r.titel) || /BO3|BOo?3|возрожд/i.test(deu + rus) ? PV : d && /^G[LB] /.test(d.titel) ? d.titel.slice(0, 3) : ''; if (!buch || !verzeichnis.size) return null;
  // „14°“ und „1-4 =“: Der Strich ging in einer Lesung verloren
  const teil = t => (/,\s*([\d+–-]+)/.exec(String(t).split('\n')[0]) || ['', ''])[1], strich = /^\d{2}$/.test(teil(deu)) && /^\d[-–]\d$/.test(teil(rus)) && teil(rus).replace(/\D/, '') === teil(deu) || (/\d{3}/.test(teil(deu)) || /^\/[+–-]\d/.test((/,\s*(\S+)/.exec(String(deu).split('\n')[0]) || ['', ''])[1])) && /^\d{1,2}(?:[-–+]\d{1,2})+$/.test(teil(rus)); // „145+7“ und „1+5+7“
 
  const str = strich ? strophen(', ' + teil(rus)) : /,\s*\d/.test(deu) && d ? (/ \(Str\. .*\)$/.exec(d.titel) || [''])[0] : '', a = lesarten(deu, buch, verzeichnis), b = lesarten(rus, buch, verzeichnis), beide = a.filter(n => b.includes(n)), k = n => ({ kat: K.GESANG, art: K.GESANG, titel: buch + n + ': ' + verzeichnis.get(buch + n) + str });
  // Reste hinter der Nummer („1 Г И“ statt „1119“): Es können verlorene Ziffern sein, das ganze Bild entscheidet
  const unrein = t => /\d[^\p{L}\d]*(?:\s\d+)?\s+\S*\p{L}/u.test(String(t).split('\n')[0].replace(/,.*$/, '')); if (beide.length === 1) return { ...k(beide[0]), sicher: !unrein(deu) && !unrein(rus) && (buch !== 'GL ' || beide[0] >= 100) }; /* auch kurze Nummern: „1“ war 1119 */ const l = beide.length ? beide : [...new Set([...a, ...b])]; if (!l.length) return null; return { ...k(l[0]), sicher: false, ...(l.length > 1 && { auch: l.map(n => k(n).titel) }) };
}
// Was steht auf der Folie? { kat, art, titel, sicher } oder null, auch bei der neutralen Folie zwischen den Teilen
// Der Jahresspruch 2021 („Meine Zeit steht in deinen Händen, Ps. 31,16“) füllt die Folie; was angesagt wird, steht darunter (24.12.2021)
const unterSpruch = t => (/Meine Zeit steht[\s\S]*?Ps ?\. ?31 ?[.,] ?16([\s\S]*)$/.exec(String(t || '')) || [])[1] || '';
function deute(text, verzeichnis = new Map()) {
  if (/(?<!\d)1\. ?Predigt[\s\S]*(?<!\d)2\. ?Predigt/.test(String(text))) return null; // Das ganze Programm auf einer Folie, sie steht den ganzen Gottesdienst (03.10.2021)
  const unten = unterSpruch(text); if (/\p{L}{4}/u.test(unten)) return deute(unten, verzeichnis);
  const z = String(text).split('\n').map(schlicht).filter(x => /[\p{L}\d]{2}/u.test(x)), alles = z.join(' '), nr = alles.length < 80 ? nummer(alles, verzeichnis) : null; if (nr) return nr;
  if (/^[^\p{L}]*Kinder[^\p{L}]*$/iu.test(alles) || alles.length < 60 && !/gottesdienst/i.test(alles) && z.some(x => /^(?:[^\p{L}]*\p{L}{1,2}[^\p{L}]+)?[^\p{L}]*Kinder(?:[^\p{L}]+\p{L}{1,2})?[^\p{L}]*$/u.test(x))) return { kat: 'Kinderchor', art: 'Kinderlied', titel: '', sicher: false, kinder: true }; // Lieder und Gedichte der Kinder unter einer Folie
  const bibeltext = new Set([...alles.matchAll(/(?<![\d,.-])(\d{1,3})(?=\p{L}{2})/gu)].map(m => m[1])).size >= 3; // „1Singet dem HERRN ein neues Lied“ ist kein Lied
  for (let i = 0; i < z.length; i++) {
    const m = /(?:^|[^\p{L}])((?:Gemeinsames? |Männer|Frauen|Jugend|Kinder|Gemischter )?(?:Chorlied|Chor|Gruppenlied|Kinderchor|Kinderlied|Jungschar(?:[ -]?lied)?|Orchester|Musikstück|Lied|Solo|Duett))(?!\p{L})\s*:?\s*(.*)$/iu.exec(z[i]); if (!m || alles.length > 200 && (z[i].length > 90 || bibeltext)) continue;
    if (/\(Kinder\)/i.test(m[2])) m[1] = 'Kinderchor'; // „Gruppenlied (Kinder)“ singt der Kinderchor (15.04.2022)
    const kat = K.kategorie(/jungschar/i.test(m[1]) ? 'Kinderlied' : m[1]), gut = t => (t.match(/\p{L}{3,}/gu) || []).length >= 2, dazu = m[2] || z.slice(i + 1).find(q => gut(q) && !/klosterkirche|gottesdienst/i.test(q)) || '', titel = (/^\W*\((?:Kinder|Jugend|Frauen|Männer|Geschwister)\)[^\p{L}]*(?:\p{L}{1,2}[^\p{L}]*)?$/iu.test(dazu) ? '' : dazu).replace(/^["„“”«»'\s]+|["„“”«»'\s]+$/g, '').slice(0, 200); if (/^Familie \p{Lu}[\p{L}-]+(?:[^\p{L}]+\p{L}{1,2})?[^\p{L}]*$/u.test(titel)) return { kat: kat === 'Weitere Lieder' ? 'Gruppenlied' : kat, art: kat === 'Weitere Lieder' ? 'Gruppenlied' : m[1], titel: '', sicher: false }; /* wer singt, nicht was */ return { kat, art: m[1], ...(gut(titel) || m[2] && /\p{L}{4}/u.test(titel) ? { titel, sicher: true } : { titel: '', sicher: false }) };
  }
  const x = z.length < 25 && z.find(q => K.erkenne(q).art === 'Predigt'); if (x) return { kat: 'Predigt', art: 'Predigt', titel: K.erkenne(x).titel, sicher: true };
  const einzig = alles.length < 30 && /(?:^|\D)(\d{3,4})\D*$/.exec(alles), l = einzig ? ['GL ', 'GB '].map(b => b + +einzig[1]).filter(n => verzeichnis.has(n)) : []; if (l.length === 1) return { kat: K.GESANG, art: K.GESANG, titel: l[0] + ': ' + verzeichnis.get(l[0]), sicher: false }; // Buch unlesbar, die Nummer gibt es nur in einem
  return null;
}
function ruf(prog, args, stuecke) { return new Promise((gut, schlecht) => { const p = spawn(prog, args, { stdio: ['ignore', 'pipe', 'ignore'], env: { PATH: process.env.PATH, OMP_THREAD_LIMIT: '1', ...(process.env.TESSDATA_PREFIX && { TESSDATA_PREFIX: process.env.TESSDATA_PREFIX }) } }), l = stuecke || []; p.stdout.on('data', x => l.push(x)); p.on('error', () => schlecht(panne('Ein Hilfsprogramm fehlt.'))); p.on('close', c => c === 0 ? gut(l) : schlecht(panne('Ein Hilfsprogramm ist gescheitert.'))); }); }
// Lieder stehen in einem dunkelroten Balken. Gelb auf Dunkelrot liest die Texterkennung im ganzen Bild oft nicht, deshalb: Balken suchen, ausschneiden, vergrößern, dunkle Schrift auf Weiß. px: RGB, Breite b, Höhe h; liefert PGM-Bilder
const BALKEN = [90, 41, 45], FERN = 26, GROSS = 3;
function balken(px, b, h) {
  const rot = (x, y) => { const i = (y * b + x) * 3; return Math.abs(px[i] - BALKEN[0]) < FERN && Math.abs(px[i + 1] - BALKEN[1]) < FERN && Math.abs(px[i + 2] - BALKEN[2]) < FERN; }, r = []; let v = null;
  for (let y = 0; y <= h; y++) { let n = 0; if (y < h) for (let x = 0; x < b; x++) if (rot(x, y)) n++; if (n >= b * .15) { if (v === null) v = y; continue; } if (v === null) continue; const oben = v, zeilen = y - v; v = null; if (zeilen < h * .03 || zeilen > h * .25) continue;
    const voll = x => { let m = 0; for (let j = oben; j < y; j++) if (rot(x, j)) m++; return m >= zeilen * .7; }; let l = 0, e = b - 1; while (l < e && !voll(l)) l++; while (e > l && !voll(e)) e--; if (e - l < b * .15) continue;
    const w = (e - l + 1) * GROSS, k = zeilen * GROSS, rand = 20, W = w + 2 * rand, H = k + 2 * rand, z = Buffer.alloc(W * H, 255);
    const fern = (x, y) => { const i = (Math.min(h - 1, y) * b + Math.min(b - 1, x)) * 3; return Math.abs(px[i] - BALKEN[0]) + Math.abs(px[i + 1] - BALKEN[1]) + Math.abs(px[i + 2] - BALKEN[2]); };
    for (let j = 0; j < k; j++) for (let i = 0; i < w; i++) { const x = l + i / GROSS, q = oben + j / GROSS, x0 = Math.floor(x), y0 = Math.floor(q), a = x - x0, c = q - y0, d = (fern(x0, y0) * (1 - a) + fern(x0 + 1, y0) * a) * (1 - c) + (fern(x0, y0 + 1) * (1 - a) + fern(x0 + 1, y0 + 1) * a) * c; z[(j + rand) * W + i + rand] = 255 - Math.min(255, d * .9); }
    r.push(Buffer.concat([Buffer.from('P5\n' + W + ' ' + H + '\n255\n'), z]));
  } return r;
}
async function liesBalken(bild, sprache) {
  const B = 960, H = 540; let px; try { px = Buffer.concat(await ruf('ffmpeg', ['-v', 'error', '-nostdin', '-i', bild, '-vf', 'scale=' + B + ':' + H, '-frames:v', '1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1'])); } catch { return ''; } if (px.length < B * H * 3) return '';
  const l = []; for (const p of balken(px, B, H)) { const f = bild + '-' + sprache + '.pgm'; fs.writeFileSync(f, p); try { l.push(await lesen(f, sprache, '7')); } finally { fs.rmSync(f, { force: true }); } } return l.join('\n');
}
const lesen = async (bild, sprache, art) => art === 'balken' ? liesBalken(bild, sprache) : Buffer.concat(await ruf('tesseract', [bild, '-', '-l', sprache, '--psm', art])).toString('utf8');
// Art 6 (ein Textblock) liest die Nummern am besten, Art 3 Titel vor einem Foto. Russisch nur, wenn es danach aussieht. lies(sprache, art) gibt den Text
async function liesBild(lies, verzeichnis) {
  const q = await lies('deu', 'balken'); if (q && q.trim()) { const rus = await lies('rus', 'balken'), n = balkenNummer(q, rus, verzeichnis); if (n && n.sicher) return n; if (n) { const z = t => t.split(':')[0], x = await ganzesBild(lies, verzeichnis); const ziffern = t => (/(\d{1,4})$/.exec(z(t)) || [''])[0], passt = y => y && y.kat === K.GESANG && y.sicher && (n.auch || [n.titel]).some(t => z(t) === z(y.titel) || z(t).replace(/\d+$/, '') === z(y.titel).replace(/\d+$/, '') && ziffern(y.titel).startsWith(ziffern(t))); if (passt(x)) return x;
      // Steht noch anderes auf dem Bild, zählt die eine Zeile mit der Nummer, wenn beide Lesungen sie nennen
      const y = String(await lies('deu', '6') || '').split('\n').map(s => nummer(s, verzeichnis)).find(passt); return y && String(await lies('rus', '6') || '').split('\n').some(s => new RegExp('\\s' + ziffern(y.titel) + '(?!\\d)').test(s)) ? y : n; } // die ganze Folie entscheidet
    const r = nummer(rus, verzeichnis); if (r && /^П/.test(r.titel)) return { ...r, sicher: false }; const d = deute(q.replace(/[\s.|_—–-]+$/gm, ''), verzeichnis); if (d && d.kat === K.GESANG) return d;
    const ru = d && K.MUSIK.includes(d.kat) && /(?<!\p{L})\p{Lu}(?!\p{L})|\p{Ll}\p{Lu}/u.test(d.titel) ? russischerTitel(rus) : ''; if (ru) return { ...d, titel: ru, sicher: false }; // russischer Titel, auf Deutsch gelesen nur Buchstabensalat
    if (d && K.MUSIK.includes(d.kat)) { const x = await ganzesBild(lies, verzeichnis); return x && x.kat === d.kat && x.titel ? { ...x, sicher: x.sicher || wortliste(x.titel).join() === wortliste(d.titel).join() } : d; } } // im ganzen Bild stimmen die Umlaute öfter
  return ganzesBild(lies, verzeichnis);
}
// „Оуспез{ег: утро в поле свет большой“: hinter dem Doppelpunkt nur echte russische Wörter. Deutsche Schrift, russisch gelesen, hat Ziffern, Zeichen und Großbuchstaben mitten im Wort
function russischerTitel(t) {
  const z = String(t).split('\n').find(x => x.includes(':')) || '', titel = z.slice(z.indexOf(':') + 1).replace(/^[\s"„“”«»]+|[\s"„“”«».|_—-]+$/g, ''), w = titel.split(/[\s,;!?.–—-]+/).filter(Boolean); return w.filter(x => x.length >= 3).length >= 2 && w.every(x => /^[А-ЯЁ]?[а-яё]*$/.test(x) && (x.length < 3 || /[аеёиоуыэюя]/i.test(x))) ? titel : '';
}
// Eine Lesung hat den Titel nur halb: „Jesus“ und „Jesus, höchster Name“ (21.12.2025). Einzelne Buchstaben am Ende sind Bildreste
const laenger = (lang, kurz) => { const [l, k] = [lang, kurz].map(t => wortliste(t || '')); return !!k.length && l.length > k.length && k.every((w, i) => w === l[i]) && l.slice(k.length).filter(w => w.length >= 4).length >= 2; };
async function ganzesBild(lies, verzeichnis) {
  const a = await lies('deu', '6'), d = deute(a, verzeichnis), zahl = t => (/\d{1,4}/.exec(t || '') || [''])[0];
  if (d && d.kat !== K.GESANG && !K.MUSIK.includes(d.kat)) return d;
  if (!d || d.kat !== K.GESANG) { const x = deute(await lies('deu', '3'), verzeichnis); if (x && d && x.kat === d.kat && laenger(d.titel, x.titel)) return { ...x, titel: d.titel.replace(/(?:[^\p{L}!?]+\p{L}{1,2})?[^\p{L}!?]*$/u, '') }; if (x && (!d || x.titel || !d.titel)) return x; if (d) return { ...d, sicher: false }; const r = nummer(await lies('rus', '6'), verzeichnis); return r && /^П/.test(r.titel) ? r : null; }
  const b = await lies('rus', '6'), r = nummer(b, verzeichnis); if (r && /^П/.test(r.titel)) return r; const n = zahl(d.titel); if (new RegExp('(^|\\D)' + n + '(?!\\d)').test(b)) return d; // beide Lesungen nennen dieselbe Nummer
  const x = deute(await lies('deu', '3'), verzeichnis); return x && x.kat === K.GESANG && zahl(x.titel) === n ? d : { ...d, sicher: false };
}
// Jeder Abschnitt einzeln: Ist das Video unruhig, gelten Folien, die nur in der Nummer abweichen, sonst als dieselbe
async function liesFolien(F, ordner, verzeichnis) { // Map: Bild -> Deutung oder null
  const je = new Map(), offen = [], gelesen = {}; for (const q of F.folien) if (!offen.some(x => x.bild === q.bild)) offen.push(q);
  await Promise.all(Array.from({ length: Math.max(1, os.cpus().length) }, async () => { for (let q; (q = offen.shift());) {
    const bild = path.join(ordner, 'bilder', String(q.bild).padStart(5, '0') + '.jpg'), g = gelesen[q.bild] = {}; let d = null; if (fs.existsSync(bild)) { const grau = bild + '-grau.png'; try { // in Grau liest die Texterkennung auch gelbe Schrift auf Dunkelrot
      const da = await ruf('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-i', bild, '-vf', 'format=gray', grau]).then(() => fs.existsSync(grau), () => false); d = await liesBild(async (s, a) => g[s + a] = await lesen(da && a !== 'balken' ? grau : bild, s, a), verzeichnis);
    } catch (x) { if (x.message.includes('fehlt')) throw x; } finally { fs.rmSync(grau, { force: true }); } } je.set(q.bild, d);
  } })); je.gelesen = gelesen; return je;
}
const schluessel = d => d && K.MUSIK.includes(d.kat) ? d.kat + '|' + wortliste(d.titel).join(' ') : null;
const folge = (F, je) => F.folien.map(q => ({ von: q.von, bis: q.bis, lied: (je.get(q.bild) || {}).kinder ? '' : schluessel(je.get(q.bild)) || '' })); // unter „Kinder“ folgen oft mehrere Lieder
// Ansage direkt vor dem Lied. „Wir hören ein Gruppenlied“: Nur Lieder. Eine Nummer („558 im Liederschatz“, „789 im Russischen“): die Gemeinde singt
// Auch verhört: Niederschatz, Widerschatz. „Einen wie großen Schatz“ in der Predigt ist nicht das Liederbuch (03.03.2022)
const SCHATZ = /rschatz(?!\p{L})|lieder[ -]schatz(?!\p{L})/iu;
// „Nummer 16 in dem Heftchen“ (14.02.2022) ist keine Nummer aus dem Gesangbuch oder Liederschatz
const ohneHeft = t => String(t).replace(/(?:(?:lied|nummer)\s+)*(?<!\d)\d{1,3}\.?,? (?:in|aus|im) (?:(?:de[mnr]|diese[mnr]|unsere[mnr]|eure[mnr])\s+)?heft\p{L}*/giu, ' ');
function ansage(text, verzeichnis = new Map()) {
  const t = ohneHeft(text).replace(/\s+/g, ' '), hoert = [...t.matchAll(/(?:hören|singt|vortragen|gesungen von)[^.!?]{0,60}?(chorlied|gruppenlied|kinderlied|kinderchor|männerchor|frauenchor|jugendchor|chor|gruppe|kinder|jungschar|orchester|bläser)/gi)].pop(), z = [...t.matchAll(/(?<![\d,:-]|vers |verse |kapitel |strophen? )(\d{1,4})(?![\d,:-]|\.? ?(?:vers|kapitel|strophe|uhr|jahr|januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember))/gi)].pop() || [...t.matchAll(/(?:lied|nummer|nr\.?) (\d{1,4}), (?:die|den) (?:\p{L}+ ){0,2}(?:strophen?|verse?)(?!\p{L})/giu)].pop(); // auch „Lied 281, die Strophe 5“ (10.10.2021)
  if (hoert && !z && /(?:wir|lasst uns) singen[^.!?]{0,60}(?:danach|dann|anschließend) *$/i.test(t.slice(0, hoert.index))) return { kat: K.GESANG, art: K.GESANG, titel: '' }; // „Wir singen dieses Lied, und dann hören wir den Chor“
  if (hoert && !(z && z.index > hoert.index)) { const a = /gruppe/i.test(hoert[1]) ? 'Gruppenlied' : /kinder|jungschar/i.test(hoert[1]) ? 'Kinderlied' : /orchester|bläser/i.test(hoert[1]) ? 'Orchester' : 'Chorlied'; return { kat: K.kategorie(a), art: a, titel: '' }; }
  if (!z) return null; const n = +z[1], nah = [...t.matchAll(new RegExp('(?<!\\d)' + n + '(?!\\d)', 'g'))].map(m => t.slice(Math.max(0, m.index - 40), m.index + 45)).join(' '), buecher = /russi/i.test(nah) ? ['Песнь возрождения '] : SCHATZ.test(nah) ? ['GL '] : /gesan|gesamtbuch/i.test(nah) ? ['GB '] : ['GL ', 'GB '], l = buecher.map(b => b + n).filter(x => verzeichnis.has(x)); return { kat: K.GESANG, art: K.GESANG, titel: l.length === 1 ? l[0] + ': ' + verzeichnis.get(l[0]) : '' };
}
// Titel aus den ersten gesungenen Worten, höchstens eine Zeile. Was die Spracherkennung im selben Gottesdienst mehrmals schreibt, hat sie meist erfunden
function anfangsworte(text, von, bis) {
  const oft = new Map(), glatt = t => wortliste(t).join(' '); for (const x of text) oft.set(glatt(x[2]), (oft.get(glatt(x[2])) || 0) + 1);
  const l = text.filter(x => x[0] >= von - 3 && x[0] < Math.min(bis, von + 60)).filter(x => oft.get(glatt(x[2])) === 1 && wort(x[2]) >= 3); if (!l.length) return ''; const t = l.map(x => x[2]).join(' ').replace(/^amen\W+/i, '').split(/[.!?]/)[0].trim();
  if (t.length <= 60) return wort(t) >= 3 ? t : ''; const k = t.slice(0, 60), m = Math.max(k.lastIndexOf(','), k.lastIndexOf(';')); return (m > 15 ? k.slice(0, m) : k.slice(0, k.lastIndexOf(' '))).trim();
}
// Lieder, Folien und erkannter Text zusammen. Ohne Folie ist alles unsicher; ist die Art unklar, wird es „Weitere Lieder“ und bleibt so bei „Nur Lieder“ sichtbar
// Gesungene Worte am Anfang eines Liedes mit den Titeln im Verzeichnis vergleichen. Titel sind dort oft die erste Zeile
const TITEL = new WeakMap(), VERSE = new WeakMap();
// Letzte Verse stehen in den Titeln der App: „GB 1: … (letzter Vers: …)“. So erkennt das Programm auch den Schlussvers
function mitVersen(verzeichnis, titel) { const m = new Map(), l = []; for (const t of titel) { const x = /^(?:GB|GL|Песнь возрождения) \d{1,4}: .*\((?:letzter Vers|Str\. \d+): (.+?)\)?$/.exec(t || ''); if (x) m.set(wortliste(x[1]).join(' '), (m.get(wortliste(x[1]).join(' ')) || []).concat(t)); } for (const [w, t] of m) l.push([[...new Set(w.split(' ').filter(x => x.length > 2))], t.sort((a, b) => t.filter(x => x === b).length - t.filter(x => x === a).length)[0]]); VERSE.set(verzeichnis, l.filter(x => x[0].length >= 3)); return verzeichnis; }
function ausVersen(text, von, bis, verzeichnis) {
  const w = wortliste(text.filter(x => x[0] >= von - 3 && x[0] < bis).map(x => x[2]).join(' ')); let best = null; for (const [worte, t] of VERSE.get(verzeichnis) || []) for (let i = 0; i < w.length; i++) if (worte.includes(w[i])) { const da = new Set(w.slice(i, i + worte.length + 5)), n = worte.filter(x => da.has(x)).length; if (n >= 3 && n / worte.length >= .75 && (!best || n > best.n)) best = { n, t }; } return best ? best.t : '';
}
// Titel ohne Nummer (Chor, Gruppen, Kinder, Orchester) aus der App, wie VERZEICHNIS-LIEDER.md: nur sichere, häufigste Schreibweise zuerst
function liedliste(kapitel) {
  const l = new Map(); for (const k of kapitel) { const t = (k.titel || '').trim(), w = wortliste(t).join(' '); if (!K.istMusik(k) || k.unsicher || !w || w === wortliste(k.kat).join(' ') || /^(?:GB|GL|Песнь возрождения)\s*\d/.test(t)) continue; const x = l.get(w) || new Map(); l.set(w, x); x.set(t, (x.get(t) || 0) + 1); }
  return [...l.values()].map(x => [...x].sort((a, b) => b[1] - a[1])[0][0]);
}
// Angesagter Titel: sicher. Nur im Gesang gehört: der ganze Titel oder drei Worte hintereinander, nicht nur Allerweltsworte und nur bei einem Lied; bleibt unsicher
// Titel sind fast immer die Anfangsworte. Ist der Anfang zu hören, zählt deshalb nur, was dort steht: Mitten im Lied kommen auch die Titel anderer Lieder vor
function ausListe(text, von, bis, liste) {
  const worte = t => wortliste(t).map(w => w.replace(/(.)\1/gu, '$1').replace(/^oh$/, 'o')), satz = l => ' ' + l.flatMap(x => worte(x[2])).join(' ') + ' ', gesang = text.filter(x => x[0] >= von - 3 && x[0] < bis && wortliste(x[2]).length >= 3).sort((a, b) => a[0] - b[0]);
  const sag = satz(text.filter(x => x[1] > von - 60 && x[0] < von - 1)), alles = satz(gesang), lied = gesang.length && gesang[0][0] <= von + 25 ? ' ' + alles.trim().split(' ').slice(0, 14).join(' ') + ' ' : alles;
  const eigen = l => l.filter(w => w.length > 2 && !KLEIN.has(w)).length, da = liste.map(t => ({ t, w: worte(t.replace(/\(.*\)/, '')) })), ganz = wo => da.filter(x => x.w.length >= 3 && eigen(x.w) >= 2 && wo.includes(' ' + x.w.join(' ') + ' '));
  const eins = (l, sicher) => { const m = Math.max(...l.map(x => x.w.length)), b = l.filter(x => x.w.length === m); return b.length === 1 ? { titel: b[0].t, sicher } : null; }, a = ganz(sag), b = a.length ? a : ganz(lied); if (b.length) return eins(b, !!a.length);
  const c = da.filter(x => [0, 1].some(i => { const d = x.w.slice(i, i + 3); return d.length === 3 && eigen(d) >= 2 && lied.includes(' ' + d.join(' ') + ' '); })); return c.length === 1 ? { titel: c[0].t, sicher: false } : null;
}
// „Morgen ist das große Licht“ (Kinderchor) ist nicht „Morgen ist das schönste Licht“: Hat ein Titel nur wenige eigene Worte, müssen alle stimmen
const KLEIN = new Set('der die das des dem den ein eine einen einem einer und ist sind war bin bist hat hast ich wir ihr sie uns mir mich dir dich sich mein meine meinem meinen dein deine deinem deinen sein seine unser auf aus bei für mit von vor zum zur nach nicht noch nur als wie was wer dass daß doch auch will willst jesus jesu christus christi herr herrn gott gottes'.split(' '));
function ausVerzeichnis(text, von, bis, verzeichnis) {
  if (!TITEL.has(verzeichnis)) TITEL.set(verzeichnis, [...verzeichnis].map(([n, t]) => [n, t, [...new Set(wortliste(t).filter(w => w.length > 2))]]).filter(x => x[2].length >= 4));
  const da = text.filter(x => x[0] >= von - 3 && x[0] < Math.min(bis, von + 60)), glatt = t => wortliste(t).join('').replace(/(.)\1/gu, '$1').replace(/^oh/, 'o'), zeilen = da.map((x, i) => glatt(x[2] + ' ' + ((da[i + 1] || [])[2] || '')));
  // Eine gehörte Zeile beginnt genau mit dem ganzen Titel, auch einem kurzen: „Ich brauch dich alle Zeiten“
  const genau = [...verzeichnis].map(([n, t]) => [n + ': ' + t, glatt(t)]).filter(([, g]) => g.length >= 16 && zeilen.some(z => z.startsWith(g))).sort((x, y) => y[1].length - x[1].length); if (genau.length && !(genau[1] && genau[1][1] === genau[0][1])) return genau[0][0];
  const w = wortliste(da.map(x => x[2]).join(' ')); let best = null;
  for (const [n, t, worte] of TITEL.get(verzeichnis)) for (let i = 0; i < w.length; i++) if (worte.includes(w[i])) { const da = new Set(w.slice(i, i + worte.length + 6)), gut = worte.filter(x => da.has(x)).length, kern = worte.filter(x => !KLEIN.has(x)); if (gut >= 4 && gut / worte.length >= .75 && !(kern.length <= 3 && kern.some(x => ![...da, w[i - 1] || ''].some(y => y.slice(0, 3) === x.slice(0, 3)))) && (!best || gut > best.gut)) best = { gut, titel: n + ': ' + t }; }
  return best ? best.titel : '';
}
// An gewöhnlichen Donnerstagen singt fast immer nur die Gemeinde (Vortrag in 12 von 193). Zeigt keine Folie etwas anderes, ist ein Lied ohne Folie dann kein Vortragslied
const nurGemeinde = (datum, F, je) => /^\d{4}-/.test(datum || '') && new Date(datum).getUTCDay() === 4 && !F.folien.some(q => { const d = je.get(q.bild); return d && K.MUSIK.includes(d.kat) && d.kat !== K.GESANG; });
// Dieselbe Nummer steht nach mindestens 5 Minuten mit anderen Folien noch einmal da, etwa vor und nach der Predigt: Sie wurde neu gezeigt
const neuGezeigt = (F, je, ab, q) => q.von > ab && F.folien.reduce((n, f) => n + (schluessel(je.get(f.bild)) !== schluessel(je.get(q.bild)) ? Math.max(0, Math.min(f.bis, q.von) - Math.max(f.von, ab)) : 0), 0) >= 300;
// Im Balken steht nur ein Liedtitel ohne Art („Neu gemacht“): Beide Lesungen nennen ihn, und die Folie steht fast das ganze Lied lang da
function balkentitel(F, je, x) {
  for (const q of F.folien) { const g = (je.gelesen || {})[q.bild]; if (!g || Math.min(q.bis, x.bis) - Math.max(q.von, x.von) < (x.bis - x.von) * .7) continue;
    const rein = t => t.replace(/^[^\p{L}]+|[^\p{L}!?]+$/gu, ''), spruch = !/\p{L}{3}/u.test(g.deubalken || '') && [g.deu3, g.deu6].map(unterSpruch).find(s => /\p{L}{4}/u.test(s)), l = String(spruch || g.deubalken || '').split('\n').map(rein).filter(s => spruch ? s.length > 2 : s), t = l.length === 1 ? l[0] : '', w = t.split(/[\s,]+/);
    if (w.length < 2 || w.filter(y => y.length >= 3).length < 2 || !/^\p{Lu}/u.test(t) || /\d|begrüßung|gebet|predigt|lesung|psalm|gottesdienst|evangeli|gedicht|kinder|jungschar|gesang|schatz|lied|chor|orchester|bericht|zeugnis|taufe|abendmahl|segen|willkommen/i.test(t) || w.some(y => !/^\p{L}\p{Ll}*[!?]?$/u.test(y))) continue;
    if (String(g.deu6 || '').split('\n').some(r => wortliste(rein(r)).join(' ') === wortliste(t).join(' '))) return t; } return '';
}
// Auf der Folie steht nur der Titel („Sei still, mein Herz“), und genau so beginnt der Gesang: Dann stimmt der Titel
function folienzeile(F, je, x, gehoert) {
  const w = wortliste(gehoert).join(' ') + ' '; for (const q of F.folien) { const g = (je.gelesen || {})[q.bild]; if (!g || Math.min(q.bis, x.bis) - Math.max(q.von, x.von) < (x.bis - x.von) * .6) continue; for (const s of ['deubalken', 'deu6', 'deu3']) for (const r of String(g[s] || '').split('\n')) { const t = r.replace(/^[^\p{L}]+|[^\p{L}!?]+$/gu, ''), n = wortliste(t); if (n.length >= 3 && w.startsWith(n.join(' ') + ' ')) return t; } } return '';
}
// gehoert: [[von, bis]], wo wirklich gehört wurde; ohne ein einziges Wort im Lied spielt wohl das Orchester
function kapitel(l, F, je, text = [], verzeichnis = new Map(), gehoert = []) {
  const r = []; l.forEach((x, i) => {
    const vor = r[i - 1], z = F.folien.map(q => ({ q, d: je.get(q.bild), n: Math.min(q.bis, x.bis - 5) - Math.max(q.von, x.von - 20) })).filter(y => y.n > 0 && schluessel(y.d) && !(vor && (x.von - vor.bis < 60 || y.q.bis - x.von < 20 && y.q.bis < x.bis) && y.q.von < vor.von + 20 && y.q.bis < (x.von + x.bis) / 2)).sort((p, q) => q.n - p.n)[0], alt = z && z.q === F.folien[0]; // die erste Folie kann noch vom letzten Mal sein
    // Bis der Chor steht, dauert es manchmal fast eine Minute (14.11.2021)
    const davor = n => text.filter(t => t[1] > Math.max(x.von - n, vor ? vor.bis - 3 : 0) && t[0] < x.von + 2).map(t => t[2]).join(' '), spaet = ansage(davor(60), verzeichnis), sag = ansage(davor(45), verzeichnis) || (spaet && spaet.kat !== K.GESANG ? spaet : null), k = { von: x.von, bis: x.bis, ton: x.ton, aus: x.aus }, lang = x.bis - x.von;
    let y; if (z && !(alt && sag && sag.titel !== z.d.titel)) y = { ...k, kat: z.d.kat, art: z.d.art, titel: z.d.titel, quelle: 'folie', ...((alt || !z.d.sicher) && { unsicher: true }), ...(z.d.auch && { auch: z.d.auch }) };
    else if (sag) y = { ...k, kat: sag.kat, art: sag.art, titel: sag.titel, quelle: 'ansage', unsicher: true };
    // Ohne Folie und Ansage: Die Übertragung beginnt meist mitten im gemeinsamen Gesang; kurze Verse zum Schluss oder gleich nach einem Gemeindelied singt auch die Gemeinde
    else { const g = x.von < 20 || !i && x.von < 120 || i && lang <= 90 && (i === l.length - 1 || vor.kat === K.GESANG && x.von - vor.bis < 30), a = g || F.gemeinde ? K.GESANG : 'Weitere Lieder'; y = { ...k, kat: a, art: a, titel: '', quelle: 'keine', unsicher: true }; }
    if (y.quelle === 'folie') y.folie = y.titel; if (y.quelle === 'folie' && vor && vor.folie === y.titel && vor.kat === y.kat && !neuGezeigt(F, je, vor.bis, z.q)) { y.unsicher = y.doppelt = true; const t = y.kat === K.GESANG && ausVerzeichnis(text, x.von, x.bis, verzeichnis); if (t) Object.assign(y, { titel: t, quelle: 'worte' }); } // zweites Lied unter derselben Folie: Sie wurde wohl nicht umgestellt
    if (y.auch) { // zwei Nummern möglich: Ansage oder gesungene Worte entscheiden
      const nah = text.filter(t => t[1] > x.von - 60 && t[0] < x.von + 60).map(t => t[2]).join(' '), gesagt = y.auch.filter(t => new RegExp('(?<!\\d)' + /\d+/.exec(t)[0] + '(?!\\d)').test(nah)), t = gesagt.length === 1 ? gesagt[0] : ausVerzeichnis(text, x.von, x.bis, new Map(y.auch.map(t => [t.split(': ')[0], t.slice(t.indexOf(': ') + 2)]))); if (t) { y.titel = t; delete y.unsicher; delete y.auch; } }
    if (i === l.length - 1 && lang <= 120 && !(y.quelle === 'folie' && !y.unsicher)) { const t = ausVersen(text, x.von, x.bis, verzeichnis); if (t) Object.assign(y, { kat: K.GESANG, art: K.GESANG, titel: t, quelle: 'worte' }); }
    if (y.quelle === 'keine' || y.quelle === 'ansage' && y.kat === K.GESANG && !y.titel) { const t = ausVerzeichnis(text, x.von, x.bis, verzeichnis); if (t) Object.assign(y, { kat: K.GESANG, art: K.GESANG, titel: t, quelle: 'worte' }); }
    if (y.quelle === 'keine' && y.kat !== K.GESANG && gedeckt(gehoert, x.von + 5, Math.min(x.bis, x.von + 55)) && wort(text.filter(t => t[0] >= x.von - 1 && t[0] < x.von + 60).map(t => t[2]).join(' ')) < 3) Object.assign(y, { kat: 'Orchester', art: 'Orchester' });
    if (y.kat === K.GESANG && y.unsicher && y.titel && !y.auch && (!y.doppelt || y.quelle === 'worte' && i === l.length - 1) && x.von > 60 && (y.quelle === 'ansage' || y.quelle === 'worte')) { // sicher, wenn die Nummer mit dem Buch angesagt und wiederholt wurde oder der Gesang genau mit dem langen Titel beginnt
      const n = (/^(?:GL|GB|Песнь возрождения) (\d+): /.exec(y.titel) || [])[1], davor = ohneHeft(text.filter(t => t[1] > Math.max(x.von - 45, vor ? vor.bis - 3 : 0) && t[0] < x.von + 2).map(t => t[2]).join(' ')), mal = n ? [...davor.matchAll(new RegExp('(?<!\\d)' + n + '(?!\\d)', 'g'))].length : 0, glatt = t => wortliste(t).join('').replace(/(.)\1/gu, '$1').replace(/^oh/, 'o'), g = glatt(y.titel.slice(y.titel.indexOf(': ') + 2)), da = text.filter(t => t[0] >= x.von - 3 && t[0] < Math.min(x.bis, x.von + 60));
      const nummern = new Set([...davor.matchAll(/(?<![\d,:-])\d{2,4}(?![\d,:-])/g)].map(m => +m[0])); // nur eine Nummer genannt: kein Versprecher, nichts verhört
      if (n && (mal >= 2 || mal === 1 && nummern.size === 1) && (y.titel.startsWith('GL') ? SCHATZ : y.titel.startsWith('GB') ? /gesangbuch|gesamtbuch/i : /im russischen/i).test(davor) || g.length >= 18 && da.some((t, i) => glatt(t[2] + ' ' + ((da[i + 1] || [])[2] || '')).startsWith(g))) delete y.unsicher; }
    if (!y.titel && y.kat !== K.GESANG && (y.quelle === 'keine' || y.quelle === 'ansage')) { const t = balkentitel(F, je, x); if (t) { y.titel = t; if (y.kat === 'Orchester') y.kat = y.art = 'Weitere Lieder'; delete y.unsicher; } }
    if (!y.titel && y.kat !== K.GESANG && y.kat !== 'Orchester') { y.titel = anfangsworte(text, x.von, x.bis); y.unsicher = true; const t = y.titel && folienzeile(F, je, x, y.titel); if (t) { y.titel = t; delete y.unsicher; } } r.push(y);
  });
  // Die Folie nennt mitten im Lied andere Strophen derselben Nummer („216 1,3“, dann „216 1-3“): ein Lied, die spätere Angabe gilt
  const nr = y => y.quelle === 'folie' && y.kat === K.GESANG && !y.doppelt ? y.titel.split(':')[0] : '', aus = []; for (const y of r) { const v = aus[aus.length - 1]; if (v && nr(v) && nr(v) === nr(y) && v.titel !== y.titel && y.von - v.bis <= 2) aus[aus.length - 1] = { ...y, von: v.von }; else aus.push(y); } return aus;
}

// Grobe Kapitel für alles zwischen den Liedern, immer unsicher. Durchlauf 2 macht es sauber
// Mehrere tragen nacheinander vor: Zwischen den Sprechern liegen immer wieder Pausen ab 2,5 Sekunden, dazwischen ist deutlich gesprochen. Am 29.12.2026 bei Gedichten rund 2 je Minute, bei hörbaren Gebeten, Grüßen und Beiträgen höchstens etwa 1
function wechselnd({ b, grenze }, von, bis) {
  let laut = 0, n = 0, v = null; for (let i = Math.round(von * JE); i < Math.min(b.length, bis * JE); i++) if (b[i] >= grenze) { if (v === null) v = i; } else { if (v !== null && laut && i - v >= 2.5 * JE) n++; v = null; laut++; }
  return bis - von >= 40 && n >= 2 && laut / JE >= (bis - von) * .5 && n / (bis - von) * 60 >= 1.5;
}
// Steht zwischen a und e überwiegend die Folie „Kinder“?
const unterKinder = (folien, a, e) => folien.reduce((n, q) => n + (q.kinder ? Math.max(0, Math.min(q.bis, e) - Math.max(q.von, a)) : 0), 0) >= (e - a) * .6;
function rest(l, F, je, still, dauer, ton = null) {
  const r = []; let predigt = false; for (let i = 0; i <= l.length; i++) {
    let a = i ? l[i - 1].bis : 0, e = i < l.length ? l[i].von : dauer; while (a < e && still[a] !== false) a++; while (e > a && still[e - 1] !== false) e--; const n = e - a; if (n < 40) continue;
    const f = F.folien.map(q => ({ d: je.get(q.bild), n: Math.min(q.bis, e) - Math.max(q.von, a) })).filter(x => x.n > 0 && x.d && x.d.kat === 'Predigt').sort((x, y) => y.n - x.n)[0], schluss = i >= l.length - 1 && n <= 600 && (predigt || dauer - e < 180); let k;
    if (n >= 480 || f && n >= 240) { k = ['Predigt', 'Predigt', f ? f.d.titel : '']; predigt = true; } else if (f) k = ['Psalm/Lesung', 'Lesung', f.d.titel]; else if (schluss) k = ['Gebet/Abschluss', 'Gebet', 'Schlussgebet, Vaterunser und Segen']; else if (!predigt && !r.some(x => x.kat === 'Begrüßung/Einleitung')) k = ['Begrüßung/Einleitung', 'Begrüßung', '']; else k = n <= 180 ? ['Gebet/Abschluss', 'Gebet', ''] : ['Berichte/Beiträge', 'Berichte/Beiträge', ''];
    if (!f && unterKinder(F.folien.map(q => ({ ...q, kinder: (je.get(q.bild) || {}).kinder })), a, e)) k = ['Gedichte/Anspiele', 'Gedichte', 'Kindergedichte'];
    else if (ton && !f && n < 480 && !(schluss && k[0] === 'Gebet/Abschluss') && k[0] !== 'Begrüßung/Einleitung' && wechselnd(ton, a, e)) k = ['Gedichte/Anspiele', 'Gedichte', 'Gedichte'];
    r.push({ von: a, bis: e, kat: k[0], art: k[1], titel: k[2], unsicher: true });
  } return r;
}
const zeilen = l => [...l].sort((a, b) => a.von - b.von).map(k => ({ von: K.zeit(k.von), bis: K.zeit(k.bis), kat: k.kat, art: k.art || k.kat, titel: k.titel || '', ...(k.unsicher && { unsicher: true }) }));

// Kurz hören, nur wo Folie und Titel fehlen. Die Erkennung rechnet in Stücken von 30 Sekunden, deshalb je Stelle höchstens 29: zuerst der Anfang aller Lieder, dann die Ansage davor, wo der Anfang nichts klärt.
// ganz (Durchlauf 2): auch noch 29 Sekunden davor und dahinter. Schon Gehörtes wird nie wiederholt. darf() sagt, ob noch Zeit ist
const gedeckt = (gehoert, a, b) => { for (const [x, y] of [...gehoert].sort((p, q) => p[0] - q[0])) if (x <= a + 1 && y > a) a = y; return a >= b - 1; };
const offen = k => !!k.auch || !!k.doppelt && k.quelle === 'folie' || k.quelle === 'keine' || k.quelle === 'ansage' && !k.titel || !k.titel && k.kat !== K.GESANG;
async function hoereLieder(l, F, je, verzeichnis, hoere, { text = [], gehoert = [], ganz = false, darf = () => true, ohne = () => false } = {}) {
  const deute = () => kapitel(l, F, je, text, verzeichnis, gehoert); let mal = 0, aus = 0;
  let nr = 0; for (const stelle of [k => [k.von - 1, Math.min(k.bis, k.von + 28)], k => [k.von - 28, k.von + 1], ...(ganz ? [k => [k.von - 56, k.von - 27], k => [k.von + 27, Math.min(k.bis, k.von + 56)]] : [])]) { const erste = !nr++; for (const k of deute().filter(k => offen(k) && !ohne(k) && (erste || !k.doppelt))) {
    const [a, b] = stelle(k).map(x => Math.max(0, x)); if (b - a < 3 || gedeckt(gehoert, a, b)) continue; if (!darf()) { aus++; continue; } mal++; const neu = (await hoere(a, b)).filter(x => !text.some(t => t[2] === x[2] && Math.abs(t[0] - x[0]) < 5)); // an der Naht doppelt
    text = [...text, ...neu].sort((x, y) => x[0] - y[0]); gehoert = [...gehoert, [a, b]];
  } } return { musik: deute(), text, gehoert, mal, aus };
}

// ---------- Vergleich ----------
const sek = x => typeof x === 'number' ? x : K.sekunden(String(x));
// soll: fertige Kapitel. Es zählt, was „Nur Lieder“ in der App zeigt, also Musik ohne Gemeinsamen Gesang
function vergleiche(ist, soll) {
  const s = soll.filter(k => K.istMusik(k) && k.bis !== undefined).map(k => ({ ...k, a: sek(k.von), e: sek(k.bis) })), nurLieder = k => K.istMusik(k) && k.kat !== K.GESANG, benutzt = new Set(), l = [], alle = [];
  const schnitt = (x, y) => Math.min(x.bis, y.e) - Math.max(x.von, y.a);
  for (const y of s) { const x = ist.filter(x => !benutzt.has(x)).sort((p, q) => schnitt(q, y) - schnitt(p, y))[0], da = x && schnitt(x, y) >= (y.e - y.a) / 2 && x.bis - x.von <= 2 * (y.e - y.a) + 20; if (da) benutzt.add(x); alle.push({ soll: y, ist: da ? x : null }); if (nurLieder(y)) l.push({ soll: y, ist: da ? x : null }); else if (da) x.gemeinsam = true; }
  const da = l.filter(x => x.ist), alleDa = alle.filter(x => x.ist), n = f => da.filter(f).length, m = f => alleDa.filter(f).length, w = t => (String(t || '').toLowerCase().match(/[\p{L}\d]+/gu) || []).join(' ');
  return { paare: alle, zahlen: { musik: alle.length, musikDa: alleDa.length, musikVorspielWeg: m(x => x.ist.von - x.soll.a > 2), musikEndeWeg: m(x => x.soll.e - x.ist.bis > 2),  lieder: l.length, gefunden: da.length, vorspielWeg: n(x => x.ist.von - x.soll.a > 2), ruheDavor: n(x => x.soll.a - x.ist.von > 3), endeWeg: n(x => x.soll.e - x.ist.bis > 2), ruheDanach: n(x => x.ist.bis - x.soll.e > 3), artGleich: n(x => x.ist.kat === x.soll.kat), sichtbar: n(x => nurLieder(x.ist)), titelGleich: n(x => x.soll.titel && w(x.ist.titel) === w(x.soll.titel)), titelLeer: n(x => !x.ist.titel), titelFalsch: n(x => x.soll.titel && x.ist.titel && !x.ist.unsicher && w(x.ist.titel) !== w(x.soll.titel)), zuviel: ist.filter(x => !benutzt.has(x) && nurLieder(x)).length, gemeinsamDrin: ist.filter(x => x.gemeinsam && nurLieder(x)).length } };
}
const TEXT = [['lieder', '„Nur Lieder“ nach den fertigen Kapiteln'], ['gefunden', 'gefunden'], ['sichtbar', 'im Filter zu sehen'], ['vorspielWeg', 'Anfang mehr als 2 s zu spät'], ['ruheDavor', 'Anfang mehr als 3 s zu früh'], ['endeWeg', 'Ende mehr als 2 s zu früh'], ['ruheDanach', 'Ende mehr als 3 s zu spät'], ['artGleich', 'Art gleich'], ['titelGleich', 'Titel gleich'], ['titelLeer', 'ohne Titel'], ['titelFalsch', 'als sicher markiert, aber anderer Titel'], ['gemeinsamDrin', 'fälschlich im Filter: Gemeindelieder'], ['zuviel', 'fälschlich im Filter: anderes'], ['musik', 'Ränder zur Kontrolle an allen Liedern'], ['musikDa', 'alle: gefunden'], ['musikVorspielWeg', 'alle: Anfang mehr als 2 s zu spät'], ['musikEndeWeg', 'alle: Ende mehr als 2 s zu früh']];
const summe = l => Object.fromEntries(TEXT.map(([n]) => [n, l.reduce((s, x) => s + x[n], 0)]));

const tonAus = datei => ruf('ffmpeg', ['-v', 'error', '-nostdin', '-i', datei, '-map', '0:a:0', '-af', 'aresample=async=1:first_pts=0', '-ar', String(RATE), '-ac', '1', '-f', 's16le', 'pipe:1']).then(klang);

// ---------- Test bei GitHub ----------
async function test(anzahl) {
  const e = process.env, O = require('./offline.js'), C = require('./kapitel.js'), U = require('./umschlag.js'), offenAn = e.AUFTRAG ? U.oeffne(e.AUFTRAG, e.ZUGANGSCODE || '').offenAn : '', l = await C.liste('kkh-eingang', 'arbeit/');
  const zeit = n => (l.find(x => x.name === n) || { zeit: 0 }).zeit, ids = l.map(x => (/^arbeit\/([^/]+)\/eingetragen\.json$/.exec(x.name) || [])[1]).filter(id => id && K.nurTon(id) && zeit('arbeit/' + id + '/ergebnis.tgz')).sort((a, b) => zeit('arbeit/' + b + '/eingetragen.json') - zeit('arbeit/' + a + '/eingetragen.json')).slice(0, anzahl), fertig = l.filter(x => x.name.endsWith('/eingetragen.json')).length;
  if (!ids.length) throw panne('Kein fertiger Gottesdienst mit Messwerten da.'); const V = buch(await C.gibVerzeichnis()), alle = [], genaues = [], stetMusik = [], stetRede = []; console.log('Gottesdienste im Test: ' + ids.length + ' von ' + fertig + ' fertigen' + ', Titel im Verzeichnis: ' + V.size);
  for (const id of ids) {
    const o = fs.mkdtempSync(path.join(e.RUNNER_TEMP || os.tmpdir(), 'kkh-schnell-')), f = n => path.join(o, n);
    try {
      await O.hole('arbeit/' + id + '/ergebnis.tgz', f('e.tgz')); O.prog('tar', ['-xzf', f('e.tgz'), '-C', o]); await O.hole('arbeit/' + id + '/eingetragen.json', f('soll.json')); await O.hole('/' + K.tonDatei(id), f('ton.m4a'));
      let uhr = Date.now(); const dauer = () => { const s = Math.round((Date.now() - uhr) / 1000); uhr = Date.now(); return s; }, F = O.lies(f('folien.json')), T = O.lies(f('text.json'));
      const ton = await tonAus(f('ton.m4a')), { b, stet } = ton, t1 = dauer(), je = await liesFolien(F, o, V), t2 = dauer();
      const ist = kapitel(lieder(ton, folge(F, je)), F, je, T.teile, V), t3 = dauer(), v = vergleiche(ist, O.lies(f('soll.json')).gottesdienste[0].kapitel); alle.push(v.zahlen); const grenze = anteil(b, .1) + REGEL.still; for (const k of O.lies(f('soll.json')).gottesdienste[0].kapitel) { const w = K.istMusik(k) ? stetMusik : k.kat === 'Predigt' ? stetRede : null; if (w && k.bis) for (let i = sek(k.von) * JE; i < sek(k.bis) * JE && i < b.length; i++) if (b[i] < grenze) w.push(stet[i]); } genaues.push({ id, ist, soll: O.lies(f('soll.json')).gottesdienste[0].kapitel, folien: F.folien, gelesen: je.gelesen, text: T.teile, b, stet });
      const q = v.zahlen; console.log('Gottesdienst ' + alle.length + ': Nur Lieder ' + q.gefunden + ' von ' + q.lieder + ', fälschlich im Filter ' + (q.gemeinsamDrin + q.zuviel) + ', alle Lieder ' + q.musikDa + ' von ' + q.musik + ', Anfang oder Ende abgeschnitten ' + (q.musikVorspielWeg + q.musikEndeWeg) + '; Sekunden ' + (t1 + t2 + t3)); // die jüngsten zuerst
    } finally { fs.rmSync(o, { recursive: true, force: true }); }
  }
  const s = summe(alle); for (const [n, t] of TEXT) console.log(t + ': ' + s[n]);
  const reihe = l => l.length ? [.1, .5, .9].map(p => anteil(l, p)).join(' / ') : '-'; console.log('Stehende Töne (wenig / Mitte / viel): Musik ' + reihe(stetMusik) + ', Predigt ' + reihe(stetRede)); // zum Vergleich mit REGEL.gewichte
  if (offenAn) { await O.ruf('PUT', 'probe/schnell.json', JSON.stringify(genaues)); console.log('VERSCHLOSSEN ' + U.verschliesse({ url: await O.adresse('probe/schnell.json', 'GET', 21600), weg: await O.adresse('probe/schnell.json', 'DELETE', 21600) }, offenAn)); }
}
// Mit geholten Einzelheiten nachrechnen, ohne neuen Lauf bei GitHub. Nur am eigenen Rechner: nennt Titel und Zeiten
async function nachrechnen(datei) {
  const G = JSON.parse(fs.readFileSync(datei, 'utf8')), V = buch(G.flatMap(g => g.soll).map(k => k.titel.replace(/ \((Str|letzter).*$/, '')).join('\n')), alle = []; // das echte Verzeichnis ist verschlossen
  for (const [i, g] of G.entries()) {
    const F = { folien: g.folien }, je = new Map(); for (const [n, t] of Object.entries(g.gelesen)) je.set(+n, await liesBild(async (s, a) => t[s + a] || '', V)); const ist = kapitel(lieder({ b: g.b, stet: g.stet }, folge(F, je)), F, je, g.text, V), v = vergleiche(ist, g.soll), nur = k => K.istMusik(k) && k.kat !== K.GESANG; alle.push(v.zahlen);
    for (const p of v.paare) { const da = p.ist && p.ist.von - sek(p.soll.von), de = p.ist && p.ist.bis - sek(p.soll.bis); if (!p.ist || nur(p.soll) || nur(p.ist) || da > 2 || de < -2) console.log(i + ' ' + p.soll.von + ' ' + p.soll.kat + ' | ' + p.soll.titel.slice(0, 60) + ' => ' + (p.ist ? p.ist.kat + ' | ' + p.ist.titel + ' (' + p.ist.quelle + ') Anfang ' + da + ', Ende ' + de : 'FEHLT')); }
    for (const x of ist) if (nur(x) && !v.paare.some(p => p.ist === x)) console.log(i + ' ZU VIEL ' + K.zeit(x.von) + '–' + K.zeit(x.bis) + ' ' + x.titel);
  }
  const s = summe(alle); for (const [n, t] of TEXT) console.log(t + ': ' + s[n]);
}
module.exports = { strophen, gesagteStrophen, ohneHeft, SCHATZ, wortliste, mitVersen, nurGemeinde, balkenNummer, JE, REGEL, klang, deutlich, stuecke, lieder, buch, nummer, ansage, anfangsworte, deute, liesFolien, liesBild, balken, folge, kapitel, ausVerzeichnis, liedliste, ausListe, hoereLieder, wechselnd, unterKinder, rest, zeilen, tonAus, lesen, vergleiche, summe, TEXT };
if (require.main === module) (async () => { if (process.argv[2] === 'nachrechnen' && process.argv[3]) return nachrechnen(process.argv[3]); if (process.argv[2] !== 'test') throw panne('Unbekannter Schritt.'); const n = Number(process.argv[3] || 3); if (!Number.isInteger(n) || n < 1 || n > 20) throw panne('Die Anzahl muss zwischen 1 und 20 liegen.'); await test(n); })().catch(x => { console.log('::error::' + (x.offen ? x.message : 'Unerwarteter Fehler.')); process.exitCode = 1; });
