// Schneidet einen Abschnitt aus einer großen m4a-Datei, ohne umzuwandeln: Es werden nur das Inhaltsverzeichnis (moov) und die Töne des Abschnitts geladen.
// Schnitt.schneide(lies, von, bis, { titel, album }) → Uint8Array; lies(a, b): Bytes a bis b (ohne b). von und bis in Sekunden, bis 0 = bis zum Schluss.
'use strict';
const Schnitt = (() => {
  const MB = 1 << 20, kaputt = () => new Error('Die Tondatei ist nicht lesbar.'), sicht = b => new DataView(b.buffer, b.byteOffset, b.byteLength), name = (b, o) => String.fromCharCode(...b.subarray(o, o + 4));
  const gross = d => o => d.getUint32(o) * 2 ** 32 + d.getUint32(o + 4);
  function boxen(b, von = 0) { // [{ art, von, bis, inhalt }] der obersten Ebene
    const d = sicht(b), l = []; for (let o = von; o + 8 <= b.length;) { let g = d.getUint32(o), k = 8; if (g === 1) { g = gross(d)(o + 8); k = 16; } else if (!g) g = b.length - o; if (g < k || o + g > b.length) throw kaputt(); l.push({ art: name(b, o + 4), alles: b.subarray(o, o + g), inhalt: b.subarray(o + k, o + g) }); o += g; } return l;
  }
  const suche = (b, ...weg) => weg.reduce((x, art) => { const t = x && boxen(x).find(y => y.art === art); return t && t.inhalt; }, b);
  async function verzeichnis(lies) { // moov steht vorn oder hinter den Tönen
    for (let o = 0, n = 0; n < 20; n++) {
      const kopf = await lies(o, o + 16), d = sicht(kopf); if (kopf.length < 8) break; let g = d.getUint32(0); if (g === 1) g = gross(d)(8); if (g < 8) break;
      if (name(kopf, 4) === 'moov') { if (g > 30 * MB) break; const m = await lies(o, o + g); if (m.length !== g) break; return lese(boxen(m)[0].inhalt); } o += g;
    }
    throw kaputt();
  }
  function lese(moov) {
    const spur = boxen(moov).filter(x => x.art === 'trak').map(x => x.inhalt).find(t => { const h = suche(t, 'mdia', 'hdlr'); return h && name(h, 8) === 'soun'; }); if (!spur) throw kaputt();
    const st = suche(spur, 'mdia', 'minf', 'stbl'), hol = art => { const x = suche(st, art); return x && { b: x, d: sicht(x) }; }, takt = x => { const d = sicht(x); return d.getUint32(d.getUint8(0) ? 20 : 12); }, rate = takt(suche(spur, 'mdia', 'mdhd'));
    const stts = hol('stts'), stsc = hol('stsc'), stsz = hol('stsz'), stco = hol('stco'), co64 = hol('co64'), stsd = boxen(st).find(x => x.art === 'stsd'); if (!rate || !stts || !stsc || !stsz || !(stco || co64) || !stsd) throw kaputt();
    const fest = stsz.d.getUint32(4), n = stsz.d.getUint32(8), laenge = new Uint32Array(n), zeit = new Float64Array(n + 1), ort = new Float64Array(n); if (!n) throw kaputt();
    for (let i = 0; i < n; i++) laenge[i] = fest || stsz.d.getUint32(12 + 4 * i);
    let i = 0; for (let e = 0, m = stts.d.getUint32(4); e < m; e++) for (let k = stts.d.getUint32(8 + 8 * e), x = stts.d.getUint32(12 + 8 * e); k && i < n; k--, i++) zeit[i + 1] = zeit[i] + x; if (i !== n) throw kaputt();
    const chunks = (stco || co64).d.getUint32(4), anfang = c => co64 && !stco ? gross(co64.d)(8 + 8 * c) : stco.d.getUint32(8 + 4 * c), regeln = stsc.d.getUint32(4); i = 0;
    for (let r = 0; r < regeln; r++) { const ab = stsc.d.getUint32(8 + 12 * r) - 1, je = stsc.d.getUint32(12 + 12 * r), ende = r + 1 < regeln ? stsc.d.getUint32(20 + 12 * r) - 1 : chunks; for (let c = ab; c < ende; c++) for (let k = 0, o = anfang(c); k < je && i < n; k++, i++) { ort[i] = o; o += laenge[i]; } } if (i !== n) throw kaputt();
    let versatz = 0; const elst = suche(spur, 'edts', 'elst'); // beginnt der Ton später oder mit Vorlauf, zählt das bei der Zeit mit
    if (elst) { const d = sicht(elst), lang = d.getUint8(0), film = takt(suche(moov, 'mvhd')); for (let e = 0, o = 8; e < d.getUint32(4); e++, o += lang ? 20 : 12) { const dauer = lang ? gross(d)(o) : d.getUint32(o), ab = lang ? d.getInt32(o + 8) * 2 ** 32 + d.getUint32(o + 12) : d.getInt32(o + 4); if (ab < 0) versatz += dauer / film * rate; else { versatz -= ab; break; } } }
    return { rate, laenge, zeit, ort, versatz, stsd: stsd.alles, n };
  }
  // ---------- Neue Datei ----------
  const u32 = (...l) => { const b = new Uint8Array(4 * l.length), d = sicht(b); l.forEach((x, i) => d.setUint32(4 * i, x)); return b; }, text = t => new TextEncoder().encode(t);
  function reihe(...l) { const b = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of l) { b.set(x, o); o += x.length; } return b; }
  const box = (art, ...l) => { const x = reihe(...l); return reihe(u32(x.length + 8), art[0] === '_' ? new Uint8Array([0xa9, ...text(art.slice(1))]) : text(art), x); };
  const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000), leer = n => new Uint8Array(n);
  function baue(v, a, b, toene, info) { // Töne a bis b (ohne b); der erste dient nur dem Anlauf und wird nicht abgespielt
    const vor = v.zeit[a + 1] - v.zeit[a], ganz = v.zeit[b] - v.zeit[a], spiel = b - a > 1 ? ganz - vor : ganz, start = b - a > 1 ? vor : 0, stts = []; for (let i = a; i < b; i++) { const x = v.zeit[i + 1] - v.zeit[i], l = stts[stts.length - 1]; if (l && l[1] === x) l[0]++; else stts.push([1, x]); }
    const ftyp = box('ftyp', text('M4A '), u32(0x200), text('M4A mp42isom')), feld = (art, t) => t ? box(art, box('data', u32(1, 0), text(t))) : leer(0);
    const moov = ort => box('moov', box('mvhd', u32(0, 0, 0, v.rate, spiel, 0x10000), new Uint8Array([1, 0]), leer(10), MATRIX, leer(24), u32(2)),
      box('trak', box('tkhd', u32(3, 0, 0, 1, 0, spiel), leer(8), u32(0, 0x01000000), MATRIX, u32(0, 0)), box('edts', box('elst', u32(0, 1, spiel, start, 0x10000))),
        box('mdia', box('mdhd', u32(0, 0, 0, v.rate, ganz, 0x55c40000)), box('hdlr', u32(0, 0), text('soun'), leer(12), text('Ton\0')),
          box('minf', box('smhd', leer(8)), box('dinf', box('dref', u32(0, 1), box('url ', u32(1)))), box('stbl', v.stsd, box('stts', u32(0, stts.length, ...stts.flat())), box('stsc', u32(0, 1, 1, b - a, 1)), box('stsz', u32(0, 0, b - a, ...v.laenge.subarray(a, b))), box('stco', u32(0, 1, ort)))))),
      box('udta', box('meta', u32(0), box('hdlr', u32(0, 0), text('mdirappl'), leer(9)), box('ilst', feld('_nam', info.titel), feld('_ART', info.von), feld('_alb', info.album)))));
    return reihe(ftyp, moov(ftyp.length + moov(0).length + 8), box('mdat', toene));
  }
  let gemerkt = null; // Verzeichnis der letzten Datei: Beim nächsten Abschnitt daraus muss es nicht noch einmal geladen werden
  async function schneide(lies, von, bis, info = {}, datei = '') {
    const v = datei && gemerkt && gemerkt.datei === datei ? gemerkt.v : await verzeichnis(lies); if (datei) gemerkt = { datei, v }; const t = x => x * v.rate - v.versatz; let a = 0, b = v.n;
    while (a < v.n - 1 && v.zeit[a + 1] <= t(von)) a++; if (bis) while (b > a + 1 && v.zeit[b - 1] >= t(bis)) b--; if (v.zeit[v.n] <= t(von)) throw kaputt(); if (a) a--;
    let anfang = Infinity, ende = 0, summe = 0; for (let i = a; i < b; i++) { anfang = Math.min(anfang, v.ort[i]); ende = Math.max(ende, v.ort[i] + v.laenge[i]); summe += v.laenge[i]; }
    const roh = await lies(anfang, ende); if (roh.length !== ende - anfang) throw kaputt(); let toene = roh; if (summe !== roh.length) { toene = new Uint8Array(summe); for (let i = a, o = 0; i < b; o += v.laenge[i++]) toene.set(roh.subarray(v.ort[i] - anfang, v.ort[i] - anfang + v.laenge[i]), o); }
    return baue(v, a, b, toene, info);
  }
  return { schneide };
})();
if (typeof module !== 'undefined') module.exports = Schnitt;
