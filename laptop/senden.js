// Läuft auf dem Laptop: prüft eine Tabelle, verschließt sie und schickt sie über das Daten-Repo in die App.
// node senden.js tabelle.json           prüfen, senden, warten bis GitHub sie eingetragen hat
// node senden.js tabelle.json --nur-pruefen
// node senden.js tabelle.json --nachsehen   sendet und holt zum Vergleich zurück, was in der App steht
// Ordner des Daten-Repos: Umgebungsvariable KKH_DATEN, sonst neben diesem Repo. Commit-Texte sind öffentlich: nie etwas Inhaltliches.
'use strict';
const fs = require('node:fs'), path = require('node:path'), { execFileSync } = require('node:child_process');
const K = require('../kern.js'), U = require('../pruefer/umschlag.js');
const DATEN = process.env.KKH_DATEN || path.join(__dirname, '../../kkh-aufnahmen-daten'), EIN = 'tabellen/eingang.txt', TAKT = +process.env.KKH_TAKT || 3000, GEDULD = +process.env.KKH_GEDULD || 180000;
const warte = ms => new Promise(f => setTimeout(f, ms)), ende = (t, c = 1) => { console.log(t); process.exit(c); };
const git = (...a) => execFileSync('git', ['-C', DATEN, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 }).trim();
const blob = f => { try { return git('rev-parse', '-q', '--verify', 'origin/main:' + f); } catch (e) { return ''; } };
// Fehler deutlich nennen, statt dass die App eine Zeile still weglässt
function pruefe(t) {
  const f = []; if (!t || t.kkhTabelle !== 1 || !Array.isArray(t.gottesdienste) || !t.gottesdienste.length) return ['Das ist keine Tabelle (kkhTabelle: 1, gottesdienste: […]).'];
  for (const g of t.gottesdienste) {
    if (!K.ID.test(g.id || '')) f.push('id fehlt oder ist falsch.'); if (!/^\d{4}-\d\d-\d\d$/.test(g.datum || '')) f.push('datum fehlt (JJJJ-MM-TT).'); if (!Array.isArray(g.kapitel)) { f.push('kapitel fehlt.'); continue; }
    let vor = null; g.kapitel.forEach((k, i) => {
      const wo = 'Zeile ' + (i + 1) + ' (' + k.von + '): ', von = K.sekunden(String(k.von || '')), bis = k.bis === undefined ? null : K.sekunden(String(k.bis));
      if (von === null) return f.push(wo + 'von ist keine Zeit.'); if (k.bis !== undefined && bis === null) f.push(wo + 'bis ist keine Zeit.'); if (bis !== null && bis <= von) f.push(wo + 'bis liegt nicht nach von.');
      if (!K.KATEGORIEN.includes(k.kat)) f.push(wo + 'unbekannte Art „' + k.kat + '“.'); if (vor && von < vor.von) f.push(wo + 'steht nicht in zeitlicher Reihenfolge.'); if (vor && vor.bis !== null && von < vor.bis) f.push(wo + 'beginnt vor dem Ende der Zeile davor.');
      if (k.bis === undefined && i < g.kapitel.length - 1) f.push(wo + 'bis fehlt; offen darf nur die letzte Zeile sein.'); vor = { von, bis };
    });
  }
  return f;
}
async function hole() { for (let n = 0; ; n++) try { git('fetch', '-q', 'origin', 'main'); return; } catch (e) { if (n > 3) throw e; await warte(TAKT * (n + 1)); } }
module.exports = { pruefe };
if (require.main === module) (async () => {
  const [datei, ...wahl] = process.argv.slice(2); if (!datei) ende('Aufruf: node senden.js tabelle.json [--nur-pruefen | --nachsehen]');
  const t = JSON.parse(fs.readFileSync(datei, 'utf8').replace(/^\uFEFF/, '')), f = pruefe(t); if (f.length) ende('NICHT GESENDET:\n' + f.join('\n'));
  const zahl = t.gottesdienste.reduce((n, g) => n + g.kapitel.length, 0); if (wahl.includes('--nur-pruefen')) ende('Tabelle in Ordnung, ' + zahl + ' Einträge.', 0);
  const code = K.neuerCode(), nach = wahl.includes('--nachsehen'); if (nach) { t.offenAn = U.adresse(code); t.zeige = t.gottesdienste.map(g => g.id); }
  const start = Date.now(), MERK = path.join(DATEN, '.git/kkh-mein'); let mein = ''; const letzte = fs.existsSync(MERK) ? fs.readFileSync(MERK, 'utf8') : '-';
  for (let n = 0; ; n++) {
    await hole();
    if (blob(EIN) && blob(EIN) !== letzte) { if (Date.now() - start > GEDULD) ende('NICHT GESENDET: Es liegt noch eine andere Tabelle zum Eintragen da. Später noch einmal senden.'); await warte(TAKT); continue; } // nie eine fremde Tabelle überschreiben; die eigene liegengebliebene ersetzt die neue
    git('checkout', '-q', '-B', 'main', 'origin/main'); git('reset', '-q', '--hard', 'origin/main');
    fs.mkdirSync(path.join(DATEN, 'tabellen'), { recursive: true }); fs.writeFileSync(path.join(DATEN, EIN), U.verschliesse(t, fs.readFileSync(path.join(DATEN, 'tabellen/schluessel.txt'), 'utf8')) + '\n');
    git('add', EIN); git('-c', 'user.name=KKH Laptop', '-c', 'user.email=laptop@users.noreply.github.com', 'commit', '-q', '-m', 'Aktualisiert');
    try { git('push', '-q', 'origin', 'main'); mein = git('rev-parse', 'HEAD:' + EIN); fs.writeFileSync(MERK, mein); break; } catch (e) { if (n > 5) ende('NICHT GESENDET: ' + String(e.stderr || e.message).trim().split('\n').pop()); await warte(TAKT); }
  }
  for (;;) { await warte(TAKT); await hole(); if (blob(EIN) !== mein) break; if (Date.now() - start > GEDULD) ende('Gesendet, aber GitHub hat sie nach ' + Math.round(GEDULD / 1000) + ' Sekunden noch nicht eingetragen. In der App nachsehen.'); }
  let text = 'EINGETRAGEN: ' + zahl + ' Einträge, nach ' + Math.round((Date.now() - start) / 1000) + ' Sekunden.';
  if (nach) {
    let l = null; for (let n = 0; n < 15 && !l; n++) { try { l = U.oeffne(git('show', 'origin/main:tabellen/offen.txt'), code); } catch (e) { await warte(TAKT); await hole(); } }
    text += l ? '\nIn der App steht:\n' + l.map(([id, datum, kap]) => id + ' ' + datum + '\n' + kap.map(k => K.zeit(k.von || k.t) + '–' + (k.bis ? K.zeit(k.bis) : 'offen') + ' | ' + k.kat + ' | ' + k.titel + (k.unsicher ? ' | unsicher' : '')).join('\n')).join('\n') : '\nNachsehen hat nicht geklappt.';
  }
  ende(text, 0);
})().catch(e => ende('FEHLER: ' + String(e.stderr || e.message).trim().split('\n').pop()));
