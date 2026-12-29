// Läuft auf dem Laptop: bringt ältere Gottesdienste einen nach dem anderen in die App. Der Laptop lädt nur hoch, alles andere machen GitHub und Claude.
// node block.js "ORDNER mit den Videos" [ANZAHL]   ohne Anzahl: 3
// Je Video: hochladen, GitHub anstoßen, warten, bis die Kapitel in der App stehen und das Video bei Cloudflare gelöscht ist, dann das nächste.
// Von neu nach alt, nur vor dem 23.03.2023 und nur, was in der App noch keine Kapitel hat. Die Videos werden nur gelesen, nie geändert, verschoben oder gelöscht.
// Nach einer Unterbrechung einfach noch einmal starten. Bei einem Fehler bleibt der Block stehen.
'use strict';
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawnSync, execFileSync } = require('node:child_process'), { lies } = require('./gottesdienst.js');
const PWSH = process.env.PWSH || 'powershell', DATEN = process.env.KKH_DATEN || path.join(__dirname, '../../kkh-aufnahmen-daten'), TAKT = +process.env.KKH_TAKT || 60000, GEDULD = +process.env.KKH_GEDULD || 4 * 3600000;
const warte = ms => new Promise(f => setTimeout(f, ms)), panne = t => Object.assign(new Error(t), { eigen: true }), sage = t => console.log(new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + '  ' + t);
function speicher(...x) {
  const r = spawnSync(PWSH, ['-NoProfile', ...(process.platform === 'win32' ? ['-ExecutionPolicy', 'Bypass'] : []), '-File', path.join(__dirname, '../ton/ordner.ps1'), ...x, ...(process.env.KKH_EINSTELLUNGEN ? ['-Einstellungen', process.env.KKH_EINSTELLUNGEN] : [])], { encoding: 'utf8', windowsHide: true });
  const l = String(r.stdout || '').trim().split(/\r?\n/).pop(); if (r.status !== 0) throw panne(l || (r.error ? r.error.message : 'ordner.ps1 ist gescheitert.')); return l;
}
// Die nächsten Videos; doppelt: verschiedene Dateien mit derselben Kennung, das muss ein Mensch klären
function auswahl(namen, fertig, zahl) {
  const l = namen.filter(n => /\.(webm|mp4|mkv|mov)$/i.test(n)).map(n => ({ datei: n, g: lies(n) })).filter(x => x.g && x.g.datum < '2023-03-23').sort((x, y) => y.g.datum.localeCompare(x.g.datum) || x.g.id.localeCompare(y.g.id)), offen = l.filter(x => !fertig.has(x.g.id)), mal = id => l.filter(x => x.g.id === id).length;
  return { alle: l.length, offen: offen.length, doppelt: [...new Set(offen.filter(x => mal(x.g.id) > 1).map(x => x.g.datum))], naechste: offen.filter(x => mal(x.g.id) === 1).slice(0, zahl) };
}
// Eine Zeitangabe ins Daten-Repo legen: Das startet „Gottesdienst auswerten“. Ohne den Arbeitsordner anzufassen, den KKH Live zugleich benutzt
async function stosseAn() {
  const index = path.join(os.tmpdir(), 'kkh-anstoss-' + process.pid), git = (ein, ...a) => execFileSync('git', ['-C', DATEN, '-c', 'user.name=KKH Laptop', '-c', 'user.email=laptop@users.noreply.github.com', ...a], { encoding: 'utf8', input: ein, stdio: ['pipe', 'pipe', 'pipe'], timeout: 60000, env: { ...process.env, GIT_INDEX_FILE: index } }).trim();
  try {
    for (let n = 1; ; n++) try {
      git('', 'fetch', '-q', 'origin', 'main'); const vor = git('', 'rev-parse', 'FETCH_HEAD'); git('', 'read-tree', vor); const b = git(new Date().toISOString() + '\n', 'hash-object', '-w', '--stdin');
      git('', 'update-index', '--add', '--cacheinfo', '100644,' + b + ',tabellen/anstoss.txt'); git('', 'push', '-q', 'origin', git('', 'commit-tree', git('', 'write-tree'), '-p', vor, '-m', 'Aktualisiert') + ':refs/heads/main'); return;
    } catch (e) { if (n > 5) throw panne('GitHub ließ sich nicht anstoßen: ' + String(e.stderr || e.message).trim().split('\n').pop()); await warte(Math.min(TAKT, 3000 * n)); }
  } finally { fs.rmSync(index, { force: true }); }
}
async function einer(x, ordner) {
  const { id, titel } = x.g, datei = path.join(ordner, x.datei), start = Date.now(), min = () => Math.round((Date.now() - start) / 60000) + ' min';
  if (speicher('-Als', id, '-Nachsehen') === 'DA') sage('Liegt schon bei Cloudflare: ' + titel);
  else {
    const bytes = fs.statSync(datei).size, zeichen = path.join(os.tmpdir(), id + '-' + process.pid + '.fertig'); sage('Wird hochgeladen (' + Math.round(bytes / 1e6) + ' MB): ' + titel); fs.writeFileSync(zeichen, JSON.stringify({ name: titel, bytes }));
    try { speicher('-Datei', datei, '-Als', id, '-Zeichen', zeichen); } finally { fs.rmSync(zeichen, { force: true }); } sage('Hochgeladen nach ' + min() + '. Jetzt arbeiten GitHub und Claude.');
  }
  await stosseAn();
  for (let pannen = 0; ;) { await warte(TAKT); let s = 'DA'; try { s = speicher('-Als', id, '-Nachsehen'); pannen = 0; } catch (e) { if (++pannen > 10) throw e; } if (s === 'FORT') return sage('FERTIG in der App nach ' + min() + ': ' + titel); if (Date.now() - start > GEDULD) throw panne('Nach ' + min() + ' ist der Gottesdienst noch nicht in der App: ' + titel + '. Bitte im Claude-Chat Bescheid geben.'); }
}
async function los([ordner, zahl = '3']) {
  if (!ordner || !/^[1-9]\d?$/.test(zahl)) throw panne('Aufruf: node block.js "Ordner mit den Videos" [Anzahl]'); if (!fs.existsSync(ordner)) throw panne('Der Ordner fehlt. Ist die externe Festplatte angeschlossen? ' + ordner);
  sage('Die App wird gefragt, was noch fehlt …'); const { videos } = await require('./gesamt.js').hole(), w = auswahl(fs.readdirSync(ordner), new Set(videos.filter(v => v.kapitel.length).map(v => v.id)), +zahl);
  if (w.doppelt.length) sage('Übersprungen, weil es zwei Videos vom selben Tag gibt: ' + w.doppelt.join(', ')); sage('Noch offen: ' + w.offen + ' von ' + w.alle + '. In diesem Block: ' + w.naechste.length); for (const x of w.naechste) await einer(x, ordner);
  sage('BLOCK FERTIG. Noch offen: ' + (w.offen - w.naechste.length));
}
module.exports = { auswahl, stosseAn };
if (require.main === module) los(process.argv.slice(2)).catch(e => { sage('ANGEHALTEN: ' + (e.eigen ? e.message : String(e.stderr || e.message).trim().split('\n').pop())); process.exitCode = 1; });
