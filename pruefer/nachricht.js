// Läuft bei GitHub im Daten-Repo: schickt eine Benachrichtigung, sobald ein Gottesdienst fertig ist (Web Push, RFC 8291 und 8292, ohne fremde Pakete).
// tabelle.js und pruefe.js rufen melde() auf; „node nachricht.js probe“ schickt die Testnachricht, die in tabellen/probe.txt bestellt wurde.
// Einstellungen: benachrichtigung.txt im Daten-Repo, mit dem Zugangscode verschlossen: { token, oeffentlich, frei }. Die Geräte liegen im privaten Repo kkh-aufnahmen-geraete.
// Die Ausgaben sind öffentlich: nur Anzahlen, nie Titel, Daten, Video-IDs, Geräte oder Schlüssel.
'use strict';
const c = require('node:crypto'), K = require('../kern.js');
const { REPO, GITHUB_TOKEN, ZUGANGSCODE, PUSH_SCHLUESSEL, YT_KEY } = process.env, PAUSE = +process.env.PAUSE_MS || 1000;
const GERAETE = 'edjasrepos/kkh-aufnahmen-geraete', ABSENDER = 'https://edjasrepos.github.io/kkh-aufnahmen-webapp/';
const DIENSTE = /(^|\.)(googleapis\.com|google\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/; // die Geräteliste kann jeder mit Zugang ändern: nie an andere Adressen senden
const panne = text => Object.assign(new Error(text), { eigen: true }), warte = ms => new Promise(f => setTimeout(f, ms)), b64 = t => Buffer.from(t).toString('base64');

async function netz(url, opt, n = 1) { // kurze Störungen (5xx, 429, keine Verbindung) dreimal neu versuchen
  let r = null; try { r = await fetch(url, { ...opt, signal: AbortSignal.timeout(25000) }); } catch (e) { /* unten */ }
  if (r && r.status < 500 && r.status !== 429) return r; if (n > 3) return r; await warte(PAUSE * 2 ** n); return netz(url, opt, n + 1);
}
async function api(token, repo, datei, method = 'GET', body) {
  const r = await netz('https://api.github.com/repos/' + repo + '/contents/' + datei, { method, headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'User-Agent': 'kkh-aufnahmen' }, body: body && JSON.stringify({ message: 'Aktualisiert', ...body }) });
  if (!r) throw panne('GitHub ist nicht erreichbar.'); if ([404, 409, 422].includes(r.status)) return { status: r.status };
  if (!r.ok) throw panne(repo === GERAETE && (r.status === 401 || r.status === 403) ? 'Der Schlüssel für die Geräteliste ist ungültig oder abgelaufen. Bitte in der App einen neuen eintragen.' : 'GitHub antwortet mit Fehler ' + r.status + '.');
  const j = await r.json(); return { status: 200, j, sha: j.sha, text: typeof j.content === 'string' ? Buffer.from(j.content, 'base64').toString() : '' };
}

// ---------- Verschlüsseln und senden ----------
const paar = privat => { const e = c.createECDH('prime256v1'); e.setPrivateKey(Buffer.from(privat, 'base64url')); return e; };
function verschluessle(text, keys, eigenes, salz = c.randomBytes(16)) {
  const e = eigenes || c.createECDH('prime256v1'); if (!eigenes) e.generateKeys(); const ab = e.getPublicKey(), an = Buffer.from(keys.p256dh, 'base64url');
  const hkdf = (ikm, salt, info, n) => Buffer.from(c.hkdfSync('sha256', ikm, salt, info, n)), ikm = hkdf(e.computeSecret(an), Buffer.from(keys.auth, 'base64url'), Buffer.concat([Buffer.from('WebPush: info\0'), an, ab]), 32);
  const s = c.createCipheriv('aes-128-gcm', hkdf(ikm, salz, 'Content-Encoding: aes128gcm\0', 16), hkdf(ikm, salz, 'Content-Encoding: nonce\0', 12));
  const satz = Buffer.alloc(5); satz.writeUInt32BE(4096); satz[4] = ab.length; return Buffer.concat([salz, satz, ab, s.update(text), s.update(Buffer.from([2])), s.final(), s.getAuthTag()]);
}
function ausweis(url, privat) { // VAPID: beweist dem Push-Dienst, dass die Nachricht von uns kommt
  const e = paar(privat), p = e.getPublicKey(), key = c.createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: Buffer.concat([Buffer.alloc(32), e.getPrivateKey()]).subarray(-32).toString('base64url'), x: p.subarray(1, 33).toString('base64url'), y: p.subarray(33).toString('base64url') } });
  const teil = o => Buffer.from(JSON.stringify(o)).toString('base64url'), t = teil({ typ: 'JWT', alg: 'ES256' }) + '.' + teil({ aud: new URL(url).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: ABSENDER });
  return 'vapid t=' + t + '.' + c.sign('sha256', Buffer.from(t), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url') + ', k=' + p.toString('base64url');
}
const gutesGeraet = g => { try { const u = new URL(g.sub.endpoint); return u.protocol === 'https:' && !u.port && DIENSTE.test(u.hostname) && Buffer.from(g.sub.keys.p256dh, 'base64url').length === 65 && Buffer.from(g.sub.keys.auth, 'base64url').length === 16; } catch (e) { return false; } };
// liefert 'ja', 'weg' (Gerät hat sich abgemeldet) oder 'nein'
async function sende(g, nachricht) {
  try {
    const r = await netz(g.sub.endpoint, { method: 'POST', redirect: 'error', headers: { Authorization: ausweis(g.sub.endpoint, PUSH_SCHLUESSEL), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high' }, body: verschluessle(JSON.stringify(nachricht), g.sub.keys) });
    if (!r || !r.ok) console.log('Benachrichtigungsdienst: ' + (r ? 'Antwort ' + r.status : 'keine Verbindung')); return !r ? 'nein' : r.ok ? 'ja' : r.status === 404 || r.status === 410 ? 'weg' : 'nein';
  } catch (e) { return 'nein'; }
}
const jeZehn = async (l, tu) => { const erg = []; for (let i = 0; i < l.length; i += 10) erg.push(...await Promise.all(l.slice(i, i + 10).map(tu))); return erg; };

// ---------- Einstellungen und Geräte ----------
async function einstellung() { // null: noch nicht eingerichtet
  const s = await api(GITHUB_TOKEN, REPO, 'benachrichtigung.txt'); if (s.status === 404) return null;
  let e; try { e = await K.entschluessle(s.text, ZUGANGSCODE); } catch (x) { throw panne('Die Einstellungen der Benachrichtigungen passen nicht zum Zugangscode.'); }
  let p = ''; try { p = paar(PUSH_SCHLUESSEL).getPublicKey('base64url'); } catch (x) { /* ungültig */ } if (p !== e.oeffentlich) throw panne('Das Secret PUSH_SCHLUESSEL passt nicht zur App. Bitte in den Einstellungen der App neu erzeugen und eintragen.');
  return e;
}
async function geraet(token, name) { const s = await api(token, GERAETE, 'geraete/' + name); if (s.status !== 200) return null; try { const g = JSON.parse(s.text); return gutesGeraet(g) ? { ...g, name, sha: s.sha } : null; } catch (e) { return null; } }
async function geraete(token) {
  const l = await api(token, GERAETE, 'geraete'); if (l.status === 404) return [];
  return (await jeZehn(l.j.filter(x => /^[\w-]{22}\.json$/.test(x.name)), x => geraet(token, x.name))).filter(Boolean);
}
async function anAlle(token, l, nachricht) {
  const erg = await jeZehn(l, g => sende(g, nachricht)); // abgemeldete Geräte nacheinander löschen, sonst stören sich die Speicherungen
  for (let i = 0; i < l.length; i++) if (erg[i] === 'weg') try { await api(token, GERAETE, 'geraete/' + l[i].name, 'DELETE', { sha: l[i].sha }); } catch (e) { /* beim nächsten Mal */ }
  return erg.filter(x => x === 'ja').length;
}

// ---------- Fertige Gottesdienste ----------
// Ohne Zutun des Laptops: Ist die Übertragung laut YouTube vorbei? Nur bei der täglichen Prüfung
async function vorbei(l) {
  if (!l.length || !YT_KEY) return []; const r = await netz('https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=' + l.slice(0, 50).map(v => v.id).join(',') + '&key=' + encodeURIComponent(YT_KEY)); if (!r || !r.ok) return [];
  const fertig = ((await r.json()).items || []).filter(x => (x.snippet || {}).liveBroadcastContent === 'none' && K.ausYoutube(x).dauer > 0).map(x => x.id); return l.filter(v => fertig.includes(v.id));
}
// alt: ein älterer Gottesdienst, den Durchlauf 1 gerade eingetragen hat. Davon erfahren nur Creator, zum Kontrollieren
async function melde(d, nachfragen, jetzt = Math.floor(Date.now() / 1000), alt = null) {
  if (!PUSH_SCHLUESSEL) return; const l = alt ? [alt] : K.pushFertig(d, jetzt), offen = nachfragen ? K.pushOffen(d, jetzt) : []; if (!l.length && !offen.length) return;
  const e = await einstellung(); if (!e) return; let neue = null, da = null;
  for (let n = 0; ; n++) { // erst merken, dann senden: so kommt nie eine Nachricht doppelt
    if (n > 5) throw panne('Es wurde ständig gleichzeitig gespeichert.');
    const s = await api(GITHUB_TOKEN, REPO, 'tabellen/gemeldet.txt'); let schon = []; if (s.status === 200) try { schon = await K.entschluessle(s.text, ZUGANGSCODE); } catch (x) { /* anderer Zugangscode: neu beginnen */ }
    if (!n) l.push(...await vorbei(offen.filter(v => !schon.includes(v.id)))); neue = l.filter(v => !schon.includes(v.id)); if (!neue.length) return;
    if (!da) da = (await geraete(e.token)).filter(g => !alt || g.creator === true || !e.frei); // im Testbetrieb sind nur Geräte von Creatorn angemeldet
    if (!da.length) return console.log('Benachrichtigung: noch kein Gerät angemeldet.');
    if ((await api(GITHUB_TOKEN, REPO, 'tabellen/gemeldet.txt', 'PUT', { content: b64(await K.verschluessle([...schon, ...neue.map(v => v.id)].slice(-200), ZUGANGSCODE)), ...(s.sha && { sha: s.sha }) })).status === 200) break; await warte(PAUSE * (n + 1));
  }
  for (const v of neue) { const an = da.filter(g => K.pushTag(g.wahl, v.datum)); console.log('Benachrichtigung: ' + await anAlle(e.token, an, alt ? K.pushPruefen(v) : K.pushText(v)) + ' von ' + an.length + ' Geräten erreicht.'); }
}
// für die anderen Programme: Eine Panne hier darf das Eintragen nie scheitern lassen
const meldeSicher = async (...a) => { try { await melde(...a); } catch (e) { console.log('::warning::Benachrichtigung: ' + (e.eigen ? e.message : 'Unerwarteter Fehler.')); } };

async function probe() {
  const s = await api(GITHUB_TOKEN, REPO, 'tabellen/probe.txt'); if (s.status === 404) return console.log('Keine Testnachricht bestellt.');
  if (!PUSH_SCHLUESSEL) throw panne('Das Secret PUSH_SCHLUESSEL fehlt.'); const e = await einstellung(); if (!e) throw panne('Die Benachrichtigungen sind noch nicht eingerichtet.');
  const { geraet: name } = await K.entschluessle(s.text, ZUGANGSCODE), g = /^[\w-]{22}$/.test(name) && await geraet(e.token, name + '.json'); if (!g) throw panne('Das Gerät ist nicht angemeldet.');
  const d = K.sauberDaten(await K.entschluessle((await api(GITHUB_TOKEN, REPO, 'daten.txt')).text, ZUGANGSCODE)), v = d.videos.find(v => v.kapitel.length && v.dauer) || { id: '', datum: K.tagHier(Date.now() / 1000), kapitel: [] }, t = K.pushText(v);
  if (!await anAlle(e.token, [g], { ...t, titel: 'Test: ' + t.titel, id: v.id })) throw panne('Der Push-Dienst hat die Testnachricht nicht angenommen.');
  await api(GITHUB_TOKEN, REPO, 'tabellen/probe.txt', 'DELETE', { sha: s.sha }); console.log('Testnachricht verschickt.'); // daran erkennt die App, dass es geklappt hat
}
const meldeAlt = v => meldeSicher(null, false, undefined, v);
// Ein Lauf ist gescheitert: an alle Creator, auch donnerstags. v: { id, datum } oder null, wenn unklar ist, welcher Gottesdienst es war
async function meldeFehler(v) {
  try {
    if (!PUSH_SCHLUESSEL) return; const e = await einstellung(); if (!e) return; const an = (await geraete(e.token)).filter(g => g.creator === true || !e.frei); if (!an.length) return console.log('Benachrichtigung: noch kein Gerät angemeldet.');
    console.log('Benachrichtigung: ' + await anAlle(e.token, an, K.pushFehler(v)) + ' von ' + an.length + ' Geräten erreicht.');
  } catch (x) { console.log('::warning::Benachrichtigung: ' + (x.eigen ? x.message : 'Unerwarteter Fehler.')); }
}
module.exports = { melde, meldeSicher, meldeAlt, meldeFehler, verschluessle, ausweis, paar, gutesGeraet };
if (require.main === module) probe().catch(e => { console.log('::error::' + (e.eigen ? e.message : 'Unerwarteter Fehler.')); process.exit(1); });
