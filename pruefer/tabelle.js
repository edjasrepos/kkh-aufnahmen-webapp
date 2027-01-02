// Läuft bei GitHub im Daten-Repo: trägt eine verschlossene Tabelle (tabellen/eingang.txt) in die Daten ein und räumt sie weg.
// Inhalt: Tabelle wie in kern.js oder { zurueck: true } für den Stand vor der letzten Tabelle.
// Mit offenAn (Adresse eines Umschlags) kommt in tabellen/offen.txt verschlossen zurück, welche Gottesdienste noch keine Kapitel haben: nur Kennung und Datum.
// Zusätzlich mitKapiteln: true gibt stattdessen die mit Kapiteln zurück: Kennung, Datum, Zahl der Einträge, davon aus einer Tabelle.
// zeige: [Kennungen] gibt verschlossen deren Einträge zurück, um das Eintragen nachzuprüfen.
// alles: true gibt verschlossen den ganzen Stand zurück: { videos, ohne }, für die Gesamtdatei im privaten Archiv (laptop/gesamt.js).
// Die Ausgaben sind öffentlich: nur Anzahlen, nie Titel, Daten, Links, Video-IDs oder Schlüssel.
// berichtigung: [...] ändert einzelne Einträge, siehe berichtige in kern.js.
'use strict';
const K = require('../kern.js'), U = require('./umschlag.js'), N = require('./nachricht.js'), T = require('./ton.js');
const { REPO, GITHUB_TOKEN, ZUGANGSCODE } = process.env, PAUSE = +process.env.PAUSE_MS || 1000;
const kopf = { Authorization: 'Bearer ' + GITHUB_TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'kkh-aufnahmen' };
const panne = text => Object.assign(new Error(text), { eigen: true }), warte = ms => new Promise(f => setTimeout(f, ms));
// Kurze Störungen bei GitHub (Fehler 5xx, 429, keine Verbindung) bis zu fünfmal neu versuchen; war doch schon gespeichert, meldet GitHub 409 oder 422, und wieder() liest neu
async function api(datei, method, body, n = 1) {
  const nochmal = async text => { if (n > 5) throw panne(text); await warte(PAUSE * 2 ** n); return api(datei, method, body, n + 1); };
  let r; try { r = await fetch('https://api.github.com/repos/' + REPO + '/contents/' + datei, { method: method || 'GET', headers: kopf, body: body && JSON.stringify({ message: 'Aktualisiert', ...body }), signal: AbortSignal.timeout(25000) }); } catch (e) { return nochmal('GitHub ist nicht erreichbar.'); }
  if ([404, 409, 422].includes(r.status)) return { status: r.status }; if (r.status >= 500 || r.status === 429) return nochmal('GitHub antwortet mit Fehler ' + r.status + '.'); if (!r.ok) throw panne('GitHub antwortet mit Fehler ' + r.status + '.');
  const j = await r.json(); return { status: 200, sha: j.sha, text: typeof j.content === 'string' ? Buffer.from(j.content, 'base64').toString() : '' };
}
const b64 = t => Buffer.from(t).toString('base64');
// anlegen oder ersetzen; true, wenn gespeichert
const lege = async (datei, text, sha) => (await api(datei, 'PUT', { content: b64(text), ...(sha && { sha }) })).status === 200;
const wieder = async f => { for (let n = 0; n < 5; n++) { if (await f()) return; await warte(PAUSE * (n + 1)); } throw panne('Es wurde ständig gleichzeitig gespeichert.'); };
(async () => {
  if (!ZUGANGSCODE) throw panne('Das Secret ZUGANGSCODE fehlt.');
  if (!K.codeGueltig(ZUGANGSCODE)) throw panne('Das Secret ZUGANGSCODE ist kein gültiger Zugangscode (43 Zeichen hinter #e=).');
  const adresse = U.adresse(ZUGANGSCODE);
  await wieder(async () => { const s = await api('tabellen/schluessel.txt'); return s.text === adresse || lege('tabellen/schluessel.txt', adresse, s.sha); });
  if (await T.zugang(ZUGANGSCODE, api, lege, wieder)) console.log('Zugang zum Ton für die App erneuert.');
  const ein = await api('tabellen/eingang.txt'); if (ein.status === 404) return console.log('Schlüssel liegt bereit, keine Tabelle da.');
  let t; try { t = U.oeffne(ein.text, ZUGANGSCODE); } catch (e) { throw panne('Die Tabelle lässt sich nicht öffnen. Wurde der Zugangscode geändert? Dann muss sie neu verschlossen werden.'); }
  const zurueck = t && t.zurueck === true, tab = zurueck ? null : K.liesTabelle(t); const korrektur = !zurueck && !tab && t && Array.isArray(t.berichtigung) ? t.berichtigung : null; const offen = t && /^[\w-]{43}$/.test(t.offenAn) ? t.offenAn : ''; if (!zurueck && !tab && !korrektur && !offen) throw panne('Der Umschlag enthält keine Tabelle.');
  for (const g of tab || []) if (K.nurTon(g.id)) await T.gibFrei(g.id); // erst der Ton, dann die App
  let vorher = [], meldung = '', liste = [], fertig = null;
  if (zurueck) { const v = await api('tabellen/vorher.txt'); if (v.status === 404) throw panne('Es gibt keinen Stand zum Zurückholen.'); vorher = await K.entschluessle(v.text, ZUGANGSCODE); }
  await wieder(async () => {
    const s = await api('daten.txt'); if (s.status === 404) throw panne('Es sind keine Daten da.');
    let d; try { d = K.sauberDaten(await K.entschluessle(s.text, ZUGANGSCODE)); } catch (e) { throw panne('Der Zugangscode passt nicht. Bitte das Secret ZUGANGSCODE erneuern.'); }
    const alt = JSON.stringify(d);
    if (zurueck) { K.nimmZurueck(d, vorher); meldung = 'Zurückgenommen: ' + vorher.length + ' Gottesdienste.'; }
    else if (tab) { const e = K.wendeTabelleAn(d, tab, Math.floor(Date.now() / 1000)); vorher = e.vorher; meldung = 'Eingetragen: ' + e.geaendert.length + ' Gottesdienste, nicht gefunden: ' + e.fehlt.length + '.'; }
    else if (korrektur) { const e = K.berichtige(d, korrektur); vorher = e.vorher; meldung = 'Berichtigt: ' + e.geaendert + ' Einträge, unverändert gelassen: ' + e.bleibt + '.'; }
    if (tab || korrektur) { const e = K.trageTitelNach(d); for (const v of e.vorher) if (!vorher.some(x => x.id === v.id)) vorher.push(v); if (e.geaendert) meldung += ' Titel nachgetragen: ' + e.geaendert + '.'; }
    d = fertig = K.sauberDaten(d); liste = t && t.alles === true ? { videos: d.videos, ohne: d.ohne } : t && Array.isArray(t.zeige) ? d.videos.filter(v => t.zeige.includes(v.id)).map(v => [v.id, v.datum, v.kapitel]) : t.mitKapiteln === true ? d.videos.map(v => [v.id, v.datum, v.kapitel.length, v.kapitel.filter(k => k.auto).length]) : d.ohne.map(v => [v.id, v.datum]); return JSON.stringify(d) === alt || lege('daten.txt', await K.verschluessle(d, ZUGANGSCODE), s.sha); // false: die App hat gleichzeitig gespeichert
  });
  if (!zurueck && vorher.length) { const text = await K.verschluessle(vorher, ZUGANGSCODE); await wieder(async () => lege('tabellen/vorher.txt', text, (await api('tabellen/vorher.txt')).sha)); }
  await wieder(async () => { const x = await api('tabellen/eingang.txt'); return x.status === 404 || x.sha !== ein.sha || (await api('tabellen/eingang.txt', 'DELETE', { sha: x.sha })).status === 200; }); // eine neuere Tabelle bleibt liegen
  if (offen) { const text = U.verschliesse(liste, offen); await wieder(async () => lege('tabellen/offen.txt', text, (await api('tabellen/offen.txt')).sha)); meldung += (t.alles === true ? ' Ganzer Stand: ' : Array.isArray(t.zeige) ? ' Nachgesehen: ' : t.mitKapiteln === true ? ' Gottesdienste mit Kapiteln: ' : ' Offene Gottesdienste: ') + (liste.videos || liste).length + '.'; }
  console.log(meldung.trim());
  if (tab) await N.meldeSicher(fertig, false, vorher); // zuletzt: Ist ein Gottesdienst damit fertig, geht die Benachrichtigung raus
})().catch(e => { console.log('::error::' + (e.eigen ? e.message : 'Unerwarteter Fehler.')); process.exit(1); });
