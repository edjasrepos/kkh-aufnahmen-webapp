// Läuft auf dem Laptop: einzelne Einträge in der App ansehen oder berichtigen, gleicher Weg wie senden.js. Commit-Texte sind öffentlich: nie etwas Inhaltliches.
// Ordner des Daten-Repos: Umgebungsvariable KKH_DATEN, sonst neben diesem Repo. DATEI gehört nach stand/, nie in ein Repo.
// node berichtige.js liste            Kennung und Datum aller Gottesdienste mit Kapiteln
// node berichtige.js zeige ID         Einträge eines Gottesdienstes
// node berichtige.js aendere ID DATEI DATEI = JSON-Liste [{video,id,alt:{art,titel},neu:{titel}}], danach Einträge zeigen
'use strict';
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process');
const K = require('../kern.js'), U = require('../pruefer/umschlag.js'), DATEN = process.env.KKH_DATEN || path.join(__dirname, '../../kkh-aufnahmen-daten'), EIN = 'tabellen/eingang.txt', MERK = path.join(DATEN, '.git/kkh-mein');
const git = (...a) => execFileSync('git', ['-C', DATEN, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 }).trim(), warte = ms => new Promise(f => setTimeout(f, ms));
const blob = f => { try { return git('rev-parse', '-q', '--verify', 'origin/main:' + f); } catch (e) { return ''; } };
(async () => {
  const [was, id, datei] = process.argv.slice(2), code = K.neuerCode(), t = { offenAn: U.adresse(code) }; let mein = '';
  if (was === 'liste') t.mitKapiteln = true; else if ((was === 'zeige' || was === 'aendere') && K.ID.test(id || '')) t.zeige = [id]; else throw new Error('Aufruf siehe Kopf der Datei.');
  if (was === 'aendere') t.berichtigung = JSON.parse(fs.readFileSync(datei, 'utf8'));
  for (let n = 0; ; n++) {
    git('fetch', '-q', 'origin', 'main'); if (blob(EIN)) { if (n > 30) throw new Error('Es liegt noch eine andere Tabelle da, nichts gesendet.'); await warte(3000); continue; }
    git('checkout', '-q', '-B', 'main', 'origin/main'); git('reset', '-q', '--hard', 'origin/main');
    fs.writeFileSync(path.join(DATEN, EIN), U.verschliesse(t, fs.readFileSync(path.join(DATEN, 'tabellen/schluessel.txt'), 'utf8')) + '\n');
    git('add', EIN); git('-c', 'user.name=KKH Laptop', '-c', 'user.email=laptop@users.noreply.github.com', 'commit', '-q', '-m', 'Aktualisiert');
    try { git('push', '-q', 'origin', 'main'); mein = git('rev-parse', 'HEAD:' + EIN); fs.writeFileSync(MERK, mein); break; } catch (e) { if (n > 5) throw e; await warte(3000); }
  }
  for (let n = 0; ; n++) {
    await warte(3000); git('fetch', '-q', 'origin', 'main');
    if (blob(EIN) !== mein) try { const l = U.oeffne(git('show', 'origin/main:tabellen/offen.txt'), code); console.log(l.map(v => Array.isArray(v[2]) ? v[0] + ' ' + v[1] + '\n' + v[2].map(k => [k.id, K.zeit(k.t) + '–' + (k.bis ? K.zeit(k.bis) : 'offen'), k.kat, k.art, k.titel, k.unsicher ? 'unsicher' : ''].join(' | ')).join('\n') : v.join(' ')).join('\n')); return; } catch (e) {}
    if (n > 50) throw new Error('Gesendet, aber keine Antwort. Später nachsehen.');
  }
})().catch(e => { console.log('FEHLER: ' + String(e.stderr || e.message).trim().split('\n').pop()); process.exit(1); });
