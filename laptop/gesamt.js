// Läuft auf dem Laptop: holt den ganzen Stand aus der App und schreibt ihn lesbar ins private Archiv kkh-aufnahmen:
// gesamt/gottesdienste.json (vollständig) und gesamt/eintraege.csv (eine Zeile je Eintrag, für Excel).
// node gesamt.js                holen, schreiben, ins private Repo hochladen
// node gesamt.js --nur-lokal    ohne Hochladen
// Die App ist die Quelle: Die Dateien werden jedes Mal neu geschrieben. Nur „audio“ (datei, versatz in Sekunden) wird von Hand in der JSON gepflegt und bleibt erhalten.
// „dauer“ (Länge des ganzen Videos in Sekunden) bleibt ebenfalls stehen, wenn die App keine kennt.
// Ordner: KKH_DATEN und KKH_ARCHIV, sonst neben diesem Repo. Ist das Archiv öffentlich, wird nichts geschrieben.
'use strict';
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process'), K = require('../kern.js'), U = require('../pruefer/umschlag.js');
const DATEN = process.env.KKH_DATEN || path.join(__dirname, '../../kkh-aufnahmen-daten'), ARCHIV = process.env.KKH_ARCHIV || path.join(__dirname, '../../kkh-aufnahmen'), EIN = 'tabellen/eingang.txt', MERK = path.join(DATEN, '.git/kkh-mein');
const git = (wo, ...a) => execFileSync('git', ['-C', wo, '-c', 'user.name=KKH Laptop', '-c', 'user.email=laptop@users.noreply.github.com', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000, maxBuffer: 5e7 }).trim(), warte = ms => new Promise(f => setTimeout(f, ms));
const blob = () => { try { return git(DATEN, 'rev-parse', '-q', '--verify', 'origin/main:' + EIN); } catch (e) { return ''; } };
async function hole() {
  const code = K.neuerCode(); let mein = '';
  for (let n = 0; ; n++) {
    git(DATEN, 'fetch', '-q', 'origin', 'main'); if (blob()) { if (n > 40) throw new Error('Es liegt noch eine andere Tabelle da. Später noch einmal.'); await warte(3000); continue; }
    git(DATEN, 'checkout', '-q', '-B', 'main', 'origin/main'); git(DATEN, 'reset', '-q', '--hard', 'origin/main');
    fs.writeFileSync(path.join(DATEN, EIN), U.verschliesse({ offenAn: U.adresse(code), alles: true }, fs.readFileSync(path.join(DATEN, 'tabellen/schluessel.txt'), 'utf8')) + '\n');
    git(DATEN, 'add', EIN); git(DATEN, 'commit', '-q', '-m', 'Aktualisiert');
    try { git(DATEN, 'push', '-q', 'origin', 'main'); mein = git(DATEN, 'rev-parse', 'HEAD:' + EIN); fs.writeFileSync(MERK, mein); break; } catch (e) { if (n > 5) throw e; await warte(3000); }
  }
  for (let n = 0; n < 60; n++) {
    await warte(3000); git(DATEN, 'fetch', '-q', 'origin', 'main'); if (blob() === mein) continue;
    let x; try { x = U.oeffne(git(DATEN, 'show', 'origin/main:tabellen/offen.txt'), code); } catch (e) { continue; }
    if (!x || !Array.isArray(x.videos)) throw new Error('GitHub kennt „alles“ noch nicht.'); return x;
  }
  throw new Error('Keine Antwort von GitHub. Später noch einmal.');
}
function baue({ videos, ohne }, alt) {
  const audio = new Map(((alt && alt.gottesdienste) || []).filter(g => g.audio).map(g => [g.video, g.audio])), lang = new Map(((alt && alt.gottesdienste) || []).map(g => [g.video, g.dauer])), leer = { datei: '', versatz: 0 };
  const g = [...videos, ...ohne.map(v => ({ ...v, kapitel: [] }))].sort((a, b) => a.datum.localeCompare(b.datum) || a.id.localeCompare(b.id)).map(({ id, titel, datum, dauer, kapitel, ...rest }) => ({ video: id, datum, titel, dauer: dauer || lang.get(id) || 0, audio: audio.get(id) || leer, ...rest,
    eintraege: kapitel.map(k => ({ ...k, beginn: K.zeit(k.von || k.t), ende: k.bis ? K.zeit(k.bis) : '' })) }));
  const feld = x => { let s = String(x === undefined ? '' : x); if (/^[=+@-]/.test(s)) s = "'" + s; return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = [['Datum', 'Beginn', 'Ende', 'Kategorie', 'Bezeichnung', 'Titel', 'Notiz', 'Unsicher', 'Von Hand', 'Video', 'Videotitel', 'Audiodatei', 'Audioversatz', 'Gesamtdauer'], ...g.flatMap(v => v.eintraege.map(k => [v.datum, k.beginn, k.ende, k.kat, k.art, k.titel, k.notiz, k.unsicher ? 'ja' : '', k.hand ? 'ja' : '', 'https://youtu.be/' + v.video, v.titel, v.audio.datei, v.audio.versatz, v.dauer ? K.zeit(v.dauer) : '']))];
  return { json: JSON.stringify({ hinweis: 'Erzeugt von laptop/gesamt.js aus der App. Zeiten in Sekunden ab Beginn des Videos: t = Beginn, von = genauer Beginn, bis = Ende. Zeit in der Audiodatei = Zeit + audio.versatz. Nur audio von Hand ändern. Nie veröffentlichen.', gottesdienste: g }, null, 1) + '\n', csv: '\uFEFF' + csv.map(z => z.map(feld).join(';')).join('\r\n') + '\r\n', zahl: [g.length, csv.length - 1] };
}
async function privat() { // öffentlich ist es genau dann, wenn GitHub es ohne Anmeldung zeigt
  const m = /github\.com[/:]([^/]+\/[^/]+?)(\.git)?$/.exec(git(ARCHIV, 'remote', 'get-url', 'origin')); if (!m || !/\/kkh-aufnahmen$/.test(m[1])) throw new Error('Der Archivordner gehört nicht zum Repo kkh-aufnahmen.');
  const r = await fetch('https://github.com/' + m[1], { method: 'HEAD', signal: AbortSignal.timeout(20000) }); if (r.status !== 404) throw new Error('Das Archiv scheint öffentlich zu sein (Antwort ' + r.status + '). Nichts geschrieben.');
}
if (require.main === module) (async () => {
  const lokal = process.argv.includes('--nur-lokal'), ordner = path.join(ARCHIV, 'gesamt'), ziel = path.join(ordner, 'gottesdienste.json'); await privat(); git(ARCHIV, 'pull', '-q', '--rebase', '--autostash');
  const alt = fs.existsSync(ziel) ? JSON.parse(fs.readFileSync(ziel, 'utf8')) : null, x = baue(await hole(), alt), vorher = alt ? alt.gottesdienste.length : 0;
  if (x.zahl[0] < vorher) throw new Error('In der App stehen weniger Gottesdienste (' + x.zahl[0] + ') als in der Gesamtdatei (' + vorher + '). Nichts geschrieben, bitte nachsehen.');
  fs.mkdirSync(ordner, { recursive: true }); fs.writeFileSync(ziel, x.json); fs.writeFileSync(path.join(ordner, 'eintraege.csv'), x.csv);
  if (!lokal) { git(ARCHIV, 'add', 'gesamt'); if (git(ARCHIV, 'status', '--porcelain', 'gesamt')) git(ARCHIV, 'commit', '-q', '-m', 'Gesamtdatei aktualisiert', '--', 'gesamt'); git(ARCHIV, 'push', '-q'); }
  console.log('GESAMTDATEI: ' + x.zahl[0] + ' Gottesdienste, ' + x.zahl[1] + ' Einträge' + (lokal ? ', nur lokal.' : ', hochgeladen.'));
})().catch(e => { console.log('FEHLER: ' + String(e.stderr || e.message).trim().split('\n').pop()); process.exit(1); });
module.exports = { baue, hole };
