const test = require('node:test'), a = require('node:assert/strict'), K = require('../kern.js');
test('Links', () => a.deepEqual(K.videoIds('x https://m.youtube.com/watch?v=AAAAAAAAAAA y https://youtu.be/BBBBBBBBBB-?si=1 https://www.youtube.com/watch?app=desktop&v=CCCCCCCCCCC https://youtube.com/live/AAAAAAAAAAA?feature=share'), ['AAAAAAAAAAA', 'BBBBBBBBBB-', 'CCCCCCCCCCC']));
test('Kapitel', () => {
  const k = K.kapitelAus('Hallo\n00:00 Gemeinsamer Gesang\n20:15 Psalm 102, 13-14\n27:16 1. Predigt: Johannes 1, 19-28\n52:05 Kinderchor\n55:51 Chorlied: Das ist der Tag\n1:22:13 Gruppenlied: Kinder Gottes\n1:36:15 Gemeinsamer Gesang & Abschluss Gebet\n18:00 Orchester');
  a.deepEqual(k.map(x => [x.t, x.art, x.titel, x.kat]), [[0, 'Gemeinsamer Gesang', '', 'Gemeinsamer Gesang'], [1080, 'Orchester', '', 'Orchester'], [1215, 'Psalm', 'Psalm 102, 13-14', 'Psalm/Lesung'], [1636, '1. Predigt', 'Johannes 1, 19-28', 'Predigt'], [3125, 'Kinderchor', '', 'Kinder'], [3351, 'Chorlied', 'Das ist der Tag', 'Chorlied'], [4933, 'Gruppenlied', 'Kinder Gottes', 'Gruppenlied'], [5775, 'Gemeinsamer Gesang & Abschluss Gebet', '', 'Gemeinsamer Gesang']]);
  a.deepEqual(K.kapitelAus('Beginn um 10:00 Uhr'), []);
});
test('Titel in Anführungszeichen', () => {
  const k = K.kapitelAus('57:40 Chorlied "In das Dunkel dieser Welt"\n1:38:20 Gruppenlied „König Jesus“ (Jugend)\n1:40:00 Kinderchor - "Herr: Du"\n1:41:00 Chorlied: Das ist "der" Tag');
  a.deepEqual(k.map(x => [x.art, x.titel, x.kat]), [['Chorlied', 'In das Dunkel dieser Welt', 'Chorlied'], ['Gruppenlied', 'König Jesus (Jugend)', 'Gruppenlied'], ['Kinderchor', 'Herr: Du', 'Kinder'], ['Chorlied', 'Das ist "der" Tag', 'Chorlied']]);
  const alt = kat => K.sauberDaten({ v: 1, videos: [{ id: 'AAAAAAAAAAA', titel: 'x', datum: '2026-01-01', kapitel: [{ id: 'k5', t: 5, art: 'Gruppenlied "Chor der Engel"', titel: '', kat, notiz: '' }] }], ohne: [] }).videos[0].kapitel[0];
  a.deepEqual([alt('Chorlied').art, alt('Chorlied').titel, alt('Chorlied').kat, alt('Orchester').kat], ['Gruppenlied', 'Chor der Engel', 'Gruppenlied', 'Orchester']); a.ok(!K.titelFehlt(alt('Chorlied')));
});
test('Prüfliste', () => {
  const k = K.kapitelAus('0:10 Chorlied: Aha\n0:20 Chorlied: B - C\n0:30 Orchester\n0:40 Predigt: Joh 1, 1').map(x => ({ ...x, notiz: 'geheim' })), t = K.pruefliste({ videos: [{ id: 'AAAAAAAAAAA', titel: 'x', datum: '2026-01-01', kapitel: k }], ohne: ['BBBBBBBBBBB'] });
  a.ok(!/AAAAAAAAAAA|BBBBBBBBBBB|geheim|http/.test(t)); a.match(t, /1 Aufnahmen, 4 Einträge, 1 ohne Titel, 1 Videos/); a.match(t, /^2 \| Chorlied \| Chorlied \| Aha$/m); a.match(t, /^1 \| Orchester \| Orchester \| ohne Titel$/m); a.match(t, /Auffällige Titel\nChorlied \| B - C$/);
});
test('Schreibweisen', () => {
  const e = s => { const x = K.erkenne(s); return [x.art, x.titel, K.kategorie(x.art)].join('|'); };
  a.deepEqual(['Gruppenlied:Ganz tief', 'Chor Christus hält mich fest', 'Gruppenlied O Herr, wer darf zu dir?', '2. PredigtJohannes 12,37-43', '1. Samuel 16, 1-13', '1.Predigt: 1.Korinther 9,24', 'Predigt2.: Jeremia 9, 22-23', 'Gemnsamer Gesang', 'Geminsamer Gesang', 'Gemeinsamer Gessang', 'Gemeinsame Gesang', 'Gemeinsamer GEsang + Abschlus', 'Kindergedichte', 'Kinderchor + Kindergedichte', 'Psalm 73, 1-3', 'Gruppenlied Schwarzach', 'Orchester', 'Chor und Orchester', 'Beginn 10:30'].map(e),
    ['Gruppenlied|Ganz tief|Gruppenlied', 'Chor|Christus hält mich fest|Chorlied', 'Gruppenlied|O Herr, wer darf zu dir?|Gruppenlied', '2. Predigt|Johannes 12, 37-43|Predigt', 'Predigt|1. Samuel 16, 1-13|Predigt', '1. Predigt|1. Korinther 9, 24|Predigt', 'Predigt 2|Jeremia 9, 22-23|Predigt', ...Array(4).fill('Gemeinsamer Gesang||Gemeinsamer Gesang'), 'Gemeinsamer Gesang + Abschluss||Gemeinsamer Gesang', 'Kindergedichte||Gedicht', 'Kinderchor + Kindergedichte||Kinder', 'Psalm|Psalm 73, 1-3|Psalm/Lesung', 'Gruppenlied Schwarzach||Gruppenlied', 'Orchester||Orchester', 'Chor und Orchester||Orchester', 'Beginn 10:30||Begrüßung/Einleitung']);
});
test('Beginn und Ende', () => {
  const s = x => { const k = K.sauberKapitel({ id: 'a', t: 100, art: 'Chor', titel: 'X', kat: 'Chorlied', notiz: '', ...x }); return [k.von, k.bis]; };
  a.deepEqual([s({}), s({ von: 130, bis: 300 }), s({ von: 90, bis: 95 }), s({ von: 130, bis: 120 }), s({ bis: 200 }), s({ von: '130', bis: 1e9 })], [[undefined, undefined], [130, 300], [undefined, undefined], [130, undefined], [undefined, 200], [undefined, undefined]]);
  a.ok(!('von' in K.sauberKapitel({ id: 'a', t: 1, art: 'Chor', titel: '', kat: '', notiz: '' })));
});
test('Gruppen ohne Sonstiges, auch bei alten Daten', () => {
  const k = art => K.sauberKapitel({ id: 'a', t: 1, art, titel: '', kat: 'Sonstiges', notiz: '' }).kat, erw = { 'Gedicht': ['Gedicht', 'Kindergedichte'], 'Begrüßung/Einleitung': ['Begrüßung', 'Begrüßung/Beginn', 'Einleitung'], 'Gebet/Abschluss': ['Abschluss und Vermeldung', 'Vermeldung', 'Abschluss Gebet', 'Abschluss Gebet + Vermeldung'], 'Abendmahl/Taufe/Segnung': ['Abendmahl', 'Beichte', 'Taufe', 'Taufspruch', 'Einsegnung der Schulkinder + Abschluss'], 'Berichte/Beiträge': ['Missionsbericht', 'Vorname Nachname'] };
  for (const [g, l] of Object.entries(erw)) for (const x of l) a.equal(k(x), g, x); a.ok(!K.KATEGORIEN.includes('Sonstiges')); a.ok(!K.istMusik({ kat: 'Gedicht' })); a.equal(K.kategorie('Gemeinsamer Gesang + Abschluss Gebet'), 'Gemeinsamer Gesang');
});
test('Psalm gehört zusammen', () => { const k = (art, titel) => K.sauberKapitel({ id: 'a', t: 1, art, titel, kat: K.kategorie(art), notiz: '' }).kat; a.deepEqual([k('Begrüßung', 'Psalm 147'), k('Psalm', 'Psalm 24'), k('Predigt 1', 'Psalm 23'), k('Begrüßung', '')], ['Psalm/Lesung', 'Psalm/Lesung', 'Predigt', 'Begrüßung/Einleitung']); });
test('Feiertage', () => {
  const erw = { '2026-12-24': 'Heiligabend', '2026-12-20': '4. Advent', '2026-11-29': '1. Advent', '2026-11-22': 'Totensonntag', '2026-11-18': 'Buß- und Bettag', '2026-10-04': 'Erntedank', '2026-10-03': 'Erntedank', '2023-09-30': 'Erntedank', '2025-10-04': 'Erntedank', '2025-10-05': 'Erntedank', '2025-10-03': 'Tag der Deutschen Einheit', '2026-04-05': 'Ostersonntag', '2026-04-06': 'Ostermontag', '2026-04-03': 'Karfreitag', '2026-05-14': 'Christi Himmelfahrt', '2026-05-24': 'Pfingstsonntag', '2026-06-04': 'Fronleichnam', '2023-12-24': 'Heiligabend', '2023-12-03': '1. Advent', '2023-04-09': 'Ostersonntag', '2024-03-31': 'Ostersonntag', '2025-04-20': 'Ostersonntag', '2025-06-08': 'Pfingstsonntag', '2024-10-06': 'Erntedank', '2023-10-01': 'Erntedank', '2026-12-17': '', '': '' };
  for (const [d, n] of Object.entries(erw)) a.equal(K.feiertag(d), n, d);
  const s = (q, datum) => K.passt(q, { titel: 'x', datum }, { art: 'Chor', titel: 'y', notiz: '', kat: 'Chorlied' }); a.ok(s('ostern', '2026-04-06')); a.ok(s('weihnachten', '2026-12-24')); a.ok(!s('ostern', '2026-12-17'));
});
test('Datum', () => { a.equal(K.datumAus('Hennef 20.12.2026 Gottesdienst'), '2026-12-20'); a.equal(K.datumAus('31.02.2026'), ''); });
test('Suche', () => {
  const v = { titel: 'Gottesdienst', datum: '2026-12-13' }, k = { art: 'Predigt 1', titel: 'Matthäus 11, 2-10', notiz: '', kat: 'Predigt' };
  for (const q of ['', 'matthäus', 'Matthaeus 11', 'mathäus', 'mt 11', 'predigt matth', '13.12.2026']) a.ok(K.passt(q, v, k), q);
  for (const q of ['markus', 'mt 3', 'chor', '14.12.2026']) a.ok(!K.passt(q, v, k), q);
});
test('Verschlüsselung', async () => { const c = K.neuerCode(); a.ok(K.codeGueltig(c)); const t = await K.verschluessle({ x: 'ä' }, c); a.deepEqual(await K.entschluessle(t, c), { x: 'ä' }); await a.rejects(K.entschluessle(t, K.neuerCode())); });
test('Fremde Daten', () => { a.deepEqual(K.sauberVorschlaege([{ video: 'zu kurz', kapitel: {} }, null, { video: 'AAAAAAAAAAA', kapitel: { id: 'k1', t: -1 } }]), []); a.throws(() => K.sauberDaten({})); });
