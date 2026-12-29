// Läuft bei GitHub im Daten-Repo („Gottesdienst auswerten“), rund um offline.js: der automatische Weg ohne Laptop und ohne offenen Chat.
// node kapitel.js nachsehen   sucht das älteste noch nicht eingetragene Video im Eingang und sagt dem Ablauf, wo es weitergeht (auswerten, kapitel, nichts)
// node kapitel.js fragen      packt alles für Claude zusammen und startet die Claude-Aufgabe
// node kapitel.js warten      wartet auf die Tabelle, erkennt zwischendurch Stellen noch einmal, wenn Claude darum bittet
// node kapitel.js eintragen   prüft die Tabelle, trägt sie mit tabelle.js ein, sieht nach und löscht danach das Video
// node kapitel.js probe       prüft nur, ob sich die Claude-Aufgabe starten lässt
// Was fertig ist, zeigt der Eingang selbst: arbeit/ID/ergebnis.tgz (ausgewertet) und arbeit/ID/eingetragen.json. Beides gilt nur, wenn es jünger ist als video/ID.fertig; wer neu hochlädt, fängt also von vorn an.
// Claude bekommt weder Zugangscode noch Schlüssel, nur Adressen, die nach einigen Stunden ablaufen. Die Ausgaben sind öffentlich: nur Zahlen, nie Kennungen, Titel, Zeiten, Adressen oder Text.
'use strict';
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), { spawnSync } = require('node:child_process'), K = require('../kern.js'), U = require('./umschlag.js'), O = require('./offline.js'), { pruefe } = require('../laptop/senden.js');
const e = process.env, { ruf, adresse, hole, bringe, prog, panne, warte, lies } = O, TAKT = +e.TAKT_MS || 15000, GEDULD = +e.GEDULD_MS || 100 * 60000, RUNDEN = 3, VERSUCHE = 3, TAGE = 14, WARNUNG = 40e9, GRENZE = 50e9;
const W = path.join(__dirname, '..'), TMP = path.join(e.RUNNER_TEMP || os.tmpdir(), 'kkh-kapitel'), weg = id => 'arbeit/' + id + '/';
const auftrag = alles => { const { id, offenAn } = U.oeffne(e.AUFTRAG || '', e.ZUGANGSCODE || ''); if (!K.nurTon(id || '')) throw panne('Der Auftrag ist ungültig.'); return alles ? { id, offenAn } : id; };

// ---------- Nachsehen ----------
async function liste(eimer, anfang = '') { // [{ name, zeit, groesse }]
  const l = []; for (let mehr = ''; ;) {
    const r = await ruf('GET', '/' + eimer, undefined, [...(mehr ? [['continuation-token', mehr]] : []), ['list-type', '2'], ...(anfang ? [['prefix', anfang]] : [])]); if (!r.ok) throw panne('Der Eingang lässt sich nicht lesen.'); const t = await r.text(), feld = (x, n) => (new RegExp('<' + n + '>([^<]*)</' + n + '>').exec(x) || ['', ''])[1];
    for (const [, x] of t.matchAll(/<Contents>(.*?)<\/Contents>/gs)) l.push({ name: feld(x, 'Key'), zeit: Date.parse(feld(x, 'LastModified')), groesse: +feld(x, 'Size') });
    mehr = feld(t, 'IsTruncated') === 'true' ? feld(t, 'NextContinuationToken') : ''; if (!mehr) return l;
  }
}
// Geplante Läufe kommen öfter als nötig (GitHub kennt nur Weltzeit): Sonn- und Feiertage 11 bis 13 Uhr, donnerstags 20 bis 22 Uhr, täglich einmal gegen 21 Uhr. Eine Viertelstunde Nachlauf, weil sie sich verspäten
function imFenster(ms) {
  const t = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(ms)).map(p => [p.type, p.value])), min = +t.hour * 60 + +t.minute, in_ = (a, b) => min >= a * 60 && min <= b * 60 + 15;
  return in_(21, 21.5) || (t.weekday === 'Sun' || !!K.feiertag(t.year + '-' + t.month + '-' + t.day)) && in_(11, 13) || t.weekday === 'Thu' && in_(20, 22);
}
// Reine Auswahl aus der Liste des Eingangs: { id, schritt, offen, aufgegeben }
function waehle(l) {
  const zeit = n => (l.find(x => x.name === n) || { zeit: 0 }).zeit, offen = []; let aufgegeben = 0;
  for (const x of l.filter(x => /^video\/[^/]+\.fertig$/.test(x.name)).sort((a, b) => a.zeit - b.zeit)) {
    const id = x.name.slice(6, -7), neu = n => zeit(weg(id) + n) > x.zeit; if (!K.nurTon(id) || neu('eingetragen.json')) continue; const n = Array.from({ length: VERSUCHE }, (_, i) => 'versuch-' + (i + 1)).filter(neu).length; if (n >= VERSUCHE) { aufgegeben++; continue; }
    offen.push({ id, schritt: neu('ergebnis.tgz') ? 'kapitel' : 'auswerten', versuch: n + 1 });
  }
  return { ...(offen[0] || { id: '', schritt: '' }), offen: offen.length, aufgegeben };
}
async function nachsehen() {
  const sage = (schritt, id) => { if (e.GITHUB_OUTPUT) fs.appendFileSync(e.GITHUB_OUTPUT, 'schritt=' + schritt + '\nauftrag=' + (id ? U.verschliesse({ id }, U.adresse(e.ZUGANGSCODE)) : '') + '\n'); };
  if (e.EREIGNIS === 'schedule' && !imFenster(+e.JETZT_MS || Date.now())) { console.log('Gerade ist keine Zeit zum Nachsehen.'); return sage(''); }
  const l = await liste('kkh-eingang'), alt = Date.now() - TAGE * 86400000, x = waehle(l);
  // Reste fertiger Gottesdienste nach 14 Tagen löschen
  for (const m of l.filter(m => /^arbeit\/[^/]+\/eingetragen\.json$/.test(m.name) && m.zeit < alt)) for (const n of l.filter(n => n.name.startsWith(m.name.slice(0, -16)) && n.name !== m.name && n.zeit <= m.zeit)) await ruf('DELETE', n.name);
  const platz = [...l, ...await liste('kkh-aufnahmen')].reduce((n, y) => n + y.groesse, 0); console.log('Belegt: ' + (platz / 1e9).toFixed(1) + ' GB'); if (platz > GRENZE) throw panne('Der Tonspeicher ist voll (Grenze 50 GB).'); if (platz > WARNUNG) console.log('::warning::Der Tonspeicher ist fast voll (Grenze 50 GB).');
  console.log('Offen: ' + x.offen); if (x.aufgegeben) console.log('::warning::' + x.aufgegeben + ' Gottesdienste sind dreimal gescheitert und warten auf eine Entscheidung.'); if (!x.id) return sage('');
  await ruf('PUT', weg(x.id) + 'versuch-' + x.versuch, ''); console.log('Weiter mit: ' + x.schritt + ', Versuch ' + x.versuch); sage(x.schritt, x.id);
}

// ---------- Claude fragen ----------
const PROGRAMM = ['kern.js', 'pruefer/abgeben.js', 'pruefer/umschlag.js', ...['live.js', 'offline.js', 'gottesdienst.js', 'senden.js'].map(n => 'laptop/' + n)];
async function gibVerzeichnis() { // Liederverzeichnis, verschlossen im Daten-Repo; ohne geht es auch, nur schlechter
  try { const r = await fetch('https://api.github.com/repos/' + e.REPO + '/contents/tabellen/verzeichnis.txt', { headers: { Authorization: 'Bearer ' + e.GITHUB_TOKEN, Accept: 'application/vnd.github.raw+json', 'User-Agent': 'kkh-aufnahmen' }, signal: AbortSignal.timeout(25000) }); return U.oeffne(await r.text(), e.ZUGANGSCODE).text; } catch (x) { console.log('::warning::Das Liederverzeichnis fehlt.'); return 'Kein Verzeichnis da: Titel zu Nummern leer lassen, nur die Nummer nennen.\n'; }
}
async function starteClaude(text) {
  for (let n = 1; ; n++) { // nur neu versuchen, wenn sicher noch keine Sitzung entstanden ist: Jeder Erfolg startet eine eigene
    let r; try { r = await fetch(e.CLAUDE_AUFGABE, { method: 'POST', headers: { Authorization: 'Bearer ' + e.CLAUDE_SCHLUESSEL, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(120000) }); } catch (x) { console.log('::warning::Unklar, ob Claude gestartet ist.'); return; }
    if (r.ok) return console.log('Claude ist gestartet.'); if (r.status === 401) throw panne('Claude lehnt den Schlüssel ab. Bitte CLAUDE_SCHLUESSEL erneuern.'); if ((r.status !== 429 && r.status !== 503) || n > 4) throw panne('Claude ließ sich nicht starten (Fehler ' + r.status + ').'); await warte(TAKT * 4 * n);
  }
}
// Prüft nur den Schlüssel: Claude antwortet kurz, dass das Paket noch fehlt
async function probe() { if (!e.CLAUDE_AUFGABE || !e.CLAUDE_SCHLUESSEL) throw panne('Das Secret CLAUDE_SCHLUESSEL fehlt.'); await starteClaude('Probe des Schlüssels, es kommt kein Paket. Nur „Schlüssel geht.“ antworten.'); }
async function fragen() {
  const { id, offenAn } = auftrag(true), p = path.join(TMP, 'paket'), haus = path.join(p, 'haus', id); fs.rmSync(TMP, { recursive: true, force: true }); fs.mkdirSync(haus, { recursive: true });
  if (!offenAn && (!e.CLAUDE_AUFGABE || !e.CLAUDE_SCHLUESSEL)) throw panne('Das Secret CLAUDE_SCHLUESSEL fehlt.');
  await hole(weg(id) + 'ergebnis.tgz', path.join(TMP, 'e.tgz')); prog('tar', ['-xzf', path.join(TMP, 'e.tgz'), '-C', haus]);
  for (const n of PROGRAMM) { fs.mkdirSync(path.dirname(path.join(p, 'programm', n)), { recursive: true }); fs.copyFileSync(path.join(W, n), path.join(p, 'programm', n)); }
  spawnSync(process.execPath, [path.join(p, 'programm/laptop/offline.js'), id, 'folien'], { env: { PATH: e.PATH, KKH_OFFLINE: path.join(p, 'haus') }, stdio: 'ignore' }); // Blätter gleich mitgeben
  const skill = fs.readFileSync(path.join(W, 'laptop/kkh-kapitel/SKILL.md'), 'utf8'), a = skill.indexOf('\n## 6.'), b = skill.indexOf('\n## ', a + 5); if (a < 0) throw panne('Die Regeln fehlen.'); fs.writeFileSync(path.join(p, 'REGELN.md'), skill.slice(a + 1, b < 0 ? undefined : b) + '\n');
  fs.copyFileSync(path.join(W, 'laptop/kkh-offline/CLOUD.md'), path.join(p, 'ANLEITUNG.md')); fs.writeFileSync(path.join(p, 'verzeichnis.md'), await gibVerzeichnis());
  const g = lies(path.join(haus, 'gottesdienst.json')); fs.writeFileSync(path.join(p, 'tabelle.json'), JSON.stringify({ kkhTabelle: 1, gottesdienste: [{ id, neu: true, name: g.name, datum: g.datum, dauer: g.dauer, kapitel: [] }] }, null, 1) + '\n');
  const S = 6 * 3600, hoeren = []; for (const n of ['tabelle.json', ...[...Array(RUNDEN).keys()].flatMap(i => ['frage-' + i + '.json', 'antwort-' + i + '.json'])]) await ruf('DELETE', weg(id) + n); // nichts vom vorigen Versuch
  for (let i = 0; i < RUNDEN; i++) hoeren.push({ frage: await adresse(weg(id) + 'frage-' + i + '.json', 'PUT', S), antwort: await adresse(weg(id) + 'antwort-' + i + '.json', 'GET', S) });
  fs.writeFileSync(path.join(p, 'auftrag.json'), JSON.stringify({ kennung: id, tabelle: await adresse(weg(id) + 'tabelle.json', 'PUT', S), hoeren }, null, 1)); prog('tar', ['-czf', path.join(TMP, 'paket.tgz'), '-C', p, '.']); await bringe(weg(id) + 'paket.tgz', path.join(TMP, 'paket.tgz'));
  const text = 'Paket: ' + await adresse(weg(id) + 'paket.tgz', 'GET', S);
  if (offenAn) return console.log('VERSCHLOSSEN ' + U.verschliesse({ text }, offenAn)); // von Hand mit offenAn im Auftrag: Wer den Auftrag gab, startet Claude selbst
  await starteClaude(text);
}
async function warten() {
  const id = auftrag(), OFF = require('../laptop/offline.js'), bis = Date.now() + GEDULD, flac = path.join(TMP, 'ton.flac'), uhr = Date.now(); let runde = 0; fs.mkdirSync(TMP, { recursive: true });
  for (;;) {
    const t = await ruf('GET', weg(id) + 'tabelle.json'); if (t.ok) { fs.writeFileSync(path.join(TMP, 'tabelle.json'), await t.text()); return console.log('Tabelle da nach ' + Math.round((Date.now() - uhr) / 60000) + ' min, nachgehört: ' + runde + ' Runden'); }
    const f = runde < RUNDEN ? await ruf('GET', weg(id) + 'frage-' + runde + '.json') : null;
    if (f && f.ok) {
      let l = []; try { l = (await f.json()).filter(x => Array.isArray(x) && x.slice(0, 2).every(Number.isInteger) && x[0] >= 0 && x[1] > x[0] && x[1] - x[0] <= 180).slice(0, 20); } catch (x) { /* unlesbar: leere Antwort */ }
      if (!fs.existsSync(flac)) await hole(weg(id) + 'ton.flac', flac); const aus = []; for (const [von, b, sprache] of l) { let text = []; try { text = (await OFF.erkenne(flac, von, b, sprache === 'ru' ? 'ru' : 'de', 'gut', TMP)).filter(x => !O.erfunden(x[2])); } catch (x) { /* nichts erkannt */ } aus.push({ von, bis: b, text }); }
      await ruf('PUT', weg(id) + 'antwort-' + runde + '.json', JSON.stringify(aus)); runde++; console.log('Nachgehört: ' + aus.length + ' Stellen'); continue;
    }
    if (Date.now() > bis) throw panne('Claude hat keine Tabelle geschickt. Beim nächsten Nachsehen kommt ein neuer Versuch.'); await warte(TAKT);
  }
}

// ---------- Eintragen ----------
// Nur die Kapitel kommen von Claude, Kennung, Titel, Datum und Länge von hier
function tabelleAus(t, g) {
  const f = pruefe(t); if (f.length) throw panne('Die Tabelle von Claude hat ' + f.length + ' Fehler.'); const k = t.gottesdienste[0].kapitel; if (t.gottesdienste.length !== 1 || t.gottesdienste[0].id !== g.id || !k.length) throw panne('Die Tabelle von Claude passt nicht zum Auftrag.');
  if (k.some(x => (K.sekunden(String(x.bis === undefined ? x.von : x.bis))) > g.dauer + 5)) throw panne('Die Tabelle von Claude geht über das Ende hinaus.');
  const erlaubt = ({ von, bis, kat, art, titel, notiz, unsicher }) => ({ von, ...(bis !== undefined && { bis }), kat, ...(art && { art }), titel: titel || '', ...(notiz && { notiz }), ...(unsicher === true && { unsicher }) }); return { kkhTabelle: 1, gottesdienste: [{ id: g.id, neu: true, name: g.name, datum: g.datum, dauer: g.dauer, kapitel: k.map(erlaubt) }] };
}
const zaehle = v => v && ['neu', 'speicher', 'aus', 'antworten'].every(n => Number.isFinite(v[n])) ? { neu: v.neu, speicher: v.speicher, aus: v.aus, antworten: v.antworten } : null;
// Trägt eine geprüfte Tabelle ein und sieht nach. Liefert die Einträge, wie sie jetzt in der App stehen
async function inDieApp(id, t) {
  const code = K.neuerCode(), api = 'https://api.github.com/repos/' + e.REPO + '/contents/tabellen/', kopf = { Authorization: 'Bearer ' + e.GITHUB_TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'kkh-aufnahmen' };
  const gh = async (n, opt = {}) => { for (let i = 1; ; i++) { let r = null; try { r = await fetch(api + n, { headers: kopf, signal: AbortSignal.timeout(25000), ...opt }); } catch (x) { /* unten */ } if (r && r.status < 500 && r.status !== 429) return r; if (i > 4) throw panne('GitHub antwortet nicht.'); await warte(Math.min(TAKT, 1000 * 2 ** i)); } };
  const an = U.adresse(e.ZUGANGSCODE), text = Buffer.from(U.verschliesse({ ...t, offenAn: U.adresse(code), zeige: [id] }, an) + '\n').toString('base64');
  for (let n = 0; ; n++) { const r = await gh('eingang.txt'); if (r.status === 404 && (await gh('eingang.txt', { method: 'PUT', body: JSON.stringify({ message: 'Aktualisiert', content: text }) })).ok) break; if (n > 40) throw panne('Es liegt noch eine andere Tabelle da.'); await warte(TAKT); } // KKH Live geht vor
  // Speichert GitHub selbst, startet „Tabelle eintragen“ nicht: deshalb gleich hier
  const r = spawnSync(process.execPath, [path.join(__dirname, 'tabelle.js')], { env: e, stdio: 'inherit' }); if (r.status !== 0) throw panne('Das Eintragen ist gescheitert.');
  const soll = t.gottesdienste[0].kapitel.length; let ist = null; for (let n = 0; n < 8 && !ist; n++) { const x = await gh('offen.txt'); try { ist = U.oeffne(Buffer.from((await x.json()).content, 'base64').toString(), code)[0][2]; } catch (y) { await warte(Math.min(TAKT, 3000)); } }
  if (!ist || !(await ruf('HEAD', '/' + K.tonDatei(id))).ok) throw panne('Das Nachsehen in der App hat nicht geklappt. Das Video bleibt liegen.'); if (ist.length < soll) throw panne('In der App stehen weniger Einträge als in der Tabelle. Das Video bleibt liegen.');
  return ist;
}
async function eintragen() {
  const id = auftrag();
  await hole(weg(id) + 'ergebnis.tgz', path.join(TMP, 'e.tgz')); prog('tar', ['-xzf', path.join(TMP, 'e.tgz'), '-C', TMP, '--wildcards', '*gottesdienst.json']); const von = lies(path.join(TMP, 'tabelle.json')), t = tabelleAus(von, lies(path.join(TMP, 'gottesdienst.json'))), v = zaehle(von.verbrauch);
  const ist = await inDieApp(id, t);
  await ruf('PUT', weg(id) + 'eingetragen.json', JSON.stringify({ ...t, verbrauch: v })); if (v) console.log('Verbrauch in tausend Tokens: neu gelesen ' + Math.round(v.neu / 1000) + ', aus dem Zwischenspeicher ' + Math.round(v.speicher / 1000) + ', geschrieben ' + Math.round(v.aus / 1000) + ', in ' + v.antworten + ' Antworten'); console.log('In der App: ' + ist.length + ' Einträge, davon unsicher: ' + ist.filter(k => k.unsicher).length);
  // Das Original liegt auf der Festplatte. Übersicht und Tabelle bleiben noch 14 Tage; die Fertig-Datei geht zuletzt, daran sieht der Laptop, dass der nächste kommen kann
  for (const n of ['video/' + id + '.webm', ...['ton.flac', 'mess.tgz', 'paket.tgz', 'tabelle.json', ...Array.from({ length: O.TEILE }, (_, i) => 'teil-' + i + '.json')].map(n => weg(id) + n), 'video/' + id + '.fertig']) await ruf('DELETE', n); console.log('Video gelöscht');
}
const SCHRITTE = { nachsehen, fragen, warten, eintragen, probe };
module.exports = { imFenster, waehle, tabelleAus, liste, gibVerzeichnis, auftrag, inDieApp };
if (require.main === module) (SCHRITTE[process.argv[2]] || (async () => { throw panne('Unbekannter Schritt.'); }))().catch(x => { console.log('::error::' + (x.offen ? x.message : 'Unerwarteter Fehler.')); process.exitCode = 1; });
