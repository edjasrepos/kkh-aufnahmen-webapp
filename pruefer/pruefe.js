// Läuft bei GitHub im Daten-Repo: sucht bei neuen Livestreams nach Kapiteln. node pruefe.js schnell | taeglich
// Die Ausgaben können öffentlich sein: nie Titel, Links, Video-IDs oder Schlüssel ausgeben.
'use strict';
const K = require('../kern.js'), N = require('./nachricht.js');
const { REPO, GITHUB_TOKEN, YT_KEY, ZUGANGSCODE, ZEITPLAN } = process.env, art = process.argv[2];
const PAUSE = +process.env.PAUSE_MS || 600000, ENDE = Date.now() + 5.5 * 3600000;
const API = 'https://api.github.com/repos/' + REPO + '/contents/daten.txt';
// kürzere Pausen (Test) lassen auch die Uhr schneller laufen
const START = Date.now(), jetzt = () => Math.floor((START + (Date.now() - START) * 600000 / PAUSE) / 1000), warte = ms => new Promise(f => setTimeout(f, ms));
const panne = (text, endgueltig) => Object.assign(new Error(text), { eigen: true, endgueltig });
async function hole(name, url, opt) {
  let r; try { r = await fetch(url, { ...opt, signal: AbortSignal.timeout(25000) }); return { status: r.status, ok: r.ok, text: await r.text() }; } catch (e) { throw panne(name + ' ist nicht erreichbar.'); }
}
const kopf = { Authorization: 'Bearer ' + GITHUB_TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'kkh-aufnahmen' };
async function stand() {
  const a = await hole('GitHub', API, { headers: kopf }); if (!a.ok) throw panne('GitHub antwortet mit Fehler ' + a.status + '.');
  const j = JSON.parse(a.text); let d;
  try { d = await K.entschluessle(Buffer.from(j.content, 'base64').toString(), ZUGANGSCODE); } catch (e) { throw panne('Der Zugangscode passt nicht. Bitte das Secret ZUGANGSCODE erneuern.', true); }
  return { sha: j.sha, d: K.sauberDaten(d) };
}
async function youtube(ids) {
  const l = [];
  for (let i = 0; i < ids.length; i += 50) {
    const a = await hole('YouTube', 'https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=' + ids.slice(i, i + 50).join(',') + '&key=' + encodeURIComponent(YT_KEY));
    if (!a.ok) throw panne('YouTube antwortet mit Fehler ' + a.status + '.' + (a.status === 400 || a.status === 403 ? ' Bitte das Secret YT_KEY prüfen.' : ''), a.status === 400 || a.status === 403);
    l.push(...(JSON.parse(a.text).items || []).map(K.ausYoutube));
  }
  return l;
}
let letzter = null; // Stand nach der letzten Runde, für die Benachrichtigungen
// eine Runde; liefert die Zahl der Videos, die in der nächsten Runde fällig sind
async function runde(faellig) {
  let gelesen = null, gefragt = [];
  for (let n = 0; n < 5; n++) {
    const s = await stand(), vorher = JSON.stringify(s.d), ids = faellig(s.d, jetzt()); letzter = s.d; if (!ids.length) { console.log('Nichts zu prüfen.'); return 0; }
    if (!gelesen || ids.some(i => !gefragt.includes(i))) { gelesen = await youtube(ids); gefragt = ids; }
    const kontrolle = s.d.videos.filter(v => ids.includes(v.id)), erg = K.wendeAn(s.d, gelesen.filter(x => ids.includes(x.id)), jetzt());
    if (art === 'taeglich') for (const v of kontrolle) { delete v.fund; delete v.seit; } // nur diese eine Kontrolle
    const d = letzter = K.sauberDaten(s.d); console.log('Geprüft: ' + ids.length + ', Kapitel gefunden: ' + erg.gefunden + ', geändert: ' + erg.geaendert);
    if (JSON.stringify(d) !== vorher) {
      const a = await hole('GitHub', API, { method: 'PUT', headers: kopf, body: JSON.stringify({ message: 'Aktualisiert', sha: s.sha, content: Buffer.from(await K.verschluessle(d, ZUGANGSCODE)).toString('base64') }) });
      if (a.status === 409 || a.status === 422) { await warte(Math.min(PAUSE, 1000 * (n + 1))); continue; } // die App hat gleichzeitig gespeichert
      if (!a.ok) throw panne('GitHub speichert nicht, Fehler ' + a.status + '.');
    }
    return faellig(d, jetzt() + 600).length;
  }
  throw panne('Es wurde ständig gleichzeitig gespeichert.');
}
(async () => {
  if (!YT_KEY || !ZUGANGSCODE) { console.log('Noch nicht eingerichtet: Die Secrets YT_KEY und ZUGANGSCODE fehlen.'); return; }
  if (!K.codeGueltig(ZUGANGSCODE)) throw panne('Das Secret ZUGANGSCODE ist kein gültiger Zugangscode (43 Zeichen hinter #e=).', true);
  if (art === 'taeglich' && !ZEITPLAN) { // von Hand gestartet: beide Schlüssel wirklich benutzen
    const { d } = await stand(), ids = [...d.videos, ...d.ohne].slice(0, 5).map(v => v.id), l = await youtube(ids);
    console.log('Probe: Zugangscode passt, ' + d.videos.length + ' Aufnahmen mit und ' + d.ohne.length + ' ohne Kapitel; YouTube antwortet, ' + l.length + ' von ' + ids.length + ' Videos gefunden.');
  }
  if (art === 'taeglich') {
    // GitHub kennt nur Weltzeit: zwei Termine, der zur Jahreszeit passende zählt (21 Uhr deutscher Zeit)
    const sommer = /\+0?2/.test(new Intl.DateTimeFormat('en', { timeZone: 'Europe/Berlin', timeZoneName: 'shortOffset' }).format(new Date(+process.env.JETZT_MS || Date.now())));
    const h = ZEITPLAN && ZEITPLAN.split(' ')[1]; if (h && h !== (sommer ? '19' : '20')) { console.log('Nicht der Termin dieser Jahreszeit.'); return; }
    for (let n = 0; ; n++) try { await runde(K.taeglichFaellig); await N.meldeSicher(letzter, true); return; } catch (e) { if (e.endgueltig || n >= 2) throw e; console.log(e.eigen ? e.message : 'Unerwarteter Fehler.'); await warte(Math.min(PAUSE, 60000)); }
  }
  for (let pannen = 0; ;) {
    let rest = 1; try { rest = await runde(K.schnellFaellig); pannen = 0; await N.meldeSicher(letzter); } catch (e) { if (e.endgueltig || ++pannen > 5) throw e; console.log(e.eigen ? e.message : 'Unerwarteter Fehler.'); }
    if (!rest || Date.now() + PAUSE > ENDE) return;
    await warte(PAUSE);
  }
})().catch(e => { console.log('::error::' + (e.eigen ? e.message : 'Unerwarteter Fehler.')); process.exit(1); });
