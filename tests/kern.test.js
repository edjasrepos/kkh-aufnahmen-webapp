const test = require('node:test'), a = require('node:assert/strict'), K = require('../kern.js');
test('Links', () => a.deepEqual(K.videoIds('x https://m.youtube.com/watch?v=AAAAAAAAAAA y https://youtu.be/BBBBBBBBBB-?si=1 https://www.youtube.com/watch?app=desktop&v=CCCCCCCCCCC https://youtube.com/live/AAAAAAAAAAA?feature=share'), ['AAAAAAAAAAA', 'BBBBBBBBBB-', 'CCCCCCCCCCC']));
test('Kapitel', () => {
  const k = K.kapitelAus('Hallo\n00:00 Gemeinsamer Gesang\n20:15 Psalm 102, 13-14\n27:16 1. Predigt: Johannes 1, 19-28\n52:05 Kinderchor\n55:51 Chorlied: Das ist der Tag\n1:22:13 Gruppenlied: Kinder Gottes\n1:36:15 Gemeinsamer Gesang & Abschluss Gebet\n18:00 Orchester');
  a.deepEqual(k.map(x => [x.t, x.art, x.titel, x.kat.join()]), [[0, 'Gemeinsamer Gesang', '', 'Lieder'], [1080, 'Orchester', '', 'Orchester'], [1215, 'Psalm', 'Psalm 102, 13-14', 'Psalm/Lesung'], [1636, '1. Predigt', 'Johannes 1, 19-28', 'Predigt'], [3125, 'Kinderchor', '', 'Lieder,Chor,Kinder'], [3351, 'Chorlied', 'Das ist der Tag', 'Lieder,Chor'], [4933, 'Gruppenlied', 'Kinder Gottes', 'Lieder'], [5775, 'Gemeinsamer Gesang & Abschluss Gebet', '', 'Lieder,Gebet']]);
  a.deepEqual(K.kapitelAus('Beginn um 10:00 Uhr'), []);
});
test('Datum', () => { a.equal(K.datumAus('Hennef 20.12.2026 Gottesdienst'), '2026-12-20'); a.equal(K.datumAus('31.02.2026'), ''); });
test('Suche', () => {
  const v = { titel: 'Gottesdienst', datum: '2026-12-13' }, k = { art: 'Predigt 1', titel: 'Matthäus 11, 2-10', notiz: '', kat: ['Predigt'] };
  for (const q of ['', 'matthäus', 'Matthaeus 11', 'mathäus', 'mt 11', 'predigt matth', '13.12.2026']) a.ok(K.passt(q, v, k), q);
  for (const q of ['markus', 'mt 3', 'chor', '14.12.2026']) a.ok(!K.passt(q, v, k), q);
});
test('Verschlüsselung', async () => { const c = K.neuerCode(); a.ok(K.codeGueltig(c)); const t = await K.verschluessle({ x: 'ä' }, c); a.deepEqual(await K.entschluessle(t, c), { x: 'ä' }); await a.rejects(K.entschluessle(t, K.neuerCode())); });
test('Fremde Daten', () => { a.deepEqual(K.sauberVorschlaege([{ video: 'zu kurz', kapitel: {} }, null, { video: 'AAAAAAAAAAA', kapitel: { id: 'k1', t: -1 } }]), []); a.throws(() => K.sauberDaten({})); });
