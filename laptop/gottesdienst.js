// Läuft auf dem Laptop: bringt einen Gottesdienst, den es nur als Datei gibt, mit Ton und zunächst ohne Kapitel in die App.
// node gottesdienst.js "D:\…\Klosterkirche Hennef 19.03.2023 Gottesdienst.webm"            herausziehen, hochladen, eintragen
// node gottesdienst.js "…" --nur-zeigen    nur Kennung, Datum und Titel nennen
// Das Video bleibt unverändert, wo es ist. Datum und Titel kommen aus dem Dateinamen; „(2)“ am Ende ist der zweite Gottesdienst des Tages.
// Die Tabelle liegt danach als stand/KENNUNG.json bereit, KKH Offline trägt dort die Kapitel ein.
'use strict';
const fs = require('node:fs'), path = require('node:path'), { spawnSync } = require('node:child_process'), K = require('../kern.js');
const STAND = process.env.KKH_STAND || path.join(__dirname, '../../stand'), PWSH = process.env.PWSH || 'powershell';
function lies(datei) {
  const name = path.win32.basename(datei).replace(/\.\w+$/, '').normalize('NFC'), m = /\s*\((\d)\)$/.exec(name), titel = m ? name.slice(0, m.index) : name, d = /(\d\d)\.(\d\d)\.(\d{4})/.exec(titel), nr = m ? +m[1] : 1; if (!d || nr < 1) return null;
  const datum = d[3] + '-' + d[2] + '-' + d[1], id = K.tonId(datum, nr); return K.nurTon(id) && !isNaN(new Date(datum + 'T12:00:00Z')) ? { id, datum, titel: titel + (nr > 1 ? ' (' + nr + ')' : '') } : null;
}
if (require.main === module) {
  const ende = (t, c = 1) => { console.log(t); process.exit(c); }, [datei, wahl] = process.argv.slice(2); if (!datei) ende('Aufruf: node gottesdienst.js "Video" [--nur-zeigen]');
  const g = lies(datei); if (!g) ende('NICHT EINGETRAGEN: Im Dateinamen fehlt das Datum (TT.MM.JJJJ).'); console.log(g.id + ' | ' + g.datum + ' | ' + g.titel); if (wahl === '--nur-zeigen') process.exit(0);
  const ziel = path.join(STAND, g.id + '.json'); if (fs.existsSync(ziel) && JSON.parse(fs.readFileSync(ziel, 'utf8')).gottesdienste[0].kapitel.length) ende('NICHT EINGETRAGEN: Dieser Gottesdienst hat schon Kapitel (' + ziel + ').');
  const r = spawnSync(PWSH, ['-NoProfile', ...(process.platform === 'win32' ? ['-ExecutionPolicy', 'Bypass'] : []), '-File', path.join(__dirname, '../ton/ordner.ps1'), '-Datei', path.resolve(datei), '-Als', g.id, ...(process.env.KKH_EINSTELLUNGEN ? ['-Einstellungen', process.env.KKH_EINSTELLUNGEN] : [])], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  const aus = r.stdout || ''; process.stdout.write(aus.replace(/^LAENGE.*\r?\n?/m, '')); const l = /^LAENGE (\d+)/m.exec(aus); if (r.status !== 0 || !l) ende('NICHT EINGETRAGEN: Der Ton ist nicht vollständig bei Cloudflare.' + (r.error ? ' ' + r.error.message : ''));
  fs.mkdirSync(STAND, { recursive: true }); fs.writeFileSync(ziel, JSON.stringify({ kkhTabelle: 1, gottesdienste: [{ id: g.id, neu: true, name: g.titel, datum: g.datum, dauer: +l[1], kapitel: [] }] }, null, 1) + '\n');
  process.exit(spawnSync(process.execPath, [process.env.KKH_SENDEN || path.join(__dirname, 'senden.js'), ziel], { stdio: 'inherit' }).status || 0);
}
module.exports = { lies };
