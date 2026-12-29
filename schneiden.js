// Schneidet einen Eintrag aus der Tondatei (m4a) eines Gottesdienstes: lädt nur das Verzeichnis und den Abschnitt und wandelt nichts um.
'use strict';
const Schneiden = (() => {
  const NICHT = 'Diese Tondatei lässt sich nicht schneiden.', ERSTES = 1 << 20;
  const sicht = b => new DataView(b.buffer, b.byteOffset, b.byteLength), art = (b, i) => String.fromCharCode(...b.subarray(i, i + 4));
  function kopf(b, i) { const d = sicht(b); if (i + 16 > b.length) return null; let g = d.getUint32(i), k = 8; if (g === 1) { g = Number(d.getBigUint64(i + 8)); k = 16; } return { art: art(b, i + 4), g, k }; }
  // Kästen (Boxen) innerhalb eines Kastens: { Name: Inhalt }, von gleichen der erste; trak als Liste
  function kaesten(b) {
    const o = { trak: [] }, d = sicht(b);
    for (let i = 0; i + 8 <= b.length;) { const g = d.getUint32(i), n = art(b, i + 4); if (g < 8 || i + g > b.length) break; const x = b.subarray(i + 8, i + g); if (n === 'trak') o.trak.push(x); else if (!o[n]) o[n] = x; i += g; }
    return o;
  }
  // hole(von, bis): Bytes von bis bis (ausschließlich); bis weglassen = bis zum Ende
  async function verzeichnis(hole) {
    let b = await hole(0, ERSTES), ab = 0;
    for (let n = 0, i = 0; n < 20; n++) {
      const k = kopf(b, i - ab); if (!k) { if (!b.length || i < ab + b.length && b.length < 16) break; b = await hole(i, i + ERSTES); ab = i; if (b.length < 16) break; continue; }
      if (k.g < k.k) break;
      if (k.art === 'moov') { const s = i - ab; return (s + k.g <= b.length ? b.subarray(s, s + k.g) : await hole(i, i + k.g)).subarray(k.k); }
      i += k.g;
    }
    throw new Error(NICHT);
  }
  function lies(moov) {
    const m = kaesten(moov), zeit = b => sicht(b).getUint32(b[0] ? 20 : 12);
    for (const t of m.trak) {
      const spur = kaesten(t), mdia = kaesten(spur.mdia || new Uint8Array()); if (!mdia.hdlr || art(mdia.hdlr, 8) !== 'soun') continue;
      const s = kaesten(kaesten(mdia.minf).stbl), takt = zeit(mdia.mdhd); if (!s.stsd || !s.stts || !s.stsc || !s.stsz || !(s.stco || s.co64)) break;
      const sz = sicht(s.stsz), fest = sz.getUint32(4), n = sz.getUint32(8), groesse = new Uint32Array(n), ort = new Float64Array(n), dauer = new Uint32Array(n);
      for (let i = 0; i < n; i++) groesse[i] = fest || sz.getUint32(12 + 4 * i);
      const tt = sicht(s.stts); for (let e = 0, i = 0; e < tt.getUint32(4); e++) { const z = tt.getUint32(8 + 8 * e), x = tt.getUint32(12 + 8 * e); for (let j = 0; j < z && i < n; j++) dauer[i++] = x; }
      const co = sicht(s.stco || s.co64), sc = sicht(s.stsc), bloecke = co.getUint32(4), reihen = sc.getUint32(4);
      for (let c = 0, r = 0, i = 0; c < bloecke && i < n; c++) {
        while (r + 1 < reihen && sc.getUint32(8 + 12 * (r + 1)) <= c + 1) r++; let o = s.stco ? co.getUint32(8 + 4 * c) : Number(co.getBigUint64(8 + 8 * c));
        for (let j = sc.getUint32(12 + 12 * r); j > 0 && i < n; j--) { ort[i] = o; o += groesse[i++]; }
      }
      // Beginnt der Ton erst später oder wird vorn etwas übersprungen, steht das in der Schnittliste
      let versatz = 0; const elst = spur.edts && kaesten(spur.edts).elst;
      if (elst) { const d = sicht(elst), lang = elst[0] === 1, je = lang ? 20 : 12, mt = zeit(m.mvhd); for (let e = 0; e < d.getUint32(4); e++) { const p = 8 + je * e, l = lang ? Number(d.getBigUint64(p)) : d.getUint32(p), ab = lang ? Number(d.getBigInt64(p + 8)) : d.getInt32(p + 4); if (ab === -1) versatz += l / mt; else { versatz -= ab / takt; break; } } }
      return { stsd: s.stsd, takt, groesse, ort, dauer, versatz };
    }
    throw new Error(NICHT);
  }
  // ---------- Neue Datei ----------
  const roh = t => new TextEncoder().encode(t), u32 = (...l) => { const b = new Uint8Array(4 * l.length), d = sicht(b); l.forEach((x, i) => d.setUint32(4 * i, x)); return b; }, u16 = (...l) => { const b = new Uint8Array(2 * l.length), d = sicht(b); l.forEach((x, i) => d.setUint16(2 * i, x)); return b; };
  function kasten(name, ...teile) { const b = new Uint8Array(teile.reduce((s, x) => s + x.length, 8)); b.set(u32(b.length)); for (let i = 0; i < 4; i++) b[4 + i] = name.charCodeAt(i); let p = 8; for (const x of teile) { b.set(x, p); p += x.length; } return b; }
  const MATRIX = u32(65536, 0, 0, 0, 65536, 0, 0, 0, 0x40000000);
  function baue(q, von, bis, inhalt, angaben) {
    const n = bis - von, paare = []; let lang = 0; for (let i = von; i < bis; i++) { const d = q.dauer[i], l = paare.length; lang += d; if (l && paare[l - 1] === d) paare[l - 2]++; else paare.push(1, d); }
    const ms = Math.round(lang / q.takt * 1000), feld = (name, t) => kasten(name, kasten('data', u32(1, 0), roh(t))), stsz = new Uint8Array(4 * n), d = sicht(stsz); for (let i = 0; i < n; i++) d.setUint32(4 * i, q.groesse[von + i]);
    const ftyp = kasten('ftyp', roh('M4A '), u32(512), roh('M4A isomiso2mp42')), moov = ab => kasten('moov',
      kasten('mvhd', u32(0, 0, 0, 1000, ms, 65536), u16(256, 0), u32(0, 0), MATRIX, u32(0, 0, 0, 0, 0, 0, 2)),
      kasten('trak', kasten('tkhd', u32(3, 0, 0, 1, 0, ms, 0, 0), u16(0, 0, 256, 0), MATRIX, u32(0, 0)),
        kasten('mdia', kasten('mdhd', u32(0, 0, 0, q.takt, lang), u16(0x55c4, 0)), kasten('hdlr', u32(0, 0), roh('soun'), u32(0, 0, 0), roh('Ton\0')),
          kasten('minf', kasten('smhd', u32(0, 0)), kasten('dinf', kasten('dref', u32(0, 1), kasten('url ', u32(1)))),
            kasten('stbl', kasten('stsd', q.stsd), kasten('stts', u32(0, paare.length / 2, ...paare)), kasten('stsc', u32(0, 1, 1, n, 1)), kasten('stsz', u32(0, 0, n), stsz), kasten('stco', u32(0, 1, ab)))))),
      kasten('udta', kasten('meta', u32(0), kasten('hdlr', u32(0, 0), roh('mdirappl'), u32(0, 0), new Uint8Array(1)), kasten('ilst', feld('\u00a9nam', angaben.titel), feld('\u00a9ART', angaben.von), feld('\u00a9alb', angaben.album)))));
    return [ftyp, moov(ftyp.length + moov(0).length + 8), u32(inhalt.length + 8), roh('mdat'), inhalt];
  }
  // Abschnitt von t bis ende (Sekunden; ohne ende bis zum Schluss) als Blob. angaben: { titel, von, album }
  async function schneide(hole, t, ende, angaben) {
    const q = lies(await verzeichnis(hole)), n = q.groesse.length; let von = 0, z = q.versatz * q.takt; while (von < n && z + q.dauer[von] <= t * q.takt) z += q.dauer[von++];
    let bis = von; while (bis < n && (!ende || z < ende * q.takt)) z += q.dauer[bis++]; if (bis <= von) throw new Error(NICHT);
    let a = Infinity, e = 0, summe = 0; for (let i = von; i < bis; i++) { a = Math.min(a, q.ort[i]); e = Math.max(e, q.ort[i] + q.groesse[i]); summe += q.groesse[i]; }
    const b = await hole(a, e); if (b.length !== e - a) throw new Error('Der Ton kam nicht vollständig an.');
    const inhalt = new Uint8Array(summe); for (let i = von, p = 0; i < bis; p += q.groesse[i++]) inhalt.set(b.subarray(q.ort[i] - a, q.ort[i] - a + q.groesse[i]), p);
    return new Blob(baue(q, von, bis, inhalt, angaben), { type: 'audio/x-m4a' }); // Chrome teilt .m4a nur unter dieser Bezeichnung
  }
  // Holt Stücke über eine Adresse
  const ausNetz = (adresse, signal) => async (von, bis) => {
    const r = await fetch(adresse, { headers: { range: 'bytes=' + von + '-' + (bis - 1) }, cache: 'no-store', signal }); if (r.status === 416) return new Uint8Array(); if (!r.ok) throw Object.assign(new Error('Fehler ' + r.status), { status: r.status });
    const b = new Uint8Array(await r.arrayBuffer()); return r.status === 206 ? b : b.subarray(von, bis);
  };
  return { schneide, ausNetz };
})();
if (typeof module !== 'undefined') module.exports = Schneiden;
