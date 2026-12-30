// Läuft auf dem Laptop: bringt ältere Gottesdienste einen nach dem anderen in die App. Der Laptop lädt nur hoch, alles andere machen GitHub und Claude.
// node block.js "ORDNER mit den Videos" [ANZAHL]   ohne Anzahl: 1
// Zweig „Zwei Durchläufe“: hochladen und Durchlauf 1 anstoßen, dann ist der Laptop fertig. Das Zeichen .zwei und der eigene Anstoß halten den bisherigen Ablauf heraus.
// Von neu nach alt, nur vor dem 05.01.2023 und nur, was in der App noch keine Kapitel hat. Die Videos werden nur gelesen, nie geändert, verschoben oder gelöscht.
// node block.js "ORDNER" 1 vergleich   lädt Gottesdienste hoch, die mit Kapiteln von YouTube schon in der App sind: GitHub wertet sie aus und vergleicht nur, eingetragen wird nichts
// node block.js "ORDNER" 4 vergleich TT.MM.JJJJ TT.MM.JJJJ …   genau diese Tage in dieser Reihenfolge; fehlt einer, wird nichts hochgeladen
// node block.js "ORDNER" alle   alles, was in der App noch fehlt, von neu nach alt. Es liegen nie mehr als zwei Videos bei Cloudflare; beide Durchläufe tragen von selbst ein
// node block.js stopp   hält „alle“ an: Es wird nichts mehr hochgeladen, was schon bei Cloudflare liegt, wird noch fertig
// Nach einer Unterbrechung einfach noch einmal starten. Bei einem Fehler bleibt der Block stehen.
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawnSync, execFileSync } = require('node:child_process'), { lies } = require('./gottesdienst.js'), K = require('../kern.js');
const PWSH = process.env.PWSH || 'powershell', DATEN = process.env.KKH_DATEN || path.join(__dirname, '../../kkh-aufnahmen-daten'), TAKT = +process.env.KKH_TAKT || 60000;
const warte = ms => new Promise(f => setTimeout(f, ms)), panne = t => Object.assign(new Error(t), { eigen: true }), sage = t => console.log(new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + '  ' + t);
function speicher(...x) {
  const r = spawnSync(PWSH, ['-NoProfile', ...(process.platform === 'win32' ? ['-ExecutionPolicy', 'Bypass'] : []), '-File', path.join(__dirname, '../ton/ordner.ps1'), ...x, ...(process.env.KKH_EINSTELLUNGEN ? ['-Einstellungen', process.env.KKH_EINSTELLUNGEN] : [])], { encoding: 'utf8', windowsHide: true });
  const l = String(r.stdout || '').trim().split(/\r?\n/).pop(); if (r.status !== 0) throw panne(l || (r.error ? r.error.message : 'ordner.ps1 ist gescheitert.')); return l;
}
// Die nächsten Videos; doppelt: verschiedene Dateien mit derselben Kennung, das muss ein Mensch klären
function auswahl(namen, fertig, zahl, vor = process.env.KKH_VOR || '2023-01-05') {
  const l = namen.filter(n => /\.(webm|mp4|mkv|mov)$/i.test(n)).map(n => ({ datei: n, g: lies(n) })).filter(x => x.g && x.g.datum < vor).sort((x, y) => y.g.datum.localeCompare(x.g.datum) || x.g.id.localeCompare(y.g.id)), offen = l.filter(x => !fertig.has(x.g.id)), mal = id => l.filter(x => x.g.id === id).length;
  return { alle: l.length, offen: offen.length, doppelt: [...new Set(offen.filter(x => mal(x.g.id) > 1).map(x => x.g.datum))], naechste: offen.filter(x => mal(x.g.id) === 1).slice(0, zahl) };
}
// Vergleich: Datei und YouTube-Gottesdienst vom selben Tag, beide eindeutig. Zuerst die mit den meisten Liedern für „Nur Lieder“, aber nur ganz gewöhnliche Gottesdienste mit Predigt
function paare(namen, videos, schon, zahl) {
  const l = namen.filter(n => /\.(webm|mp4|mkv|mov)$/i.test(n)).map(n => ({ datei: n, g: lies(n) })).filter(x => x.g), nur = v => v.kapitel.filter(k => K.istMusik(k) && k.kat !== K.GESANG && k.titel).length, r = [];
  for (const v of videos) { if (K.nurTon(v.id) || !v.datum || v.kapitel.length < 8 || !v.kapitel.some(k => k.kat === 'Predigt') || v.kapitel.filter(k => k.unsicher).length > v.kapitel.length / 4) continue; const f = l.filter(x => x.g.datum === v.datum); if (f.length === 1 && !schon.has(f[0].g.id) && videos.filter(x => x.datum === v.datum).length === 1) r.push({ ...f[0], app: v.id, lieder: nur(v) }); }
  return r.sort((a, b) => b.lieder - a.lieder || b.g.datum.localeCompare(a.g.datum)).slice(0, zahl);
}
// Eine Zeitangabe ins Daten-Repo legen: Das startet „Zwei Durchläufe“. Ohne den Arbeitsordner anzufassen, den KKH Live zugleich benutzt
async function stosseAn() {
  const index = path.join(os.tmpdir(), 'kkh-anstoss-' + process.pid), git = (ein, ...a) => execFileSync('git', ['-C', DATEN, '-c', 'user.name=KKH Laptop', '-c', 'user.email=laptop@users.noreply.github.com', ...a], { encoding: 'utf8', input: ein, stdio: ['pipe', 'pipe', 'pipe'], timeout: 60000, env: { ...process.env, GIT_INDEX_FILE: index } }).trim();
  try {
    for (let n = 1; ; n++) try {
      git('', 'fetch', '-q', 'origin', 'main'); const vor = git('', 'rev-parse', 'FETCH_HEAD'); git('', 'read-tree', vor); const b = git(new Date().toISOString() + '\n', 'hash-object', '-w', '--stdin');
      git('', 'update-index', '--add', '--cacheinfo', '100644,' + b + ',tabellen/anstoss2.txt'); git('', 'push', '-q', 'origin', git('', 'commit-tree', git('', 'write-tree'), '-p', vor, '-m', 'Aktualisiert') + ':refs/heads/main'); return;
    } catch (e) { if (n > 5) throw panne('GitHub ließ sich nicht anstoßen: ' + String(e.stderr || e.message).trim().split('\n').pop()); await warte(Math.min(TAKT, 3000 * n)); }
  } finally { fs.rmSync(index, { force: true }); }
}
async function einer(x, ordner) {
  const { id, titel } = x.g, datei = path.join(ordner, x.datei), start = Date.now(), min = () => Math.round((Date.now() - start) / 60000) + ' min';
  if (speicher('-Als', id, '-Nachsehen') === 'DA') sage('Liegt schon bei Cloudflare: ' + titel);
  else {
    const bytes = fs.statSync(datei).size, zeichen = path.join(os.tmpdir(), id + '-' + process.pid + '.fertig'); sage('Wird hochgeladen (' + Math.round(bytes / 1e6) + ' MB): ' + titel); fs.writeFileSync(zeichen, JSON.stringify({ name: titel, bytes, ...(x.app && { app: x.app }) }));
    try { speicher('-Datei', datei, '-Als', id, '-Zeichen', zeichen); } finally { fs.rmSync(zeichen, { force: true }); } sage('Hochgeladen nach ' + min() + '. ');
  }
  await stosseAn(); sage(x.app ? 'GitHub wertet aus und vergleicht mit der App. Eingetragen wird nichts. Das Ergebnis kommt im Claude-Chat.' : 'Durchlauf 1 ist angestoßen. Die Lieder stehen in einigen Minuten in der App, Durchlauf 2 folgt von selbst.');
}
// Genau die gewünschten Tage. fertig: schon verglichen, nach einer Unterbrechung geht es mit dem Rest weiter
function tage(namen, videos, schon, wunsch) {
  const l = paare(namen, videos, new Set(), Infinity), d = wunsch.map(t => { const m = /^(\d\d)\.(\d\d)\.(\d{4})$/.exec(t); return m ? m[3] + '-' + m[2] + '-' + m[1] : t; }), da = d.map(t => l.find(x => x.g.datum === t));
  return { fehlt: wunsch.filter((t, i) => !da[i]), fertig: wunsch.filter((t, i) => da[i] && schon.has(da[i].g.id)), naechste: da.filter(x => x && !schon.has(x.g.id)) };
}
// Was in der App fehlt: vor dem ersten YouTube-Gottesdienst zählt die Kennung, sonst reicht der Tag. Liefert die Kennungen, die fertig sind
function schonDa(namen, videos) {
  const da = new Set(videos.filter(v => v.kapitel.length).map(v => v.id)), tage = new Set(videos.filter(v => !K.nurTon(v.id)).map(v => v.datum)); for (const n of namen) { const g = lies(n); if (g && tage.has(g.datum)) da.add(g.id); } return da;
}
// Einen nach dem anderen, höchstens PLATZ unterwegs. d: { liegtDa(x), hoch(x), anstoss(), stopp(), warte(), jetzt(), sage(t) }. Kommt einer nach GEDULD nicht weiter, wird einmal neu angestoßen; danach bleibt er liegen
const PLATZ = 2, GEDULD = 70 * 60000;
async function kette(l, d) {
  const weg = [], hing = []; let erster = null, seit = 0, neu = false, fertig = 0, folge = 0; const tag = x => x.g.datum.split('-').reverse().join('.');
  const raeume = async () => { // von vorn: der älteste Auftrag wird zuerst bearbeitet
    for (const x of [...weg]) if (!d.liegtDa(x)) { weg.splice(weg.indexOf(x), 1); fertig++; folge = 0; d.sage('Fertig: ' + tag(x) + ' (' + fertig + ' von ' + l.length + ')'); }
    if (weg[0] !== erster) { erster = weg[0] || null; seit = d.jetzt(); neu = false; } else if (erster && d.jetzt() - seit > GEDULD) { if (!neu) { neu = true; seit = d.jetzt(); d.sage('Dauert zu lange, wird noch einmal angestoßen: ' + tag(erster)); await d.anstoss(); } else { d.sage('HÄNGT: ' + tag(erster)); hing.push(erster); weg.shift(); erster = null; folge++; } }
  };
  for (const x of l) {
    await raeume(); while (weg.length >= PLATZ && !d.stopp() && folge < 2) { await d.warte(); await raeume(); }
    if (d.stopp() || folge >= 2) break; await d.hoch(x); weg.push(x);
  }
  const ende = d.stopp() ? 'stopp' : folge >= 2 ? 'haengt' : 'fertig'; if (ende === 'fertig') while (weg.length && !d.stopp() && folge < 2) { await d.warte(); await raeume(); }
  return { ende: d.stopp() ? 'stopp' : folge >= 2 ? 'haengt' : 'fertig', fertig, unterwegs: weg.map(tag), hing: hing.map(tag) };
}
const STOPP = () => path.join(DATEN, '.git/kkh-stopp');
async function alles(ordner, videos) {
  fs.rmSync(STOPP(), { force: true }); const alle = fs.readdirSync(ordner), klein = alle.filter(n => fs.statSync(path.join(ordner, n)).size < 2.9e9), w = auswahl(klein, schonDa(alle, videos), Infinity, '9999'); if (klein.length < alle.length) sage('Übersprungen, weil sie über 2,9 GB groß sind: ' + (alle.length - klein.length));
  if (w.doppelt.length) sage('Übersprungen, weil es zwei Videos vom selben Tag gibt: ' + w.doppelt.join(', ')); sage('In der App fehlen: ' + w.naechste.length + (w.naechste.length ? ', von ' + w.naechste[0].g.datum + ' bis ' + w.naechste[w.naechste.length - 1].g.datum : ''));
  // Eine kurze Störung beim Hochladen oder Nachsehen soll nicht alles anhalten
  const mehrmals = async f => { for (let n = 1; ; n++) try { return await f(); } catch (e) { if (n > 4 || fs.existsSync(STOPP())) throw e; sage('Störung, neuer Versuch: ' + (e.eigen ? e.message : 'unerwartet')); await warte(TAKT * 2 * n); } };
  const r = await kette(w.naechste, { liegtDa: x => { try { return speicher('-Als', x.g.id, '-Nachsehen') === 'DA'; } catch (e) { return true; } }, hoch: x => mehrmals(() => einer(x, ordner)), anstoss: () => mehrmals(stosseAn), stopp: () => fs.existsSync(STOPP()), warte: () => warte(TAKT), jetzt: Date.now, sage });
  if (r.hing.length) sage('Nicht fertig geworden: ' + r.hing.join(', ')); if (r.unterwegs.length) sage('Wird bei GitHub noch fertig: ' + r.unterwegs.join(', ')); if (r.ende === 'haengt') throw panne('Zwei hintereinander wurden nicht fertig. Bitte im Claude-Chat Bescheid geben.'); sage((r.ende === 'stopp' ? 'GESTOPPT' : 'ALLES FERTIG') + '. Fertig in diesem Durchgang: ' + r.fertig + ' von ' + w.naechste.length + '. Der Laptop wird nicht mehr gebraucht.');
}
async function los([ordner, zahl = '1', was, ...wunsch]) {
  if (ordner === 'stopp') { fs.writeFileSync(STOPP(), ''); return sage('Stopp ist gesetzt. Ein laufendes Hochladen wird noch beendet, danach kommt keins mehr.'); }
  if (ordner && zahl === 'alle') { if (!fs.existsSync(ordner)) throw panne('Der Ordner fehlt. Ist die externe Festplatte angeschlossen? ' + ordner); sage('Die App wird gefragt …'); return alles(ordner, (await require('./gesamt.js').hole()).videos); }
  if (!ordner || !/^[1-9]\d?$/.test(zahl)) throw panne('Aufruf: node block.js "Ordner mit den Videos" [Anzahl]'); if (!fs.existsSync(ordner)) throw panne('Der Ordner fehlt. Ist die externe Festplatte angeschlossen? ' + ordner);
  sage('Die App wird gefragt …'); const { videos } = await require('./gesamt.js').hole();
  if (was === 'vergleich') { const MERK = path.join(DATEN, '.git/kkh-vergleich'), schon = new Set(fs.existsSync(MERK) ? fs.readFileSync(MERK, 'utf8').split('\n') : []), namen = fs.readdirSync(ordner).filter(n => fs.statSync(path.join(ordner, n)).size < 2.9e9), t = wunsch.length ? tage(namen, videos, schon, wunsch) : null; if (t && t.fehlt.length) throw panne('Nicht geeignet oder nicht da: ' + t.fehlt.join(', ') + '. Es wurde nichts hochgeladen.'); if (t && t.fertig.length) sage('Schon verglichen: ' + t.fertig.join(', '));
    const p = t ? t.naechste : paare(namen, videos, schon, +zahl); if (!p.length) throw panne('Kein passender Gottesdienst gefunden.'); for (const x of p) { await einer(x, ordner); fs.appendFileSync(MERK, x.g.id + '\n'); } return sage('FERTIG. Der Laptop wird nicht mehr gebraucht.'); }
  const w = auswahl(fs.readdirSync(ordner), new Set(videos.filter(v => v.kapitel.length).map(v => v.id)), +zahl);
  if (w.doppelt.length) sage('Übersprungen, weil es zwei Videos vom selben Tag gibt: ' + w.doppelt.join(', ')); sage('Noch offen: ' + w.offen + ' von ' + w.alle + '. In diesem Block: ' + w.naechste.length); for (const x of w.naechste) await einer(x, ordner);
  sage('BLOCK FERTIG. Noch offen: ' + (w.offen - w.naechste.length));
}
module.exports = { schonDa, kette, auswahl, paare, tage, stosseAn };
if (require.main === module) los(process.argv.slice(2)).catch(e => { sage('ANGEHALTEN: ' + (e.eigen ? e.message : String(e.stderr || e.message).trim().split('\n').pop())); process.exitCode = 1; });
