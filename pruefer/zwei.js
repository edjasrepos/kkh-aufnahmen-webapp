// Zwei Durchläufe ohne Claude, bei GitHub im Daten-Repo („Zwei Durchläufe“). Durchlauf 1 (schnell.js) trägt schnell die Lieder ein; nur Lieder mit klar gelesener Folie sind schon sicher, der Rest ist „unsicher“. Durchlauf 2 (gruendlich.js) folgt gleich danach und benutzt, was Durchlauf 1 gemessen, gelesen und gehört hat.
// node zwei.js nachsehen   sucht das älteste Video mit dem Zeichen .zwei, das Durchlauf 1 noch nicht hatte
// node zwei.js lauf1       nach „offline.js messen“ auf demselben Rechner
// node zwei.js freigeben   nur noch von Hand, etwa nach einem Fehler in Durchlauf 2. AUFTRAG { id?, aendern? }: merkt sich Edjas Berichtigungen [{ von, bis, kat, art?, titel } oder { von, bis, weg: true }]. Ohne id nur, wenn genau einer wartet
// node zwei.js lauf2       der zuletzt hochgeladene nach Durchlauf 1, mit AUFTRAG { id } genau dieser; bei einem Fehler einfach noch einmal
// node zwei.js zeigen      AUFTRAG { id, offenAn }: verschlossene Adresse zu den Einzelheiten, zum Lernen
// Nennt das Zeichen .zwei einen YouTube-Gottesdienst der App ({ app }), wird nur verglichen: Beide Durchläufe folgen gleich aufeinander, in die App kommt nichts, die Unterschiede liegen in arbeit/ID/vergleich.json
// Das Protokoll ist öffentlich: nur Zahlen. Der Stand liegt im Eingang: arbeit/ID/lauf1.json, frei.json, eingetragen.json, gültig nur, wenn jünger als video/ID.zwei
'use strict';
const fs = require('node:fs'), path = require('node:path'), K = require('../kern.js'), U = require('./umschlag.js'), S = require('./schnell.js'), R = require('./gruendlich.js'), O = require('./offline.js'), C = require('./kapitel.js'), N = require('./nachricht.js'), OFF = require('../laptop/offline.js');
// Eine Stelle, die sich nicht hören lässt, wird übersprungen: Deswegen bricht kein Durchlauf ab, das Kapitel bleibt unsicher
const versuche = async (...a) => { try { return await OFF.erkenne(...a); } catch (e) { console.log('::warning::Eine Stelle ließ sich nicht hören, sie wird übersprungen.'); return []; } };
// Angesagt wurde nur die Nummer, und es gibt sie in beiden Büchern. Aus 5000 Gemeindeliedern: vor der Begrüßung 9 von 10 aus dem Liederschatz, zwischen Begrüßung und erster Predigt und gleich nach der letzten 97 von 100 aus dem Gesangbuch. Einzelne Strophen werden fast nur aus dem Gesangbuch gesungen
const angesagt = (l, i, text) => { const k = l[i], vor = l[i - 1], worte = (a, b) => S.ohneHeft(text.filter(t => t[1] > a && t[0] < b).map(t => t[2]).join(' ')), sag = worte(Math.max(k.von - 60, vor ? vor.bis - (K.istMusik(vor) ? 15 : 35) : 0), k.von + 2); if (nummerIn(sag) || !vor || K.istMusik(vor)) return sag;
  const frueh = worte(vor.von - 3, vor.von + 30); return nummerIn(frueh) && /vermeld(?:ung|en)|bekanntmachung|bevor wir/i.test(frueh) ? frueh : sag; }; // „Liederschatz 1045. Bevor wir das singen, eine kurze Vermeldung“ (03.03.2022)
// „siebenundzwanzig“ ist 27, „dreihundertdreißig“ 330. Einfache Zahlwörter wie „zwanzig“ bleiben Worte
const EINER = ['', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'], ZEHNER = ['zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];
function zahlwort(w) {
  const klein = x => { if (!x) return 0; const n = EINER.indexOf(x === 'eins' ? 'ein' : x); if (n > 0) return n; const z = ZEHNER.findIndex(y => x.endsWith(y)); if (z < 0) return NaN; const vorn = x.slice(0, -ZEHNER[z].length); if (!vorn) return 20 + 10 * z; const e = vorn.endsWith('und') ? EINER.indexOf(vorn.slice(0, -3)) : -1; return e > 0 && e < 10 ? 20 + 10 * z + e : NaN; };
  const m = /^(?:(.*?)tausend)?(?:(.*?)hundert)?(.*)$/.exec(w.toLowerCase()), viele = x => x === undefined ? 0 : x ? klein(x) : 1, n = viele(m[1]) * 1000 + viele(m[2]) * 100 + klein(m[3].replace(/^und(?=.)/, '')); return n > 20 && (m[1] || m[2] || m[3] && (m[1] !== undefined || m[2] !== undefined) || /.und./.test(m[3])) ? n : NaN;
}
// Alle Nummern der Ansage ohne die Strophen: „321, die Strophen 1, 2 und 4“ ist 321
const nummernIn = sag => [...sag.replace(/\p{L}{8,}/gu, w => zahlwort(w) || w).replace(/(?<!\p{L})(?:strophen?|verse?)\s+\d{1,2}(?!\d)(?:(?:\s?[,–-]\s?|\s+)(?:(?:und|bis)\s+)?\d{1,2}(?!\d))*/giu, ' ').matchAll(/(?<![\d:-]|\d,)(\d{2,4})(?!\d|[,:-]\d)/g)].map(m => +m[1]);
const nummerIn = sag => nummernIn(sag).pop(), ohneTitel = k => k.kat === K.GESANG && !k.titel && k.von > 60;
function nachStelle(l, text, V) {
  const erstes = l.findIndex(k => !K.istMusik(k)), p = l.map((k, i) => k.kat === 'Predigt' ? i : -1).filter(i => i >= 0); return l.map((k, i) => {
    if (!ohneTitel(k)) return k; const sag = angesagt(l, i, text), n = nummerIn(sag), gl = S.SCHATZ.test(sag), gb = /gesangbuch|gesangsbuch|gesamtbuch/i.test(sag), gesagt = gl !== gb, klar = new Set(nummernIn(sag)).size === 1;
    const buch = gesagt ? gl ? 'GL ' : 'GB ' : /strophe|(?<!\p{L})(?:verse?|den letzten|die letzten)(?!\p{L})/iu.test(sag) ? 'GB ' : i < erstes ? 'GL ' : p.length && (i > erstes && i < p[0] || i === p[p.length - 1] + 1) ? 'GB ' : '';
    const str = new Set(n && buch === 'GB ' ? S.gesagteStrophen(sag, n) : []);
    return n && buch && V.has(buch + n) ? { ...k, titel: buch + n + ': ' + V.get(buch + n) + (str.size === 1 ? [...str][0] : ''), unsicher: !gesagt || !klar } : k; });
}
// Meist wird auch das Buch angesagt. Fehlt es oder die Nummer, die ganze Ansage vor dem Lied noch einmal mit der guten Erkennung hören
async function ansagenHoeren(l, text, hoere) {
  let t = text; for (let i = 0; i < l.length; i++) { const k = l[i], vor = l[i - 1]; if (!ohneTitel(k)) continue; const sag = angesagt(l, i, t); if (nummerIn(sag) && (S.SCHATZ.test(sag) || /gesangs?buch/i.test(sag))) continue;
    const a = Math.max(0, k.von - 58, vor && K.istMusik(vor) ? vor.bis - 3 : 0), b = k.von + 1; if (b - a < 5) continue; const neu = await hoere(a, b); if (neu.length && (nummerIn(neu.map(x => x[2]).join(' ')) || !nummerIn(sag))) t = [...t.filter(x => x[1] <= a || x[0] >= b), ...neu].sort((x, y) => x[0] - y[0]); } return t;
}
// Steckt am Ende des Schlussgebets noch ein Vers der Gemeinde? Nach „In Jesu Namen. Amen.“ wird oft noch gesungen (15.04., 31.03. und 27.02.2022)
async function schlusslied(l, hoere, ton, V) {
  const k = l[l.length - 1]; if (!k || k.kat !== 'Gebet/Abschluss' || k.bis - k.von < 150 || !l.some(K.istMusik)) return l;
  const t = await hoere(Math.max(k.von, k.bis - 87), k.bis), j = t.findLastIndex(x => /jesu? namen/i.test(x[2])); if (j < 0) return l;
  const nach = t.slice(j + 1).filter(x => !/^\W*(?:amen\W*)+$/i.test(x[2])), ansage = nach.findIndex(x => /\d/.test(x[2])), gesang = nach.slice(ansage + 1); if (!gesang.length || k.bis - gesang[0][0] < 20) return l;
  const n = ansage < 0 ? 0 : +(/\d{1,4}/.exec(nach[ansage][2])[0]), buch = !n ? '' : S.SCHATZ.test(nach[ansage][2]) ? 'GL ' : 'GB ', worte = R.schlussvers({ von: gesang[0][0] - 1, bis: Math.min(k.bis, gesang[0][0] + 90), kat: K.GESANG, titel: '' }, nach), im = worte.titel || S.ausVerzeichnis(gesang, gesang[0][0], k.bis, V), nr = n && V.has(buch + n) ? buch + n + ': ' + V.get(buch + n) : '', titel = im || nr; if (!titel) return l;
  const g = S.deutlich(ton).grenze, vorne = R.pause(ton.b, g, t[j][1], 2, 8), start = R.pause(ton.b, g, gesang[0][0], ansage < 0 ? 8 : Math.max(0, Math.min(8, gesang[0][0] - nach[ansage][1])), 8), von = start ? start[1] : gesang[0][0], ende = Math.min(vorne ? vorne[0] : t[j][1], von); if (k.bis - von < 20) return l;
  return [...l.slice(0, -1), { ...k, bis: ende }, { von, bis: k.bis, kat: K.GESANG, art: K.GESANG, titel, unsicher: !(im && nr && im.split(':')[0] === nr.split(':')[0]) && !(worte.titel && !worte.unsicher) }];
}
const e = process.env, panne = O.panne, weg = id => 'arbeit/' + id + '/', TMP = e.RUNNER_TEMP || require('node:os').tmpdir(), VERSUCHE = 3, LAUF1ZEIT = 480000, HOERZEIT = 360000, LIEDZEIT = 420000, SCHLUSSZEIT = 840000; // so lange nach dem Beginn hört Durchlauf 1 noch hinein; in Durchlauf 2 Lieder bis LIEDZEIT, alles andere bis SCHLUSSZEIT
// Rechenzeit: rund 45 Sekunden je angefangene 29 Sekunden Ton (gemessen an zwölf Gottesdiensten)
const passt = (seit, a, b, bis = SCHLUSSZEIT) => seit + Math.ceil((b - a) / 29) * 45000 <= bis;
// Auch die Untertitel-Hinweise, die die Erkennung bei russischem Gesang und bei Musik erfindet
const erfunden = t => O.erfunden(t) || /субтитр|dimatorzok|продолжение следует|редактор .{0,30}корректор/i.test(t);
const lege = async (n, x) => { if (!(await O.ruf('PUT', n, JSON.stringify(x))).ok) throw panne('Der Eingang nimmt nichts an.'); }, gib = async n => { const r = await O.ruf('GET', n); return r.ok ? JSON.parse(await r.text()) : null; };

// Reine Auswahl: was: 'lauf1' (noch nicht gelaufen), 'warten' (auf die Freigabe), 'lauf2' (freigegeben)
function stand(l, was) {
  const zeit = n => (l.find(x => x.name === n) || { zeit: 0 }).zeit;
  return l.filter(x => /^video\/[^/]+\.zwei$/.test(x.name)).sort((a, b) => a.zeit - b.zeit).map(x => [x.name.slice(6, -5), x.zeit]).filter(([id]) => K.nurTon(id)).filter(([id, ab]) => {
    const neu = n => zeit(weg(id) + n) > ab, eins = neu('lauf1.json'), frei = neu('frei.json') && zeit(weg(id) + 'frei.json') >= zeit(weg(id) + 'lauf1.json'); if (neu('eingetragen.json')) return false;
    return was === 'lauf1' ? !eins && !neu('versuch1-' + VERSUCHE) : was === 'warten' ? eins && !frei : eins && frei;
  }).map(([id]) => id);
}
async function nachsehen() {
  // AUFTRAG { neu: ID }: einen Vergleich von vorn beginnen, das Video liegt noch da
  if (e.AUFTRAG) { const { neu } = U.oeffne(e.AUFTRAG, e.ZUGANGSCODE || ''); if (!K.nurTon(neu || '') || !(await zeichen(neu)).app) throw panne('Nur ein Vergleich lässt sich neu beginnen.'); for (const n of ['lauf1.json', 'frei.json', ...[1, 2, 3].map(n => 'versuch1-' + n)]) await O.ruf('DELETE', weg(neu) + n); console.log('Vergleich beginnt von vorn.'); }
  const l = await C.liste('kkh-eingang'), da = stand(l, 'lauf1'), id = da[0] || '', ab = id && l.find(x => x.name === 'video/' + id + '.zwei').zeit; console.log('Offen für Durchlauf 1: ' + da.length + ', warten auf die Freigabe: ' + stand(l, 'warten').length);
  if (id) await O.ruf('PUT', weg(id) + 'versuch1-' + (1 + l.filter(x => x.name.startsWith(weg(id) + 'versuch1-') && x.zeit > ab).length), '');
  // „vergleich=ja“ lässt im Ablauf gleich Durchlauf 2 folgen. Seit dem 30.12.2026 gilt das für alle, nicht nur für Vergleiche
  if (e.GITHUB_OUTPUT) fs.appendFileSync(e.GITHUB_OUTPUT, 'auftrag=' + (id ? U.verschliesse({ id }, U.adresse(e.ZUGANGSCODE)) : '') + '\nvergleich=' + (id ? 'ja' : '') + '\n');
}
const zeichen = async id => (await gib('video/' + id + '.zwei')) || {};
const tabelle = (id, g, l) => C.tabelleAus({ kkhTabelle: 1, gottesdienste: [{ id, datum: g.datum, kapitel: S.zeilen(l) }] }, g), sekunden = ab => Math.round((Date.now() - ab) / 1000) + ' s';

// Liederverzeichnis, dazu die Schlussverse aus den Titeln der App; ohne App-Daten geht es auch
const buch = async () => { const V = S.buch(await C.gibVerzeichnis()); try { S.mitVersen(V, (await appDaten()).flatMap(v => v.kapitel.map(k => k.titel))); } catch (x) { console.log('Schlussverse fehlen.'); } return V; };
// Lieder mit klar gelesener Folie sind schon nach Durchlauf 1 sicher (an 26 Gottesdiensten 226 von 226 mit richtiger Art); alles andere bleibt bis Durchlauf 2 „unsicher“
// Das erste Gemeindelied beginnt oft mitten im Lied, je nachdem, wann die Übertragung startet: immer unsicher, niemand prüft es, Durchlauf 2 hört es nicht noch einmal (Edja, 30.12.2026)
const erstes = k => k.kat === K.GESANG && k.von <= 60;
const vorlaeufig = ({ unsicher, ...k }) => K.istMusik(k) && !erstes(k) && k.quelle === 'folie' && k.titel && !unsicher && !k.auch ? k : { ...k, unsicher: true };
async function lauf1() {
  const id = C.auftrag(), o = OFF.ordner(id), f = n => path.join(o, n), uhr = Date.now(), F = O.lies(f('folien.json')), g = O.lies(f('gottesdienst.json')), V = await buch();
  const [ton, je] = await Promise.all([S.tonAus(f('ton.wav')), S.liesFolien(F, o, V)]), l = S.lieder(ton, S.folge(F, je)), vorher = sekunden(uhr);
  F.gemeinde = S.nurGemeinde(g.datum, F, je);
  // Zuletzt kurz hören, nur wo die Folie nichts sagt oder ein Lied keinen Titel hat: Ansage und die ersten Worte
  const { musik, text, gehoert, mal, aus } = await S.hoereLieder(l, F, je, V, async (a, b) => (await versuche(f('ton.wav'), a, b, 'de', 'kurz', o)).filter(x => !erfunden(x[2])), { darf: () => Date.now() - uhr < HOERZEIT });
  const still = ton.b.length >= S.JE ? S.deutlich(ton).still : [], zeit = (a, e) => text.filter(x => x[1] > a && x[0] < e);
  // Den Rest teilt schon Durchlauf 1 so ein wie Durchlauf 2, aber ohne neu zu hören: nur Folien, Pausen, üblicher Ablauf und das schon Gehörte. Geht das schief, bleibt die grobe Einteilung
  // Bleibt Zeit, wird die Eröffnung vor der ersten Predigt gleich gehört (rund 40 Sekunden je angefangene 30 Sekunden Ton); Durchlauf 2 übernimmt das
  const da = (a, e) => gehoert.some(x => x[0] <= a + 3 && x[1] >= e - 3), mehr = async (a, e) => {
    if (!da(a, e) && e - a >= 100 && Date.now() - uhr + Math.ceil((e - a) / 29) * 40000 < LAUF1ZEIT) { const neu = (await versuche(f('ton.wav'), a, e, 'de', 'kurz', o)).filter(x => !erfunden(x[2])); for (let i = text.length - 1; i >= 0; i--) if (text[i][0] >= a && text[i][1] <= e) text.splice(i, 1); text.push(...neu); text.sort((x, y) => x[0] - y[0]); gehoert.push([a, e]); console.log('Eröffnung gehört: ' + (e - a) + ' s'); }
    return zeit(a, e);
  };
  let ganz = null; try { ganz = (await R.gottesdienst({ ist: musik, folien: F.folien, gelesen: je.gelesen, b: ton.b, stet: ton.stet, datum: g.datum, text }, mehr)).kapitel; } catch (x) { console.log('Genaue Einteilung ging nicht, grobe benutzt.'); }
  let liste = []; try { liste = S.liedliste(await ohneSelbst(id)); } catch (x) { console.log('Titel der App fehlen.'); }
  const alles = (ganz || [...musik, ...S.rest(musik, F, je, still, Math.min(g.dauer, still.length), { b: ton.b, grenze: S.deutlich(ton).grenze })]).map(vorlaeufig).map(k => nachschlagen(k, text, liste)); if (!alles.length) throw panne('Es wurde nichts gefunden.');
  console.log('Lieder: ' + l.length + ', davon „Nur Lieder“: ' + musik.filter(k => k.kat !== K.GESANG).length + ', kurz gehört: ' + mal + (aus ? ', aus Zeitgründen nicht: ' + aus : '') + ' (Beginn nach ' + vorher + '), andere Kapitel: ' + (alles.length - l.length) + ', nach ' + sekunden(uhr));
  await lege(weg(id) + 'einzelheiten.json', { id, ist: musik, folien: F.folien, gelesen: je.gelesen, text, gehoert, b: ton.b, stet: ton.stet });
  if ((await zeichen(id)).app) { await lege(weg(id) + 'lauf1.json', tabelle(id, g, alles)); await lege(weg(id) + 'frei.json', { aendern: [] }); return console.log('Durchlauf 1 fertig nach ' + sekunden(uhr) + '. Nur Vergleich, nichts eingetragen.'); }
  const t = tabelle(id, g, alles), ist = await C.inDieApp(id, t); await lege(weg(id) + 'lauf1.json', t); console.log('In der App: ' + ist.length + ' Einträge, davon unsicher: ' + ist.filter(k => k.unsicher).length + ', nach ' + sekunden(uhr) + '. Durchlauf 2 folgt.');
  await lege(weg(id) + 'frei.json', { aendern: [] }); // keine Freigabe mehr nötig
  await N.meldeAlt({ id, datum: g.datum, kapitel: ist }); // Creator können prüfen; für Gottesdienste vom selben Tag hat tabelle.js schon alle benachrichtigt
}

// Edjas Berichtigungen gehen vor: Überschneidendes fällt weg, Gelöschtes kommt nicht wieder
function berichtige(l, aendern) {
  for (const x of aendern) { const von = K.sekunden(String(x.von)), bis = K.sekunden(String(x.bis)); if (von === null || !(bis > von)) throw panne('Eine Berichtigung hat keine gültigen Zeiten.'); l = l.filter(k => Math.min(k.bis, bis) - Math.max(k.von, von) < Math.min(k.bis - k.von, bis - von) / 2).map(k => k.von < von && k.bis > von ? { ...k, bis: von } : k.von < bis && k.bis > bis ? { ...k, von: bis } : k); if (!x.weg) l.push({ von, bis, kat: x.kat, art: x.art || x.kat, titel: x.titel || '' }); }
  return l.sort((a, b) => a.von - b.von);
}
// Bibelstelle nachlesen: ganzes Bild größer, dann die Ecken, wo sie meist steht
async function nachlesen(bild) {
  for (const f of ['scale=iw*2:-1', 'crop=iw/2:ih/4:iw/2:0,scale=iw*3:-1', 'crop=iw/2:ih/4:iw/2:ih*3/4,scale=iw*3:-1', 'crop=iw/2:ih/4:0:0,scale=iw*3:-1']) { const z = path.join(TMP, 'nachlesen.png'); O.prog('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-i', bild, '-vf', f, z]); const t = R.bibelstelle([await S.lesen(z, 'deu', '6')]); if (t) return t; } return '';
}
// Kurze Titel von der Folie („Lobe den Herren“) mit vollständigen aus der App anreichern. Falsch ist der kurze nicht: Ergänzt wird nur, was mit denselben Worten beginnt und eindeutig ist. Dieselbe Art zählt zuerst. Nur eine andere Art oder nur ein Wort: unsicher
// Vortragslied ohne Titel von der Folie, in dem auf Deutsch fast nichts zu verstehen war (höchstens 1 Wort je 4 Sekunden): Aus russischem Gesang macht die deutsche Erkennung einzelne erfundene Halbsätze
function vielleichtRussisch(k, text, gehoert) {
  if (!K.istMusik(k) || k.kat === K.GESANG) return false; if (!k.titel) return true; if (!k.unsicher || k.titel !== S.anfangsworte(text, k.von, k.bis)) return false;
  const e = Math.min(k.bis, k.von + 60), schnitt = (a, b) => Math.max(0, Math.min(b, e) - Math.max(a, k.von)), sek = (gehoert || []).reduce((n, [a, b]) => n + schnitt(a, b), 0), worte = text.filter(x => x[0] >= k.von - 1 && x[0] < e).flatMap(x => x[2].match(/\p{L}{2,}/gu) || []).length; return sek >= 20 && worte <= sek / 4;
}
// Manchmal macht die deutsche Erkennung aus russischem Gesang auch ganze glatte Sätze („Ich bin froh, dass alles um sich herum gespielt hat“, 02.10.2022). Deshalb wird bei Vortragsliedern, deren Titel nur gehört ist, einmal die Sprache erkannt: Russisches kommt dann in kyrillischer Schrift
const nurGehoert = (k, text) => K.istMusik(k) && k.kat !== K.GESANG && !!k.unsicher && !!k.titel && !/[а-яё]/i.test(k.titel) && k.titel === S.anfangsworte(text, k.von, k.bis);
const ersteWorte = (k, text) => text.find(x => x[0] >= k.von - 3 && x[0] < k.bis && S.wortliste(x[2]).length >= 3);
const anfangFehlt = (k, text) => { const x = ersteWorte(k, text); return !!x && x[0] >= k.von + 20; };
const besser = (k, neu, alt) => { const x = ersteWorte(k, neu), v = ersteWorte(k, alt), t = x && (!v || x[0] < v[0] - 3) ? S.anfangsworte(neu, k.von, k.bis) : ''; return t ? { ...k, titel: t } : k; };
const kyrillisch = x => (x.map(y => y[2]).join(' ').match(/[а-яё]{3,}/gi) || []).length >= 4;
// x: auf Russisch gehört. Die Art von der Folie bleibt; der Titel bleibt unsicher
function russisch(k, x, V) {
  const n = { ...k, unsicher: true }, worte = x.map(y => y[2]).join(' ').match(/[а-яё]{3,}/gi) || []; if (worte.length < (k.titel ? 8 : 4)) return n; const t = S.ausVerzeichnis(x, k.von, k.bis, V), folie = k.quelle === 'folie';
  if (t) return folie ? { ...n, titel: t.slice(t.indexOf(': ') + 2) } : { ...n, kat: K.GESANG, art: K.GESANG, titel: t }; const a = S.anfangsworte(x, k.von, k.bis); return { ...n, titel: a || k.titel || '', ...(k.kat === 'Orchester' && !folie && { kat: 'Weitere Lieder', art: 'Weitere Lieder' }) };
}
// Lied ohne Titel von der Folie: in den sicheren Titeln der App nachschlagen (VERZEICHNIS-LIEDER.md), nur nach Titeln. Die Art kommt weiter aus Ton und Bild; sicher nur, wenn der Titel angesagt ist und die Art auf der Folie steht
function nachschlagen(k, text, liste) {
  if (!K.istMusik(k) || k.kat === K.GESANG || !k.unsicher || k.titel && k.titel !== S.anfangsworte(text, k.von, k.bis)) return k; const x = S.ausListe(text, k.von, k.bis, liste), w = t => S.wortliste(t).join(' '); if (!x || !x.sicher && k.titel && w(k.titel).startsWith(w(x.titel))) return k;
  const n = { ...k, titel: x.titel }; if (x.sicher && k.quelle === 'folie') delete n.unsicher; return n;
}
const ohneSelbst = async id => { const { app } = await zeichen(id); return (await appDaten()).filter(v => v.id !== app && v.id !== id).flatMap(v => v.kapitel); }; // beim Vergleich zählt der Gottesdienst selbst nicht mit
function reicher(k, alle) {
  if (!K.istMusik(k) || k.kat === K.GESANG || !k.titel) return k; const w = t => S.wortliste(t).join(' '), kurz = w(k.titel); if (kurz.length < 5) return k;
  // Gehört wurde mehr als der Titel, unter dem das Lied schon in der App steht: „Jesus, du bist das Leben, das für uns …“
  if (k.unsicher) { const x = alle.filter(x => x.kat === k.kat && !x.unsicher && x.titel && w(x.titel).split(' ').length >= 3 && w(x.titel).length >= 14 && (kurz + ' ').startsWith(w(x.titel) + ' ')).sort((a, b) => w(b.titel).length - w(a.titel).length)[0]; if (x) return { ...k, titel: x.titel }; } // nur gesungen, nicht angesagt: bleibt unsicher
  for (const selbe of [true, false]) {
    const l = alle.filter(x => K.istMusik(x) && x.kat !== K.GESANG && !x.unsicher && x.titel && (x.kat === k.kat) === selbe), lang = new Map(); for (const x of l) if (w(x.titel).startsWith(kurz + ' ')) lang.set(w(x.titel), x.titel); if (!lang.size) continue;
    const s = [...lang.keys()].sort((a, b) => a.length - b.length), voll = s[s.length - 1]; if (!s.every(x => voll === x || voll.startsWith(x + ' '))) return k; // zwei verschiedene Lieder beginnen so
    return { ...k, titel: lang.get(voll), ...((!selbe || !kurz.includes(' ')) && { unsicher: true }) };
  } return k;
}
let gelesenApp = null; const appDaten = () => gelesenApp || (gelesenApp = holeApp().catch(x => { gelesenApp = null; throw x; })); // je Durchlauf nur einmal holen
const holeApp = async () => {
  const r = await fetch('https://api.github.com/repos/' + e.REPO + '/contents/daten.txt', { headers: { Authorization: 'Bearer ' + e.GITHUB_TOKEN, Accept: 'application/vnd.github.raw+json', 'User-Agent': 'kkh-aufnahmen' }, signal: AbortSignal.timeout(60000) }); if (!r.ok) throw panne('Die App-Daten ließen sich nicht lesen.');
  return K.sauberDaten(await K.entschluessle(await r.text(), e.ZUGANGSCODE)).videos;
};
async function lauf2() {
  const da = stand(await C.liste('kkh-eingang'), 'lauf2'); if (!da.length) throw panne('Kein Gottesdienst ist freigegeben.'); const gewollt = e.AUFTRAG && U.oeffne(e.AUFTRAG, e.ZUGANGSCODE || '').id, id = gewollt ? da.find(x => x === gewollt) : da[da.length - 1], uhr = Date.now(); if (!id) throw panne('Dieser Gottesdienst wartet nicht auf Durchlauf 2.'); const d = await gib(weg(id) + 'einzelheiten.json'), frei = await gib(weg(id) + 'frei.json'); if (!d) throw panne('Die Einzelheiten von Durchlauf 1 fehlen.');
  const o = path.join(TMP, 'lauf2'); fs.mkdirSync(o, { recursive: true }); await O.hole(weg(id) + 'mess.tgz', path.join(o, 'mess.tgz')); O.prog('tar', ['-xzf', path.join(o, 'mess.tgz'), '-C', o]); const g = O.lies(path.join(o, 'gottesdienst.json')); let ton = '', sek = 0, gelesen = 0, mal = 0, aus = 0; const gehoertes = [];
  const hoere = async (a, b, sprache = 'de') => { if (sprache === 'de' && b - a >= 60 && (d.gehoert || []).some(x => x[0] <= a + 3 && x[1] >= b - 3)) return d.text.filter(x => x[1] > a && x[0] < b); if (!passt(Date.now() - uhr, a, b)) { aus++; return []; } mal++; // Eröffnung schon in Durchlauf 1 gehört
    if (!ton) { ton = path.join(o, 'ton.flac'); await O.hole(weg(id) + 'ton.flac', ton); } sek += b - a; const t = (await versuche(ton, a, b, sprache, 'gut', o)).filter(x => !erfunden(x[2])); gehoertes.push({ a, b, sprache, t }); return t; };
  // Lieder, die Durchlauf 1 nicht klären konnte, gründlicher hören
  const V = await buch(), je = new Map(); for (const [n, t] of Object.entries(d.gelesen)) je.set(+n, await S.liesBild(async (s, a) => t[s + a] || '', V)); je.gelesen = d.gelesen;
  const m = await S.hoereLieder(d.ist, { folien: d.folien, gemeinde: S.nurGemeinde(g.datum, d, je) }, je, V, hoere, { text: d.text, gehoert: d.gehoert, ganz: true, ohne: erstes, darf: () => passt(Date.now() - uhr, 0, 29, LIEDZEIT) }); d.ist = m.musik; d.text = m.text; d.gehoert = m.gehoert;
  if (!d.datum) d.datum = g.datum; const r = await R.gottesdienst(d, hoere, async f => { const bild = path.join(o, 'bilder', String(f.bild).padStart(5, '0') + '.jpg'); if (!fs.existsSync(bild)) return ''; gelesen++; return nachlesen(bild); });
  r.kapitel = nachStelle(r.kapitel, await ansagenHoeren(r.kapitel, d.text, hoere), V);
  // Lieder ohne Titel sind oft russisch
  for (let i = 0; i < r.kapitel.length; i++) if (!erstes(r.kapitel[i]) && vielleichtRussisch(r.kapitel[i], d.text, d.gehoert)) { const k = r.kapitel[i]; r.kapitel[i] = russisch(k, await hoere(k.von, Math.min(k.bis, k.von + 75), 'ru'), V); }
  for (let i = 0; i < r.kapitel.length; i++) { const k = r.kapitel[i], a = Math.min(k.von + 15, Math.max(k.von, k.bis - 29)); if (!nurGehoert(k, d.text) || !passt(Date.now() - uhr, 0, 58)) continue; const x = await hoere(a, Math.min(k.bis, a + 29), 'auto'); if (kyrillisch(x)) r.kapitel[i] = russisch({ ...k, titel: '' }, await hoere(k.von, Math.min(k.bis, k.von + 58), 'ru'), V);
    // Erst spät Worte verstanden: Der Anfang fehlt wohl. Am Stück gehört versteht die Erkennung ihn meist („Ich danke dir, Vater im Himmel“ statt „Schöne Sangelecht …“)
    else if (anfangFehlt(k, d.text)) { const y = await hoere(k.von, Math.min(k.bis, k.von + 59.5), 'de'); r.kapitel[i] = besser(k, y, d.text); } }
  const mitVers = await schlusslied(r.kapitel, hoere, d, V); if (mitVers.length > r.kapitel.length) console.log('Lied am Ende des Schlussgebets gefunden.'); r.kapitel = mitVers;
  // Zuletzt, was am wenigsten drängt: Wird am Ende einer Predigt gebetet?
  const letztes = r.kapitel.findLastIndex(k => K.istMusik(k)); if (letztes >= 0) r.kapitel[letztes] = R.schlussvers(r.kapitel[letztes], [...d.text, ...gehoertes.flatMap(x => x.t)]);
  r.kapitel = r.kapitel.map(k => erstes(k) ? { ...k, unsicher: true } : k);
  const vorher = r.kapitel.length; r.kapitel = await R.schlussgebete(r.kapitel, hoere, d, d.datum, () => passt(Date.now() - uhr, 0, 29)); console.log('Gebete am Ende einer Predigt: ' + (r.kapitel.length - vorher) + ', nach ' + sekunden(uhr));
  const { app } = await zeichen(id), andere = await ohneSelbst(id), liste = S.liedliste(andere), alleTexte = [...d.text, ...gehoertes.flatMap(x => x.t)].sort((a, b) => a[0] - b[0]); let mehr = 0;
  r.kapitel = r.kapitel.map(k => { const n = nachschlagen(reicher(k, andere), alleTexte, liste); if (n !== k) mehr++; return n; }); console.log('Titel aus der App ergänzt: ' + mehr); console.log('Nachgelesen: ' + gelesen + ' Folien, gehört: ' + mal + ' Stellen mit ' + sek + ' s' + (aus + m.aus ? ', aus Zeitgründen nicht: ' + (aus + m.aus) : '') + ', nach ' + sekunden(uhr)); if (app) return vergleich(id, app, { ...d, nachgehoert: gehoertes }, r.kapitel, g); // alles in Durchlauf 2 Gehörte zum Lernen
  const t = tabelle(id, g, berichtige(r.kapitel, (frei && frei.aendern) || [])), ist = await C.inDieApp(id, t); await lege(weg(id) + 'lauf2.json', { ...t, gehoert: gehoertes }); /* das Gehörte nur zum Lernen, liegt im geschützten Eingang */ await lege(weg(id) + 'eingetragen.json', { eintraege: ist.length });
  for (const n of ['video/' + id + '.webm', weg(id) + 'ton.flac', 'video/' + id + '.zwei']) await O.ruf('DELETE', n);
  console.log('In der App: ' + ist.length + ' Einträge, davon unsicher: ' + ist.filter(k => k.unsicher).length + ', nach ' + sekunden(uhr) + '. Video gelöscht.');
}
// Kapitel der App als Vergleich. Ohne Ende gilt der nächste Beginn. Versatz: Datei und YouTube-Video können verschieden anfangen; gesucht ist die Verschiebung, bei der die meisten Lieder zugleich beginnen
function ausApp(v, dauer) { return v.kapitel.map((k, i, l) => ({ a: k.von || k.t, e: k.bis || (l[i + 1] ? l[i + 1].t : dauer), kat: k.kat, art: k.art, titel: k.titel, ...(k.bis === undefined && { ende: 'offen' }), ...(k.unsicher && { unsicher: true }) })).filter(k => k.e > k.a); }
function versatz(musik, app) {
  const s = app.filter(K.istMusik).map(k => k.a), n = d => musik.filter(k => s.some(x => Math.abs(x + d - k.von) <= 4)).length; let best = 0; for (let d = 1; d <= 1800; d++) for (const x of [d, -d]) if (n(x) > n(best) + (best ? 0 : 1)) best = x; if (!best) return 0;
  const ab = musik.flatMap(k => s.map(x => k.von - x).filter(x => Math.abs(x - best) <= 6)).sort((a, b) => a - b); return ab[ab.length >> 1];
}
async function vergleich(id, app, d, lauf2, g) {
  const v = (await appDaten()).find(x => x.id === app); if (!v) throw panne('Der Gottesdienst ist nicht in der App.'); const roh = ausApp(v, v.dauer || g.dauer), um = versatz(d.ist, roh), soll = roh.map(({ a, e: ende, ...k }) => ({ von: Math.max(0, a + um), bis: ende + um, ...k })).filter(k => k.bis > k.von);
  const eins = await gib(weg(id) + 'lauf1.json'), l1 = eins.gottesdienste[0].kapitel.map(k => ({ ...k, von: K.sekunden(k.von), bis: K.sekunden(k.bis) })); console.log('Versatz zur App: ' + um + ' s, Kapitel in der App: ' + soll.length + ', davon Ende offen: ' + soll.filter(k => k.ende).length + ', unsicher: ' + soll.filter(k => k.unsicher).length);
  for (const [n, l] of [['Durchlauf 1', l1], ['Durchlauf 2', lauf2]]) { const s = S.summe([S.vergleiche(l, soll).zahlen]); console.log(n + ', Lieder:'); for (const [k, t] of S.TEXT) console.log('  ' + t + ': ' + s[k]); console.log(n + ', Rest:'); for (const [k, x] of Object.entries(R.vergleiche(l, soll, d).zahl)) console.log('  ' + k + ': ' + x); }
  await lege(weg(id) + 'vergleich.json', [{ ...d, soll, lauf1: l1, lauf2, versatz: um }]); await lege(weg(id) + 'eingetragen.json', { vergleich: true });
  for (const n of ['video/' + id + '.webm', weg(id) + 'ton.flac', 'ton/' + id + '.m4a', 'video/' + id + '.zwei']) await O.ruf('DELETE', n); console.log('Verglichen. In die App wurde nichts eingetragen. Video gelöscht.');
}
async function mitAuftrag(was) {
  const a = e.AUFTRAG ? U.oeffne(e.AUFTRAG, e.ZUGANGSCODE || '') : {}, l0 = await C.liste('kkh-eingang'), da = [...stand(l0, 'warten'), ...stand(l0, 'lauf2')];
  if (was === 'zeigen') { const v = (await C.liste('kkh-eingang')).filter(x => /^arbeit\/[^/]+\/(?:vergleich|einzelheiten)\.json$/.test(x.name)).sort((x, y) => y.zeit - x.zeit)[0], id = a.id || (v ? v.name.split('/')[1] : da[0]); if (!K.nurTon(id || '')) throw panne('Der Auftrag nennt keinen Gottesdienst.'); return console.log('VERSCHLOSSEN ' + U.verschliesse({ id, url: await O.adresse(weg(id) + 'einzelheiten.json', 'GET', 21600), mess: await O.adresse(weg(id) + 'mess.tgz', 'GET', 21600), lauf1: await O.adresse(weg(id) + 'lauf1.json', 'GET', 21600), lauf2: await O.adresse(weg(id) + 'lauf2.json', 'GET', 21600), vergleich: await O.adresse(weg(id) + 'vergleich.json', 'GET', 21600) }, a.offenAn || '')); }
  if (a.id ? !da.includes(a.id) : da.length !== 1) throw panne(a.id ? 'Dieser Gottesdienst wartet nicht auf eine Freigabe.' : 'Es warten ' + da.length + ' Gottesdienste auf die Freigabe.'); const l = Array.isArray(a.aendern) ? a.aendern : []; berichtige([], l); for (const x of l) if (!x.weg && !K.KATEGORIEN.includes(x.kat)) throw panne('Eine Berichtigung nennt eine unbekannte Art.');
  await lege(weg(a.id || da[0]) + 'frei.json', { aendern: l }); console.log('Durchlauf 2 ist freigegeben, Berichtigungen: ' + l.length);
}
// Letzter Schritt im Ablauf, nur nach einem Fehler oder Abbruch: Creator benachrichtigen. Welcher Gottesdienst es war, darf offen bleiben
async function fehler() {
  let id = ''; try { id = e.AUFTRAG ? U.oeffne(e.AUFTRAG, e.ZUGANGSCODE || '').id : stand(await C.liste('kkh-eingang'), 'lauf2').pop(); } catch (x) { /* ohne Datum */ }
  const m = K.nurTon(id || '') && /^ton(\d{4})(\d\d)(\d\d)/.exec(id); await N.meldeFehler(m ? { id, datum: m.slice(1).join('-') } : null);
}
module.exports = { schlusslied, zahlwort, nummernIn, nachStelle, ansagenHoeren, versuche, vorlaeufig, erstes, passt, erfunden, vielleichtRussisch, nurGehoert, kyrillisch, anfangFehlt, besser, russisch, reicher, nachschlagen, stand, berichtige, versatz };
if (require.main === module) ({ nachsehen, lauf1, lauf2, fehler, freigeben: () => mitAuftrag('freigeben'), zeigen: () => mitAuftrag('zeigen') }[process.argv[2]] || (async () => { throw panne('Unbekannter Schritt.'); }))().catch(x => { console.log('FEHLER: ' + (x.offen ? x.message : 'unerwartet')); process.exitCode = 1; });
