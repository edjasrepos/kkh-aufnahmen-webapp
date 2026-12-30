// Gesamtdatei: alle Angaben je Eintrag, Audiofelder bleiben erhalten, Tabelle für Excel
const test = require('node:test'), a = require('node:assert/strict'), { baue, liedtitel } = require('../laptop/gesamt.js');
test('Gesamtdatei: vollständig, sortiert, audio bleibt, CSV sicher', () => {
  const k = { id: 'a5', t: 5, von: 7, bis: 65, art: 'Chorlied', kat: 'Chorlied', titel: 'A; "B"', notiz: '=1+1', unsicher: true, hand: true };
  const stand = { videos: [{ id: 'BBBBBBBBBBB', datum: '2020-02-02', titel: 'Zwei', dauer: 100, kapitel: [k] }, { id: 'AAAAAAAAAAA', datum: '2020-01-01', titel: 'Eins', dauer: 0, kapitel: [] }], ohne: [{ id: 'CCCCCCCCCCC', datum: '2020-03-03', titel: 'Drei' }] };
  const x = baue(stand, { gottesdienste: [{ video: 'BBBBBBBBBBB', audio: { datei: 'zwei.mp3', versatz: -3 } }] }), j = JSON.parse(x.json).gottesdienste;
  a.deepEqual(x.zahl, [3, 1]); a.deepEqual(j.map(g => g.video[0]), ['A', 'B', 'C']); a.deepEqual(j[1].eintraege[0], { ...k, beginn: '0:07', ende: '1:05' }); a.deepEqual(j[1].audio, { datei: 'zwei.mp3', versatz: -3 }); a.deepEqual(j[0].audio, { datei: '', versatz: 0 });
  a.ok(x.csv.includes('2020-02-02;0:07;1:05;Chorlied;Chorlied;"A; ""B""";\'=1+1;ja;ja;')); a.ok(x.csv.includes('zwei.mp3'));
  a.ok(x.csv.includes('zwei.mp3;\'-3;1:40')); a.equal(JSON.parse(baue(stand, { gottesdienste: [{ video: 'AAAAAAAAAAA', dauer: 77 }, { video: 'BBBBBBBBBBB', dauer: 5 }] }).json).gottesdienste.map(g => g.dauer).join(), '77,100,0', 'Dauer bleibt, die App geht vor');
  a.equal(baue(stand, JSON.parse(x.json)).json, x.json, 'gleicher Stand, gleiche Datei');
});
test('Lieder ohne Nummer: nur sichere, je Gruppe einmal, häufigste Schreibweise', () => {
  const k = (kat, titel, mehr) => ({ kat, art: kat, titel, ...mehr }), stand = { videos: [
    { datum: '2020-02-02', kapitel: [k('Gruppenlied', 'Muster, lied!'), k('Gruppenlied', 'Falsch gehört', { unsicher: true }), k('Orchester', ''), k('Predigt', 'Johannes 3, 16'), k('Gemeinsamer Gesang', 'GB 1: Mit Nummer'), k('Gemeinsamer Gesang', 'Ohne Nummer')] },
    { datum: '2020-03-03', kapitel: [k('Gruppenlied', 'Musterlied'), k('Gruppenlied', 'Muster Lied'), k('Chorlied', 'Muster Lied'), k('Chorlied', 'Chorlied')] }, { datum: '2020-01-01', kapitel: [k('Gruppenlied', 'Muster Lied'), k('Kinderchor', 'Песня')] }], ohne: [] }, x = liedtitel(stand);
  a.deepEqual(x.text.trim().split('\n').slice(-6), ['', 'Chorlied: Muster Lied | 1-mal, zuletzt 03.03.2020', 'Gruppenlied: Muster Lied | 3-mal, zuletzt 03.03.2020', 'Gruppenlied: Musterlied | 1-mal, zuletzt 03.03.2020', 'Kinderchor: Песня | 1-mal, zuletzt 01.01.2020', 'Gemeinsamer Gesang: Ohne Nummer | 1-mal, zuletzt 02.02.2020']);
  a.equal(x.zahl, 5);
});
