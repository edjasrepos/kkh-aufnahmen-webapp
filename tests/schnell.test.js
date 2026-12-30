// Schneller erster Lauf: Lieder aus Lautstärke und Folien, mit nachgebildeten Pegelwerten (hohe Zahl = leise).
const test = require('node:test'), a = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), S = require('../pruefer/schnell.js'), U = require('../pruefer/umschlag.js'), K = require('../kern.js');
const teil = (art, s) => Array.from({ length: Math.round(s * S.JE) }, (_, i) => ({ still: [72, 0], lied: [25 + i % 3, .75], vorspiel: [42 + i % 4, .75], rede: [i % 14 < 5 ? 52 : 30 + i % 5, .3] })[art]);
const bau = (...l) => { const w = l.flatMap(([a, s]) => teil(a, s)); return { b: w.map(x => x[0]), stet: w.map(x => x[1]) }; };
const nah = (x, y, um = 1) => a.ok(Math.abs(x - y) <= um, x + ' statt ' + y), V = S.buch('GL 291: Großer Gott\nGB 20: Nun danket\n# Rest\nПеснь возрождения 12: Слава\nGL 7: Eins\nGB 7: Zwei');

test('Beginn mit dem Vorspiel, nicht erst mit dem Gesang; keine lange Ruhe', () => {
  const l = S.lieder(bau(['rede', 60], ['still', 9], ['vorspiel', 14], ['still', 2], ['lied', 120], ['still', 10], ['rede', 90])); a.equal(l.length, 1); nah(l[0].von, 69); a.ok(l[0].von <= 69); nah(l[0].bis, 205); a.ok(l[0].bis >= 205);
});
test('Vorspiel direkt nach der Ansage, Rede direkt nach dem Lied', () => { const l = S.lieder(bau(['rede', 60], ['vorspiel', 12], ['lied', 100], ['rede', 60])); a.equal(l.length, 1); nah(l[0].von, 60, 2); nah(l[0].bis, 172, 3); });
test('Strophenpausen und Nachspiel gehören dazu, ein Räuspern nicht', () => {
  let l = S.lieder(bau(['rede', 60], ['still', 5], ['lied', 50], ['still', 4], ['lied', 50], ['still', 5], ['vorspiel', 10], ['still', 12], ['rede', 60])); a.equal(l.length, 1); nah(l[0].von, 65); nah(l[0].bis, 184);
  l = S.lieder(bau(['rede', 60], ['still', 4], ['vorspiel', 1], ['still', 4], ['lied', 60], ['still', 4], ['vorspiel', 1], ['still', 20], ['rede', 60])); a.equal(l.length, 1); nah(l[0].von, 69); nah(l[0].bis, 129);
});
test('Zwei Lieder: lange Pause trennt, kurze nur mit neuer Folie', () => {
  a.equal(S.lieder(bau(['lied', 90], ['still', 12], ['lied', 90])).length, 2); const b = bau(['still', 5], ['lied', 90], ['still', 4], ['lied', 90], ['still', 9]); a.equal(S.lieder(b).length, 1);
  const l = S.lieder(b, [{ von: 0, bis: 105, lied: 'x 1' }, { von: 105, bis: 200, lied: 'x 2' }]); a.equal(l.length, 2); nah(l[0].bis, 95); nah(l[1].von, 99); a.ok(l[0].bis <= l[1].von);
});
test('Rede, Stille und leere Aufnahmen ergeben kein Lied', () => { a.deepEqual(S.lieder(bau(['rede', 400])), []); a.deepEqual(S.lieder(bau()), []); });
test('Ton wird zu Pegelwerten, egal wie er zerteilt ist', () => { const p = Buffer.alloc(64000); for (let i = 0; i < 32000; i++) p.writeInt16LE(i < 16000 ? 3277 : 0, i * 2); const x = S.klang([p]).b; a.equal(x.length, 40); a.equal(x[0], 20); a.ok(x[39] > 90); a.deepEqual(S.klang([p.subarray(0, 777), p.subarray(777, 5000), p.subarray(5000)]).b, x); });
test('Stehende Töne sind Musik, gleitende Rede', () => {
  const klang = f => { const p = Buffer.alloc(16000 * 20 * 2); let w = 0; for (let i = 0; i < p.length / 2; i++) { w += 2 * Math.PI * f(i / 16000) / 16000; p.writeInt16LE(Math.round(4000 * (Math.sin(w) + .5 * Math.sin(2 * w) + .3 * Math.sin(3 * w))), i * 2); } return S.deutlich(S.klang([p])).punkte.slice(2, -2).map(x => x > 0 ? 'M' : 'R').join(''); };
  a.match(klang(t => [220, 262, 330, 294][Math.floor(t) % 4]), /^M+$/); a.match(klang(t => 220 + 80 * Math.sin(t * 9)), /^R+$/);
});
test('Folien deuten', () => {
  const d = (t, n = 3) => { const x = S.deute(t, V); return x && [x.kat, x.titel, x.sicher].slice(0, n); };
  a.deepEqual(d('Gemeinsamer Gesang\nGL 291\nStrophen 1-3'), ['Gemeinsamer Gesang', 'GL 291: Großer Gott', true]); a.deepEqual(d('\\\nLiederschatz 291\nN'), ['Gemeinsamer Gesang', 'GL 291: Großer Gott', true]); a.deepEqual(d('Wolga Gesan\ngbuch 20, 1+2'), ['Gemeinsamer Gesang', 'GB 20: Nun danket (Str. 1-2)', true]); a.equal(d('Wolga Gesangbuch 20, 1-3+7')[1], 'GB 20: Nun danket (Str. 1-3, 7)'); a.equal(d('Wolga Gesangbuch 20, 4')[1], 'GB 20: Nun danket (Str. 4)'); a.deepEqual(d('EZ\nGruppenlied'), ['Gruppenlied', '', false]); a.equal(d('Gottesdienst\n08.01.2023'), null); a.deepEqual(d('6B 20'), ['Gemeinsamer Gesang', 'GB 20: Nun danket', true]); a.deepEqual(d('GL 999'), ['Gemeinsamer Gesang', 'GL 999', false]); a.deepEqual(d('Песнь возрождения № 12'), ['Gemeinsamer Gesang', 'Песнь возрождения 12: Слава', true]);
  a.deepEqual(d('Chorlied\n„Erfundener Titel“'), ['Chorlied', 'Erfundener Titel', true]); a.deepEqual(d('Gruppenlied: Noch ein Titel'), ['Gruppenlied', 'Noch ein Titel', true]); a.deepEqual(d('Jungschar Lied\nDritter Titel', 2), ['Kinderchor', 'Dritter Titel']); a.deepEqual(d('Johannes 3, 16-18', 2), ['Predigt', 'Johannes 3, 16-18']); a.equal(d('Klosterkirche Hennef'), null); a.equal(d(''), null);
});
test('Folien lesen: Russisch und Titel vor einem Foto', async () => {
  const lies = x => async (s, n) => x[s + n] || ''; a.equal((await S.liesBild(lies({ deu6: 'TlecHb BO3PoxXAeHun 12', rus6: 'Песнь возрождения 12' }), V)).titel, 'Песнь возрождения 12: Слава');
  a.equal((await S.liesBild(lies({ deu6: 'x7 Gruppenlied', deu3: 'Gruppenlied: Noch ein Titel' }), V)).titel, 'Noch ein Titel'); a.equal((await S.liesBild(lies({ deu6: 'Gruppenlied', deu3: '' }), V)).kat, 'Gruppenlied'); a.equal(await S.liesBild(lies({}), V), null);
});
test('Lied, Folie und Ansage zusammen', () => {
  const F = { folien: [{ nr: 1, von: 0, bis: 100, bild: 1 }, { nr: 2, von: 100, bis: 300, bild: 21 }] }, je = new Map([[1, S.deute('GL 291', V)], [21, S.deute('Chorlied: Erfunden', V)]]); a.deepEqual(S.folge(F, je).map(x => !!x.lied), [true, true]);
  const x = (von, bis) => ({ von, bis, ton: von, aus: bis }), l = S.kapitel([x(20, 90), x(110, 280), x(400, 500)], F, je, [[5, 15, 'Wir singen das Lied 20']], V); a.deepEqual(l.map(k => [k.kat, k.titel, !!k.unsicher]), [['Gemeinsamer Gesang', 'GB 20: Nun danket', true], ['Chorlied', 'Erfunden', false], ['Weitere Lieder', '', true]]); // die erste Folie war vom letzten Mal
  const g = t => { const x = S.ansage(t, V); return x && [x.kat, x.titel]; }; a.deepEqual(g('Amen. Wir hören jetzt ein Gruppenlied. Amen.'), ['Gruppenlied', '']); a.deepEqual(g('291 im Liederschatz. 291.'), ['Gemeinsamer Gesang', 'GL 291: Großer Gott']); a.deepEqual(g('Die 12 im Russischen.'), ['Gemeinsamer Gesang', 'Песнь возрождения 12: Слава']); a.deepEqual(g('Nummer 7.'), ['Gemeinsamer Gesang', '']); a.deepEqual(g('Der Chor singt, danach hören wir'), null); a.equal(g('Johannes 3, 16-18. Amen.'), null); a.deepEqual(g('Nun hören wir den Chor, danach 291 im Liederschatz'), ['Gemeinsamer Gesang', 'GL 291: Großer Gott']);
});
test('Titel aus den ersten Worten, nichts Erfundenes', () => {
  const t = [[10, 14, 'Amen.'], [15, 40, 'Eins zwei drei vier fünf, sechs sieben acht neun zehn, elf zwölf dreizehn vierzehn'], [50, 60, 'Danach etwas']]; a.equal(S.anfangsworte(t, 12, 200), 'Eins zwei drei vier fünf, sechs sieben acht neun zehn'); const e = [[12, 20, 'Immer derselbe erfundene Satz'], [300, 310, 'Immer derselbe erfundene Satz']]; a.equal(S.anfangsworte(e, 12, 200), '');
});
test('Vergleich zählt nur, was „Nur Lieder“ zeigt', () => {
  const soll = [{ von: '1:00', bis: '3:00', kat: 'Chorlied', titel: 'Eins' }, { von: '4:00', bis: '6:00', kat: 'Gemeinsamer Gesang', titel: 'GL 7: Eins' }, { von: '7:00', bis: '9:00', kat: 'Gruppenlied', titel: 'Zwei' }, { von: '10:00', bis: '30:00', kat: 'Predigt', titel: '' }];
  const { zahlen: z } = S.vergleiche([{ von: 70, bis: 180, kat: 'Chorlied', titel: 'Eins', quelle: 'folie' }, { von: 240, bis: 360, kat: 'Weitere Lieder', titel: '', unsicher: true }, { von: 700, bis: 800, kat: 'Weitere Lieder', titel: '' }], soll);
  a.deepEqual([z.lieder, z.gefunden, z.vorspielWeg, z.ruheDavor, z.endeWeg, z.titelGleich, z.zuviel, z.gemeinsamDrin], [2, 1, 1, 0, 0, 1, 1, 1]); a.equal(S.summe([z, z]).lieder, 4);
});
const hat = p => !spawnSync(p, ['--version']).error;
test('ganzer Test bei GitHub: liest nur, verrät nichts', { skip: hat('ffmpeg') && hat('tesseract') ? false : 'ffmpeg oder tesseract fehlt' }, t => {
  const w = fs.mkdtempSync(path.join(os.tmpdir(), 'kkh-sn-')), p = (...x) => path.join(w, ...x), ID = 'to220221002'; t.after(() => fs.rmSync(w, { recursive: true, force: true })); for (const d of ['s3', 'e/bilder', 'tmp']) fs.mkdirSync(p(d), { recursive: true });
  const leg = (n, b) => fs.writeFileSync(p('s3', n.replace(/\//g, '~')), b), json = (n, x) => fs.writeFileSync(p('e', n), JSON.stringify(x)); a.equal(spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', "aevalsrc='if(lt(t,10),0,if(lt(t,100),0.1*sin(2*PI*440*t),0))':d=120:s=48000", '-c:a', 'aac', p('ton.m4a')]).status, 0);
  json('folien.json', { folien: [{ nr: 1, von: 0, bis: 5, bild: 1 }, { nr: 2, von: 5, bis: 120, bild: 2 }] }); json('text.json', { teile: [], fertig: [], stellen: [] });
  const bild = spawnSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'color=c=white:s=960x540', '-vf', "drawtext=text='Chorlied\\: Morgenstern':fontsize=60:x=60:y=200", '-frames:v', '1', p('e/bilder/00002.jpg')]).status === 0;
  a.equal(spawnSync('tar', ['-czf', p('s3', 'kkh-eingang~arbeit~' + ID + '~ergebnis.tgz'), '-C', p('e'), '.']).status, 0); leg('kkh-eingang/arbeit/' + ID + '/eingetragen.json', JSON.stringify({ gottesdienste: [{ kapitel: [{ von: '0:10', bis: '1:40', kat: 'Chorlied', titel: 'Morgenstern' }] }] })); leg(K.tonDatei(ID), fs.readFileSync(p('ton.m4a')));
  const code = K.neuerCode(), mein = K.neuerCode(), vorher = fs.readdirSync(p('s3')); fs.writeFileSync(p('v.txt'), U.verschliesse({ text: 'GL 291: Großer Gott' }, U.adresse(code)));
  fs.writeFileSync(p('netz.js'), `const fs=require('fs'),d=${JSON.stringify(p('s3') + '/')};globalThis.fetch=async(u,o={})=>{const x=new URL(u);if(x.host==='api.github.com')return new Response(fs.readFileSync(${JSON.stringify(p('v.txt'))}));if(x.searchParams.get('list-type')){return new Response('<L>'+fs.readdirSync(d).filter(n=>n.startsWith('kkh-eingang~')).map(n=>'<Contents><Key>'+n.slice(12).replace(/~/g,'/')+'</Key><LastModified>2026-12-29T10:00:00Z</LastModified><Size>1</Size></Contents>').join('')+'</L>');}const f=d+x.pathname.slice(1).replace(/\\//g,'~');if(o.method==='DELETE')throw new Error('darf nicht löschen');if(o.method==='PUT'){fs.writeFileSync(f,o.body);return new Response('');}return fs.existsSync(f)?new Response(fs.readFileSync(f)):new Response('',{status:404});};`);
  const los = (x, ...arg) => { const r = spawnSync(process.execPath, ['-r', p('netz.js'), path.join(__dirname, '../pruefer/schnell.js'), 'test', ...arg], { encoding: 'utf8', env: { ...process.env, RUNNER_TEMP: p('tmp'), REPO: 'x/y', GITHUB_TOKEN: 't', R2_KONTO: 'konto', R2_SCHLUESSEL_ID: 'a', R2_SCHLUESSEL: 'b', ZUGANGSCODE: code, AUFTRAG: '', ...x } }); return { code: r.status, aus: r.stdout + r.stderr }; };
  let r = los({}); a.equal(r.code, 0, r.aus); a.match(r.aus, /\ngefunden: 1\n/); a.match(r.aus, /zu spät: 0\n/); if (bild) a.match(r.aus, /Titel gleich: 1\n/); a.deepEqual(fs.readdirSync(p('s3')), vorher, 'ohne Auftrag wird nichts geschrieben'); a.ok(!/221002|Morgenstern|konto|0:10/.test(r.aus)); a.deepEqual(fs.readdirSync(p('tmp')), []);
  r = los({ AUFTRAG: U.verschliesse({ offenAn: U.adresse(mein) }, U.adresse(code)) }); a.equal(r.code, 0, r.aus); a.match(U.oeffne(/VERSCHLOSSEN (\S+)/.exec(r.aus)[1], mein).url, /probe\/schnell\.json/); a.equal(JSON.parse(fs.readFileSync(p('s3', 'kkh-eingang~probe~schnell.json')))[0].ist.length, 1); a.ok(!/221002|Morgenstern/.test(r.aus)); r = los({}, '99'); a.equal(r.code, 1); a.match(r.aus, /zwischen 1 und 20/);
});
test('Rest: grobe Kapitel zwischen den Liedern, immer unsicher, ohne Überschneidung', () => {
  const still = Array(3000).fill(false); for (let i = 0; i < 10; i++) still[i] = still[2999 - i] = true; const F = { folien: [{ von: 700, bis: 760, bild: 1 }] }, je = new Map([[1, { kat: 'Predigt', titel: 'Römer 8' }]]);
  const r = S.rest([{ von: 200, bis: 400 }, { von: 2500, bis: 2700 }], F, je, still, 3000); a.deepEqual(r.map(x => [x.von, x.bis, x.kat, x.titel]), [[10, 200, 'Begrüßung/Einleitung', ''], [400, 2500, 'Predigt', 'Römer 8'], [2700, 2990, 'Gebet/Abschluss', 'Schlussgebet, Vaterunser und Segen']]); a.ok(r.every(x => x.unsicher && K.KATEGORIEN.includes(x.kat)));
  a.deepEqual(S.rest([], F, je, Array(3000).fill(true), 3000), []); a.deepEqual(S.zeilen([{ von: 65, bis: 70, kat: 'Chorlied', titel: 'T' }]), [{ von: '1:05', bis: '1:10', kat: 'Chorlied', art: 'Chorlied', titel: 'T' }]);
});
test('Hören: erst der Anfang, die Ansage nur bei Bedarf, und nur solange Zeit ist', async () => {
  const V = S.buch('GL 84: Stille Nacht, heilige Nacht! Alles schläft'), F = { folien: [] }, l = [{ von: 100, bis: 300, ton: 100, aus: 300 }, { von: 400, bis: 600, ton: 400, aus: 600 }];
  const rufe = [], hoere = async (a, b) => { rufe.push([a, b]); return a < 300 && b > 105 ? [[105, 110, 'Stille Nacht, heilige Nacht, alles schläft, einsam wacht']] : []; };
  const r = await S.hoereLieder(l, F, new Map(), V, hoere); a.deepEqual(rufe, [[99, 128], [399, 428], [372, 401]]); a.equal(r.musik[0].kat, 'Gemeinsamer Gesang'); a.match(r.musik[0].titel, /^GL 84/); a.equal(r.musik[1].kat, 'Weitere Lieder');
  const g = await S.hoereLieder(l, F, new Map(), V, hoere, { text: r.text, gehoert: r.gehoert, ganz: true }); a.equal(g.mal, 2); a.deepEqual(rufe.slice(3), [[344, 373], [427, 456]]); a.equal(g.musik[1].kat, 'Orchester'); // lange gehört, kein Wort
  rufe.length = 0; const z = await S.hoereLieder(l, F, new Map(), V, hoere, { darf: () => false }); a.equal(rufe.length, 0); a.equal(z.musik.length, 2); a.ok(z.aus > 0);
});
test('Verzeichnis: wenige gleiche Worte reichen nicht', () => {
  const V = S.buch('GL 84: Stille Nacht, heilige Nacht! Alles schläft'); a.equal(S.ausVerzeichnis([[10, 15, 'Heilige Nacht, du bist so schön und still']], 10, 100, V), '');
});
test('Wechselnde Sprecher sind Gedichte, eine Rede ohne lange Pausen nicht', () => {
  const x = bau(...Array.from({ length: 5 }, () => [['rede', 20], ['still', 4]]).flat()), y = bau(['rede', 120]); a.equal(S.wechselnd({ b: x.b, grenze: 60 }, 0, 120), true); a.equal(S.wechselnd({ b: y.b, grenze: 60 }, 0, 120), false);
});
test('Folie: Text im dunkelroten Balken geht vor, Bibeltext mit „neues Lied“ ist kein Lied', async () => {
  const b = 960, h = 540, px = Buffer.alloc(b * h * 3, 200), male = (x0, y0, x1, y1, f) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) f.forEach((w, i) => { px[(y * b + x) * 3 + i] = w; }); };
  a.equal(S.balken(px, b, h).length, 0); male(0, 420, 590, 476, [90, 41, 45]); male(30, 435, 60, 460, [200, 160, 40]); const l = S.balken(px, b, h); a.equal(l.length, 1); a.match(l[0].subarray(0, 20).toString('latin1'), /^P5\n1810 208\n255\n/);
  const z = l[0].subarray(16), W = 1810; a.ok(z[(20 + 80) * W + 20 + 130] < 60); a.ok(z[(20 + 80) * W + 20 + 900] > 240); // Schrift dunkel, Balken weiß
  const V = S.buch('GL 510: Erfunden'), lies = x => async (s, n) => x[s + n] || '', d = await S.liesBild(lies({ deubalken: 'Liederschatz 510 |' }), V); a.equal(d.titel, 'GL 510: Erfunden');
  a.equal((await S.liesBild(lies({ deubalken: 'Gruppenlied: Wust ist es .', deu6: 'Gruppenlied: Wüst ist es' }), V)).titel, 'Wüst ist es'); a.equal((await S.liesBild(lies({ deubalken: 'Orchester: Lobe den Herren\n——' }), V)).titel, 'Lobe den Herren');
  a.equal(S.deute('Psalm 96, 1-10\n1Singet dem HERRN ein neues Lied; singet dem HERRN alle Welt!\n2Singet dem HERRN und lobet seinen Namen; verkündiget von Tag zu Tage sein Heil!\n3Erzählet unter den Heiden seine Ehre, unter allen Völkern seine Wunder. Denn der HERR ist groß')?.kat === 'Weitere Lieder', false);
});
test('Folie „Kinder“: Lieder sind Kinderlieder, Gesprochenes Kindergedichte', () => {
  const d = S.deute('Kinder'), F = { folien: [{ von: 90, bis: 600, bild: 1 }] }, je = new Map([[1, d]]); a.equal(d.kat, 'Kinderchor'); a.equal(S.deute('Kinder, gehorcht euren Eltern'), null); a.equal(S.folge(F, je)[0].lied, '');
  const l = S.kapitel([{ von: 100, bis: 300, ton: 100, aus: 300 }], F, je); a.equal(l[0].kat, 'Kinderchor'); const r = S.rest(l, F, je, Array(600).fill(false), 600); a.deepEqual(r.filter(x => x.von >= 300).map(x => x.titel), ['Kindergedichte']);
});
const PV = 'Песнь возрождения ', nummern = S.buch(['799: Eins', '877: Zwei', '87: Drei', '7: Vier', '99: Fünf', '8: Sechs'].map(x => PV + x).join('\n') + '\nGL 377: Morgen\nGL 977: Abend\nGL 24: Mittag\nGB 5: Ernte');
test('Schräge 7 im Balken: beide Lesungen zusammen ergeben die Nummer', () => {
  const n = (d, r) => { const x = S.balkenNummer(d, r, nummern); return x && [x.titel, x.sicher, x.auch ? x.auch.length : 0]; };
  a.deepEqual(n('lecHb BO3poxgeHua 7/99\n', PV + '/99\n'), [PV + '799: Eins', true, 0]); a.deepEqual(n('lecHb BO3poxgeHua 8/7\n', PV + '8/77\n'), [PV + '877: Zwei', true, 0]);
  a.deepEqual(n('Liederschatz 24 |\n', 'Недегхспа{х 24\n'), ['GL 24: Mittag', false, 0]); a.deepEqual(n('Liederschatz 24, 1-3\n', 'Недегхспа{х 24, 1-3\n'), ['GL 24: Mittag (Str. 1-3)', false, 0]); // kurze Nummern bestätigt erst das ganze Bild, es könnten Ziffern fehlen
});
test('Lesungen widersprechen sich: nie sicher, beide Nummern bleiben zur Wahl', () => {
  const x = S.balkenNummer('Liederschat 977° |\n', 'Недегзсвай 377 = |\n', nummern); a.equal(x.sicher, false); a.deepEqual([...x.auch].sort(), ['GL 377: Morgen', 'GL 977: Abend']);
  a.equal(S.balkenNummer('Liederschatz 24\n', '\n', nummern).sicher, false); // nur eine Lesung
  a.equal(S.balkenNummer('Chorlied: Blickt auf\n', 'Спогеа\n', nummern), null); a.equal(S.balkenNummer('Liederschatz 555\n', '555\n', nummern), null); // kein Lied, Nummer nicht im Buch
});
test('Zwei mögliche Nummern: die Ansage entscheidet, sonst bleibt es unsicher', () => {
  const l = [{ von: 100, bis: 200 }, { von: 400, bis: 600 }], F = { folien: [{ von: 0, bis: 90, bild: 1 }, { von: 380, bis: 600, bild: 2 }] }, je = new Map([[1, null], [2, { kat: K.GESANG, art: K.GESANG, titel: 'GL 977: Abend', sicher: false, auch: ['GL 977: Abend', 'GL 377: Morgen'] }]]), k = t => { const x = S.kapitel(l, F, je, t, nummern)[1]; return [x.titel, !!x.unsicher]; };
  a.deepEqual(k([[380, 385, 'Wir singen die Nummer 377.']]), ['GL 377: Morgen', false]); a.deepEqual(k([]), ['GL 977: Abend', true]); a.equal(k([[380, 385, 'Die 377, nicht die 977.']])[1], true);
});
test('Schlussvers wird an seinen Worten erkannt, nur beim letzten kurzen Lied', () => {
  const v = S.mitVersen(S.buch('GB 5: Ernte'), ['GB 5: Ernte (letzter Vers: Sonne scheint über Felder)', 'GB 5: Ernte']), F = { folien: [] }, t = [[402, 410, 'Sonne scheint über alle Felder']], k = l => S.kapitel(l, F, new Map(), t, v).find(x => x.von === 400);
  a.deepEqual([k([{ von: 100, bis: 250 }, { von: 400, bis: 460 }])].map(x => [x.kat, x.titel, x.unsicher])[0], [K.GESANG, 'GB 5: Ernte (letzter Vers: Sonne scheint über Felder)', true]);
  a.ok(!/letzter Vers/.test(k([{ von: 100, bis: 250 }, { von: 400, bis: 460 }, { von: 700, bis: 800 }]).titel)); a.ok(!/letzter Vers/.test(k([{ von: 100, bis: 250 }, { von: 400, bis: 640 }]).titel));
});
test('Donnerstag: ein Lied ohne Folie singt die Gemeinde, außer eine Folie zeigt ein Vortragslied', () => {
  const F = { folien: [{ von: 0, bis: 900, bild: 1 }] }, je = new Map([[1, null]]), chor = new Map([[1, { kat: 'Chorlied', titel: 'A' }]]), l = [{ von: 100, bis: 250 }, { von: 400, bis: 600 }, { von: 700, bis: 890 }];
  a.equal(S.nurGemeinde('2025-01-09', F, je), true); a.equal(S.nurGemeinde('2025-01-12', F, je), false); a.equal(S.nurGemeinde('2025-01-09', F, chor), false); a.equal(S.nurGemeinde('', F, je), false); a.equal(S.nurGemeinde(undefined, F, je), false);
  const art = gemeinde => S.kapitel(l, { ...F, gemeinde }, je)[1]; a.deepEqual([art(true).kat, art(true).unsicher], [K.GESANG, true]); a.equal(art(false).kat, 'Weitere Lieder');
});
test('Erstes Lied kurz nach Beginn der Übertragung, ohne Folie: gemeinsamer Gesang', () => {
  const k = von => S.kapitel([{ von, bis: von + 180 }, { von: 700, bis: 900 }], { folien: [] }, new Map(), [], new Map()).map(x => x.kat); a.deepEqual(k(56), [K.GESANG, 'Weitere Lieder']); a.equal(k(300)[0], 'Weitere Lieder');
});
test('Zwei Lieder unter derselben Folie: Das zweite ist unsicher', () => {
  const x = S.kapitel([{ von: 100, bis: 300 }, { von: 330, bis: 480 }], { folien: [{ von: 0, bis: 90, bild: 1 }, { von: 90, bis: 500, bild: 2 }] }, new Map([[1, null], [2, { kat: K.GESANG, art: K.GESANG, titel: 'GL 24: Mittag', sicher: true }]]), [], nummern); a.deepEqual(x.map(k => [k.titel, !!k.unsicher]), [['GL 24: Mittag', false], ['GL 24: Mittag', true]]);
});
test('Balken uneins: Die Lesung der ganzen Folie entscheidet, wenn sie eine der beiden Nummern bestätigt', async () => {
  const l = (deu, rus) => S.liesBild(async (s, x) => ({ deubalken: 'Liederschat 977° |\n', rusbalken: 'Недегзсвай 377 |\n', deu6: deu, rus6: rus, deu3: deu })[s + x] || '', nummern);
  const x = await l('Liederschatz 377\n', 'Недегзспаех 377\n'); a.deepEqual([x.titel, x.sicher], ['GL 377: Morgen', true]); a.equal((await l('Liederschatz 24\n', '24\n')).sicher, false); a.equal((await l('', '')).sicher, false);
});
test('Russische Worte zählen mit: Verzeichnis und Titelanfang', () => {
  a.deepEqual(S.wortliste('Всё, что дышит!'), ['все', 'что', 'дышит']); a.deepEqual(S.wortliste('Großer Gott'), K.woerter('Großer Gott'));
  const v = S.buch(PV + '5: Утро светлое настало снова\n' + PV + '6: Вечер тихий наступает скоро'), t = [[102, 108, 'Вечер тихий наступает'], [109, 114, 'скоро над землёй']]; a.equal(S.ausVerzeichnis(t, 100, 200, v), PV + '6: Вечер тихий наступает скоро'); a.equal(S.ausVerzeichnis([[102, 108, 'Вечер был долгий']], 100, 200, v), '');
  a.equal(S.anfangsworte([[102, 108, 'Солнце встаёт над полями'], [109, 114, 'люди идут домой.']], 100, 200), 'Солнце встаёт над полями люди идут домой');
});
test('Folie „Kinder“ mit einem Lesefehler daneben, und „Lied Familie …“ nennt nur, wer singt', () => {
  a.equal(S.deute('- Alain\na u \\ HEN ER\nKinder ö\n').kat, 'Kinderchor'); a.notEqual((S.deute('Kinder ö\nGottesdienst\n01.01.2025') || {}).kat, 'Kinderchor'); a.equal(S.deute('Kinder Gottes sind wir alle\n'), null);
  const f = S.deute('Lied Familie Beispiel . |\n'); a.deepEqual([f.kat, f.titel, f.sicher], ['Gruppenlied', '', false]); a.equal(S.deute('Chorlied: Familie Gottes freue dich\n').titel, 'Familie Gottes freue dich');
});
test('Russischer Titel, auf Deutsch gelesen: Es gilt die russische Zeile; ein deutscher Titel bleibt', async () => {
  const l = (deu, rus) => S.liesBild(async (s, x) => ({ deubalken: deu, rusbalken: rus })[s + x] || '', nummern), x = await l('Orchester: ytpo B none cBet\n', 'Оуспез: утро в поле свет большой\n'); a.deepEqual([x.kat, x.titel, x.sicher], ['Orchester', 'утро в поле свет большой', false]);
  a.equal((await l('Orchester: Lobe den Herren\n', 'Оуспез{ег: Торе деи Нетгеи\n')).titel, 'Lobe den Herren');
});
test('Ähnliche Worte machen aus dem Kinderchor kein Gemeindelied', () => {
  const v = S.buch('GB 3: Morgen ist das schönste Licht\nGB 4: Nahe bei Jesus zu leben ist schön'); a.equal(S.ausVerzeichnis([[101, 108, 'Morgen ist das große Licht, wir sind klein']], 100, 200, v), ''); a.match(S.ausVerzeichnis([[101, 108, 'Morgen ist das schönste Licht']], 100, 200, v), /^GB 3/);
  a.match(S.ausVerzeichnis([[101, 108, 'Nah bei Jesus zu leben ist schön']], 100, 200, v), /^GB 4/);
});
test('Mehrere Lieder unter derselben Folie: alle unsicher, das Gehörte nennt das richtige', () => {
  const v = S.buch('GL 24: Mittag\nGL 25: Sonne leuchtet über weite Felder'), F = { folien: [{ von: 0, bis: 90, bild: 1 }, { von: 90, bis: 800, bild: 2 }] }, je = new Map([[1, null], [2, { kat: K.GESANG, art: K.GESANG, titel: 'GL 24: Mittag', sicher: true }]]), l = [{ von: 100, bis: 300 }, { von: 330, bis: 480 }, { von: 520, bis: 700 }];
  a.deepEqual(S.kapitel(l, F, je, [[333, 340, 'Sonne leuchtet über weite Felder']], v).map(k => [k.titel.slice(0, 5), !!k.unsicher]), [['GL 24', false], ['GL 25', true], ['GL 24', true]]);
});
test('Kurzer Vers gleich nach dem Lied wird abgetrennt, wenn die Folie gleich danach verschwindet', () => {
  const t = (() => { const teil = (n, f) => Array.from({ length: n * S.JE }, (_, i) => f(i)), w = [...teil(10, () => [82, 0]), ...teil(180, i => [25 + i % 3, .75]), ...teil(5, () => [82, 0]), ...teil(45, i => [25 + i % 3, .75]), ...teil(20, () => [82, 0]), ...teil(100, i => [i % 14 < 5 ? 52 : 30 + i % 5, .3])]; return { b: w.map(x => x[0]), stet: w.map(x => x[1]) }; })();
  a.equal(S.lieder(t, [{ von: 5, bis: 203, lied: 'A' }]).length, 2); a.equal(S.lieder(t, [{ von: 5, bis: 245, lied: 'A' }]).length, 1); // die Folie bleibt: nur eine Strophenpause
});
test('Verlorene Ziffern im Balken: Das ganze Bild entscheidet (20.11.2022)', async () => {
  const V = S.buch('GL 1: Großer Gott\nGL 165: Wo Jesus\nGL 1119: Ich weiß nicht\nGL 1165: Jerusalem\nGL 1115: Der Lebensfürst'), f = async (deu, rus, ganz) => { const r = await S.liesBild(async (s, art) => art === 'balken' ? s === 'deu' ? deu : rus : ganz, V); return [r.titel.split(':')[0], r.sicher]; };
  a.deepEqual(await f('Liederschatz 1\n', 'Цедег 1 Г И\n', 'Liederschatz 1119\n'), ['GL 1119', true]); a.deepEqual(await f('Liederschatz 1 a\n', 'Цедег 1 165 о\n', 'Liederschatz 1165\n'), ['GL 1165', true]);
  a.deepEqual(await f('Liederschatz 1\n', 'Цедег 1\n', 'Liederschatz 1\n'), ['GL 1', true]); a.deepEqual(await f('Liederschatz 165\n', 'Цедег 165\n', ''), ['GL 165', true]); a.deepEqual(await f('Liederschatz 1\n', 'Цедег 1\n', ''), ['GL 1', false]); a.deepEqual(await f('Liederschatz 1115 BR\n', 'Цедег 1115 пря\n', 'Liederschatz 1115\n'), ['GL 1115', true]);
});
test('Kurze Nummer neben anderem Text auf dem Bild, verlorener Strich bei den Strophen (09.10.2022)', async () => {
  const V = S.buch('GL 9: Von dem Heiland\nGB 260: O Jesu Christe'), wand = 'Meine Zeit steht\nin deinen Händen, so steht es an der Wand der Kirche geschrieben und ist immer zu sehen\nPs.31.16\n', f = async (d, r, d6 = '', r6 = '') => { const x = await S.liesBild(async (s, art) => art === 'balken' ? s === 'deu' ? d : r : art === '6' ? s === 'deu' ? d6 : r6 : '', V); return [x.titel, x.sicher]; };
  a.deepEqual(await f('Liederschatz 9 |\n', 'Недег 9 _\n', wand + 'Liederschatz 9 |\n', 'Рз.31.16\nНедег 9 |\n'), ['GL 9: Von dem Heiland', true]); a.deepEqual(await f('Liederschatz 9 |\n', 'Недег 9 _\n', wand + 'Liederschatz 9 |\n', 'Рз.31.16\nНедег 97 |\n'), ['GL 9: Von dem Heiland', false]);
  a.deepEqual(await f('Wolga Gesangbuch 260, 14°\n', 'М/о]да 260, 1-4 =\n'), ['GB 260: O Jesu Christe (Str. 1-4)', true]);
});
test('Strophen ohne Komma: „Wolga Gesangbuch 330 1-2“ (02.10.2022)', async () => {
  const V = S.buch('GB 2: Das Wort des Herrn\nGB 330: Gott, deine Gnad ist unser Leben'), x = await S.liesBild(async (s, art) => art === 'balken' ? s === 'deu' ? 'Wolga Gesangbuch 330 1-2 J\n' : '\\М/о]да Сезапабисп 330 1-2 _\n' : '', V); a.deepEqual([x.titel, x.sicher], ['GB 330: Gott, deine Gnad ist unser Leben (Str. 1-2)', true]);
});
test('Orchester: Geräusche nach dem Folienwechsel gehören nicht zum Stück (18.12.2022)', () => {
  const f = lang => { const t = bau(['rede', 60], ['still', 4], ['rede', lang], ['lied', 120], ['still', 10], ['rede', 30]); return S.lieder(t, [{ von: 0, bis: 58, lied: '' }, { von: 58, bis: 200 + lang, lied: 'Orchester|' }])[0].von; };
  nah(f(25), 89); nah(f(8), 64); // kurze Stellen, die nach Rede klingen, bleiben dabei
});
test('Kurzer Titel, genau so gesungen (29.09.2022)', () => {
  const V = S.buch('GL 432: Ich brauch Dich allezeit\nGL 649: Lob und Dank, Lob und Dank\nGB 5: Lobe den Herren\nGL 6: Du Hirte Israels, höre\nGB 6: Du Hirte Israels, höre'), f = (...t) => S.ausVerzeichnis(t.map((x, i) => [i * 5, i * 5 + 4, x]), 0, 200, V);
  a.equal(f('Ich brauch dich alle Zeiten'), 'GL 432: Ich brauch Dich allezeit'); a.equal(f('Lob und Dank,', 'Lob und Dank, Gottes Kinder sagen immer'), 'GL 649: Lob und Dank, Lob und Dank'); a.equal(f('Lobe den Herren'), ''); a.equal(f('Du Hirte Israels, höre'), '');
});
test('Verlesenes „Liedersschatz 649°“ zählt wie Liederschatz (18.08.2022)', async () => {
  const x = await S.liesBild(async (s, art) => art === 'balken' ? s === 'deu' ? 'Liedersschatz 649°\n' : 'Недегсспай 649 _\n' : '', S.buch('GL 649: Lob und Dank')); a.deepEqual([x.titel, x.sicher], ['GL 649: Lob und Dank', true]);
});
test('Verlesenes Plus bei den Strophen: „814, 145+7“ (31.07.2022)', async () => {
  const x = await S.liesBild(async (s, art) => art === 'balken' ? s === 'deu' ? 'Wolga Gesangbuch 814, 145+7\n' : 'Сбезапдбисй 814, 1+5+7 =\n' : '', S.buch('GB 814: Wo Jesus ist')); a.deepEqual([x.titel, x.sicher], ['GB 814: Wo Jesus ist (Str. 1, 5, 7)', true]);
});
test('Dieselbe Nummer vor und nach der Predigt ist sicher, unter stehengebliebener Folie nicht (10.07.2022)', () => {
  const lied = { kat: 'Gemeinsamer Gesang', art: 'Gemeinsamer Gesang', titel: 'GB 452: Mein Jesu', sicher: true }, f = (folien, l) => S.kapitel(l, { folien }, new Map([[1, lied], [2, null]])).map(k => !!k.unsicher);
  a.deepEqual(f([{ von: 0, bis: 60, bild: 2 }, { von: 60, bis: 260, bild: 1 }, { von: 260, bis: 1900, bild: 2 }, { von: 1900, bis: 2020, bild: 1 }], [{ von: 70, bis: 250 }, { von: 1910, bis: 2010 }]), [false, false]);
  a.deepEqual(f([{ von: 0, bis: 60, bild: 2 }, { von: 60, bis: 700, bild: 1 }], [{ von: 70, bis: 250 }, { von: 400, bis: 690 }]), [false, true]);
});
test('Auf der Folie steht nur der Titel, und so beginnt der Gesang (10.07.2022)', () => {
  const f = (zeile, t) => { const je = new Map([[1, null], [2, null]]); je.gelesen = { 1: { deu6: 'Meine Zeit steht\nin deinen Händen.\n\n' + zeile + ' |\n' }, 2: {} }; const k = S.kapitel([{ von: 200, bis: 380 }], { folien: [{ von: 0, bis: 190, bild: 2 }, { von: 190, bis: 390, bild: 1 }] }, je, [[205, 215, t]], new Map(), [[199, 260]])[0]; return [k.titel, !!k.unsicher]; };
  a.deepEqual(f('Sei still, mein Herz', 'Sei still, mein Herz, was immer dir geschieht.'), ['Sei still, mein Herz', false]);
  a.deepEqual(f('Gottesdienst in Hennef', 'Sei still, mein Herz, was immer dir geschieht.'), ['Sei still, mein Herz, was immer dir geschieht', true]);
});
test('Nur ein Liedtitel im Balken: „Neu gemacht“ (03.07.2022)', () => {
  const f = (balken, bis = 390, deu6 = 'Meine Zeit steht\nin deinen Händen.\n' + balken + ' |\n') => { const je = new Map([[1, null], [2, null]]); je.gelesen = { 1: { deubalken: balken + ' )\n', deu6 }, 2: {} }; const k = S.kapitel([{ von: 200, bis: 380 }], { folien: [{ von: 0, bis: 190, bild: 2 }, { von: 190, bis, bild: 1 }] }, je, [[205, 215, 'Das Gute, das ich tun will, das tue ich doch nicht.']], new Map(), [[199, 260]])[0]; return [k.kat, k.titel, !!k.unsicher]; }, sonst = ['Weitere Lieder', 'Das Gute, das ich tun will, das tue ich doch nicht', true];
  a.deepEqual(f('Neu gemacht'), ['Weitere Lieder', 'Neu gemacht', false]); a.deepEqual(f('Neu gemacht', 260), sonst); a.deepEqual(f('Neu gemacht', 390, ''), sonst); for (const t of ['Russische Predigt', 'EEE a TEEN a in', 'Herzlich willkommen']) a.deepEqual(f(t), sonst);
});
test('Zweimal angesagte Nummer mit Buch oder ganzer gesungener Titel sind sicher (03.07.2022)', () => {
  const V = S.buch('GL 396: Jesu, zieh zum Kreuze mich\nGL 472: Willst Du, Herr, Dein Lamm nicht leiten\nGL 26: Von Gnade'), f = (t, von = 200) => { const k = S.kapitel([{ von, bis: von + 180 }], { folien: [] }, new Map(), t.map(([a, b, s]) => [von + a, von + b, s]), V, [[von - 29, von + 28]])[0]; return [k.titel.slice(0, 6), !!k.unsicher]; };
  a.deepEqual(f([[-20, -12, 'Wir singen gemeinsam das Lied 396.'], [-11, -5, 'Liederschatz 396.']]), ['GL 396', false]); a.deepEqual(f([[-11, -5, 'Liederschatz 396.']]), ['GL 396', false], 'Buch und eine einzige Nummer genügen'); a.deepEqual(f([[-20, -12, 'Das Lied 472.'], [-11, -5, 'Liederschatz 396.']]), ['GL 396', true], 'zwei verschiedene Nummern');
  a.deepEqual(f([[5, 12, 'Willst du, Herr, dein Lamm nicht leiten,']]), ['GL 472', false]); a.deepEqual(f([[5, 12, 'Willst du, Herr, dein Lamm nicht leiten,']], 40), ['GL 472', true], 'das erste Lied bleibt unsicher');
});
test('„216 1,3“ ist GB 216, und ein Wechsel der Strophen mitten im Lied trennt nicht (15.05.2022)', async () => {
  const V = S.buch('GB 1: Ich, der Herr\nGB 216: Komm, o komm\nGL 1104: X'), f = async (deu, rus = deu.replace('Wolga Gesangbuch', 'Сезапарбисй')) => { const x = await S.liesBild(async (s, art) => art === 'balken' ? (s === 'deu' ? deu : rus) + '\n' : '', V); return [x.titel, x.sicher]; };
  a.deepEqual(await f('Wolga Gesangbuch 216 1,3'), ['GB 216: Komm, o komm (Str. 1, 3)', true]); a.equal((await f('Wolga Gesangbuch 216 1'))[0].slice(0, 7), 'GB 216:'); a.equal((await f('Wolga Gesangbuch 1 1-3'))[0].slice(0, 5), 'GB 1:'); a.equal((await f('Liederschatz 110 4', 'Недегхспах 110 4'))[0], 'GL 1104: X');
  const lied = s => ({ kat: 'Gemeinsamer Gesang', art: 'Gemeinsamer Gesang', titel: 'GB 216: Komm (Str. ' + s + ')', sicher: true }), k = l => S.kapitel(l, { folien: [{ von: 0, bis: 95, bild: 0 }, { von: 95, bis: 165, bild: 1 }, { von: 165, bis: 260, bild: 2 }] }, new Map([[0, null], [1, lied('1, 3')], [2, lied('1-3')]])).map(y => [y.von, y.bis, y.titel]);
  a.deepEqual(k([{ von: 100, bis: 163 }, { von: 164, bis: 250 }]), [[100, 250, 'GB 216: Komm (Str. 1-3)']]); a.equal(k([{ von: 100, bis: 155 }, { von: 170, bis: 250 }]).length, 2);
});
test('Die Folie des vorigen Liedes zählt nicht; die angesagte Nummer aus dem Verzeichnis macht das Gemeindelied (23.10.2022)', () => {
  const je = new Map([[1, null], [2, { kat: 'Gruppenlied', art: 'Gruppenlied', titel: '', sicher: false }]]), F = { folien: [{ von: 0, bis: 300, bild: 1 }, { von: 300, bis: 609, bild: 2 }, { von: 609, bis: 900, bild: 1 }] }, l = [{ von: 320, bis: 530 }, { von: 600, bis: 751 }, { von: 860, bis: 895 + 100 }], v = S.buch('GL 298: Wach auf aus deinem Schlaf');
  const k = t => S.kapitel(l, F, je, t, v)[1]; a.deepEqual([k([[585, 592, 'Wir singen aus dem Liederschatz 298.']])].map(x => [x.kat, x.titel])[0], [K.GESANG, 'GL 298: Wach auf aus deinem Schlaf']);
  a.equal(k([[602, 610, 'O Herr, wie selig ist die Seele']]).kat, 'Weitere Lieder'); // keine Nummer, nicht im Verzeichnis
});
test('Nummern aus einem Heftchen sind keine aus den Liederbüchern (14.02.2022)', () => {
  const V = S.buch('GB 1: Ich, der Herr\nGB 750: Komm, Sterblicher\nGL 16: X'), g = t => (S.ansage(t, V) || {}).titel;
  a.equal(g('Lied Nummer 1 in den Heftchen, Verse 1, 2 und 7. Das im Gesangbuch, die Nummer 750, für die, die keine Heftchen haben, 750 im Gesangbuch. Lied Nummer 1 in den Heftchen, die erste zwei Verse und den letzten singen.'), 'GB 750: Komm, Sterblicher');
  a.equal(g('Nummer 16 in dem Heftchen. Es geht nach Haus. Nummer 16 im Heft.'), undefined); a.equal(g('1 im Gesangbuch, Gesangbuch 1'), 'GB 1: Ich, der Herr');
});
test('„1729 im Russischen“ zweimal angesagt ist sicher (30.12.2021)', () => {
  const V = S.buch('Песнь возрождения 1729: К Тебе спешат\nПеснь возрождения 172: Слава'), f = s => { const k = S.kapitel([{ von: 200, bis: 380 }], { folien: [] }, new Map(), s.map(t => [180, 190, t]), V, [[171, 228]])[0]; return [k.titel.slice(0, 21), !!k.unsicher]; };
  a.deepEqual(f(['1729. 1729 im Russischen.']), ['Песнь возрождения 1729'.slice(0, 21), false]); a.equal(f(['Nummer 1729. Nein, 172 im Russischen.'])[1], true);
});
test('Aufzählung angesagter Strophen wie auf der Folie (30.12.2021)', () => { a.equal(S.strophen(', 1, 2, 7, 8'), ' (Str. 1-2, 7-8)'); a.equal(S.strophen(', 1-3'), ' (Str. 1-3)'); });
test('Erst die Gemeinde, dann der Chor; „Gesamtbuch“ ist das Gesangbuch (26.12.2021)', () => {
  const V = S.buch('GL 89: Seht ihrs leuchten, hört ihrs schallen\nGB 102: Der du, mein Leid zu stillen\nGL 102: Anders'), g = t => { const x = S.ansage(t, V); return x && [x.kat, x.titel]; };
  a.deepEqual(g('Wir singen dieses Lied und dann hören wir Chor und dann gehen wir zum Anfang.'), ['Gemeinsamer Gesang', '']); a.deepEqual(g('Und dann hören wir den Chor.'), ['Chorlied', '']); a.deepEqual(g('Wir singen noch das Lied Nummer 102 aus dem Gesamtbuch, das Lied Nummer 102.'), ['Gemeinsamer Gesang', 'GB 102: Der du, mein Leid zu stillen']);
  const k = S.kapitel([{ von: 317, bis: 581 }], { folien: [] }, new Map(), [[289, 318, 'Wir singen dieses Lied und dann hören wir Chor.'], [340, 345, 'Seht ihr\'s Leuchten, hört ihr\'s Schalen fern und nah']], V, [[288, 346]])[0]; a.deepEqual([k.kat, k.titel, !!k.unsicher], ['Gemeinsamer Gesang', 'GL 89: Seht ihrs leuchten, hört ihrs schallen', false]);
});
test('Unter dem Jahresspruch stehen Nummern und Titel (24.12.2021)', () => {
  const V = S.buch('GB 831: Vom Himmel kam der Engel Schar\nGL 89: Seht ihrs leuchten, hört ihrs schallen'), s = t => 'IH I DET N Tod\nMeine Zeit steht\n17\nDane in deinen Händen.\n7, Ps.31.16\nBl\n' + t + '\n';
  a.equal(S.deute(s('Wolga Ges. 831, 1-3 |'), V).titel, 'GB 831: Vom Himmel kam der Engel Schar (Str. 1-3)'); a.equal(S.deute(s('Liederschatz 89'), V).titel.slice(0, 5), 'GL 89'); a.equal(S.deute(s(''), V), null);
  const f = (deu3, deu6) => { const je = new Map([[1, null]]); je.gelesen = { 1: { deubalken: '', deu3, deu6 } }; const k = S.kapitel([{ von: 200, bis: 380 }], { folien: [{ von: 180, bis: 390, bild: 1 }] }, je, [], V, [[199, 260]])[0]; return [k.titel, !!k.unsicher]; };
  a.deepEqual(f(s('Jesus kam in unsre Welt'), s('Jesus kam in unsre Welt |')), ['Jesus kam in unsre Welt', false]); a.equal(f('', s(''))[0], '');
});
test('Angesagte Strophen, auch ohne Folie (05.12.2021)', () => {
  const f = (t, n) => [...new Set(S.gesagteStrophen(t, n))]; a.deepEqual(f('Wir singen aus dem Lied 771, die Strophen 3, 4 und 5. 771, die Strophen 3 bis 5.', 771), [' (Str. 3-5)']); a.deepEqual(f('761 die Strophe 3. 761, die Strophe 3.', 761), [' (Str. 3)']); a.deepEqual(f('27, Vers 1, 27, Vers 1.', 27), [' (Str. 1)']); a.deepEqual(f('Lied Nummer 81, die ersten drei Verse.', 81), [' (Str. 1-3)']); a.deepEqual(f('Römer 3, Vers 81', 81), []); a.deepEqual(f('Lasst uns noch aus dem Liede 542 die ersten drei Strophen und die letzte singen. 542 Strophen 1, 2, 3 und die 7.', 542), [' (Str. 1-3, 7)']); a.deepEqual(f('Das Lied 274. Wir singen die ersten drei Strophen.', 274), [' (Str. 1-3)']); a.deepEqual(f('40, Strophen 1, 2 und die letzte.', 40), []); a.equal(S.ansage('Bevor wir weiter die Predigt hören, singen wir noch aus dem Lied 281, die Strophe 5. 281, die letzte Strophe.').kat, 'Gemeinsamer Gesang'); a.equal(S.ansage('Wir lesen aus Psalm 103, die ersten Verse.'), null); a.equal(S.deute('gesegnetes Programm\nChor: Der Sämann\n1. Predigt\nGedicht\nGruppenlied: Wo ist so ein Gott wie du\n2. Predigt'), null);
  const V = S.buch('GB 774: Die Gnade dieser Zeit\nGL 1136: O wie ernst und wie so wichtig'), k = t => { const x = S.kapitel([{ von: 300, bis: 480 }], { folien: [] }, new Map(), [[303, 312, t]], V, [[299, 358]])[0]; return [x.titel.slice(0, 5), !!x.unsicher]; }; a.deepEqual(k('Oh, wie ernst und wie so wichtig ist das,'), ['GL 11', false]); a.deepEqual(k('Die Gnade dieser Zeit, wenn wir in Jesu Wunden'), ['GB 77', false]);
});
