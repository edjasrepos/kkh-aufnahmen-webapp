// Läuft bei GitHub im Daten-Repo, aufgerufen von tabelle.js: Tonspeicher bei Cloudflare R2.
// gibFrei: verschiebt den Ton eines Gottesdienstes ohne Video aus kkh-eingang/ton/ nach kkh-aufnahmen/, bevor er in der App erscheint.
// zugang: verschließt den Leseschlüssel für die App mit dem Zugangscode. Er darf nur kkh-aufnahmen lesen.
// Die Ausgaben sind öffentlich: nie Kennungen, Adressen oder Schlüssel.
'use strict';
const K = require('../kern.js');
const { R2_KONTO, R2_SCHLUESSEL_ID, R2_SCHLUESSEL, R2_LESEN_ID, R2_LESEN } = process.env, host = R2_KONTO + '.eu.r2.cloudflarestorage.com', PAUSE = +process.env.PAUSE_MS || 1000;
const panne = text => Object.assign(new Error(text), { eigen: true }), warte = ms => new Promise(f => setTimeout(f, ms));
async function ruf(methode, pfad, kopf = {}) {
  for (let n = 1; ; n++) {
    let r = null; try { r = await fetch(await K.signiere({ host, id: R2_SCHLUESSEL_ID, geheim: R2_SCHLUESSEL }, pfad, { methode, kopf, sek: 600 }), { method: methode, headers: kopf, signal: AbortSignal.timeout(120000) }); } catch (e) { /* unten neu versuchen */ }
    if (r && r.status < 500 && r.status !== 429) { await r.arrayBuffer(); return r; } if (n > 4) throw panne('Der Tonspeicher antwortet nicht.'); await warte(PAUSE * 2 ** n);
  }
}
async function groesse(pfad) { const r = await ruf('HEAD', pfad); if (r.status === 404) return 0; if (!r.ok) throw panne('Der Tonspeicher lehnt ab (Fehler ' + r.status + ').'); return +r.headers.get('content-length') || 0; }
async function gibFrei(id) {
  if (!R2_KONTO || !R2_SCHLUESSEL_ID || !R2_SCHLUESSEL) throw panne('Die Secrets für den Tonspeicher fehlen.');
  const ein = 'kkh-eingang/ton/' + id + '.m4a', ziel = K.tonDatei(id), neu = await groesse(ein);
  if (!neu) { if (await groesse(ziel)) return; throw panne('Zu einem Gottesdienst fehlt der Ton im Eingang. Es wurde nichts eingetragen.'); }
  if (neu < 100000) throw panne('Eine Tondatei ist viel zu klein. Es wurde nichts eingetragen.');
  const r = await ruf('PUT', ziel, { 'content-type': 'audio/mp4', 'x-amz-copy-source': '/' + ein, 'x-amz-metadata-directive': 'REPLACE' }); if (!r.ok || await groesse(ziel) !== neu) throw panne('Der Ton ließ sich nicht vollständig freigeben (Fehler ' + r.status + ').');
  await ruf('DELETE', ein);
}
// true, wenn der Zugang für die App neu geschrieben wurde
async function zugang(code, api, lege, wieder) {
  if (!R2_KONTO || !R2_LESEN_ID || !R2_LESEN) return false; const soll = { host, id: R2_LESEN_ID, geheim: R2_LESEN }; let neu = false;
  await wieder(async () => { const s = await api('ton/zugang.txt'); try { if (JSON.stringify(await K.entschluessle(s.text, code)) === JSON.stringify(soll)) return true; } catch (e) { /* fehlt oder alter Code */ } return neu = await lege('ton/zugang.txt', await K.verschluessle(soll, code), s.sha); });
  return neu;
}
module.exports = { gibFrei, zugang };
