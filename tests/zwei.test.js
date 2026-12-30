// Zwei Durchläufe ohne Claude (pruefer/zwei.js, gruendlich.js): Bibelstellen, Grenzen, üblicher Ablauf, Berichtigungen und der ganze Weg mit nachgebildetem Speicher, GitHub und Spracherkennung (braucht ffmpeg mit VP9 und Opus).
const test = require('node:test'), a = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync, spawn } = require('child_process'), Z = require('../pruefer/zwei.js'), R = require('../pruefer/gruendlich.js'), S = require('../pruefer/schnell.js'), U = require('../pruefer/umschlag.js'), K = require('../kern.js');
const W = path.join(__dirname, '..');
const teil = (art, s) => Array.from({ length: Math.round(s * S.JE) }, (_, i) => ({ still: [82, 0], lied: [25 + i % 3, .75], rede: [i % 14 < 5 ? 52 : 30 + i % 5, .3], leise: [i % 20 < 3 ? 49 : 60, .3] })[art]), bau = (...l) => { const w = l.flatMap(([x, s]) => teil(x, s)); return { b: w.map(x => x[0]), stet: w.map(x => x[1]) }; };
test('Neutrale Folie mit einem Spruch ist keine Predigt, Bibeltext schon', () => {
  a.equal(R.bibelfolie({ deu6: 'Schmecket und sehet, wie freundlich der HERR ist. -Psalm 34,9' }, null), null); a.equal(R.bibelfolie({ deu6: 'Psalm 96, 1-10\n1Singet dem HERRN ein neues Lied; 2Singet dem HERRN' }, null).titel, 'Psalm 96, 1-10'); a.equal(R.bibelfolie({ deu6: 'Johannes 3, 16\n16Also hat Gott die Welt geliebt' }, null).titel, 'Johannes 3, 16');
});
test('Kurze Titel werden aus der App ergänzt, nur wenn es eindeutig ist', () => {
  const app = [['Orchester', 'Lobe den Herren, den mächtigen König der Ehren'], ['Chorlied', 'Es sei gelobt der Name des Herrn'], ['Chorlied', 'Heilige Nacht der Freude'], ['Chorlied', 'Heilige Nacht am Meer'], ['Gemeinsamer Gesang', 'Blickt auf zu ihm'], ['Chorlied', 'Jesus allein']].map(([kat, titel]) => ({ kat, titel })), d = (kat, titel) => { const x = Z.reicher({ kat, titel }, app); return [x.titel, !!x.unsicher]; };
  a.deepEqual(d('Orchester', 'Lobe den Herren'), ['Lobe den Herren, den mächtigen König der Ehren', false]); a.deepEqual(d('Chorlied', 'Es sei gelobt'), ['Es sei gelobt der Name des Herrn', false]); a.deepEqual(d('Gruppenlied', 'Es sei gelobt'), ['Es sei gelobt der Name des Herrn', true]);
  a.deepEqual(d('Chorlied', 'Heilige Nacht'), ['Heilige Nacht', false]); a.deepEqual(d('Chorlied', 'Blickt auf'), ['Blickt auf', false]); a.deepEqual(d('Chorlied', 'Jesus'), ['Jesus allein', true]); a.deepEqual(d('Chorlied', 'Es sei gelobter'), ['Es sei gelobter', false]);
});
test('Bibelstelle: lesbar, erster Buchstabe weg, Ende aus den Versnummern, Buch mit Zahl', () => {
  for (const [t, soll] of [['Lukas 18, 1-8', 'Lukas 18, 1-8'], ['12Ihr Lieben, lasset 1.Petrus 4, 12-19', '1. Petrus 4, 12-19'], ['1Dem Engel 2Ich weiß 7Wer Ohren hat\nffenbarung 2, 1-\n', 'Offenbarung 2, 1-7'], ['2. Korinther 11,19- 12, 9', '2. Korinther 11, 19 - 12, 9'], ['Psalm 23, 1', 'Psalm 23, 1'], ['Gottesdienst 26.02.2023', ''], ['Liederschatz 198', '']]) a.equal(R.bibelstelle([t]), soll, t);
  a.equal(R.bibelfolie({ deu3: 'Meine Zeit steht in deinen Händen' }, null), null); a.deepEqual(R.bibelfolie({ deu3: '1Wir ermahnen 2Denn er spricht 3Lasset uns ' + 'Wort und Leben '.repeat(20) }, null), { titel: '' }); a.equal(R.bibelfolie({ deu6: 'Psalm 23, 1' }, { kat: 'Chorlied' }), null);
});
test('Lange Ruhe fällt heraus, kurze bleibt, leises Gebet zählt als Ton', () => {
  const t = bau(['still', 30], ['rede', 60], ['still', 8], ['rede', 60], ['still', 40], ['rede', .3], ['still', 30], ['leise', 60], ['still', 20], ['lied', 100]), g = S.deutlich(t).grenze;
  a.deepEqual(R.hoerbar(t.b, g, 0, 308).map(x => x.map(Math.round)), [[30, 158], [228, 287]]);
});
test('Üblicher Ablauf: Gebet, Predigt ab der Pause am Folienwechsel, Schlussgebet; nichts davon wird gehört', async () => {
  const t = bau(['lied', 100], ['still', 5], ['rede', 90], ['still', 3], ['rede', 900], ['still', 20], ['lied', 100], ['still', 60], ['rede', 200], ['still', 10]), gelesen = { 1: { deu6: 'Gottesdienst' }, 2: { deu6: 'Römer 12, 17-21' } }, folien = [{ von: 0, bis: 195, bild: 1 }, { von: 195, bis: 1125, bild: 2 }, { von: 1125, bis: 1488, bild: 1 }], ist = [{ von: 0, bis: 100, kat: K.GESANG, titel: 'A' }, { von: 1118, bis: 1218, kat: 'Chorlied', titel: 'B' }];
  const r = await R.gottesdienst({ ...t, folien, gelesen, ist }, async () => a.fail('hier muss niemand hören')); a.deepEqual(r.kapitel.map(k => [k.kat, k.von, k.bis, k.titel]), [[K.GESANG, 0, 100, 'A'], ['Gebet/Abschluss', 105, 195, ''], ['Predigt', 198, 1098, 'Römer 12, 17-21'], ['Chorlied', 1118, 1218, 'B'], ['Gebet/Abschluss', 1278, 1478, 'Schlussgebet, Vaterunser und Segen']]); a.equal(r.stellen, 0);
  let n = 0; const u = await R.gottesdienst({ ...t, folien, gelesen: { 1: gelesen[1], 2: { deu6: '17Haltet 18Ist 19Rächet ' + 'Wort und Leben '.repeat(20) } }, ist }, async (x, y) => { n += y - x; return [[x, y, 'Wir lesen aus dem Römer Kapitel 12, Vers 17 bis 21.']]; }); a.deepEqual([u.kapitel[2].titel, u.stellen], ['Römer 12, 17-21', 1]); a.ok(n <= 95);
});
test('Eröffnung: Begrüßung, Psalm, Gebet und Glaubensbekenntnis nach typischen Worten, sonst nach der üblichen Dauer', () => {
  const t = bau(['rede', 40], ['still', 2], ['rede', 60], ['still', 2], ['rede', 70], ['still', 2], ['rede', 84]), k = { von: 0, bis: 260, kat: 'Gebet/Abschluss', titel: '' }, z = l => l && l.map(x => [x.titel || x.art, x.von, x.bis, !!x.unsicher]);
  const s = [[1, 8, 'Der Gottesdienst geschehe im Namen des Vaters und des Sohnes. Amen.'], [43, 50, 'Wir lesen Psalm 23, Verse 1 bis 3.'], [104, 110, 'Lieber Vater im Himmel, wir danken dir.'], [170, 173, 'Amen.'], [176, 180, 'Wir glauben an Gott, den Vater.']];
  a.deepEqual(z(R.eroeffnung(k, s, t, '2025-01-05')), [['Begrüßung', 0, 40, false], ['Psalm 23, 1-3', 42, 102, false], ['Gebet', 104, 174, false], ['Glaubensbekenntnis', 176, 260, false]]);
  a.deepEqual(z(R.eroeffnung({ ...k, von: 104 }, s.slice(2, 4), t, '2025-01-09')), [['Gebet', 104, 174, false], ['Glaubensbekenntnis', 176, 260, true]]); // nicht verstanden, aber nach dem Amen bleibt genau seine Länge
  a.deepEqual(z(R.eroeffnung({ ...k, von: 42 }, [], t, '2025-01-05')), [['Psalm', 42, 102, true], ['Gebet', 104, 174, true], ['Glaubensbekenntnis', 176, 260, true]]); a.equal(R.eroeffnung({ ...k, von: 42, bis: 130 }, [], t, '2025-01-05'), null); a.equal(z(R.eroeffnung({ ...k, von: 104 }, [], t, '2025-01-09')).length, 2);
});
test('Predigt ohne Bibelfolie: Gebet davor abtrennen, kurze Rede vor dem Lied prüfen', async () => {
  const t = bau(['rede', 90], ['still', 3], ['rede', 900]), p = { von: 0, bis: 993, kat: 'Predigt', art: 'Predigt', titel: '', unsicher: true, kritisch: true, gebetDavor: true }, satz = [[1, 5, 'Lieber Vater im Himmel, wir danken dir.'], [86, 89, 'Amen.'], [95, 101, 'Wir hören Gottes Wort aus Johannes, Kapitel 3, die Verse 16 bis 18.']], hoere = l => async (x, y) => l.filter(s => s[1] > x && s[0] < y), z = l => l.map(k => [k.kat, k.von, k.bis, k.titel, !!k.unsicher]);
  a.deepEqual(z(await R.nachhoeren([p], hoere(satz), t)), [['Gebet/Abschluss', 0, 90, '', false], ['Predigt', 93, 993, 'Johannes 3, 16-18', false]]); a.deepEqual(z(await R.nachhoeren([p], hoere([]), t)), [['Gebet/Abschluss', 0, 90, '', true], ['Predigt', 93, 993, '', true]]);
  const k = { von: 0, bis: 50, kat: 'Gebet/Abschluss', art: 'Gebet', titel: '', kritisch: true, gebetFraglich: true }; a.equal((await R.nachhoeren([k], hoere([[1, 9, 'Der Chor singt uns jetzt ein Lied.']]), t))[0].kat, 'Berichte/Beiträge'); a.equal((await R.nachhoeren([k], hoere([[1, 9, 'Lasst uns beten.']]), t))[0].kat, 'Gebet/Abschluss');
});
test('Gehörtes: Grüße, Glaubensbekenntnis, Missionsbeitrag, Bericht, Gebet', () => {
  const d = (t, kat = 'Berichte/Beiträge') => { const k = R.deuteGehoertes({ von: 0, bis: 120, kat, art: kat, titel: '' }, t); return [k.kat, k.titel]; };
  a.deepEqual(d('Wir hören jetzt ein Gedicht.'), ['Gedichte/Anspiele', 'Gedicht']); a.deepEqual(d('Die Kinder sagen uns Gedichte auf.'), ['Gedichte/Anspiele', 'Kindergedichte']);
  a.deepEqual(d('Vom Himmel hoch, da komm ich her, ich bring euch gute neue Mär. Der guten Mär bring ich so viel, davon ich singn und sagen will. Euch ist ein Kindlein heut geborn, von einer Jungfrau auserkorn.'), ['Gedichte/Anspiele', 'Gedicht']); // Reime ohne Ansage
  a.equal(d('Lieber Vater im Himmel, wir danken dir für diesen Tag.', 'Gedichte/Anspiele')[0], 'Gebet/Abschluss'); a.equal(d('Der Schnee fällt leise auf das Dach.', 'Gedichte/Anspiele')[0], 'Gedichte/Anspiele');
  a.deepEqual(d('Ich wollte noch einen Gruß von Bruder X'), ['Berichte/Beiträge', 'Grüße und Bekanntmachungen']); a.deepEqual(d('Wir glauben an Gott, den Vater'), ['Gebet/Abschluss', 'Glaubensbekenntnis']); a.deepEqual(d('Guten Abend, ich bin vom Missionswerk Hoffnung Ost und freue mich'), ['Berichte/Beiträge', 'Missionswerk Hoffnung Ost']);
  a.deepEqual(d('einen kleinen Bericht über unsere Arbeit hier im Betthaus'), ['Berichte/Beiträge', 'Bericht über die Arbeit im Betthaus']); a.deepEqual(d('Lieber Vater im Himmel, wir danken dir'), ['Gebet/Abschluss', '']); a.deepEqual(d(''), ['Berichte/Beiträge', '']);
});
test('Feste Worte: Beichte, Abendmahl, Taufe, Konfirmation; eine Predigt darüber nicht', () => {
  const d = (t, bis = 150) => { const k = R.deuteGehoertes({ von: 0, bis, kat: 'Berichte/Beiträge', art: 'Berichte/Beiträge', titel: '' }, t); return [k.kat, k.titel]; }, F = 'Abendmahl/Taufe/Segnung';
  a.deepEqual(d('Unser Herr Jesus, in der Nacht, da er verraten ward, nahm er das Brot', 70), [F, 'Abendmahl: Einsetzungsworte']); a.deepEqual(d('So bekennen wir vor Gott unsere Sünde.'), [F, 'Beichte und Absolution']); a.deepEqual(d('Ich taufe dich im Namen des Vaters', 400), [F, 'Taufe']); a.deepEqual(d('Heute ist die Konfirmation.', 400), [F, 'Konfirmation']);
  a.notEqual(d('Er hat sich getauft gefühlt.', 1200)[0], F); a.notEqual(d('Die Beichte ist wichtig.', 1200)[0], F); a.notEqual(d('Wir hören jetzt etwas anderes.')[0], F);
});
const lied = (von, bis, titel = 'A') => ({ von, bis, kat: K.GESANG, art: K.GESANG, titel }), sagt = l => async (x, y) => l.filter(s => s[1] > x && s[0] < y), kurz = l => l.map(k => [k.titel || k.art, Math.round(k.von), Math.round(k.bis), !!k.unsicher]), folien = (dauer, ...b) => { const r = []; let v = 0; for (const [von, bis, bild] of b) { r.push({ von: v, bis: von, bild: 1 }, { von, bis, bild }); v = bis; } return [...r, { von: v, bis: dauer, bild: 1 }]; }, texte = { 1: { deu6: 'Gottesdienst' }, 2: { deu6: 'Römer 12, 17-21' }, 3: { deu6: 'Lukas 18, 1-8' } };
test('Psalmfolie am Anfang ist keine Predigt, sondern die Eröffnung', async () => {
  a.deepEqual(R.bibelfolie({ deu6: 'Psalm 23\n1Der 2Und 3Denn ' + 'Wort und Leben '.repeat(20) }, null), { titel: 'Psalm 23' });
  const t = bau(['lied', 100], ['still', 10], ['rede', 80], ['still', 3], ['rede', 67], ['still', 3], ['rede', 87], ['still', 10], ['lied', 100], ['still', 10], ['rede', 900], ['still', 10], ['lied', 100], ['still', 10], ['rede', 200], ['still', 10]), n = t.b.length / S.JE, d = { ...t, datum: '2025-01-05', gelesen: { ...texte, 4: { deu6: 'Psalm 23\n1Der 2Und 3Denn ' + 'Wort und Leben '.repeat(20) } }, folien: folien(n, [105, 345, 4], [465, 1372, 2]), ist: [lied(0, 100), lied(360, 460), lied(1380, 1480)] };
  const r = (await R.gottesdienst(d, sagt([]))).kapitel.slice(1, 6); a.deepEqual(kurz(r).map(x => x[0]), ['Psalm 23', 'Gebet', 'Glaubensbekenntnis', 'A', 'Römer 12, 17-21']); a.deepEqual(r.slice(0, 3).map(k => [k.von, k.unsicher]), [[110, true], [193, true], [263, true]]);
});
test('Gebet am Ende der Predigt, obwohl die Bibelfolie noch steht', async () => {
  const t = bau(['rede', 420], ['still', 2], ['rede', 60], ['still', 10], ['lied', 100], ['still', 10], ['rede', 600]), l = [{ von: 0, bis: 482, kat: 'Predigt', art: 'Predigt', titel: 'Römer 12, 17-21' }, lied(492, 592), { von: 602, bis: 1202, kat: 'Predigt', art: 'Predigt', titel: 'Lukas 18, 1-8' }, lied(1210, 1300)];
  let sek = 0; const h = x => async (a, b) => { sek += b - a; return x.filter(s => s[1] > a && s[0] < b); }, f = async (x, datum = '2025-01-05', darf) => { sek = 0; return kurz(await R.schlussgebete(l, h(x), t, datum, darf)); };
  const gebet = [[424, 430, 'Lieber Vater, wir danken dir für dein Wort.'], [440, 448, 'Hilf uns, danach zu leben.'], [452, 460, 'Herr, segne uns und führe uns.'], [466, 472, 'Sei mit uns. Wir bitten dich darum.'], [476, 479, 'Amen.']], predigt = [[395, 400, 'So wollen wir das behalten.'], [414, 419, 'Amen.']];
  a.deepEqual((await f([...predigt, ...gebet])).slice(0, 2), [['Römer 12, 17-21', 0, 420, false], ['Gebet', 422, 482, false]]); a.ok(sek <= 29 * 4);
  a.deepEqual((await f([predigt[0], [412, 419, 'Wir wollen miteinander beten.'], ...gebet]))[1][3], false);
  a.deepEqual((await f([predigt[0], ...gebet]))[1], ['Gebet', 422, 482, true]); // ohne Amen und Aufruf: Grenze unsicher
  a.equal((await f([[450, 456, 'Gott hat seine Gemeinde lieb.'], [470, 476, 'Darum bleibt fest im Glauben. Amen.']])).length, 4); a.equal(sek, 58); a.equal((await f(gebet, '2025-01-09')).length, 4); a.equal(sek, 0); a.equal((await f(gebet, '2025-01-05', () => false)).length, 4);
});
test('Folie „Gedicht“: Danach beginnt etwas Neues', async () => {
  const t = bau(['lied', 100], ['still', 10], ['rede', 900], ['still', 10], ['lied', 100], ['still', 10], ['rede', 100], ['still', 5], ['rede', 70], ['still', 10], ['lied', 100], ['still', 10], ['rede', 200], ['still', 10]), d = { ...t, gelesen: { ...texte, 5: { deu3: 'Gedicht\n\n' } }, folien: folien(t.b.length / S.JE, [105, 1012, 2], [1128, 1233, 5]), ist: [lied(0, 100), lied(1020, 1120), lied(1315, 1415)] };
  const r = (await R.gottesdienst(d, sagt([[1236, 1240, 'Ich habe noch Grüße von Geschwistern.']]))).kapitel; a.deepEqual(kurz(r).slice(3, 5), [['Gedicht', 1130, 1230, false], ['Grüße und Bekanntmachungen', 1235, 1305, false]]);
});
test('Russisches Vortragslied ohne Titel auf der Folie: auf Russisch nachhören, die Art bleibt', () => {
  const k = { von: 100, bis: 260, kat: 'Gruppenlied', art: 'Gruppenlied', titel: 'Er kommt in die Welt', unsicher: true, quelle: 'folie' }, wenig = [[110, 120, 'Er kommt in die Welt.']], g = [[99, 128]], V = S.buch('Песнь возрождения 5: Утро светлое настало снова');
  a.equal(Z.vielleichtRussisch(k, wenig, g), true); a.equal(Z.vielleichtRussisch({ ...k, titel: '' }, [], []), true); a.equal(Z.vielleichtRussisch({ ...k, titel: 'Lied von der Folie' }, wenig, g), false); a.equal(Z.vielleichtRussisch({ ...k, kat: K.GESANG }, wenig, g), false);
  a.equal(Z.vielleichtRussisch(k, [...wenig, [120, 127, 'und alle Menschen sehen ihn heute in seinem hellen Licht']], g), false); // deutsch gut zu verstehen
  const l = t => [[105, 112, t]]; let x = Z.russisch(k, l('Солнце встаёт над полями, люди выходят работать, птицы поют'), V); a.deepEqual([x.kat, x.titel, x.unsicher], ['Gruppenlied', 'Солнце встаёт над полями, люди выходят работать, птицы поют', true]);
  x = Z.russisch(k, l('Утро светлое настало снова, утро светлое настало снова'), V); a.deepEqual([x.kat, x.titel, x.unsicher], ['Gruppenlied', 'Утро светлое настало снова', true]); a.equal(Z.russisch({ ...k, titel: '', quelle: 'keine' }, l('Утро светлое настало снова'), V).kat, K.GESANG);
  x = Z.russisch(k, l('Да, да'), V); a.deepEqual([x.titel, x.unsicher], [k.titel, true]);
});
test('Feier ganz ohne Folien: keine erfundene Eröffnung mit Psalm und Glaubensbekenntnis', async () => {
  const t = bau(['rede', 80], ['still', 3], ['rede', 67], ['still', 3], ['rede', 87], ['still', 10], ['lied', 150], ['still', 10], ['rede', 900], ['still', 10], ['lied', 100]), d = { ...t, datum: '2025-01-05', gelesen: texte, folien: [{ von: 0, bis: t.b.length / S.JE, bild: 1 }], ist: [lied(250, 400), lied(1320, 1420)] }, f = async h => kurz((await R.gottesdienst(d, sagt(h))).kapitel).filter(x => x[1] < 245).map(x => x[0]);
  a.deepEqual(await f([]), ['Begrüßung']); a.ok((await f([[155, 160, 'Wir glauben an Gott, den Vater.']])).includes('Glaubensbekenntnis'));
});
test('Taufe direkt nach der Predigt: Die Bibelfolie zeigt das Ende der Predigt', async () => {
  const t = bau(['lied', 100], ['still', 10], ['rede', 900], ['still', 10], ['rede', 400], ['still', 10], ['lied', 100], ['still', 10], ['rede', 900], ['still', 10], ['lied', 100], ['still', 10], ['rede', 200], ['still', 10]), n = t.b.length / S.JE, d = { ...t, gelesen: texte, folien: folien(n, [105, 1012, 2], [1545, 2452, 3]), ist: [lied(0, 100), lied(1430, 1530), lied(2450, 2550)] };
  const r = await R.gottesdienst(d, sagt([[1030, 1040, 'Ich taufe dich im Namen des Vaters.']])); a.deepEqual(kurz(r.kapitel).slice(1, 3), [['Römer 12, 17-21', 110, 1010, false], ['Taufe', 1020, 1420, false]]);
  const o = (await R.gottesdienst(d, sagt([]))).kapitel[2]; a.deepEqual([Math.round(o.von), o.kat, o.unsicher], [1020, 'Berichte/Beiträge', true]); // nicht gehört: getrennt, aber unsicher
});
const mahl = () => { const t = bau(['lied', 100], ['still', 10], ['rede', 900], ['still', 10], ['lied', 45], ['still', 10], ['rede', 140], ['still', 10], ['lied', 40], ['still', 10], ['lied', 180], ['still', 10], ['rede', 900], ['still', 10], ['rede', 80], ['still', 4], ['rede', 70], ['still', 10], ['lied', 180], ['still', 10], ['rede', 200], ['still', 10]); return { ...t, gelesen: texte, folien: folien(t.b.length / S.JE, [105, 1012, 2], [1460, 2367, 3]), ist: [lied(0, 100), lied(1020, 1065), lied(1225, 1265), lied(1275, 1455), lied(2539, 2719)] }; };
test('Abendmahlsgottesdienst: Beichte zwischen zwei kurzen Versen, nach der zweiten Predigt Gebet und Einsetzungsworte', async () => {
  const r = kurz((await R.gottesdienst(mahl(), sagt([[1080, 1090, 'Wir bekennen vor Gott unsere Sünde.'], [2378, 2384, 'Lieber Vater im Himmel, wir danken dir.'], [2460, 2466, 'In der Nacht, da er verraten ward, nahm er das Brot.']]))).kapitel).map(x => [x[0], x[1], x[2], x[3]]);
  a.deepEqual(r.filter(x => /Beichte|Einsetzung/.test(x[0])), [['Beichte und Absolution', 1075, 1215, false], ['Abendmahl: Einsetzungsworte', 2459, 2529, false]]); a.deepEqual(r.find(x => x[1] === 2375), ['Gebet', 2375, 2455, false]);
});
test('Abendmahl ohne Hören: am Ablauf erkannt, aber unsicher; ohne kurze Verse keine Beichte', async () => {
  const r = kurz((await R.gottesdienst(mahl(), sagt([]))).kapitel).filter(x => /Beichte|Einsetzung/.test(x[0])); a.deepEqual(r.map(x => [x[0], x[3]]), [['Beichte und Absolution', true], ['Abendmahl: Einsetzungsworte', true]]); a.ok(Math.abs(r[1][1] - 2459) <= 5);
  const g = mahl(); g.ist[1] = lied(920, 1065); a.ok(!kurz((await R.gottesdienst(g, sagt([]))).kapitel).some(x => /Beichte|Einsetzung/.test(x[0])));
});
test('Stilles Gebet nach dem Lied: eingetragen, ohne Titel und unsicher; kurze Ruhe nicht', async () => {
  const mit = async ruhe => { const t = bau(['lied', 100], ['still', 10], ['rede', 900], ['still', 10], ['lied', 100], ['still', ruhe], ['lied', 100], ['still', 10], ['rede', 900], ['still', 10], ['lied', 100], ['still', 10], ['rede', 200], ['still', 10]), v = 1220 + ruhe; return (await R.gottesdienst({ ...t, gelesen: texte, folien: folien(t.b.length / S.JE, [105, 1012, 2], [v + 5, v + 912, 3]), ist: [lied(0, 100), lied(1020, 1120), lied(1120 + ruhe, v), lied(v + 920, v + 1020)] }, sagt([]))).kapitel.filter(k => k.von >= 1119 && k.bis <= 1121 + ruhe); };
  const [k] = await mit(120); a.deepEqual([k.kat, k.titel, k.unsicher], ['Gebet/Abschluss', '', true]); a.ok(k.bis - k.von >= 110); a.deepEqual(await mit(50), []); a.deepEqual(await mit(300), []);
});
test('Bericht nach dem Gottesdienst: Das Schlussgebet davor bleibt', async () => {
  const t = bau(['lied', 100], ['still', 10], ['rede', 900], ['still', 10], ['lied', 3800], ['still', 10], ['rede', 200], ['still', 10], ['lied', 300], ['still', 10], ['rede', 900], ['still', 10], ['lied', 100], ['still', 10]), d = { ...t, gelesen: texte, folien: folien(t.b.length / S.JE, [105, 1012, 2]), ist: [lied(0, 100), lied(1020, 4820), lied(5040, 5340), lied(6260, 6360)] };
  const f = async x => (await R.gottesdienst(x, sagt([]))).kapitel.filter(k => k.kat !== K.GESANG).map(k => [k.kat, k.titel, Math.round(k.von)]); a.deepEqual((await f(d)).slice(1), [['Gebet/Abschluss', 'Schlussgebet, Vaterunser und Segen', 4830], ['Berichte/Beiträge', '', 5350]]);
});
test('Stand und Berichtigungen: Freigabe nötig, Gelöschtes kommt nicht wieder', () => {
  const l = [{ name: 'video/ton20230101.zwei', zeit: 10 }, { name: 'video/ton20230108.fertig', zeit: 1 }], d = (n, zeit) => l.push({ name: 'arbeit/ton20230101/' + n, zeit }), s = () => ['lauf1', 'warten', 'lauf2'].map(w => Z.stand(l, w).length).join('');
  a.equal(s(), '100'); d('versuch1-1', 11); a.equal(s(), '100'); d('lauf1.json', 12); a.equal(s(), '010'); d('frei.json', 13); a.equal(s(), '001'); d('eingetragen.json', 14); a.equal(s(), '000'); l[0].zeit = 20; a.equal(s(), '100'); d('versuch1-3', 21); a.equal(s(), '000');
  const k = [{ von: 0, bis: 100, titel: 'A' }, { von: 110, bis: 200, titel: 'B' }]; a.deepEqual(Z.berichtige(k, [{ von: '1:50', bis: '3:20', weg: true }]).map(x => x.titel), ['A']); a.deepEqual(Z.berichtige(k, [{ von: '1:45', bis: '3:20', kat: 'Chorlied', titel: 'C' }]).map(x => [x.von, x.bis, x.titel]), [[0, 100, 'A'], [105, 200, 'C']]); a.throws(() => Z.berichtige(k, [{ von: '2:00', bis: '1:00' }]));
});
test('Versatz: Datei beginnt früher oder später als das YouTube-Video', () => {
  const app = [100, 500, 900, 1500].map(x => ({ a: x, kat: 'Chorlied' })), l = d => app.map((k, i) => ({ von: k.a + d + i % 2 })); a.equal(Z.versatz(l(0), app), 0); a.ok(Math.abs(Z.versatz(l(-73), app) + 73) <= 1); a.equal(Z.versatz([{ von: 777 }], app), 0);
});
test('ganzer Weg: Durchlauf 1 ohne Folien alles unsicher, Durchlauf 2 folgt ohne Freigabe und ohne neues Messen', { skip: spawnSync('ffmpeg', ['-version']).error ? 'ffmpeg fehlt' : false }, async t => {
  const w = fs.mkdtempSync(path.join(os.tmpdir(), 'kkh-zw-')), p = (...x) => path.join(w, ...x), ID = 'ton20221002', code = K.neuerCode(), alles = []; t.after(() => fs.rmSync(w, { recursive: true, force: true })); for (const d of ['s3', 'gh', 'tmp', 'claude']) fs.mkdirSync(p(d));
  a.equal(spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', "aevalsrc='if(lt(t,60),0.1*sin(2*PI*440*t),if(lt(t,72),0,0.02*sin(2*PI*200*t)))':d=120:s=48000", '-f', 'lavfi', '-i', 'color=c=navy:s=320x180:d=120:r=5', '-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '8', '-g', '25', '-c:a', 'libopus', '-live', '1', p('v.webm')]).status, 0); // live: ohne Angabe der Länge wie manche Takeout-Videos
  const datei = n => p('s3', n.replace(/\//g, '~')), leg = (n, b) => fs.writeFileSync(datei(n), b), da = n => fs.existsSync(datei(n)); fs.writeFileSync(p('modell'), '');
  fs.writeFileSync(p('whisper'), `#!${process.execPath}\nconst v=process.argv,z=n=>v[v.indexOf(n)+1];require('fs').writeFileSync(z('-of')+'.json',JSON.stringify({transcription:[{offsets:{from:0,to:5000},text:z('-l')==='ru'?' Песнь 12':' Wir singen'}]}));`, { mode: 0o755 });
  fs.writeFileSync(p('netz.js'), `const fs=require('fs'),c=require('crypto'),S=${JSON.stringify(p('s3') + '/')},G=${JSON.stringify(p('gh') + '/')};globalThis.fetch=async(u,o={})=>{const x=new URL(u),m=o.method||'GET',h=o.headers||{};
if(x.host==='api.anthropic.com'){fs.writeFileSync(${JSON.stringify(p('feuer.json'))},JSON.stringify({h,b:o.body,u}));return h.Authorization==='Bearer gut'?new Response('{}'):new Response('',{status:401});}
if(x.host==='api.github.com'){const f=G+x.pathname.split('/contents/')[1].replace(/\\//g,'~'),da=fs.existsSync(f),t=da&&fs.readFileSync(f),sha=da&&c.createHash('sha1').update(t).digest('hex');if(m==='GET')return !da?new Response('',{status:404}):/raw/.test(h.Accept)?new Response(t):Response.json({content:t.toString('base64'),sha});const b=JSON.parse(o.body);if(da&&b.sha!==sha)return new Response('',{status:409});if(m==='DELETE')fs.rmSync(f);else fs.writeFileSync(f,Buffer.from(b.content,'base64'));return Response.json({content:{}});}
if(x.searchParams.has('list-type')){const e=x.pathname.slice(1)+'~',l=fs.readdirSync(S).filter(n=>n.startsWith(e)).sort(),i=+(x.searchParams.get('continuation-token')||0),q=l.slice(i,i+2),w=i+2<l.length;return new Response('<R><IsTruncated>'+w+'</IsTruncated>'+q.map(n=>{const s=fs.statSync(S+n);return '<Contents><Key>'+n.slice(e.length).replace(/~/g,'/')+'</Key><LastModified>'+s.mtime.toISOString()+'</LastModified><Size>'+s.size+'</Size></Contents>';}).join('')+(w?'<NextContinuationToken>'+(i+2)+'</NextContinuationToken>':'')+'</R>');}
const f=S+x.pathname.slice(1).replace(/\\//g,'~');if(m==='DELETE'){fs.rmSync(f,{force:true});return new Response('');}if(m==='PUT'){const q=h['x-amz-copy-source'];fs.writeFileSync(f,q?fs.readFileSync(S+q.slice(1).replace(/\\//g,'~')):o.body);return new Response('');}if(!fs.existsSync(f))return new Response(null,{status:404});return new Response(m==='HEAD'?null:fs.readFileSync(f),{headers:{'content-length':String(fs.statSync(f).size)}});};`);
  fs.mkdirSync(p('bin')); fs.writeFileSync(p('bin/tesseract'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  const basis = { PATH: p('bin') + path.delimiter + process.env.PATH, NODE_OPTIONS: '--require ' + p('netz.js'), KKH_OFFLINE: p('haus'), RUNNER_TEMP: p('tmp'), WHISPER: p('whisper'), WHISPER_MODELL: p('modell'), R2_KONTO: 'konto', R2_SCHLUESSEL_ID: 'a', R2_SCHLUESSEL: 'b', ZUGANGSCODE: code, REPO: 'x/y', GITHUB_TOKEN: 't', TAKT_MS: '100', PAUSE_MS: '5', GITHUB_OUTPUT: p('out') };
  const lauf = (skript, was, env = {}) => new Promise(g => { const q = spawn(process.execPath, [path.join(W, 'pruefer', skript + '.js'), was], { env: { ...basis, ...env } }); let aus = ''; q.stdout.on('data', x => aus += x); q.stderr.on('data', x => aus += x); q.on('close', c => { alles.push(aus); g({ code: c, aus }); }); }), gut = async (...x) => { const r = await lauf(...x); a.equal(r.code, 0, r.aus); return r; }, app = async () => K.sauberDaten(await K.entschluessle(fs.readFileSync(p('gh/daten.txt'), 'utf8'), code)).videos[0];
  fs.writeFileSync(p('gh', 'daten.txt'), await K.verschluessle(K.sauberDaten({ videos: [], ohne: [] }), code)); fs.writeFileSync(p('gh', 'tabellen~verzeichnis.txt'), U.verschliesse({ text: 'GL 12: Verzeichnistitel' }, U.adresse(code)));
  const video = fs.readFileSync(p('v.webm')); leg('kkh-eingang/video/' + ID + '.webm', video); leg('kkh-eingang/video/' + ID + '.zwei', JSON.stringify({ name: 'Klosterkirche Hennef 02.10.2022 Erntedank', bytes: video.length })); fs.utimesSync(datei('kkh-eingang/video/' + ID + '.zwei'), 1.7e9, 1.7e9);
  // Vergleich mit einem YouTube-Gottesdienst: nichts kommt in die App
  { const YT = 'abcdefghijk', d0 = await K.verschluessle(K.sauberDaten({ videos: [{ id: YT, titel: 'x', datum: '2022-10-02', dauer: 120, kapitel: [{ id: 'k1', t: 0, bis: 60, kat: 'Chorlied', art: 'Chorlied', titel: 'GEHEIM' }] }], ohne: [] }), code), z = fs.readFileSync(datei('kkh-eingang/video/' + ID + '.zwei')); fs.writeFileSync(p('gh', 'daten.txt'), d0); leg('kkh-eingang/video/' + ID + '.zwei', JSON.stringify({ name: 'x', bytes: video.length, app: YT })); fs.utimesSync(datei('kkh-eingang/video/' + ID + '.zwei'), 1.7e9, 1.7e9);
    fs.writeFileSync(p('out'), ''); await gut('zwei', 'nachsehen'); const o = fs.readFileSync(p('out'), 'utf8'), AUFTRAG = /auftrag=(\S+)/.exec(o)[1]; a.match(o, /vergleich=ja/); await gut('offline', 'messen', { AUFTRAG }); await gut('zwei', 'lauf1', { AUFTRAG }); const neu = x => U.verschliesse({ neu: x }, U.adresse(code)), n = await gut('zwei', 'nachsehen', { AUFTRAG: neu(ID) }); a.match(n.aus, /von vorn/); a.match(n.aus, /Durchlauf 1: 1,/); a.equal((await lauf('zwei', 'nachsehen', { AUFTRAG: neu('ton20200101') })).code, 1); await gut('zwei', 'lauf1', { AUFTRAG });
    a.match((await gut('zwei', 'lauf2')).aus, /Verglichen\. In die App wurde nichts/); a.equal(fs.readFileSync(p('gh', 'daten.txt'), 'utf8'), d0); a.ok(!fs.existsSync(p('gh/tabellen~eingang.txt')));
    a.deepEqual(fs.readdirSync(p('s3')).filter(n => /video|\.flac|m4a/.test(n)), []); const x = JSON.parse(fs.readFileSync(datei('kkh-eingang/arbeit/' + ID + '/vergleich.json'), 'utf8'))[0]; a.equal(x.soll[0].titel, 'GEHEIM'); a.ok(x.lauf1.length && x.lauf2.length);
    for (const n of fs.readdirSync(p('s3'))) fs.rmSync(p('s3', n)); fs.rmSync(p('haus'), { recursive: true }); fs.writeFileSync(p('gh', 'daten.txt'), await K.verschluessle(K.sauberDaten({ videos: [], ohne: [] }), code)); leg('kkh-eingang/video/' + ID + '.webm', video); leg('kkh-eingang/video/' + ID + '.zwei', z); fs.utimesSync(datei('kkh-eingang/video/' + ID + '.zwei'), 1.7e9, 1.7e9); fs.writeFileSync(p('out'), ''); }
  await gut('kapitel', 'nachsehen'); a.match(fs.readFileSync(p('out'), 'utf8'), /schritt=\n/); fs.writeFileSync(p('out'), ''); await gut('zwei', 'nachsehen'); const AUFTRAG = /auftrag=(\S+)/.exec(fs.readFileSync(p('out'), 'utf8'))[1]; // der bisherige Ablauf sieht das Video nicht
  await gut('offline', 'messen', { AUFTRAG }); a.match((await gut('zwei', 'lauf1', { AUFTRAG })).aus, /davon unsicher: [1-9]/); let v = await app(); a.equal(v.id, ID); a.ok(v.kapitel.length && v.kapitel.every(k => k.unsicher)); a.ok(da('kkh-aufnahmen/' + ID + '.m4a') && da('kkh-eingang/video/' + ID + '.webm')); a.ok(da('kkh-eingang/arbeit/' + ID + '/frei.json'), 'Durchlauf 2 folgt ohne Freigabe'); a.equal((await lauf('zwei', 'lauf2', { AUFTRAG: U.verschliesse({ id: 'ton20220101' }, U.adresse(code)) })).code, 1);
  const mein = K.neuerCode(); a.match(U.oeffne(/VERSCHLOSSEN (\S+)/.exec((await gut('zwei', 'zeigen', { AUFTRAG: U.verschliesse({ offenAn: U.adresse(mein) }, U.adresse(code)) })).aus)[1], mein).url, /einzelheiten/); a.equal((await lauf('zwei', 'freigeben', { AUFTRAG: U.verschliesse({ id: 'ton20220101' }, U.adresse(code)) })).code, 1);
  await gut('zwei', 'freigeben', { AUFTRAG: U.verschliesse({ aendern: [{ von: '0:00', bis: '1:00', kat: 'Chorlied', titel: 'GEHEIM' }] }, U.adresse(code)) }); fs.rmSync(p('haus'), { recursive: true }); fs.rmSync(datei('kkh-eingang/video/' + ID + '.webm')); // Durchlauf 2 braucht das Video nicht
  a.match((await gut('zwei', 'lauf2')).aus, /In der App: \d+ Einträge/); v = await app(); a.deepEqual([v.kapitel[0].t, v.kapitel[0].bis, v.kapitel[0].kat, v.kapitel[0].titel, !!v.kapitel[0].unsicher], [0, 60, 'Chorlied', 'GEHEIM', false]);
  a.deepEqual(fs.readdirSync(p('s3')).filter(n => /video|\.flac/.test(n)), []); a.equal((await lauf('zwei', 'lauf2')).code, 1); a.ok(!/221002|02\.10|konto|singen|GEHEIM|Erntedank|https/.test(alles.join('')) && !alles.join('').includes(code), 'öffentliches Protokoll nennt nichts');
});
test('Zeitgrenze und erfundene Untertitel in Durchlauf 2', () => {
  a.equal(Z.passt(0, 0, 29), true); a.equal(Z.passt(790000, 0, 29), true); a.equal(Z.passt(800000, 0, 29), false); a.equal(Z.passt(700000, 0, 120), false);
  for (const t of ['Субтитры создавал DimaTorzok', 'Продолжение следует...', 'Untertitel von X', 'Musik', 'WDR mediagroup GmbH im Auftrag des WDR']) a.ok(Z.erfunden(t), t); a.ok(!Z.erfunden('Утро в поле свет большой')); a.ok(!Z.erfunden('Lobe den Herren'));
});
test('Reicht die Zeit nicht: das Wichtigste zuerst, die Reihenfolge der Kapitel bleibt', async () => {
  const l = [{ von: 0, bis: 60, kat: 'Berichte/Beiträge', art: 'X', titel: '', kritisch: true, unsicher: true }, { von: 100, bis: 900, kat: 'Predigt', art: 'Predigt', titel: '', kritisch: true, unsicher: true }, { von: 1000, bis: 1300, kat: 'Predigt', art: 'Predigt', titel: 'Psalm 1, 1-2', kritisch: true, nachsatz: true, tauf: true, unsicher: true }], reihe = [];
  const r = await R.nachhoeren(l, async x => { reihe.push(x); return []; }, bau(['rede', 1300])); a.deepEqual(reihe.map(x => x >= 1000 ? 'nachsatz' : x >= 98 ? 'Predigt' : 'Beitrag').filter((x, i, l) => l.indexOf(x) === i), ['nachsatz', 'Predigt', 'Beitrag']); a.deepEqual(r.map(k => k.von), [0, 100, 1000]); a.deepEqual([r[2].titel, r[2].unsicher], ['Taufe', true]);
});
test('Bibelfolie kommt zu spät: Die Predigt beginnt nach dem Amen, sonst unsicher', async () => {
  const t = bau(['lied', 100], ['still', 10], ['rede', 190], ['still', 5], ['lied', 100], ['still', 3], ['rede', 70], ['still', 2], ['rede', 170], ['still', 2], ['rede', 900], ['still', 10], ['lied', 100], ['still', 5]), g = { ...t, folien: [{ von: 0, bis: 652, bild: 1 }, { von: 652, bis: 1555, bild: 2 }, { von: 1555, bis: 1667, bild: 1 }], gelesen: { 1: { deu6: 'Gottesdienst' }, 2: { deu6: 'Römer 12, 17-21' } }, ist: [{ von: 0, bis: 100, kat: K.GESANG, titel: 'A' }, { von: 305, bis: 405, kat: K.GESANG, titel: 'B' }, { von: 1562, bis: 1662, kat: K.GESANG, titel: 'C' }] };
  const f = async s => (await R.gottesdienst(g, async (x, y) => s.filter(z => z[1] > x && z[0] < y))).kapitel.filter(k => k.von >= 405 && k.bis < 1560).map(k => [k.kat, k.von, k.bis, !!k.unsicher]), [gebet, predigt] = await f([[470, 477, 'In Jesu Namen. Amen.']]);
  a.deepEqual([gebet[0], gebet[3], predigt[0], predigt[3]], ['Gebet/Abschluss', false, 'Predigt', false]); a.ok(Math.abs(gebet[2] - 478) <= 3 && Math.abs(predigt[1] - 480) <= 3); a.equal((await f([]))[0][3], true);
});
test('Schlussgebet steht vor dem kurzen Schlussvers, danach kommen Grüße', async () => {
  const t = bau(['lied', 100], ['still', 10], ['rede', 900], ['still', 10], ['lied', 150], ['still', 20], ['rede', 200], ['still', 5], ['lied', 50], ['still', 5], ['rede', 80], ['still', 5]), r = await R.gottesdienst({ ...t, folien: [{ von: 0, bis: 105, bild: 1 }, { von: 105, bis: 1012, bild: 2 }, { von: 1012, bis: 1535, bild: 1 }], gelesen: { 1: { deu6: 'Gottesdienst' }, 2: { deu6: 'Römer 12, 17-21' } }, ist: [{ von: 0, bis: 100, kat: K.GESANG, titel: 'A' }, { von: 1020, bis: 1170, kat: K.GESANG, titel: 'B' }, { von: 1395, bis: 1445, kat: K.GESANG, titel: 'C' }] }, async () => []);
  a.deepEqual(r.kapitel.slice(-3).map(k => [k.kat, k.titel, !!k.unsicher]), [['Gebet/Abschluss', 'Schlussgebet, Vaterunser und Segen', false], [K.GESANG, 'C', false], ['Berichte/Beiträge', '', true]]);
});
test('Vers und Beichte in einem Stück nach der Predigt', async () => {
  const t = bau(['lied', 100], ['still', 10], ['rede', 900], ['still', 16], ['rede', 45], ['still', 3], ['rede', 140], ['still', 5], ['lied', 40], ['still', 10], ['rede', 900], ['still', 10], ['lied', 150], ['still', 5]), g = { ...t, folien: [{ von: 0, bis: 105, bild: 1 }, { von: 105, bis: 1012, bild: 2 }, { von: 1012, bis: 1268, bild: 1 }, { von: 1268, bis: 2172, bild: 3 }, { von: 2172, bis: 2334, bild: 1 }], gelesen: { 1: { deu6: 'Gottesdienst' }, 2: { deu6: 'Römer 12, 17-21' }, 3: { deu6: 'Lukas 5, 1-9' } }, ist: [{ von: 0, bis: 100, kat: K.GESANG, titel: 'A' }, { von: 1219, bis: 1259, kat: K.GESANG, titel: 'B' }, { von: 2179, bis: 2329, kat: K.GESANG, titel: 'C' }] };
  const r = (await R.gottesdienst(g, async (x, y) => x > 1100 && x < 1219 ? [[x + 20, x + 26, 'So verkündige ich euch die Vergebung eurer Sünden.']] : [])).kapitel.filter(k => k.von >= 1012 && k.von < 1210); a.deepEqual(r.map(k => [k.kat, k.titel, !!k.unsicher]), [[K.GESANG, 'Wir knien hier zu deinen Füßen', false], ['Abendmahl/Taufe/Segnung', 'Beichte und Absolution', false]]);
});
test('Kurzer Bibeltext mit nur einem Vers ist eine Predigtfolie, wenn er lange steht', async () => {
  const t = bau(['lied', 100], ['still', 10], ['rede', 900], ['still', 10], ['lied', 100], ['still', 5]), f = async text => (await R.gottesdienst({ ...t, folien: [{ von: 0, bis: 105, bild: 1 }, { von: 105, bis: 1012, bild: 2 }, { von: 1012, bis: 1125, bild: 1 }], gelesen: { 1: { deu6: 'Gottesdienst' }, 2: { deu6: text } }, ist: [{ von: 0, bis: 100, kat: K.GESANG, titel: 'A' }, { von: 1020, bis: 1120, kat: K.GESANG, titel: 'B' }] }, async () => [])).kapitel[1].kat;
  a.equal(await f('31Himmel und Erde werden vergehen;\nmeine Worte aber werden nicht vergehen.\n'), 'Predigt'); a.notEqual(await f('Gottesdienst\nHimmel und Erde werden vergehen; meine Worte aber werden nicht vergehen.\n'), 'Predigt');
});
test('Durchlauf 1: Nur Lieder mit klar gelesener Folie sind gleich sicher', () => {
  const lied = { von: 100, bis: 300, kat: 'Chorlied', art: 'Chorlied', titel: 'A', quelle: 'folie' }, u = x => !!Z.vorlaeufig({ ...lied, ...x }).unsicher; a.equal(u({}), false); a.equal(u({ kat: K.GESANG }), false);
  a.equal(u({ von: 1 }), false, 'ein Chorlied am Anfang darf sicher sein');
  for (const x of [{ unsicher: true }, { titel: '' }, { quelle: 'ansage' }, { quelle: 'worte' }, { quelle: undefined }, { auch: ['B'] }, { kat: K.GESANG, von: 30 }, { kat: 'Predigt', art: 'Predigt' }]) a.equal(u(x), true, JSON.stringify(x));
});
test('Beichte: Das gesungene „Herr, erbarme dich“ zerteilt sie nicht, die Verse davor und danach bekommen ihre Titel', async () => {
  const g = mahl(), sing = (von, bis) => ({ von, bis, kat: 'Weitere Lieder', art: 'Weitere Lieder', titel: '', unsicher: true, quelle: 'keine' }), text = [[1022, 1036, 'Wir knien hier zu deinen Füßen, mit Buß und Reu, Gebet und Flehn.'], [1085, 1090, 'mit Worten, Werken und Gedanken'], [1092, 1096, 'und womit ich deine zeitliche und ewige Strafe'], [1150, 1158, 'Herr, erbarme dich.'], [1226, 1240, 'Christi Blut und Gerechtigkeit']];
  g.ist.splice(1, 2, sing(1020, 1065), sing(1150, 1172), sing(1225, 1265)); const r = (await R.gottesdienst({ ...g, text }, sagt([]))).kapitel.filter(k => k.von >= 1015 && k.von < 1270);
  a.deepEqual(r.map(k => [k.kat, k.titel, !!k.unsicher]), [[K.GESANG, 'Wir knien hier zu deinen Füßen', false], ['Abendmahl/Taufe/Segnung', 'Beichte und Absolution', false], [K.GESANG, 'GB 329: Christi Blut und Gerechtigkeit (Str. 1)', false]]);
  const o = R.beichtablauf(g.ist, []); a.equal(o.length, g.ist.length); a.ok(!o.some(k => k.beichteDanach)); // ohne gehörte Worte bleibt alles
  a.ok(R.istBeichte('mit Worten, Werken und Gedanken und womit ich deine zeitliche und ewige Strafe')); a.ok(!R.istBeichte('Herr, erbarme dich.')); a.ok(!R.istBeichte('Er hat uns seine grundlose Barmherzigkeit gezeigt.'));
});
test('Einsetzungsworte: in Stücken hören und aufhören, sobald sie kommen', async () => {
  const stellen = [], r = await R.gottesdienst(mahl(), async (x, y) => { stellen.push([x, y]); return sagt([[2460, 2466, 'In der Nacht, da er verraten ward, nahm er das Brot.']])(x, y); }), z = stellen.filter(s => s[0] >= 2370 && s[0] < 2535); a.ok(z.every(s => s[1] - s[0] <= 58) && z[z.length - 1][0] <= 2460, JSON.stringify(z)); a.ok(r.kapitel.some(k => k.titel === 'Abendmahl: Einsetzungsworte' && !k.unsicher));
});
test('Schlussvers auch an späteren Zeilen, russische Predigt mit Bibelstelle', async () => {
  const k = { von: 6000, bis: 6050, kat: K.GESANG, art: K.GESANG, titel: '', unsicher: true, quelle: 'keine' }, f = (t, x = {}) => { const r = R.schlussvers({ ...k, ...x }, [[6005, 6040, t]]); return [r.titel.slice(0, 6), r.unsicher]; };
  a.deepEqual(f('All Sünd hast du getragen, sonst müssten wir verzagen.'), ['GB 149', false]); a.deepEqual(f('Breite deine Hände aus, leite uns auf deinen Wegen.'), ['GB 21:', false]); a.deepEqual(f('Unser Ausgang segne Gott'), ['GB 20:', true]); a.deepEqual(f('Lass mich dein Seil und Gläubn, du treuer Gott und Herr, von dir lass mich nichts treiben'), ['GB 9: ', false]);
  a.deepEqual(f('etwas ganz anderes'), ['', true]); a.deepEqual(f('Unser Ausgang segne Gott', { quelle: 'folie', titel: 'GL 5: X' }), ['GL 5: ', true]); a.deepEqual(f('Unser Ausgang segne Gott', { bis: 6300 }), ['', true]);
  a.ok(R.unverstanden('слово Божье')); a.ok(R.unverstanden('ein Mensch, '.repeat(30))); a.ok(!R.unverstanden('Lasst uns hören auf das Wort Gottes, wie es geschrieben steht.'));
  for (const [t, s] of [['Читаем Евангелие от Луки, 2 глава, с 25 по 35 стих.', 'Lukas 2, 25-35'], ['в послании к Тимофею написано в 3 главе 16 стихе', 'Timotheus 3, 16'], ['Первое послание к Коринфянам, 13 глава', '1. Korinther 13'], ['Псалом 22', 'Psalm 22'], ['от Марка много людей', ''], ['Братья и сёстры, приветствую вас', '']]) a.equal(R.russischeStelle(t), s, t);
  const sprachen = [];
  const r = await R.nachhoeren([{ von: 100, bis: 1200, kat: 'Predigt', art: 'Predigt', titel: '', kritisch: true, unsicher: true }], async (x, y, s) => { sprachen.push(s); return [[x, y, s === 'ru' ? 'Евангелие от Луки, 2 глава, 25 стих' : 'ein Mensch, '.repeat(30)]]; }, bau(['rede', 1200])); a.deepEqual([r[0].titel, r[0].unsicher, sprachen.pop()], ['Lukas 2, 25', true, 'ru']);
});
test('Folie „Kinder“ mit Leserest davor, Folie „Gedicht“ gleich nach der Predigt (18.12.2022)', async () => {
  a.equal(S.deute('u Kinder |').kinder, true); a.equal(S.deute('Liebe Kinder'), null);
  const t = bau(['lied', 100], ['still', 10], ['rede', 900], ['still', 10], ['rede', 130], ['still', 10], ['lied', 100], ['still', 10], ['rede', 200], ['still', 10]), d = { ...t, gelesen: { ...texte, 5: { deu3: 'Gedicht\n\n' } } };
  d.folien = [{ von: 0, bis: 110, bild: 1 }, { von: 110, bis: 1012, bild: 3 }, { von: 1018, bis: 1155, bild: 5 }, { von: 1155, bis: 1480, bild: 1 }]; d.gelesen[3] = { deu6: 'Johannes 1, 19-21\n19Und dies ist das Zeugnis\n20Und er bekannte\n21Und sie fragten ihn' }; d.ist = [[0, 100], [1160, 1260]].map(([von, bis]) => ({ von, bis, kat: K.GESANG, art: K.GESANG, titel: 'GL 1: X', quelle: 'folie' }));
  const r = (await R.gottesdienst(d, sagt([[1021, 1149, 'Lieber Herr Jesus, wir danken dir. Amen.']]))).kapitel; a.deepEqual(r.filter(k => k.von > 1000 && k.von < 1100).map(k => [k.art, !!k.unsicher]), [['Gedichte', false]]);
});
test('Ganzer Psalm auf der Folie, Versnummern mit Abstand (10.11.2022)', () => {
  a.deepEqual(R.bibelfolie({ deu3: 'Psalm 124\n\n1 Von David, ein Wallfahrtslied. Wäre der HERR nicht bei\nuns, 2 wäre der HERR nicht bei uns, 3 so verschlängen sie\n4 so ersäufte uns Wasser\n' }, null), { titel: 'Psalm 124' });
  a.equal(R.bibelfolie({ deu3: 'Gottesdienst\nPsalm 124\n10.11.2022\n' }, null), null);
});
test('Taufe nach der Predigt: Danach singt die Gemeinde „Ich bin getauft auf deinen Namen“ (23.10.2022)', async () => {
  const t = bau(['lied', 100], ['still', 10], ['rede', 900], ['still', 40], ['rede', 60], ['still', 17], ['rede', 390], ['still', 5], ['lied', 100], ['still', 10], ['rede', 600]), f = titel => R.gottesdienst({ ...t, gelesen: texte, folien: folien(t.b.length / S.JE, [105, 1640, 2]), ist: [lied(0, 100), lied(1522, 1622, titel)] }, sagt([[1430, 1450, 'Der Herr segne dich und behüte dich.']]));
  const art = r => r.kapitel.filter(k => k.von > 1000 && k.von < 1500).map(k => [k.art, Math.round(k.von / 10)]); a.deepEqual(art(await f('GB 235: Ich bin getauft auf deinen Namen')), [['Taufe', 105]]); a.ok(art(await f('GB 9: X')).every(k => k[0] === 'Predigt'));
});
test('Die kurze Ansage „Wir gehen zum Schlussgebet“ ist kein Kapitel', async () => {
  const t = bau(['rede', 60]), k = (bis, x = {}) => ({ von: 10, bis, kat: 'Berichte/Beiträge', art: 'Berichte/Beiträge', titel: '', kritisch: true, unsicher: true, ...x }), f = async (l, s) => (await R.nachhoeren([l], sagt([[10, 60, s]]), t)).length;
  a.equal(await f(k(20), 'Wir gehen zum Schlussgebet.'), 0); a.equal(await f(k(20, { nurWenn: true }), 'Ich habe noch Grüße von Geschwistern.'), 1); a.equal(await f(k(50), 'Ich habe noch Grüße von Geschwistern.'), 1);
});
test('Folie „Predigt“ ohne Stelle, danach „Gedicht“ nur im Balken; „Lukas 12, also Evangelium“ (02.10.2022)', async () => {
  const t = bau(['lied', 100], ['still', 10], ['rede', 900], ['still', 9], ['rede', 90], ['still', 10], ['lied', 100], ['still', 10], ['rede', 200]), d = { ...t, gelesen: { 1: { deu3: 'Wand\n' }, 2: { deubalken: 'Predigt |\n', deu6: 'Predigt |\n' }, 5: { deubalken: 'Gedicht |\n', deu6: 'Meine Zeit steht in deinen Händen, so steht es hier an der Wand der Kirche geschrieben\nGedicht |\n' } }, folien: folien(t.b.length / S.JE, [105, 1008, 2], [1030, 1115, 5]), ist: [lied(0, 100), lied(1119, 1219)] };
  const r = (await R.gottesdienst(d, sagt([[112, 120, 'Wir bleiben bei dem Text aus Lukas 12, also Evangelium, Vers 15 bis 21.']]))).kapitel.filter(k => k.von > 101 && k.von < 1115); a.deepEqual(r.map(k => [k.art, k.titel, Math.round(k.von / 10)]), [['Predigt', 'Lukas 12, 15-21', 11], ['Gedichte', 'Gedicht', 102]]);
});
test('Gesprochen: „1. Timotheusbrief, Kapitel 1, Abvers 12“ (02.10.2022)', () => {
  a.match(R.deuteGehoertes({ von: 0, bis: 900, kat: 'Predigt', art: 'Predigt', titel: '', unsicher: true }, 'Ich möchte einen Text lesen aus dem 1. Timotheusbrief und wir stehen dazu auf. 1. Timotheusbrief, Kapitel 1, 1. Timotheusbrief 1, Abvers 12.').titel, /^1\. Timotheus 1, 12/);
});
test('Russische Predigt: Zuerst wird gebetet, die Bibelstelle kommt danach (01.10.2022)', async () => {
  const t = bau(['rede', 900]), h = async (a, e, sp) => sp === 'ru' ? a < 50 ? [[2, 60, 'Отче, благодарим Тебя от всего сердца. Аминь.']] : [[90, 110, 'Читаем Евангелие от Матфея, 6 глава, с 9 по 13 стих.']] : [[a, a + 5, 'ein Mensch, '.repeat(30)]];
  a.equal((await R.nachhoeren([{ von: 0, bis: 900, kat: 'Predigt', art: 'Predigt', titel: '', unsicher: true, kritisch: true }], h, t))[0].titel, 'Matthäus 6, 9-13');
});
test('Lied vor der Predigt nur angesagt, danach dieselbe Nummer auf der Folie (29.09.2022)', async () => {
  const t = bau(['rede', 60], ['still', 5], ['lied', 100], ['still', 5], ['rede', 600], ['still', 5], ['lied', 100], ['still', 5], ['rede', 60]), f = async (titel, s) => (await R.gottesdienst({ ...t, gelesen: texte, folien: folien(t.b.length / S.JE, [170, 770, 2]), ist: [{ ...lied(65, 165), titel: '', unsicher: true }, lied(775, 875, titel)], text: [[40, 60, s]] }, sagt([]))).kapitel.filter(k => k.kat === K.GESANG)[0];
  let k = await f('GB 42: Wenn ich, o Schöpfer (Str. 4, 6)', 'Wir singen aus dem Lied 42, die Strophen 1 bis 3.'); a.deepEqual([k.titel, !!k.unsicher], ['GB 42: Wenn ich, o Schöpfer (Str. 1-3)', false]);
  k = await f('GB 43: Etwas anderes', 'Wir singen aus dem Lied 42, die Strophen 1 bis 3.'); a.deepEqual([k.titel, !!k.unsicher], ['', true]);
});
test('Gehörter Anfang ist länger als der Titel in der App (18.09.2022)', () => {
  const app = [['Gruppenlied', 'Jesus, du bist das Leben'], ['Gruppenlied', 'Jesus, du'], ['Chorlied', 'Vor deinem Kreuz']].map(([kat, titel]) => ({ kat, titel })), f = (titel, x = {}) => Z.reicher({ kat: 'Gruppenlied', titel, unsicher: true, ...x }, app);
  a.deepEqual([f('Jesus, du bist das Leben, das für uns zur Erde kam').titel, f('Jesus, du bist das Leben, das für uns zur Erde kam').unsicher], ['Jesus, du bist das Leben', true]);
  a.equal(f('Jesus, du bist mein Licht').titel, 'Jesus, du bist mein Licht'); app.push({ kat: 'Gruppenlied', titel: 'Mach mich still' }); a.equal(f('Mach mich still, Herr, ich will hören auf dein Wort').titel, 'Mach mich still'); a.equal(f('Jesus, du bist das Leben der Welt', { unsicher: false }).titel, 'Jesus, du bist das Leben der Welt');
});
test('Schlussvers „Amen, Amen, lobet all den Namen“ ist sicher (18.08.2022)', () => {
  const f = t => { const r = R.schlussvers({ von: 6000, bis: 6050, kat: K.GESANG, art: K.GESANG, titel: '', unsicher: true, quelle: 'worte' }, [[6005, 6040, t]]); return [r.titel.slice(0, 7), r.unsicher]; };
  a.deepEqual(f('Amen, Amen, Amen. Lobet all den Namen unseres Herren'), ['GL 282:', false]); a.deepEqual(f('Amen, amen, amen, lobet er den Namen.'), ['GL 282:', false]); a.deepEqual(f('Amen. Amen.'), ['', true]);
});
test('Vermeldungen mit Geburtstagsvers sind keine Predigt (31.07.2022)', () => {
  const f = (bis, t) => { const r = R.deuteGehoertes({ von: 0, bis, kat: 'Predigt', art: 'Predigt', titel: '', unsicher: true }, t); return [r.kat, r.titel]; }, t = 'Bevor wir noch ein Lied singen, wollte ich noch eine kurze Vermeldung machen. Den Vers gebe ich mit auf den Weg aus 1. Johannes Kapitel 4, Vers 9.';
  a.deepEqual(f(430, t), ['Berichte/Beiträge', 'Grüße und Bekanntmachungen']); a.deepEqual(f(1500, t), ['Predigt', '1. Johannes 4, 9']); a.deepEqual(f(430, 'Wir lesen aus 1. Johannes Kapitel 4, Vers 9.'), ['Predigt', '1. Johannes 4, 9']);
});
test('Begrüßung mit „beginnen wir im Namen Gottes“ und lange Vermeldungen (10.07.2022)', () => {
  const f = (kat, bis, t) => { const r = R.deuteGehoertes({ von: 0, bis, kat, art: kat, titel: '', unsicher: true }, t); return [r.kat, r.titel, !!r.unsicher]; };
  a.deepEqual(f('Gedichte/Anspiele', 47, 'Unser Gottesdienst am vierten Sonntag nach Trinitatis beginnen wir im Namen Gottes, des Vaters, des Sohnes und des Heiligen Geistes. Amen.'), ['Begrüßung/Einleitung', '', false]);
  a.equal(f('Gedichte/Anspiele', 47, 'Ich taufe dich im Namen des Vaters und des Sohnes.')[0], 'Gedichte/Anspiele');
  a.deepEqual(f('Berichte/Beiträge', 285, 'Bevor wir noch ein Lied singen, noch ein paar kurze Vermeldungen. Als erstes haben wir einen Gruß aus einer anderen Gemeinde.'), ['Berichte/Beiträge', 'Grüße und Bekanntmachungen', false]);
  a.equal(f('Berichte/Beiträge', 285, 'Ich habe einen Gruß aus der Mission und möchte davon erzählen.')[1], '');
});
test('Evangelisation: lange Ansprachen ohne Bibelfolie sind Predigten (03.07.2022)', async () => {
  const b = new Array(4000 * 20).fill(60), lied = (von, bis) => ({ von, bis, kat: K.GESANG, art: K.GESANG, titel: 'GL 26: Von Gnade', quelle: 'folie' }), f = async zeile => (await R.gottesdienst({ ist: [lied(100, 300), lied(2000, 2200), lied(3700, 3900)], folien: [{ von: 0, bis: 4000, bild: 1 }], gelesen: { 1: { deu6: zeile + '\n' } }, b, stet: new Array(4000).fill(0), text: [], datum: '2022-07-03' }, async () => [])).kapitel.filter(k => k.bis - k.von > 1000).map(k => [k.kat, k.titel]);
  a.deepEqual(await f('Evangelisation'), [['Predigt', 'Evangelisation'], ['Predigt', 'Evangelisation (Fortsetzung)']]); a.ok(!(await f('Gottesdienst')).some(k => /Evang/.test(k[1])));
});
test('Liedansage mit Mitteilung ist kein Gedicht (16.06.2022)', () => {
  const f = t => { const r = R.deuteGehoertes({ von: 0, bis: 73, kat: 'Gedichte/Anspiele', art: 'Gedichte', titel: 'Gedichte', unsicher: true }, t); return [r.kat, r.titel, !!r.unsicher]; }, t = 'Wir singen zur Ehre unseres Herrn aus dem Liederschatz das Lied Nummer 904, die ersten zwei Strophen.';
  a.deepEqual(f(t + ' Solange ihr singt, möchte ich allen einfach mitteilen, wann die Beerdigung ist.'), ['Berichte/Beiträge', 'Grüße und Bekanntmachungen', false]); a.deepEqual(f(t), ['Berichte/Beiträge', '', true]);
  a.equal(f('Wir hören jetzt ein Gedicht.')[0], 'Gedichte/Anspiele');
});
test('Kurzer Anfang der Predigt mit Pause danach und bloße Liedansage (06.06.2022)', async () => {
  const f = async (erste, pause) => { const t = bau(['lied', 100], ['still', 10], ['rede', erste], ['still', pause], ['rede', 900], ['still', 10], ['lied', 100], ['still', 10], ['rede', 200], ['still', 10]), e = 110 + erste + pause + 900, d = { ...t, gelesen: texte, folien: folien(t.b.length / S.JE, [105, e, 2]), ist: [lied(0, 100), lied(e + 10, e + 110)] }; return (await R.gottesdienst(d, sagt([]))).kapitel.filter(k => k.kat === 'Predigt').length; };
  a.equal(await f(64, 17), 1);
  const g = async t => (await R.nachhoeren([{ von: 0, bis: 26, kat: 'Berichte/Beiträge', art: 'Berichte/Beiträge', titel: '', unsicher: true, kritisch: true }], async () => [[0, 26, t]])).length;
  a.equal(await g('Zuvor singen wir aus dem Lied unter der Nummer 68 die ersten drei Verse.'), 0); a.equal(await g('Ich habe noch Grüße, danach singen wir Lied 68.'), 1); a.equal(await g('Wir danken euch für die Hilfe.'), 1);
});
test('Russisches Lied als glatter deutscher Satz gehört: Die Sprache wird geprüft (02.10.2022)', () => {
  const text = [[105, 127, 'Ich bin froh, dass alles um sich herum gespielt hat,'], [127, 134, 'und es wird uns viele Menschen geplant.']], k = { von: 104, bis: 300, kat: 'Gruppenlied', art: 'Gruppenlied', titel: S.anfangsworte(text, 104, 300), unsicher: true, quelle: 'folie' };
  a.equal(Z.nurGehoert(k, text), true); a.equal(Z.nurGehoert({ ...k, titel: 'Von der Folie' }, text), false); a.equal(Z.nurGehoert({ ...k, unsicher: false }, text), false); a.equal(Z.nurGehoert({ ...k, kat: K.GESANG }, text), false);
  a.equal(Z.kyrillisch([[119, 130, 'Солнце встаёт над полями, люди выходят работать']]), true); a.equal(Z.kyrillisch(text), false);
  a.equal(Z.russisch({ ...k, titel: '' }, [[119, 130, 'КОНЕЦ']], new Map()).titel, '', 'der falsche deutsche Titel fällt weg');
});
test('Fehlt der Anfang des Gesangs, wird er am Stück nachgehört (02.10.2022)', () => {
  const alt = [[127, 134, 'Du gibst uns einen frohen Sinn.']], k = { von: 100, bis: 220, kat: 'Kinderchor', art: 'Kinderlied', titel: 'Du gibst uns einen frohen Sinn', unsicher: true };
  a.equal(Z.anfangFehlt(k, alt), true); a.equal(Z.anfangFehlt(k, [[108, 115, 'Ich danke dir heute'], ...alt]), false); a.equal(Z.anfangFehlt(k, []), false);
  a.equal(Z.besser(k, [[101, 120, 'Ich danke dir, Vater im Himmel.'], ...alt], alt).titel, 'Ich danke dir, Vater im Himmel'); a.equal(Z.besser(k, alt, alt).titel, k.titel); a.equal(Z.besser(k, [], alt).titel, k.titel);
});
test('Lange Rede ohne Folie zwischen demselben Gemeindelied ist die Predigt (28.04.2022)', async () => {
  const f = async nach => { const t = bau(['lied', 200], ['still', 8], ['rede', 1400], ['still', 8], ['lied', 180], ['still', 8], ['rede', 200], ['still', 8]), g = (von, bis, titel) => ({ von, bis, kat: K.GESANG, art: K.GESANG, titel, quelle: 'folie' }); return (await R.gottesdienst({ ...t, gelesen: { 1: { deu3: 'Gottesdienst\n' } }, folien: [{ von: 0, bis: 2000, bild: 1 }], ist: [g(0, 200, 'GB 344: Mein Jesu (Str. 1-3)'), g(1616, 1796, nach)] }, sagt([]))).kapitel.filter(k => k.bis - k.von > 1000).map(k => k.kat); };
  a.deepEqual(await f('GB 344: Mein Jesu'), ['Predigt']); a.deepEqual(await f('GB 34: Anderes'), ['Berichte/Beiträge']);
});
test('Ohne Bibelfolie: Gebet, Glaubensbekenntnis und Predigt getrennt (28.04.2022)', async () => {
  const t = bau(['lied', 200], ['still', 8], ['rede', 60], ['still', 4], ['rede', 72], ['still', 4], ['rede', 1300], ['still', 8], ['lied', 180], ['still', 8], ['rede', 200], ['still', 8]), g = (von, bis) => ({ von, bis, kat: K.GESANG, art: K.GESANG, titel: 'GB 344: Mein Jesu', quelle: 'folie' });
  const z = [[208, 214, 'Lasst uns beten. Lieber Herr Jesus, wir danken dir.'], [262, 268, 'Segne dein Wort. Amen.'], [272, 279, 'Wir glauben an Gott, den Vater, den allmächtigen Schöpfer.'], [334, 344, 'und ein ewiges Leben. Amen.'], [350, 356, 'Der Bibeltext befindet sich in 1. Korinther 10, Vers 16.'], [357, 363, 'Der gesegnete Kelch. Amen.']];
  const l = (await R.gottesdienst({ ...t, gelesen: { 1: { deu3: 'Gottesdienst\n' } }, folien: [{ von: 0, bis: 2000, bild: 1 }], ist: [g(0, 200), g(1656, 1836)] }, sagt(z))).kapitel.filter(k => k.von > 200 && k.von < 1600).map(k => [k.art, k.titel]);
  a.deepEqual(l, [['Gebet', ''], ['Gebet', 'Glaubensbekenntnis'], ['Predigt', '1. Korinther 10, 16']]);
});
test('„Gruppenlied (Kinder)“ nennt, wer singt, keinen Titel (15.04.2022)', () => { a.equal(S.deute('Gruppenlied (Kinder)').titel, ''); a.equal(S.deute('Gruppenlied (Kinder)').sicher, false); a.equal(S.deute('Gruppenlied (Kinder)').kat, 'Kinderchor'); a.equal(S.deute('Gruppenlied (Frauen)').kat, 'Gruppenlied'); });
test('Nummer in beiden Büchern: die Stelle im Gottesdienst entscheidet, unsicher (10.04.2022)', () => {
  const V = require('../pruefer/schnell.js').buch('GL 611: Erstes\nGB 611: Zweites'), g = (von, bis) => ({ von, bis, kat: K.GESANG, art: K.GESANG, titel: '' }), l = [g(0, 82), g(360, 560), { von: 570, bis: 600, kat: 'Begrüßung/Einleitung', art: 'Begrüßung' }, g(610, 700), { von: 720, bis: 2000, kat: 'Predigt', art: 'Predigt' }, g(2010, 2100), g(2200, 2300)], t = [330, 602, 2003, 2150].map(x => [x, x + 5, '611']);
  a.deepEqual(Z.nachStelle(l, t, V).map(k => (k.titel || '') + (k.unsicher ? '?' : '')), ['', 'GL 611: Erstes?', '', 'GB 611: Zweites?', '', 'GB 611: Zweites?', '']);
});
test('Lässt sich eine Stelle nicht hören, bricht der Durchlauf nicht ab', async () => { const log = console.log; console.log = () => {}; try { a.deepEqual(await Z.versuche('/gibt/es/nicht.flac', 0, 5, 'de', 'gut', '/gibt/es/nicht'), []); } finally { console.log = log; } });
test('Fehlt bei der angesagten Nummer das Buch, wird die ganze Ansage gehört; mit Buch ist es sicher', async () => {
  const V = require('../pruefer/schnell.js').buch('GL 330: Erstes\nGB 330: Zweites'), g = (von, bis) => ({ von, bis, kat: K.GESANG, art: K.GESANG, titel: '' }), l = [g(0, 82), g(360, 560), { von: 570, bis: 600, kat: 'Begrüßung/Einleitung', art: 'Begrüßung' }], t = [[330, 340, '330']], stellen = [], hoere = satz => async (a, b) => { stellen.push([a, b]); return satz ? [[310, 325, satz]] : []; };
  const f = async satz => Z.nachStelle(l, await Z.ansagenHoeren(l, t, hoere(satz)), V)[1]; const x = await f('Aus dem Gesangbuch die Nummer 330.'); a.deepEqual([x.titel, x.unsicher], ['GB 330: Zweites', false]); a.deepEqual(stellen, [[302, 361]]);
  const y = await f(''); a.deepEqual([y.titel, y.unsicher], ['GL 330: Erstes', true]); // nichts Neues gehört: nach der Stelle
});
test('Abgekürzte Bibelbücher auf der Folie (03.04.2022)', () => {
  a.equal(R.bibelstelle(['Apostelgesch. 8, 26-38 }']), 'Apostelgeschichte 8, 26-38'); a.equal(R.bibelstelle(['1. Kor. 10, 16']), '1. Korinther 10, 16'); a.equal(R.bibelstelle(['Johannes 3, 16']), 'Johannes 3, 16'); a.equal(R.bibelstelle(['Wort. 3, 16']), '');
});
test('Donnerstag ganz ohne Folien: lange Reden sind Predigten (31.03.2022)', async () => {
  const t = bau(['lied', 200], ['still', 8], ['rede', 1400], ['still', 8], ['lied', 180], ['still', 8], ['rede', 200], ['still', 8]), g = (von, bis, titel) => ({ von, bis, kat: K.GESANG, art: K.GESANG, titel, quelle: 'ansage' }), f = async datum => (await R.gottesdienst({ ...t, datum, gelesen: { 1: { deu3: 'Gottesdienst\n' } }, folien: [{ von: 0, bis: 2000, bild: 1 }], ist: [g(0, 200, ''), g(1616, 1796, 'GB 463: X')] }, sagt([]))).kapitel.find(k => k.bis - k.von > 1000).kat;
  a.equal(await f('2022-03-31'), 'Predigt'); a.equal(await f('2022-04-03'), 'Berichte/Beiträge');
});
test('Zählt der Prediger nach der Bibelfolie weiter („Viertens“), ist es noch dieselbe Predigt (17.03.2022)', async () => {
  const t = bau(['lied', 100], ['still', 10], ['rede', 885], ['still', 1.2], ['rede', 255], ['still', 12], ['lied', 140], ['still', 5]), f = async satz => (await R.gottesdienst({ ...t, folien: [{ von: 0, bis: 105, bild: 1 }, { von: 105, bis: 994, bild: 2 }, { von: 994, bis: 1420, bild: 1 }], gelesen: { 1: { deu6: 'Gottesdienst' }, 2: { deu6: 'Matthäus 26, 47-56\n47Und als er noch redete' } }, ist: [{ von: 0, bis: 100, kat: K.GESANG, titel: 'A' }, { von: 1263, bis: 1403, kat: K.GESANG, titel: 'B' }] }, async (a, e) => [[a, e, satz]])).kapitel.filter(k => k.von > 101 && k.bis < 1260).map(k => k.kat);
  const ja = await f('Viertens, da verließen ihn alle Jünger und flohen.'), nein = await f('Ich grüße euch herzlich aus der Gemeinde.');
  a.deepEqual(ja, ['Predigt']); a.equal(nein.length, 2, 'ohne Aufzählung bleibt es getrennt');
});
test('Angesagte Nummern: Zahlwörter, Strophen dahinter und eine Vermeldung dazwischen (03.03.2022)', () => {
  for (const [w, n] of [['Siebenundzwanzig', 27], ['dreihundertdreißig', 330], ['eintausendfünfundvierzig', 1045], ['zweihundertdreiundachtzig', 283], ['hundertneunundvierzig', 149], ['tausendzweihundertvierundvierzig', 1244]]) a.equal(Z.zahlwort(w), n, w);
  for (const w of ['zwanzig', 'hundert', 'wunderbar', 'Jahrhundert', 'tausendmal', 'Liederschatz', 'Verbundene', 'undzwanzig']) a.ok(!Z.zahlwort(w), w);
  a.deepEqual(Z.nummernIn('Nummer 321, die Strophen 1, 2 und 4.'), [321]); a.deepEqual(Z.nummernIn('aus dem Lied 82, die Verse 10 bis 13'), [82]); a.deepEqual(Z.nummernIn('Johannes 18, 1-27, Psalm 103,17'), [18]); a.deepEqual(Z.nummernIn('649 im Liederschatz. 649'), [649, 649]);
  for (const [s, da] of [['649 im Niederschatz.', true], ['Im Widerschatz 649', true], ['Liederschatz', true], ['Lieder Schatz 12', true], ['einen wie großen Schatz der liebe Gott gegeben hat', false], ['großer Schatz', false], ['die Schatzkammer', false]]) a.equal(S.SCHATZ.test(s), da, s);
  const V = new Map([['GL 27', 'A'], ['GB 27', 'B'], ['GB 321', 'C'], ['GL 1045', 'D']]), g = (von, bis) => ({ von, bis, kat: K.GESANG, art: K.GESANG, titel: '', unsicher: true }), l = [g(70, 146), g(180, 373), { von: 400, bis: 1500, kat: 'Predigt', titel: '' }, { von: 1500, bis: 1600, kat: 'Gebet/Abschluss', titel: '' }, g(1610, 1700), { ...g(1710, 1800), titel: 'X' }, { von: 1802, bis: 2100, kat: 'Berichte/Beiträge', titel: '' }, g(2103, 2250)];
  const x = Z.nachStelle(l, [[152, 178, 'Siebenundzwanzig, im Liederschatz, siebenundzwanzig.'], [1590, 1608, 'aus dem Lied unter der Nummer 321, die Strophen 1, 2 und 4.'], [1801, 1829, '1045. Im Liederschatz 1045. Ganz kurz, bevor wir noch das Lied singen, eine kurze Vermeldung.']], V);
  a.deepEqual([1, 4, 7].map(i => [x[i].titel, !!x[i].unsicher]), [['GL 27: A', false], ['GB 321: C (Str. 1-2, 4)', true], ['GL 1045: D', false]]);
});
test('Buch mit Zahl ohne Punkt, „vermelden“ und eine Liedansage unter wechselnden Folien (27.02.2022)', async () => {
  a.deepEqual(R.bibelfolie({ deubalken: '1 Korinther 13' }, { kat: 'Predigt', titel: '1 Korinther 13' }), { titel: '1. Korinther 13' }); a.deepEqual(R.bibelfolie({}, { kat: 'Predigt', titel: 'Psalm 23' }), { titel: 'Psalm 23' });
  const x = R.deuteGehoertes({ von: 0, bis: 282, kat: 'Berichte/Beiträge', art: 'Berichte/Beiträge', titel: '', unsicher: true }, 'Ja, bevor wir noch ein Lied singen, wollte ich noch ein paar Sachen vermelden.'); a.deepEqual([x.titel, !!x.unsicher], ['Grüße und Bekanntmachungen', false]);
  const g = async s => (await R.nachhoeren([{ von: 0, bis: 61, kat: 'Gedichte/Anspiele', art: 'Gedichte', titel: 'Gedichte', unsicher: true, kritisch: true }], async () => [[0, 29, s]])).length;
  a.equal(await g('799. Das Lied Nummer 799. Wir singen die ersten zwei Verse und den letzten.'), 0); a.equal(await g('Ein Gedicht: Wir singen dir ein neues Lied, der Vers beginnt.'), 1);
});
test('Lied am Ende des Schlussgebets wird ein eigenes Kapitel (15.04., 31.03., 27.02.2022)', async () => {
  const t = bau(['lied', 200], ['still', 8], ['rede', 260], ['still', 4], ['rede', 4], ['still', 4], ['lied', 60], ['still', 4]), V = S.buch('GB 21: Höchster Gott, wir danken dir\nGB 139: Kein Tröpflein Bluts war dir zu teuer\nGB 127: Christe, du Lamm Gottes'), l = [{ von: 0, bis: 200, kat: K.GESANG, art: K.GESANG, titel: 'A' }, { von: 208, bis: 540, kat: 'Gebet/Abschluss', art: 'Gebet', titel: 'Schlussgebet, Vaterunser und Segen' }];
  const f = async x => { const r = await Z.schlusslied(l, async () => x, t, V); return r.length === 2 ? 'gleich' : [r[1].bis, Math.floor(r[2].von), r[2].titel.split(':')[0], r[2].unsicher]; }, amen = [[455, 463, 'Tausendmal sei dir, liebster Jesu, dank dafür.'], [463, 467, 'In Jesu Namen. Amen.']];
  const a1 = await f([...amen, [472, 475, '21, Vers 3.'], [480, 490, 'Gib uns, eh wir gehn nach Haus, deinen väterlichen Segen.'], [490, 500, 'Breite deine Hände aus, leite uns auf deinen Wegen.']]); a.deepEqual(a1.slice(2), ['GB 21', false]); a.ok(a1[0] >= 463 && a1[0] <= 470 && a1[1] >= 478 && a1[1] <= 481, String(a1));
  a.deepEqual((await f([...amen, [472, 475, '139'], [480, 490, 'Kein Tröpflein Blut war dir zu teuer,'], [490, 500, 'du gabst es willig für mich her.']])).slice(2), ['GB 139', false]);
  a.deepEqual((await f([...amen, [472, 475, '127'], [480, 500, 'Unverständlich gesungen.']])).slice(2), ['GB 127', true], 'nur die Nummer: unsicher');
  a.equal(await f([...amen, [468, 470, 'Amen. Amen.']]), 'gleich'); a.equal(await f([...amen, [480, 500, 'Dann allen einen gesegneten Heimweg.']]), 'gleich'); a.equal(await f([]), 'gleich');
});
test('„Vers 3 und 4“, „von Meldung“ mit Geburtstagskindern und GB 21 halb verstanden (30.01.2022)', () => {
  const p = t => R.deuteGehoertes({ von: 0, bis: 1300, kat: 'Predigt', art: 'Predigt', titel: '', unsicher: true }, t).titel; a.equal(p('Den Abschnitt lesen wir aus Römerbrief Kapitel 6, Vers 3 und 4.'), 'Römer 6, 3-4'); a.equal(p('Römerbrief Kapitel 6, Vers 3 und 14.'), 'Römer 6, 3');
  const x = R.deuteGehoertes({ von: 0, bis: 84, kat: 'Berichte/Beiträge', art: 'Berichte/Beiträge', titel: '', unsicher: true }, 'Wir hören erst mal von Meldung. Wollte ich noch kurz die Geburtstagskinder nennen.'); a.deepEqual([x.titel, !!x.unsicher], ['Grüße und Bekanntmachungen', false]);
  const v = R.schlussvers({ von: 6309, bis: 6350, kat: K.GESANG, art: K.GESANG, titel: '', unsicher: true, quelle: 'keine' }, [[6336, 6345, 'Segen gehen Gott gesegnet auferstehen']]); a.deepEqual([v.titel.slice(0, 5), v.unsicher], ['GB 21', false]);
});
test('„Dass wir getauft sind“ in der Predigt ist keine Taufe (05.12.2021)', async () => {
  const f = async t => (await R.nachhoeren([{ von: 685, bis: 1363, kat: 'Berichte/Beiträge', art: 'Berichte/Beiträge', titel: '', unsicher: true }], async (x, y) => [[x, y, t]], {}))[0].art; a.notEqual(await f('Das allein macht uns noch nicht zu wahren Jüngern Christi, dass wir getauft sind, dass wir die Predigt hören.'), 'Taufe');
});
test('„2.Kö 13, 21 - 22“ und die frühe Ansage „wir hören ein Chorlied“ (14.11.2021)', () => {
  const b = t => R.bibelstelle([t]); a.equal(b('| 6,\n2 2.Kö 13, 21 - 22\n'), '2. Könige 13, 21-22'); a.equal(b('1 Kor 13, 1-3'), '1. Korinther 13, 1-3'); a.equal(b('1 Uhr 13, 5-6'), ''); a.equal(b('2 Personen 3, 4-5'), '');
  const k = (vor, t) => S.kapitel([{ von: 585, bis: 849 }], { folien: [] }, new Map(), [[585 - vor, 585 - vor + 3, t]], new Map(), [])[0].kat; a.equal(k(51, 'Setzet euch, wir hören ein Chorlied.'), 'Chorlied'); a.equal(k(80, 'Wir hören ein Chorlied.'), 'Weitere Lieder');
});

test('Titel ohne Nummer in den sicheren Titeln der App nachschlagen', () => {
  const k = (kat, titel, x = {}) => ({ kat, titel, ...x }), liste = S.liedliste([k('Chorlied', 'Leise rauscht der alte Brunnen'), k('Gruppenlied', 'Leise rauscht der alte Brunnen'), k('Kinderchor', 'Bunte Vögel ziehen weiter'), k('Chorlied', 'Vielleicht verhört', { unsicher: true }), k(K.GESANG, 'GB 7: Mit Nummer'), k('Orchester', 'Orchester'), k('Predigt', 'Johannes 3, 16')]);
  a.deepEqual(liste, ['Leise rauscht der alte Brunnen', 'Bunte Vögel ziehen weiter']);
  const lied = (x = {}) => ({ von: 100, bis: 250, kat: 'Gruppenlied', art: 'Gruppenlied', titel: '', unsicher: true, quelle: 'folie', ...x }), f = (text, x) => { const r = Z.nachschlagen(lied(x), text, liste); return [r.titel, !!r.unsicher, r.kat]; };
  a.deepEqual(f([[80, 90, 'Wir hören jetzt das Lied Leise rauscht der alte Brunnen']]), ['Leise rauscht der alte Brunnen', false, 'Gruppenlied']); // angesagt; die Art bleibt
  a.deepEqual(f([[80, 90, 'Leise rauscht der alte Brunnen']], { quelle: 'keine' }), ['Leise rauscht der alte Brunnen', true, 'Gruppenlied']); // Art nicht belegt
  a.deepEqual(f([[104, 110, 'bunte Vögel ziehen heut']]), ['Bunte Vögel ziehen weiter', true, 'Gruppenlied']); // nur gesungen
  a.deepEqual(f([[104, 110, 'der Vögel ziehen viele']]), ['', true, 'Gruppenlied']); // zu wenig
  a.deepEqual(f([[104, 110, 'Am Morgen singen wir ein Lied']].concat([[120, 130, 'und weiter geht es durch das Land mit frohem Schritt']], [[180, 190, 'bunte Vögel ziehen weiter']])), ['', true, 'Gruppenlied']); // mitten im Lied, der Anfang heißt anders
  a.deepEqual(f([[80, 90, 'Leise rauscht der alte Brunnen']], { titel: 'Von der Folie', unsicher: false }), ['Von der Folie', false, 'Gruppenlied']); a.deepEqual(f([[80, 90, 'Leise rauscht der alte Brunnen']], { kat: K.GESANG }), ['', true, K.GESANG]);
});

test('Aus dem Vergleich der fünf neuesten: Eröffnung, Gruß statt Predigt, halber Titel', async () => {
  const b = Array.from({ length: 700 * S.JE }, (_, i) => { const s = i / S.JE; return [140, 180].some(x => s >= x - 2 && s < x) ? 90 : 40; }), ton = { b, stet: b.map(() => 0) }, k = { von: 100, bis: 270, kat: 'Gebet/Abschluss', art: 'Gebet', titel: '' };
  const kurz = l => l.map(x => [x.art, x.titel]);
  const l = R.eroeffnung(k, [[100, 105, 'Wir hören den Eingangspsalm aus Kapitel 80, ein paar Verse.'], [106, 120, 'Herr Gott, wie lange willst du zürnen?'], [130, 138, 'Lass dein Angesicht leuchten. Amen.'], [140, 150, 'Deine Gnade ist es, dass wir hier sind.'], [170, 178, 'Darum bitten wir dich. Amen.'], [180, 190, 'Wir glauben an Gott, den Vater'], [255, 262, 'Amen.']], ton, '2025-12-07');
  a.deepEqual(kurz(l), [['Psalm', 'Psalm 80'], ['Gebet', ''], ['Gebet', 'Glaubensbekenntnis']]);
  const g = (t, bis = 400) => { const x = R.deuteGehoertes({ von: 0, bis, kat: 'Predigt', art: 'Predigt', titel: '' }, t); return [x.kat, x.titel]; };
  a.deepEqual(g('Das ist ein Gruß aus dem Propheten Jesaja, Kapitel 57, Vers 15.'), ['Berichte/Beiträge', 'Grüße und Bekanntmachungen']); a.equal(g('Das ist ein Gruß aus dem Propheten Jesaja, Kapitel 57, Vers 15.', 1500)[0], 'Predigt');
  const f = async (sechs, drei) => (await S.liesBild(async (s, x) => s !== 'deu' || x === 'balken' ? '' : x === '6' ? sechs : drei, new Map())).titel;
  a.equal(await f('Chorlied: Leise, alter Brunnen rauscht a', 'Chorlied: Leise'), 'Leise, alter Brunnen rauscht'); a.equal(await f('Chorlied: Es kommt der Tag Mile', 'Chorlied: Es kommt der Tag'), 'Es kommt der Tag');
});
