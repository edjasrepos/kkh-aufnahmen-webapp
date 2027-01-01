const test = require('node:test'), a = require('node:assert/strict'), K = require('../kern.js');
test('Links', () => a.deepEqual(K.videoIds('x https://m.youtube.com/watch?v=AAAAAAAAAAA y https://youtu.be/BBBBBBBBBB-?si=1 https://www.youtube.com/watch?app=desktop&v=CCCCCCCCCCC https://youtube.com/live/AAAAAAAAAAA?feature=share'), ['AAAAAAAAAAA', 'BBBBBBBBBB-', 'CCCCCCCCCCC']));
test('Kapitel', () => {
  const k = K.kapitelAus('Hallo\n00:00 Gemeinsamer Gesang\n20:15 Psalm 102, 13-14\n27:16 1. Predigt: Johannes 1, 19-28\n52:05 Kinderchor\n55:51 Chorlied: Das ist der Tag\n1:22:13 Gruppenlied: Kinder Gottes\n1:36:15 Gemeinsamer Gesang & Abschluss Gebet\n18:00 Orchester');
  a.deepEqual(k.map(x => [x.t, x.art, x.titel, x.kat]), [[0, 'Gemeinsamer Gesang', '', 'Gemeinsamer Gesang'], [1080, 'Orchester', '', 'Orchester'], [1215, 'Psalm', 'Psalm 102, 13-14', 'Psalm/Lesung'], [1636, 'Predigt 1', 'Johannes 1, 19-28', 'Predigt'], [3125, 'Kinderchor', '', 'Kinderchor'], [3351, 'Chorlied', 'Das ist der Tag', 'Chorlied'], [4933, 'Gruppenlied', 'Kinder Gottes', 'Gruppenlied'], [5775, 'Gemeinsamer Gesang + Abschlussgebet', '', 'Gemeinsamer Gesang']]);
  a.deepEqual(K.kapitelAus('Beginn um 10:00 Uhr'), []);
});
test('Titel in Anführungszeichen', () => {
  const k = K.kapitelAus('57:40 Chorlied "In das Dunkel dieser Welt"\n1:38:20 Gruppenlied „König Jesus“ (Jugend)\n1:40:00 Kinderchor - "Herr: Du"\n1:41:00 Chorlied: Das ist "der" Tag');
  a.deepEqual(k.map(x => [x.art, x.titel, x.kat]), [['Chorlied', 'In das Dunkel dieser Welt', 'Chorlied'], ['Gruppenlied', 'König Jesus (Jugend)', 'Gruppenlied'], ['Kinderchor', 'Herr: Du', 'Kinderchor'], ['Chorlied', 'Das ist "der" Tag', 'Chorlied']]);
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
    ['Gruppenlied|Ganz tief|Gruppenlied', 'Chorlied|Christus hält mich fest|Chorlied', 'Gruppenlied|O Herr, wer darf zu dir?|Gruppenlied', 'Predigt 2|Johannes 12, 37-43|Predigt', 'Predigt|1. Samuel 16, 1-13|Predigt', 'Predigt 1|1. Korinther 9, 24|Predigt', 'Predigt 2|Jeremia 9, 22-23|Predigt', ...Array(4).fill('Gemeinsamer Gesang||Gemeinsamer Gesang'), 'Gemeinsamer Gesang + Abschluss||Gemeinsamer Gesang', 'Kindergedichte||Gedichte/Anspiele', 'Kinderchor + Kindergedichte||Kinderchor', 'Psalm|Psalm 73, 1-3|Psalm/Lesung', 'Gruppenlied Schwarzach||Gruppenlied', 'Orchester||Orchester', 'Chor und Orchester||Orchester', 'Beginn 10:30||Begrüßung/Einleitung']);
});
test('Beginn und Ende', () => {
  const s = x => { const k = K.sauberKapitel({ id: 'a', t: 100, art: 'Chor', titel: 'X', kat: 'Chorlied', notiz: '', ...x }); return [k.von, k.bis]; };
  a.deepEqual([s({}), s({ von: 130, bis: 300 }), s({ von: 90, bis: 95 }), s({ von: 130, bis: 120 }), s({ bis: 200 }), s({ von: '130', bis: 1e9 })], [[undefined, undefined], [130, 300], [undefined, undefined], [130, undefined], [undefined, 200], [undefined, undefined]]);
  a.ok(!('von' in K.sauberKapitel({ id: 'a', t: 1, art: 'Chor', titel: '', kat: '', notiz: '' })));
});
test('Gruppen ohne Sonstiges, auch bei alten Daten', () => {
  const k = art => K.sauberKapitel({ id: 'a', t: 1, art, titel: '', kat: 'Sonstiges', notiz: '' }).kat, erw = { 'Gedichte/Anspiele': ['Gedicht', 'Kindergedichte'], 'Begrüßung/Einleitung': ['Begrüßung', 'Begrüßung/Beginn', 'Einleitung'], 'Gebet/Abschluss': ['Abschluss und Vermeldung', 'Vermeldung', 'Abschluss Gebet', 'Abschluss Gebet + Vermeldung'], 'Abendmahl/Taufe/Segnung': ['Abendmahl', 'Beichte', 'Taufe', 'Taufspruch', 'Einsegnung der Schulkinder + Abschluss'], 'Berichte/Beiträge': ['Missionsbericht', 'Vorname Nachname'] };
  for (const [g, l] of Object.entries(erw)) for (const x of l) a.equal(k(x), g, x); a.ok(!K.KATEGORIEN.includes('Sonstiges')); a.ok(!K.istMusik({ kat: 'Gedichte/Anspiele' })); a.equal(K.kategorie('Gemeinsamer Gesang + Abschluss Gebet'), 'Gemeinsamer Gesang');
});
test('Psalm gehört zusammen', () => { const k = (art, titel) => K.sauberKapitel({ id: 'a', t: 1, art, titel, kat: K.kategorie(art), notiz: '' }).kat; a.deepEqual([k('Begrüßung', 'Psalm 147'), k('Psalm', 'Psalm 24'), k('Predigt 1', 'Psalm 23'), k('Begrüßung', '')], ['Psalm/Lesung', 'Psalm/Lesung', 'Predigt', 'Begrüßung/Einleitung']); });
test('Feiertage', () => {
  const erw = { '2026-12-24': 'Heiligabend', '2026-12-20': '4. Advent', '2026-11-29': '1. Advent', '2026-11-22': 'Totensonntag', '2026-11-18': 'Buß- und Bettag', '2026-10-04': 'Erntedank', '2026-10-03': 'Erntedank', '2023-09-30': 'Erntedank', '2025-10-04': 'Erntedank', '2025-10-05': 'Erntedank', '2025-10-03': 'Tag der Deutschen Einheit', '2026-04-05': 'Ostersonntag', '2026-04-06': 'Ostermontag', '2026-04-03': 'Karfreitag', '2026-05-14': 'Christi Himmelfahrt', '2026-05-24': 'Pfingstsonntag', '2026-06-04': '', '2026-11-01': '', '2026-10-31': 'Reformationstag', '2026-01-06': 'Epiphanias', '2026-05-10': 'Muttertag', '2026-05-03': '', '2025-05-11': 'Muttertag', '2023-05-14': 'Muttertag', '2008-05-11': 'Pfingstsonntag', '2023-12-24': 'Heiligabend', '2023-12-03': '1. Advent', '2023-04-09': 'Ostersonntag', '2024-03-31': 'Ostersonntag', '2025-04-20': 'Ostersonntag', '2025-06-08': 'Pfingstsonntag', '2024-10-06': 'Erntedank', '2023-10-01': 'Erntedank', '2026-12-17': '', '': '' };
  for (const [d, n] of Object.entries(erw)) a.equal(K.feiertag(d), n, d);
  const s = (q, datum) => K.passt(q, { titel: 'x', datum }, { art: 'Chor', titel: 'y', notiz: '', kat: 'Chorlied' }); a.ok(s('ostern', '2026-04-06')); a.ok(s('weihnachten', '2026-12-24')); a.ok(!s('ostern', '2026-12-17'));
});
test('Gebetswoche: 1. Sonntag nach Epiphanias bis zum Sonntag danach', () => {
  for (const [j, von] of [[2023, 8], [2024, 7], [2025, 12], [2026, 11], [2027, 10], [2028, 9], [2029, 7], [2030, 13]]) for (let t = 7; t < 24; t++) a.equal(K.feiertag(j + '-01-' + String(t).padStart(2, '0')), t >= von && t <= von + 7 ? 'Gebetswoche' : '', j + ' ' + t);
});
test('Datum', () => { a.equal(K.datumAus('Hennef 20.12.2026 Gottesdienst'), '2026-12-20'); a.equal(K.datumAus('31.02.2026'), ''); });
test('Suche', () => {
  const v = { titel: 'Gottesdienst', datum: '2026-12-13' }, k = { art: 'Predigt 1', titel: 'Matthäus 11, 2-10', notiz: '', kat: 'Predigt' };
  for (const q of ['', 'matthäus', 'Matthaeus 11', 'mathäus', 'mt 11', 'predigt matth', '13.12.2026']) a.ok(K.passt(q, v, k), q);
  for (const q of ['markus', 'mt 3', 'chor', '14.12.2026']) a.ok(!K.passt(q, v, k), q);
});
test('Suche auf Russisch', () => {
  const v = { titel: 'Gottesdienst', datum: '2026-12-13' }, k = { art: 'Gemeinsamer Gesang', titel: 'Песнь возрождения 12: Твёрдо я верю, мой Иисус', notiz: '', kat: 'Gemeinsamer Gesang' }, d = { ...k, titel: 'GL 12: Wir singen' };
  for (const q of ['Песнь возрождения', 'песнь 12', 'ПЕСНЬ', 'возр', 'возраждения', 'твердо', 'твёрдо', 'мой иисус', 'russisch', 'russisch gesang', 'верю 13.12.2026']) { a.ok(K.passt(q, v, k), q); a.ok(!K.passt(q, v, d), q); }
  for (const q of ['Песнь 99', 'рождество', 'chor']) a.ok(!K.passt(q, v, k), q);
  a.ok(K.aehnlich('Крепко я верю мой Иисус', v, k) >= 0.6); a.equal(K.aehnlich('Рождество я и мой', v, k), 0); a.deepEqual(K.abweichend('Крепко я верю', 'Твёрдо я верю').filter(x => x[1]).map(x => x[0]), ['Твёрдо']);
});
test('Verschlüsselung', async () => { const c = K.neuerCode(); a.ok(K.codeGueltig(c)); const t = await K.verschluessle({ x: 'ä' }, c); a.deepEqual(await K.entschluessle(t, c), { x: 'ä' }); await a.rejects(K.entschluessle(t, K.neuerCode())); });
test('Fremde Daten', () => { a.deepEqual(K.sauberVorschlaege([{ video: 'zu kurz', kapitel: {} }, null, { video: 'AAAAAAAAAAA', kapitel: { id: 'k1', t: -1 } }]), []); a.throws(() => K.sauberDaten({})); });
const video = (beschreibung, id = 'AAAAAAAAAAA') => K.ausYoutube({ id, snippet: { title: 'Hennef 20.12.2026', description: beschreibung }, contentDetails: { duration: 'PT2H' } });
const daten = (videos, ohne = []) => K.sauberDaten({ v: 1, videos, ohne }), kurz = v => v.kapitel.map(k => [k.id, k.t, k.art, k.titel].join('|'));
test('Aktualisieren: neu, verschoben, umbenannt, entfernt; Eigenes bleibt', () => {
  const d = daten([], [{ id: 'AAAAAAAAAAA', titel: 'x', datum: '', seit: 1000 }]); a.equal(K.wendeAn(d, [video('')], 2000).gefunden, 0); a.equal(d.ohne[0].seit, 1000); a.equal(d.ohne[0].datum, '2026-12-20');
  a.equal(K.wendeAn(d, [video('0:00 Gemeinsamer Gesang\n10:00 Chorlied\n20:00 Chorlied: Alpha\n30:00 Predigt: Lukas 2\n40:00 Orchester')], 3000).gefunden, 1); a.equal(d.ohne.length, 0); let v = daten(d.videos).videos[0]; a.equal(v.fund, 3000); a.equal(v.yt.length, 5); a.equal(v.dauer, 7200);
  Object.assign(v.kapitel[1], { titel: 'Von mir' }); v.kapitel[2].notiz = 'schön'; v.kapitel = v.kapitel.filter(k => k.id !== 'k2400'); v.kapitel.push({ id: 'eigen1', t: 3000, art: 'Chorlied', titel: 'Selbst', kat: 'Chorlied', notiz: '' });
  const neu = '0:00 Gemeinsamer Gesang\n10:00 Chorlied\n20:30 Chorlied: Alpha\n30:00 Predigt: Lukas 3\n40:00 Orchester\n50:05 Chorlied: Selbst\n55:00 Chorlied: Omega', d2 = daten([v]); let e = K.wendeAn(d2, [video(neu)], 4000); a.equal(e.geaendert, 1); a.deepEqual(e.fragen, []);
  a.deepEqual(kurz(d2.videos[0]), ['k0|0|Gemeinsamer Gesang|', 'k600|600|Chorlied|Von mir', 'k1200|1230|Chorlied|Alpha', 'k1800|1800|Predigt|Lukas 3', 'eigen1|3000|Chorlied|Selbst', 'k3300|3300|Chorlied|Omega']); a.equal(d2.videos[0].kapitel[2].notiz, 'schön');
  const fest = JSON.stringify(daten(d2.videos)); e = K.wendeAn(d2, [video(neu)], 5000); a.equal(e.geaendert, 0); a.equal(JSON.stringify(daten(d2.videos)), fest); // wiederholt: nichts
  K.wendeAn(d2, [video('nur Text')], 5000); a.equal(d2.videos[0].kapitel.length, 6); // Beschreibung kurz leer: nichts löschen
  e = K.wendeAn(d2, [video(neu.replace('10:00 Chorlied', '10:00 Chorlied: Beta').replace('\n55:00 Chorlied: Omega', ''))], 6000); a.deepEqual(e.fragen.map(f => [f.art, f.kapitel.id, f.kapitel.titel]), [['anders', 'k600', 'Beta']]); a.equal(d2.videos[0].kapitel[1].titel, 'Von mir'); a.ok(!kurz(d2.videos[0]).some(x => /Omega/.test(x)));
});
test('Aktualisieren: halbe Kapitel werden ergänzt, Tausch erkannt', () => {
  const d = daten([], [{ id: 'AAAAAAAAAAA', titel: 'x', datum: '', seit: 1 }]); K.wendeAn(d, [video('0:00 Chorlied: A1\n5:00 Chorlied: B1')], 5); K.wendeAn(d, [video('0:00 Chorlied: B1\n5:00 Chorlied: A1\n9:00 Orchester')], 6);
  a.deepEqual(kurz(d.videos[0]), ['k300|0|Chorlied|B1', 'k0|300|Chorlied|A1', 'k540|540|Orchester|']);
});
test('Aktualisieren: ältere Aufnahmen fragen nach, statt zu überschreiben', () => {
  const alt = { id: 'AAAAAAAAAAA', titel: 'x', datum: '2026-01-01', kapitel: K.kapitelAus('0:00 Chorlied: Eins\n10:00 Chorlied\n20:00 Orchester\n30:00 Chorlied: Drei\n40:00 Predigt: Lukas 2') }; alt.kapitel[1].titel = 'Ergänzt';
  const d = daten([alt]), e = K.wendeAn(d, [video('0:00 Chorlied: "Eins"\n10:00 Chorlied\n20:00 Orchester: Suite\n31:00 Chorlied: Drei\n50:00 Kinderchor\n40:00 Predigt: Johannes 3')], 9);
  a.deepEqual(kurz(d.videos[0]), ['k0|0|Chorlied|Eins', 'k600|600|Chorlied|Ergänzt', 'k1200|1200|Orchester|Suite', 'k1800|1860|Chorlied|Drei', 'k2400|2400|Predigt|Lukas 2']); a.deepEqual(e.fragen.map(f => f.art + ' ' + f.kapitel.id), ['anders k2400', 'neu k3000']); a.equal(d.videos[0].fund, undefined);
  a.deepEqual(K.wendeAn(d, [video('0:00 Chorlied: "Eins"\n10:00 Chorlied\n20:00 Orchester: Suite\n31:00 Chorlied: Drei\n50:00 Kinderchor\n40:00 Predigt: Johannes 3')], 9).fragen, []); // kein zweites Mal
  const d3 = daten([{ ...alt, yt: undefined }]); a.deepEqual(K.wendeAn(d3, [video('0:00 Chorlied: Eins')], 9).fragen.map(f => f.art), ['weg', 'weg', 'weg', 'weg']); a.equal(d3.videos[0].kapitel.length, 5);
});
test('Fälligkeit: 2,5 Stunden schnell, auch nach dem Fund, 14 Tage täglich, eine Kontrolle am nächsten Tag', () => {
  const t0 = Date.UTC(2026, 11, 20, 9) / 1000, T = 86400, d = daten([{ id: 'BBBBBBBBBBB', titel: '', datum: '', kapitel: K.kapitelAus('0:00 Chor'), fund: t0, seit: t0 }, { id: 'CCCCCCCCCCC', titel: '', datum: '', kapitel: K.kapitelAus('0:00 Chor') }], [{ id: 'AAAAAAAAAAA', titel: '', datum: '', seit: t0 }, { id: 'DDDDDDDDDDD', titel: '', datum: '' }]);
  const f = n => K.schnellFaellig(d, t0 + n).join(); a.equal(f(8900), 'AAAAAAAAAAA,BBBBBBBBBBB'); a.equal(f(9000), ''); const tag = n => K.taeglichFaellig(d, t0 + 11 * 3600 + n * T).join();
  a.equal(tag(0), 'AAAAAAAAAAA'); a.equal(tag(1), 'AAAAAAAAAAA,BBBBBBBBBBB'); a.equal(tag(13).slice(0, 11), 'AAAAAAAAAAA'); a.equal(tag(15), 'BBBBBBBBBBB');
});
test('Kinder heißt jetzt Kinderchor, auch bei gespeicherten Einträgen', () => { const k = (art, kat) => K.sauberKapitel({ id: 'a', t: 1, art, titel: '', kat, notiz: '' }).kat; a.equal(k('Lied', 'Kinder'), 'Kinderchor'); a.equal(k('Kinderchor', ''), 'Kinderchor'); a.ok(!K.KATEGORIEN.includes('Kinder')); a.ok(K.istMusik({ kat: 'Kinderchor' })); });
test('Kinderchor nur Lieder, Anspiele bei den Gedichten, Unklares bei den Beiträgen', () => {
  const k = (art, kat = '', titel = '') => K.sauberKapitel({ id: 'a', t: 1, art, titel, kat, notiz: '' }).kat, S = 'Gedichte/Anspiele', B = 'Berichte/Beiträge';
  for (const alt of ['', 'Kinder']) { for (const x of ['Kinderchor', 'Kinderlied', 'Jungscharchor', 'Lied der Jungschar', 'Kindergruppe', 'Kinderchor + Kindergedichte']) a.equal(k(x, alt), 'Kinderchor', x); for (const x of ['Anspiel', 'Anspiel Jungschar', 'Kindergedicht', 'Krippenspiel der Kinder']) a.equal(k(x, alt), S, x); for (const x of ['Jungschar', 'Bericht Kinderfreizeit']) a.equal(k(x, alt), B, x); }
  a.equal(k('Kindergedicht', 'Gedicht'), S); a.equal(k('Anspiel', B), S); a.equal(k('Jungschar', '', 'Anspiel: Der verlorene Sohn'), S); a.equal(k('Jungschar', 'Kinderchor'), 'Kinderchor'); a.equal(k('Kinderorchester'), 'Orchester'); a.equal(k('Kinderchor', B), 'Kinderchor'); a.equal(k('Bericht Kinderchor', B), B); a.equal(k('Jungschar', B, 'Jesus lebt, er hat gesiegt'), 'Kinderchor'); a.equal(k('Jungschar', B, 'Zeltlager'), B); a.equal(k('Vorspiel', B), B); a.equal(k('Anspiel', 'Predigt'), 'Predigt');
});
test('Bezeichnungen vereinheitlicht, neu und gespeichert', () => {
  const k = art => K.sauberKapitel({ id: 'k1', t: 1, art, titel: '', kat: K.kategorie(art), notiz: '' }), G = 'Gemeinsamer Gesang';
  const erw = { 'Chor': 'Chorlied', '1. Predigt': 'Predigt 1', '3. Predigt': 'Predigt 3', 'Predigt 2': 'Predigt 2', 'Predigt Teil 1': 'Predigt Teil 1', 'Gemeindelied': G, 'Gemeinsame Lieder': G, 'Gemeinsames Lied': G, 'Gemeinsamer Gesang & Abschluss Gebet': G + ' + Abschlussgebet', 'Gemeinsamer Gesang + Abschlussgebet': G + ' + Abschlussgebet', 'Gemeinsamer Gesang, Gottesdienst Abschluss': G + ' + Abschluss', 'Gemeinsamer Gesang & Abschluss': G + ' + Abschluss', 'Abschluss Gebet': 'Abschlussgebet', 'Vermeldung und Abschluss Gebet': 'Vermeldung + Abschlussgebet', 'Abschluss und Vermeldung': 'Abschluss + Vermeldung', 'Begrüßung/Beginn': 'Begrüßung', 'Chor und Orchester': 'Chor und Orchester', 'Kinderchor': 'Kinderchor', 'Einsegnung der Schulkinder + Abschluss': 'Einsegnung der Schulkinder + Abschluss' };
  for (const [a1, b] of Object.entries(erw)) { a.equal(k(a1).art, b); a.equal(k(b).art, b); a.equal(k(a1).kat, K.kategorie(b), a1); a.equal(K.kapitelAus('0:01 ' + a1)[0].art, b); }
  // schon gespeicherter Stand mit alter Schreibweise: beim Aktualisieren weder Änderung noch Frage
  for (const mitYt of [true, false]) { const alt = { id: 'AAAAAAAAAAA', titel: 'Hennef 20.12.2026', datum: '2026-12-20', dauer: 7200, kapitel: [{ id: 'k0', t: 0, art: '1. Predigt', titel: 'Lukas 2', kat: 'Predigt', notiz: '' }, { id: 'k600', t: 600, art: 'Chor', titel: '', kat: 'Chorlied', notiz: '' }], ...(mitYt && { yt: [['k0', 0, '1. Predigt', 'Lukas 2'], ['k600', 600, 'Chor', '']] }) }; const d = daten([alt]), e = K.wendeAn(d, [video('0:00 1. Predigt: Lukas 2\n10:00 Chor')], 9); a.equal(e.geaendert, 0); a.deepEqual(e.fragen, []); a.deepEqual(d.videos[0].kapitel.map(x => x.art), ['Predigt 1', 'Chorlied']); }
});
test('Zeit und Text in getrennten Zeilen', () => {
  const soll = [[312, 'Chorlied', 'Hosianna'], [5564, 'Predigt 1', 'Lukas 2, 1-14'], [5766, 'Gemeinsamer Gesang', '']], f = s => K.kapitelAus(s).map(k => [k.t, k.art, k.titel]);
  a.deepEqual(f('Herzlich willkommen\n\n5:12\nChorlied: Hosianna\n1:32:44\nPredigt 1: Lukas 2, 1-14\n1:36:06\nGemeinsamer Gesang\n\nKlosterkirche Hennef'), soll);
  a.deepEqual(f('5:12\n\nChorlied: Hosianna\n\n1:32:44 -\n\nPredigt 1: Lukas 2, 1-14\n\n1:36:06\n\nGemeinsamer Gesang'), soll);
  a.deepEqual(f('Chorlied: Hosianna\n5:12\nPredigt 1: Lukas 2, 1-14\n1:32:44\nGemeinsamer Gesang\n1:36:06\n\nKlosterkirche Hennef'), soll);
  a.deepEqual(f('5:12 Chorlied: Hosianna\n1:32:44\nPredigt 1: Lukas 2, 1-14\n1:36:06 Gemeinsamer Gesang'), soll);
  a.deepEqual(f('Hallo zusammen\n1:32:44\n1:36:06'), []);
  // falsch gelesener Stand („1:32“ + „44“) wird beim Aktualisieren ersetzt, ohne Nachfrage
  const alt = { id: 'AAAAAAAAAAA', titel: 'Hennef 25.12.2026', datum: '2026-12-25', dauer: 7200, fund: 1, kapitel: [[92, '44'], [96, '06']].map(([t, x]) => ({ id: 'k' + t, t, art: x, titel: '', kat: 'Berichte/Beiträge', notiz: '' })), yt: [['k92', 92, '44', ''], ['k96', 96, '06', '']] }, d = K.sauberDaten(daten([alt]));
  const e = K.wendeAn(d, [video('5:12\nChorlied: Hosianna\n1:32:44\nPredigt 1: Lukas 2, 1-14\n1:36:06\nGemeinsamer Gesang')], 9); a.deepEqual(e.fragen, []); a.deepEqual(d.videos[0].kapitel.map(k => [k.t, k.art, k.titel]), soll);
});
test('Liederbuch-Nummern sind Gemeinsamer Gesang; heutiger Stand wird bereinigt', () => {
  const G = 'Gemeinsamer Gesang', B = 'Berichte/Beiträge', f = s => K.kapitelAus(s).map(k => [k.t, k.art, k.titel, k.kat]);
  a.deepEqual(f('21:20 GB 95\n1:39:44 GL 102\n1:44:22 GB 86: Lobe den Herren'), [[1280, G, 'GB 95', G], [5984, G, 'GL 102', G], [6262, G, 'GB 86: Lobe den Herren', G]]);
  a.equal(K.sauberKapitel({ id: 'k1', t: 1, art: 'GB 95', titel: '', kat: B, notiz: '' }).kat, G); a.equal(K.sauberKapitel({ id: 'k1', t: 1, art: 'Bericht', titel: 'Missionsreise', kat: B, notiz: '' }).kat, B);
  const text = '1:43 Chorlied: Alpha\n21:20 GB 95\n1:32:44\n1:36:06\n1:36:31 GB 110\n1:39:12\n1:39:44 GL 102', alt = { id: 'AAAAAAAAAAA', titel: 'Hennef 25.12.2026', datum: '2026-12-25', dauer: 7200, fund: 1 };
  const roh = [[92, '44'], [96, '06'], [99, '12'], [1280, 'GB 95'], [5791, 'GB 110'], [5984, 'GL 102']]; alt.kapitel = roh.map(([t, x]) => ({ id: 'k' + t, t, art: x, titel: '', kat: B, notiz: '' })); alt.yt = roh.map(([t, x]) => ['k' + t, t, x, '']);
  const d = K.sauberDaten(daten([alt])), e = K.wendeAn(d, [video(text)], 9); a.deepEqual(e.fragen, []); a.deepEqual(d.videos[0].kapitel.map(k => [k.t, k.art, k.titel, k.kat]), [[103, 'Chorlied', 'Alpha', 'Chorlied'], [1280, G, 'GB 95', G], [5791, G, 'GB 110', G], [5984, G, 'GL 102', G]]);
  a.deepEqual(f('2:00 95\n5:00 Chorlied: Alpha'), [[120, G, '95', G], [300, 'Chorlied', 'Alpha', 'Chorlied']]);
  a.deepEqual(d.videos[0].kapitel.map(k => K.sauberKapitel(k).kat), d.videos[0].kapitel.map(k => k.kat));
});

test('Tabelle: Vorhandenes behält Titel und Kennung, Neues kommt dazu, von Hand gesetzte Zeiten bleiben', () => {
  const zeile = (von, bis, kat, titel, unsicher) => ({ von, bis, kat, titel, unsicher }), tab = (...kapitel) => K.liesTabelle({ kkhTabelle: 1, gottesdienste: [{ datum: '2026-12-25', kapitel }] });
  const v = { id: 'AAAAAAAAAAA', titel: 'G', datum: '2026-12-25', dauer: 7000, kapitel: K.kapitelAus('0:00 Begrüßung\n14:01 Chorlied: Alpha\n23:15 Predigt 1: Lukas 2\n48:51 GB 95') }; v.yt = v.kapitel.map(k => [k.id, k.t, k.art, k.titel]);
  let d = K.sauberDaten({ videos: [v], ohne: [{ id: 'BBBBBBBBBBB', titel: 'O', datum: '2023-03-23' }] });
  const eins = tab(zeile('0:40', '2:00', 'Begrüßung/Einleitung', ''), zeile('5:00', '8:00', 'Gruppenlied', 'Neu', true), zeile('14:20', '18:00', 'Chorlied', 'Falsch gehört'), zeile('23:30', '47:00', 'Predigt', 'Lukas 2'));
  let e = K.wendeTabelleAn(d, eins); d = K.sauberDaten(d); let k = d.videos[0].kapitel;
  a.deepEqual(e.geaendert, ['2026-12-25']); a.deepEqual(k.map(x => [x.id, x.t, x.bis, x.titel]), [['k0', 40, 120, ''], ['a300', 300, 480, 'Neu'], ['k841', 860, 1080, 'Alpha'], ['k1395', 1410, 2820, 'Lukas 2'], ['k2931', 2931, undefined, 'GB 95']]); a.deepEqual(k.map(x => !!x.unsicher), [false, true, false, false, false]);
  // noch einmal: nichts doppelt, gleiche Kennung; Handzeit bleibt; YouTube unverändert ändert nichts
  k[2].t = 850; k[2].hand = true; K.wendeTabelleAn(d, tab(zeile('5:10', '8:00', 'Gruppenlied', 'Neu'), zeile('14:20', '18:00', 'Chorlied', 'Alpha'))); d = K.sauberDaten(d); k = d.videos[0].kapitel;
  a.deepEqual(k.map(x => [x.id, x.t]), [['k0', 40], ['a300', 310], ['k841', 850], ['k1395', 1410], ['k2931', 2931]]);
  const vor = JSON.stringify(k); K.wendeAn(d, [{ ...v, kapitel: K.kapitelAus('0:00 Begrüßung\n14:01 Chorlied: Alpha\n23:15 Predigt 1: Lukas 2\n48:51 GB 95') }], 1); a.equal(JSON.stringify(d.videos[0].kapitel), vor);
  // Gottesdienst ohne Kapitel, unbekanntes Datum, zurücknehmen
  e = K.wendeTabelleAn(d, K.liesTabelle({ kkhTabelle: 1, gottesdienste: [{ datum: '2023-03-23', kapitel: [zeile('0:25', '4:43', 'Gemeinsamer Gesang', 'X')] }, { datum: '1999-01-01', kapitel: [zeile('0:25', '4:43', 'Predigt', 'X')] }] })); d = K.sauberDaten(d);
  a.equal(d.ohne.length, 0); a.equal(d.videos.length, 2); a.deepEqual(e.fehlt, ['1999-01-01']); d = K.sauberDaten(K.nimmZurueck(d, e.vorher)); a.equal(d.ohne.length, 1); a.equal(d.videos.length, 1);
  a.equal(K.liesTabelle({}), null); a.equal(tab(zeile('0:10', '', 'Quatsch', 'X')), null);
});

test('Tabelle: Zeiten ohne Text entfallen, Sammelkapitel werden aufgeteilt', () => {
  const v = { id: 'AAAAAAAAAAA', titel: 'G', datum: '2026-12-25', dauer: 7000, kapitel: K.kapitelAus('0:00 Gemeinsamer Gesang\n50:52 Gemeinsames Gebet\n53:02 Kinderchor: Er\n56:07\n56:53 Chorlied: W\n1:22:00 Gemeinsamer Gesang & Abschluss Gebet') };
  const z = (von, bis, kat, titel) => ({ von, bis, kat, titel }), d = K.sauberDaten({ videos: [v] });
  K.wendeTabelleAn(d, K.liesTabelle({ kkhTabelle: 1, gottesdienste: [{ id: v.id, datum: v.datum, kapitel: [z('0:20', '2:44', 'Gemeinsamer Gesang', 'A'), z('3:20', '6:00', 'Gemeinsamer Gesang', 'B'), z('50:49', '52:26', 'Gebet/Abschluss', 'Gemeinsames Gebet'), z('53:22', '56:00', 'Kinderchor', 'Er'), z('57:14', '1:00:21', 'Chorlied', 'W'), z('1:22:18', '1:23:40', 'Gemeinsamer Gesang', 'GB 81'), z('1:34:03', '1:37:26', 'Gebet/Abschluss', 'Schlussgebet')] }] }));
  a.deepEqual(K.sauberDaten(d).videos[0].kapitel.map(k => [k.t, k.art, k.titel, k.kat]), [[20, 'Gemeinsamer Gesang', 'A', 'Gemeinsamer Gesang'], [200, 'Gemeinsamer Gesang', 'B', 'Gemeinsamer Gesang'], [3049, 'Gemeinsames Gebet', '', 'Gebet/Abschluss'], [3202, 'Kinderchor', 'Er', 'Kinderchor'], [3434, 'Chorlied', 'W', 'Chorlied'], [4938, 'Gemeinsamer Gesang', 'GB 81', 'Gemeinsamer Gesang'], [5643, 'Gebet/Abschluss', 'Schlussgebet', 'Gebet/Abschluss']]);
});

test('Zeiten ohne Text sind das Ende des Eintrags davor; schon gespeicherte verschwinden beim Aktualisieren', () => {
  const text = '0:00 Gemeinsamer Gesang\n53:02 Kinderchor: Er\n56:07\n56:53 Chorlied: W\n1:03:32 Predigt 2: Lukas 2\n1:32:44\n1:33:12 Gruppenlied: O\n1:36:06\n1:39:44 GL 102\n1:43:41', kap = K.kapitelAus(text);
  a.deepEqual(kap.map(k => [k.t, k.bis, k.titel || k.art]), [[0, undefined, 'Gemeinsamer Gesang'], [3182, 3367, 'Er'], [3413, undefined, 'W'], [3812, 5564, 'Lukas 2'], [5592, 5766, 'O'], [5984, 6221, 'GL 102']]);
  a.deepEqual(K.kapitelAus('5:00 Chorlied: A\n9:00\n44\n12:00 Gebet').map(k => [k.t, k.bis, k.titel]), [[300, undefined, 'A'], [540, undefined, '44'], [720, undefined, '']], 'Nummer unter der Zeit bleibt ein Lied');
  const G = 'Gemeinsamer Gesang', alt = [...kap.map(({ bis, ...k }) => k), ...[3367, 5564, 5766, 6221].map(t => ({ id: 'k' + t, t, art: G, titel: '', kat: G, notiz: '' }))], v = { id: 'AAAAAAAAAAA', titel: 'H', datum: '2026-12-25', dauer: 7000, kapitel: alt, yt: alt.map(k => [k.id, k.t, k.art, k.titel]) };
  let d = K.sauberDaten({ videos: [v] }); d.videos[0].kapitel.find(k => k.t === 5592).bis = 5760; const e = K.wendeAn(d, [{ ...v, kapitel: K.kapitelAus(text) }], 1); d = K.sauberDaten(d);
  a.deepEqual(e.fragen, []); a.deepEqual(d.videos[0].kapitel.map(k => [k.t, k.bis]), [[0, undefined], [3182, 3367], [3413, undefined], [3812, 5564], [5592, 5760], [5984, 6221]], 'genaueres Ende bleibt');
});
test('Tabelle: Predigtkapitel, das bei YouTube schon Minuten vorher beim Gebet beginnt, wird nicht doppelt', () => {
  const d = K.sauberDaten({ videos: [{ id: 'AAAAAAAAAAA', titel: 'x', datum: '2026-12-06', dauer: 7200, kapitel: K.kapitelAus('10:00 Predigt 1: Lukas 21\n53:10 Predigt 2: Römer 1, 16-25') }], ohne: [] });
  const t = K.liesTabelle({ kkhTabelle: 1, gottesdienste: [{ id: 'AAAAAAAAAAA', datum: '2026-12-06', kapitel: [{ von: '10:05', bis: '40:00', kat: 'Predigt', titel: 'Lukas 21' }, { von: '53:15', bis: '56:00', kat: 'Gebet/Abschluss', titel: 'Gebet' }, { von: '58:59', bis: '1:33:34', kat: 'Predigt', titel: 'Römer 1, 16-25' }] }] });
  K.wendeTabelleAn(d, t); a.deepEqual(d.videos[0].kapitel.map(k => [k.kat, k.t, k.bis]), [['Predigt', 605, 2400], ['Gebet/Abschluss', 3195, 3360], ['Predigt', 3539, 5614]]);
});
test('Tabelle: Predigtkapitel ohne Titel bleibt nicht übrig und wird nicht zum Gruß davor', () => {
  const d = K.sauberDaten({ videos: [{ id: 'AAAAAAAAAAA', titel: 'x', datum: '2026-10-04', dauer: 9000, kapitel: K.kapitelAus('36:26 Predigt 1: Lukas 12, 16-21\n1:19:47 Predigt 2\n1:49:20 Predigt 3') }], ohne: [] });
  const t = K.liesTabelle({ kkhTabelle: 1, gottesdienste: [{ id: 'AAAAAAAAAAA', datum: '2026-10-04', kapitel: [['36:26', '59:10', 'Predigt', 'Lukas 12, 16-21'], ['1:19:47', '1:20:32', 'Berichte/Beiträge', 'Grüße'], ['1:24:34', '1:37:53', 'Predigt', 'Lukas 12, 16-21'], ['1:54:43', '2:09:24', 'Predigt', 'Galater 6, 7-9']].map(([von, bis, kat, titel]) => ({ von, bis, kat, titel })) }] });
  K.wendeTabelleAn(d, t); a.deepEqual(d.videos[0].kapitel.map(k => [k.kat, k.titel, k.t]), t[0].kapitel.map(k => [k.kat, k.titel, k.t]));
});
test('Tabelle: altes Kapitel ohne Titel mitten in einem Lied entfällt, wenn die Tabelle die Art genauer nennt', () => {
  const lauf = kapitel => { const d = K.sauberDaten({ videos: [{ id: 'AAAAAAAAAAA', titel: 'x', datum: '2026-07-12', dauer: 7000, kapitel: K.kapitelAus('1:22:50 Abendmahl') }], ohne: [] }); K.wendeTabelleAn(d, K.liesTabelle({ kkhTabelle: 1, gottesdienste: [{ id: 'AAAAAAAAAAA', datum: '2026-07-12', kapitel }] })); return d.videos[0].kapitel.map(k => [k.t, k.kat]); };
  const lied = { von: '1:22:03', bis: '1:26:33', kat: 'Gemeinsamer Gesang', titel: 'GB 344' };
  a.deepEqual(lauf([{ von: '1:14:13', bis: '1:15:17', kat: 'Abendmahl/Taufe/Segnung', titel: 'Einsetzungsworte' }, lied]), [[4453, 'Abendmahl/Taufe/Segnung'], [4923, 'Gemeinsamer Gesang']]);
  a.equal(lauf([lied]).length, 2, 'ohne Ersatz bleibt es stehen');
});
test('Tabelle: berichtigt ein falsches Datum, auch nach erneutem Abruf bei YouTube', () => {
  const lauf = g => { const d = K.sauberDaten({ videos: [{ id: 'AAAAAAAAAAA', titel: 'Gottesdienst 25.04.2026', datum: '2026-04-25', dauer: 7000, kapitel: K.kapitelAus('0:10 Chorlied: A') }], ohne: [] }); K.wendeTabelleAn(d, K.liesTabelle({ kkhTabelle: 1, gottesdienste: [{ datum: '2026-04-25', kapitel: [{ von: '0:10', bis: '1:00', kat: 'Chorlied', titel: 'A' }], ...g }] })); return d; };
  const d = lauf({ id: 'AAAAAAAAAAA', richtig: '2026-05-25' }); a.equal(d.videos[0].datum, '2026-05-25');
  K.wendeAn(d, [{ id: 'AAAAAAAAAAA', titel: 'Gottesdienst 25.04.2026', datum: '2026-04-25', dauer: 7000, kapitel: K.kapitelAus('0:10 Chorlied: A\n5:00 Predigt: B') }], 1); a.equal(K.sauberDaten(d).videos[0].datum, '2026-05-25');
  a.equal(lauf({ richtig: '2026-05-25' }).videos[0].datum, '2026-04-25', 'ohne Kennung nicht'); a.equal(lauf({ id: 'AAAAAAAAAAA', richtig: 'x' }).videos[0].datum, '2026-04-25');
});
test('Tabelle: nennt ein Kapitel ohne Titel die falsche Art, gilt die Art aus der Tabelle; Handänderungen bleiben', () => {
  const lauf = art => {
    const roh = K.kapitelAus('0:00 Gemeinsamer Gesang'), d = K.sauberDaten({ videos: [{ id: 'AAAAAAAAAAA', titel: 'x', datum: '2026-03-07', dauer: 7000, kapitel: roh, yt: K.alsYt(roh) }], ohne: [] });
    if (art) Object.assign(d.videos[0].kapitel[0], { art, kat: K.kategorie(art) });
    K.wendeTabelleAn(d, K.liesTabelle({ kkhTabelle: 1, gottesdienste: [{ id: 'AAAAAAAAAAA', datum: '2026-03-07', kapitel: [{ von: '0:00', bis: '5:14', kat: 'Berichte/Beiträge', titel: 'Vorstellung der Bücher' }, { von: '6:11', bis: '7:13', kat: 'Gemeinsamer Gesang', titel: 'GL 59' }] }] }));
    return K.sauberDaten(d).videos[0].kapitel.map(k => [k.t, k.kat, k.titel]);
  };
  a.deepEqual(lauf(), [[0, 'Berichte/Beiträge', 'Vorstellung der Bücher'], [371, 'Gemeinsamer Gesang', 'GL 59']]);
  a.equal(lauf('Orchester')[0][1], 'Orchester', 'von Hand gewählte Art bleibt');
});
test('Tabelle: „fest“ ersetzt Art und Titel eines vorhandenen Kapitels, sonst bleiben sie', () => {
  const lauf = fest => { const d = K.sauberDaten({ videos: [{ id: 'AAAAAAAAAAA', titel: 'x', datum: '2026-03-07', dauer: 7000, kapitel: K.kapitelAus('0:00 Gemeinsamer Gesang: Bücher') }], ohne: [] }); K.wendeTabelleAn(d, K.liesTabelle({ kkhTabelle: 1, gottesdienste: [{ id: 'AAAAAAAAAAA', datum: '2026-03-07', kapitel: [{ von: '0:00', bis: '5:14', kat: 'Berichte/Beiträge', titel: 'Vorstellung der Bücher', fest }] }] })); return K.sauberDaten(d).videos[0].kapitel; };
  const [k] = lauf(true); a.deepEqual([k.kat, k.titel, k.fest], ['Berichte/Beiträge', 'Vorstellung der Bücher', undefined]); a.equal(lauf(undefined)[0].kat, 'Gemeinsamer Gesang');
});
test('Tabelle: Predigtkapitel mit anderen Versen gehört zur selben Predigt', () => {
  const d = K.sauberDaten({ videos: [{ id: 'AAAAAAAAAAA', titel: 'x', datum: '2026-01-17', dauer: 7000, kapitel: K.kapitelAus('15:22 Predigt 1: Offenbarung 19, 11-19\n58:56 Predigt 2: Offenbarung 19, 11-19') }], ohne: [] });
  K.wendeTabelleAn(d, K.liesTabelle({ kkhTabelle: 1, gottesdienste: [{ id: 'AAAAAAAAAAA', datum: '2026-01-17', kapitel: [{ von: '15:22', bis: '16:31', kat: 'Gebet/Abschluss', titel: 'Gebet' }, { von: '20:14', bis: '51:21', kat: 'Predigt', titel: 'Offenbarung 19, 11-16' }, { von: '1:01:52', bis: '1:26:24', kat: 'Predigt', titel: 'Offenbarung 19, 11-16', fest: true }] }] }));
  a.deepEqual(K.sauberDaten(d).videos[0].kapitel.map(k => [k.t, k.kat, k.titel]), [[922, 'Gebet/Abschluss', 'Gebet'], [1214, 'Predigt', 'Offenbarung 19, 11-19'], [3712, 'Predigt', 'Offenbarung 19, 11-16']]);
});
test('Tabelle legt einen neuen Gottesdienst an und lässt ihn Kapitel für Kapitel wachsen', () => {
  const g = (kapitel, mehr) => K.liesTabelle({ kkhTabelle: 1, gottesdienste: [{ id: 'NNNNNNNNNNN', neu: true, name: 'Gottesdienst 27.12.2026', datum: '2026-12-27', kapitel, ...mehr }] });
  let d = { v: 1, videos: [], ohne: [] }, e = K.wendeTabelleAn(d, g([]), 5000); d = K.sauberDaten(d);
  a.deepEqual(d.ohne, [{ id: 'NNNNNNNNNNN', titel: 'Gottesdienst 27.12.2026', datum: '2026-12-27', seit: 5000, chat: true }]); a.deepEqual(e.fehlt, []);
  a.equal(K.sauberDaten(K.nimmZurueck(structuredClone(d), e.vorher)).ohne.length, 0);
  K.wendeTabelleAn(d, g([{ von: '0:00', kat: 'Gemeinsamer Gesang', titel: '' }]), 5100); d = K.sauberDaten(d); a.equal(d.ohne.length, 0); a.equal(d.videos[0].seit, 5000); const id = d.videos[0].kapitel[0].id;
  K.wendeTabelleAn(d, g([]), 5200); a.equal(d.videos[0].kapitel.length, 1); // ohne Kapitel bleibt Vorhandenes stehen
  K.wendeTabelleAn(d, g([{ von: '0:00', bis: '4:10', kat: 'Gemeinsamer Gesang', titel: 'GL 5: Test' }, { von: '4:40', kat: 'Predigt', titel: '' }], { dauer: 6000 }), 5300); d = K.sauberDaten(d);
  a.equal(d.videos.length, 1); a.equal(d.videos[0].dauer, 6000); a.deepEqual(d.videos[0].kapitel.map(k => [k.t, k.bis, k.titel]), [[0, 250, 'GL 5: Test'], [280, undefined, '']]); a.equal(d.videos[0].kapitel[0].id, id);
  a.equal(K.liesTabelle({ kkhTabelle: 1, gottesdienste: [{ neu: true, datum: '2026-12-27', kapitel: [] }] }), null); // nur mit Kennung
});
test('Link aus dem Chat: keine Kapitel von YouTube; Link aus der App: wie bisher', () => {
  const g = kapitel => K.liesTabelle({ kkhTabelle: 1, gottesdienste: [{ id: 'CHATVIDEO01', neu: true, name: 'x', datum: '2026-12-27', kapitel }] }), eins = [{ von: '0:00', kat: 'Predigt', titel: '' }], T = 86400;
  const faellig = (d, n) => [K.schnellFaellig(d, n).join(), K.taeglichFaellig(d, n + T).join()];
  let d = { videos: [], ohne: [{ id: 'APPVIDEO001', titel: 'y', datum: '2026-12-27', seit: 5000 }] };
  K.wendeTabelleAn(d, g([]), 5000); d = K.sauberDaten(d); a.equal(d.ohne.length, 2); a.deepEqual(faellig(d, 5100), ['APPVIDEO001', 'APPVIDEO001']);
  K.wendeTabelleAn(d, g(eins), 5200); d = K.sauberDaten(d); a.equal(d.videos[0].chat, true); a.deepEqual(faellig(d, 5300), ['APPVIDEO001', 'APPVIDEO001']);
  // stand der Link schon in der App, übernimmt der Chat; auch wenn YouTube-Kapitel gefunden waren
  for (const kapitel of [[], eins]) for (const voll of [false, true]) {
    let e = K.sauberDaten(voll ? { videos: [{ id: 'CHATVIDEO01', titel: 'x', datum: '2026-12-27', seit: 5000, fund: 5000, yt: [], kapitel: [{ id: 'k0', t: 0, art: 'Predigt', titel: '' }] }] } : { videos: [], ohne: [{ id: 'CHATVIDEO01', titel: 'x', datum: '2026-12-27', seit: 5000 }] }); const vor = JSON.stringify(e);
    a.equal(faellig(e, 5100)[0], 'CHATVIDEO01'); const r = K.wendeTabelleAn(e, g(kapitel), 5100); e = K.sauberDaten(e); a.deepEqual(faellig(e, 5100), ['', '']); a.equal(JSON.stringify(K.sauberDaten(K.nimmZurueck(e, r.vorher))), vor);
  }
});
test('Abgleich mit YouTube verbessert Einträge vom Laptop nur: Titel ergänzen, Fehlendes ergänzen, nichts doppelt', () => {
  const id = 'CHATVIDEO01', z = (von, bis, kat, titel, unsicher) => ({ von, bis, kat, titel, unsicher });
  let d = { videos: [], ohne: [] }; K.wendeTabelleAn(d, K.liesTabelle({ kkhTabelle: 1, gottesdienste: [{ id, neu: true, name: 'x', datum: '2026-12-27', kapitel: [z('0:00', '4:00', 'Gemeinsamer Gesang', 'GL 5: Test'), z('10:00', '30:00', 'Predigt', 'Johannes 3, 16'), z('40:00', '44:00', 'Chorlied', ''), z('44:30', '47:00', 'Chorlied', 'Nach Gehör', true), z('60:00', '64:00', 'Orchester', '')] }] }), 1); d = K.sauberDaten(d);
  const text = '0:00 Gemeinsamer Gesang: Anders\n10:30 Predigt 1: Lukas 2\n42:30 Chorlied: Stern\n44:40 Chorlied: Richtig\n50:00 Gruppenlied: Fehlt noch\n1:00:10 Orchester', gleiche = t => K.wendeAn(d, [{ id, titel: 'x', datum: '2026-12-27', dauer: 6000, kapitel: K.kapitelAus(t) }], 2);
  const zeiten = () => { d = K.sauberDaten(d); return d.videos[0].kapitel.map(k => [k.t, k.bis, k.titel, !!k.unsicher]); }; a.deepEqual(gleiche(text).fragen, []);
  const soll = [[0, 240, 'GL 5: Test', false], [600, 1800, 'Johannes 3, 16', false], [2400, 2640, 'Stern', false], [2670, 2820, 'Richtig', false], [3000, undefined, 'Fehlt noch', false], [3600, 3840, '', false]]; a.deepEqual(zeiten(), soll);
  a.equal(gleiche(text).geaendert, 0); soll[5][2] = 'Suite'; a.equal(gleiche(text + ': Suite').geaendert, 1); a.deepEqual(zeiten(), soll); // Titel später bei YouTube nachgetragen
});
test('Berichtigung: ändert nur unveränderte Einträge und lässt sich zurücknehmen', () => {
  const d = K.sauberDaten({ videos: [{ id: 'AAAAAAAAAAA', titel: 'x', datum: '2026-03-07', dauer: 7000, kapitel: K.kapitelAus('0:10 Gemeinsamer Gesang: GL 612\n5:00 Kinder\n9:00 Chorlied: Mein Titel') }], ohne: [] }), alt = JSON.stringify(d), [x, y, z] = d.videos[0].kapitel;
  { const c = structuredClone(d), z = c.videos.find(v => v.id === 'AAAAAAAAAAA').kapitel.find(k => k.id === x.id); K.berichtige(c, [{ video: 'AAAAAAAAAAA', id: x.id, alt: { art: x.art, titel: x.titel }, neu: { titel: 'Aus dem Refrain', unsicher: true } }]); a.equal(z.titel, 'Aus dem Refrain'); a.equal(z.unsicher, true); }
  const e = K.berichtige(d, [{ video: 'AAAAAAAAAAA', id: x.id, alt: { art: x.art, titel: x.titel }, neu: { titel: 'GL 612: Ich blicke' } }, { video: 'AAAAAAAAAAA', id: y.id, alt: { art: y.art, titel: y.titel }, neu: { art: 'Kinderchor', kat: 'Kinderchor' } }, { video: 'AAAAAAAAAAA', id: z.id, alt: { art: z.art, titel: 'früher' }, neu: { titel: 'B' } }, null]);
  a.deepEqual([e.geaendert, e.bleibt, e.vorher.length], [2, 2, 1]); a.deepEqual(K.sauberDaten(d).videos[0].kapitel.map(k => [k.kat, k.titel]), [['Gemeinsamer Gesang', 'GL 612: Ich blicke'], ['Kinderchor', ''], ['Chorlied', 'Mein Titel']]);
  a.equal(JSON.stringify(K.sauberDaten(K.nimmZurueck(d, e.vorher))), alt);
});
test('Liedtitel nachtragen: nur bei Nummer ohne Titel, sicher und eindeutig', () => {
  const v = (id, datum, text) => ({ id, titel: 'x', datum, dauer: 7000, kapitel: K.kapitelAus(text).map(k => ({ ...k, kat: 'Gemeinsamer Gesang', art: 'Gemeinsamer Gesang', titel: k.titel || k.art })) });
  const d = { videos: [v('AAAAAAAAAAA', '2026-03-07', '0:10 GB 758\n5:00 GB 12 (Str. 1–3)\n9:00 GL 5\n12:00 GL 758\n15:00 GB 7'), v('BBBBBBBBBBB', '2026-03-08', '0:10 GB 758: Den nach seiner Niedrigkeit\n5:00 GB 12: Mein Lied (Str. 4)\n9:00 GL 5: Eins\n12:00 GL 5: Zwei\n15:00 GB 7: Vielleicht')], ohne: [] };
  const w = ['GB 758', 'GB 12 (Str. 1–3)', 'GL 5', 'GL 758', 'GB 7']; d.videos[0].kapitel.forEach((k, i) => { k.titel = w[i]; });
  ['GB 758: Den nach seiner Niedrigkeit', 'GB 12: Mein Lied (Str. 4)', 'GL 5: Eins', 'GL 5: Zwei', 'GB 7: Vielleicht'].forEach((t, i) => { d.videos[1].kapitel[i].titel = t; }); d.videos[1].kapitel[4].unsicher = true;
  const alt = JSON.stringify(d.videos[0]), e = K.trageTitelNach(d); a.deepEqual([e.geaendert, e.vorher.length, JSON.stringify(e.vorher[0])], [2, 1, alt]);
  a.deepEqual(d.videos[0].kapitel.map(k => k.titel), ['GB 758: Den nach seiner Niedrigkeit', 'GB 12: Mein Lied (Str. 1–3)', 'GL 5', 'GL 758', 'GB 7']); a.equal(K.trageTitelNach(d).geaendert, 0);
});

test('Einklappen: Einleitung, Predigten, Abschluss; Vortragslieder und Neuigkeiten immer einzeln', () => {
  const k = (kat, titel = '', art = kat) => ({ kat, titel, art }), G = t => k('Gemeinsamer Gesang', t), P = t => k('Predigt', t), B = (t = 'Gebet') => k('Gebet/Abschluss', t), kurz = l => K.gruppen(l).map(g => [g.art, g.von, g.bis]);
  const so = [G('GL 1: A'), G('GL 2: B'), k('Psalm/Lesung', 'Psalm 85'), B(), B('Glaubensbekenntnis'), G('GB 87: L (Str. 1)'), P('Matthäus 11'), G('GB 87: L (Str. 2)'), P('Matthäus 11 (Fortsetzung)'), G('GB 87: L (Str. 6)'), B(), k('Chorlied', 'C'), G('GB 224: J (Str. 1)'), B(), P('Lukas 1'), G('GB 224: J (Str. 4)'), G('GL 3: X'), G('GL 4: Y'), k('Berichte/Beiträge', 'Grüße und Bekanntmachungen'), G('GL 5: Z'), B('Schlussgebet, Vaterunser und Segen'), G('GL 15: O')];
  a.deepEqual(kurz(so), [['Gemeinsamer Gesang', 0, 1], ['Einleitung', 2, 4], ['Predigt', 5, 10], ['Predigt', 12, 15], ['Gemeinsamer Gesang', 16, 17], ['Abschluss', 19, 21]]);
  a.deepEqual(K.gruppen(so).filter(g => g.nr).map(g => [g.nr, g.mehrere, g.stelle]), [[1, true, 'Matthäus 11'], [2, true, 'Lukas 1']]);
  a.deepEqual(['Predigt 1: Lukas 2', '2. Predigt: 1. Korinther 7', '1. Korinther 7'].map(K.ohneNummer), ['Lukas 2', '1. Korinther 7', '1. Korinther 7']);
  a.deepEqual(kurz([P('Lukas 1'), G('GL 1: A'), B(), G('GL 2: B'), G('GL 3: C'), B(), P('Lukas 1')]), [['Predigt', 0, 2], ['Predigt', 4, 6]], 'gleiche Stelle, aber zwei Predigten; das Lied dazwischen bleibt einzeln');
  for (let n = 1; n < so.length; n++) for (const g of K.gruppen(so.slice(0, n))) a.ok(g.art !== 'Abschluss' && !so.slice(g.von, g.bis + 1).some(x => ['Chorlied', 'Berichte/Beiträge'].includes(x.kat)) || n > 20, 'live ' + n);
  for (const x of [k('Gebet/Abschluss', '', 'Vermeldung'), k('Gebet/Abschluss', '', 'Bekanntmachungen'), k('Begrüßung/Einleitung', 'Grußwort'), k('Orchester'), k('Kinderchor'), k('Gruppenlied'), k('Weitere Lieder'), k('Berichte/Beiträge', 'Missionsbericht')]) { const l = [P('Lukas 1'), G('GL 1: A'), B(), x, B('Schlussgebet'), G('GL 2: B')]; a.deepEqual(kurz(l), [['Predigt', 0, 2], ['Abschluss', 4, 5]], x.art); }
  a.deepEqual(kurz([]), []); a.deepEqual(kurz([G('')]), []);
  // Lied und Gebet direkt vor der ersten Predigt gehören zur Predigt, ein Lied ohne Gebet nur, wenn es gleich danach weitergeht
  const ps = k('Psalm/Lesung', 'Psalm 8'), cr = B('Glaubensbekenntnis'), neu = [ps, B(), cr, G('GB 1: A'), G('GB 2: B (Str. 1)'), B(), P('Lukas 2'), G('GB 2: B (Str. 4)'), k('Chorlied', 'C')];
  a.deepEqual(kurz(neu), [['Einleitung', 0, 3], ['Predigt', 4, 7]]);
  a.deepEqual(kurz([ps, G('GB 1: A'), cr, P('Lukas 2')]), [['Einleitung', 0, 2]], 'Glaubensbekenntnis bleibt in der Einleitung'); a.deepEqual(kurz([ps, B(), P('Lukas 2')]), [['Einleitung', 0, 1]], 'nur Gebet ohne Lied bleibt');
  a.deepEqual(kurz([ps, cr, G('GB 2: B (Str. 1)'), P('Lukas 2'), G('GB 2: B (Str. 4)')]), [['Einleitung', 0, 1], ['Predigt', 2, 4]]);
  for (const t of ['GB 3: X', 'GL 2: B', '']) a.deepEqual(kurz([ps, cr, G(t && 'GB 2: B'), P('Lukas 2'), G(t)])[0], ['Einleitung', 0, 2], 'anderes Lied danach ' + t);
  for (let n = 1; n < 7; n++) a.deepEqual(kurz(neu.slice(0, n)).filter(g => g[0] !== 'Gemeinsamer Gesang'), [], 'live ' + n);
});
test('Ähnliche Treffer: falsch erkannte Wörter, Zahlen genau, kleine Wörter zählen wenig', () => {
  const v = { titel: 'Klosterkirche Hennef Gottesdienst', datum: '2023-04-02' }, w = (q, titel) => K.aehnlich(q, v, { art: 'Chorlied', kat: 'Chorlied', titel, notiz: '' });
  for (const [q, t] of [['Still das Morgenrot glüht', 'Schlaf das Morgenrot glüht'], ['Mir ist Erbarmung widerfahren', 'Wir ist Erbarmung widerfahren'], ['Bis hierher hat mich Gott gebracht', 'Bis hier her hat mich Gott gebracht'], ['Herr, wie lieblich sind deine Wohnungen', 'Er weiß, wie lieblich sind deine Wohnungen'], ['GB 108 Still das Morgenrot', 'GB 108: Schlaf das Morgenrot'], ...['Was für Jubel welche Freude', 'Was für Jubel und Freude', 'Was für ein Jubel, was für Freude'].map(q => [q, 'GL 82: Welchen Jubel, welche Freude'])]) { a.ok(!K.passt(q, v, { art: '', kat: '', titel: t, notiz: '' }), t); a.ok(w(q, t) >= 0.6, q); }
  for (const [q, t] of [['Der Herr ist mein Hirte', 'Gerade mein Hirte'], ['GB 108 Still das Morgenrot', 'GB 109: Still das Morgenrot'], ['das ist die', 'Das ist der Tag'], ['Morgenrot', 'Morgenrat'], ['Stille Nacht', 'Tochter Zion'], ['Chorlied Morgenrot', 'Tochter Zion']]) a.equal(w(q, t), 0, q);
  a.deepEqual(K.abweichend('Still das Morgenrot glüht', 'GB 5: Schlaf das Morgenrot glüht überall').filter(x => x[1]).map(x => x[0]), ['Schlaf']); a.equal(K.abweichend('a b', 'Ö, x (1)').map(x => x[0]).join(''), 'Ö, x (1)');
});

test('Angabe hinter dem Datum: Wochentag, Feiertag, Rest des Videotitels, Taufe und Missionsbericht', () => {
  const x = (datum, titel) => K.anlass({ datum, titel });
  a.equal(x('2026-05-14', 'Klosterkirche Hennef 14.05.2026 Gottesdienst | Rainer Wagner'), 'Christi Himmelfahrt · Rainer Wagner');
  for (const [t, soll] of [['Klosterkirche Hennef 08.03.2026 Gottesdienst | Rainer Wagner', 'Rainer Wagner'], ['Klosterkirche Hennef 08.03.2026 Jugendgottesdienst', 'Jugendgottesdienst'], ['Klosterkirche Hennef 08.03.2026 Gottesdienst', ''], ['', ''],
    ['Gottesdienst vom 08.03.2026', ''], ['Livestream Gottesdienst 8.3.26', ''], ['Sonntag, 8. März 2026, 10:00 Uhr', ''], ['Gottesdienst mit Abendmahl 08.03.2026', 'Abendmahl'], ['Klosterkirche Hennef 08.03.2026 Gottesdienst | Taufe | Rainer Wagner', 'Taufe · Rainer Wagner'],
    ['Klosterkirche Hennef 08.03.2026 Gottesdienst - Karl-Heinz Muster', 'Karl-Heinz Muster'], ['Gottesdienst in der Klosterkirche Hennef am 08.03.2026', ''], ['Klosterkirche Hennef 08.03.2026: Jugendgottesdienst', 'Jugendgottesdienst']]) a.equal(x('2026-03-08', t), soll, t);
  for (const [d, t, soll] of [['2026-10-04', 'Erntedankfest', 'Erntedank'], ['2026-12-25', 'Weihnachten', '1. Weihnachtstag'], ['2026-12-26', 'Weihnachtskonzert', '2. Weihnachtstag · Weihnachtskonzert'], ['2026-12-06', '2. Advent | Rainer Wagner', '2. Advent · Rainer Wagner'], ['2026-05-10', 'Gottesdienst (2)', 'Muttertag (2)'], ['2027-01-13', 'Gottesdienst', 'Gebetswoche'], ['2027-01-13', 'Allianzgebetswoche', 'Gebetswoche'], ['2027-01-07', 'Gottesdienst', '']]) {
    a.equal(x(d, 'Klosterkirche Hennef ' + d.split('-').reverse().join('.') + ' ' + t), soll, t); a.equal(x(d, soll), soll, 'bleibt beim zweiten Mal gleich'); }
  const mit = (kat, art, titel, t = 'Gottesdienst') => K.anlass({ datum: '2026-03-08', titel: t, kapitel: [{ kat, art, titel }, { kat, art, titel }] }), A = 'Abendmahl/Taufe/Segnung', B = 'Berichte/Beiträge';
  a.equal(mit(A, 'Taufe', ''), 'Taufe'); a.equal(mit(A, 'Taufe', '', 'Taufe'), 'Taufe'); a.equal(mit(A, A, 'Einsetzungsworte'), ''); a.equal(mit(B, 'Bericht', 'Missionsreise'), 'Missionsbericht'); a.equal(mit(B, 'Bericht', 'Missionsreise', 'Missionsberichte'), 'Missionsberichte'); a.equal(mit(B, B, 'Grüße'), ''); a.equal(mit('Chorlied', 'Chorlied', 'Taufe'), '');
  for (const [v, soll] of [[{ datum: '2026-05-14', titel: 'Gottesdienst | Rainer Wagner' }, 'Do. 14.05.2026 · Christi Himmelfahrt · Rainer Wagner'], [{ datum: '2027-01-01', titel: '' }, 'Fr. 01.01.2027 · Neujahr'], [{ datum: '2026-03-15', titel: 'Gottesdienst' }, 'So. 15.03.2026'], [{ datum: '', titel: 'x' }, '']]) a.equal(K.wann(v), soll);
  a.equal(x('', 'Gottesdienst'), '');
});
test('Zeile unter dem Datum: Feiertag nie doppelt', () => {
  for (const [datum, titel, soll] of [['2020-12-25', '1. Weihnachtstag', '1. Weihnachtstag'], ['2021-12-26', 'Weihnachten', '2. Weihnachtstag'], ['2021-12-24', 'Heiligabend', 'Heiligabend'], ['2021-10-03', 'Erntedankfest', 'Erntedank'], ['2021-10-03', 'Erntedankfest (2)', 'Erntedank (2)'], ['2021-10-03', 'Erntedankfest Tag 1', 'Erntedank, Tag 1'],
    ['2021-05-13', 'Gottesdienst Christihimmelfahrt', 'Christi Himmelfahrt'], ['2021-04-05', 'Ostermontag Gottesdienst', 'Ostermontag'], ['2021-04-02', 'Gottesdienst', 'Karfreitag'], ['2021-05-09', 'Gottesdienst (2)', 'Muttertag (2)'], ['2021-12-26', 'Weihnachtskonzert', '2. Weihnachtstag, Weihnachtskonzert'],
    ['2026-05-14', 'Gottesdienst | Rainer Wagner', 'Christi Himmelfahrt, Gottesdienst | Rainer Wagner'], ['2019-08-04', 'Taufe', 'Taufe'], ['2026-03-08', 'Gottesdienst', 'Gottesdienst'], ['2026-03-08', 'Erntedankfest', 'Erntedankfest']]) a.equal(K.unterzeile({ datum, titel: 'Klosterkirche Hennef ' + datum.split('-').reverse().join('.') + ' ' + titel }), soll, titel);
  a.equal(K.unterzeile({ datum: '', titel: '' }), 'Gottesdienst');
});
test('Teilen: bei Gottesdiensten nur mit Ton nur bestimmte Inhalte, bei YouTube alles', () => {
  a.deepEqual(K.KATEGORIEN.filter(kat => !K.darfTeilen('ton20230319', { kat })), ['Predigt', 'Begrüßung/Einleitung', 'Gebet/Abschluss', 'Abendmahl/Taufe/Segnung', 'Berichte/Beiträge']);
  a.ok(!K.darfTeilen('ton20230319')); a.ok(K.darfTeilen('AAAAAAAAAAA')); a.ok(K.darfTeilen('AAAAAAAAAAA', { kat: 'Predigt' }));
});
