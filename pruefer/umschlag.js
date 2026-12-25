// Verschlossener Umschlag für Tabellen: jeder kann mit dem öffentlichen Schlüssel verschließen, öffnen kann nur, wer den Zugangscode hat.
// X25519 + HKDF-SHA256 + AES-256-GCM. Der private Schlüssel wird aus dem Zugangscode (256 Bit Zufall) abgeleitet, es gibt kein weiteres Geheimnis.
'use strict';
const c = require('node:crypto'), zlib = require('node:zlib');
const VOR = Buffer.from('302e020100300506032b656e04220420', 'hex'), OFFEN = Buffer.from('302a300506032b656e032100', 'hex'); // Rahmen für die 32 rohen Bytes
const roh = k => k.export({ type: 'spki', format: 'der' }).subarray(-32), oeffentlich = b => c.createPublicKey({ key: Buffer.concat([OFFEN, b]), type: 'spki', format: 'der' });
const privat = code => c.createPrivateKey({ key: Buffer.concat([VOR, Buffer.from(c.hkdfSync('sha256', Buffer.from(code, 'base64url'), '', 'kkh-tabelle-schluessel-1', 32))]), type: 'pkcs8', format: 'der' });
const adresse = code => roh(c.createPublicKey(privat(code))).toString('base64url');
const aes = (geheim, a, b) => Buffer.from(c.hkdfSync('sha256', geheim, Buffer.concat([a, b]), 'kkh-tabelle-umschlag-1', 32));
function verschliesse(obj, an) {
  const ziel = Buffer.from(an.trim(), 'base64url'); if (ziel.length !== 32) throw new Error('Kein gültiger Schlüssel.');
  const e = c.generateKeyPairSync('x25519'), ab = roh(e.publicKey), iv = c.randomBytes(12), s = c.createCipheriv('aes-256-gcm', aes(c.diffieHellman({ privateKey: e.privateKey, publicKey: oeffentlich(ziel) }), ab, ziel), iv);
  const g = Buffer.concat([s.update(zlib.gzipSync(JSON.stringify(obj))), s.final()]); return [ab, iv, s.getAuthTag(), g].map(b => b.toString('base64url')).join('.');
}
function oeffne(text, code) {
  const [ab, iv, tag, g] = text.trim().split('.').map(x => Buffer.from(x, 'base64url')), p = privat(code);
  const s = c.createDecipheriv('aes-256-gcm', aes(c.diffieHellman({ privateKey: p, publicKey: oeffentlich(ab) }), ab, roh(c.createPublicKey(p))), iv, { authTagLength: 16 }); s.setAuthTag(tag);
  return JSON.parse(zlib.gunzipSync(Buffer.concat([s.update(g), s.final()]), { maxOutputLength: 2e7 }));
}
module.exports = { adresse, verschliesse, oeffne };
// Verschließen am Rechner: node umschlag.js tabelle.json schluessel.txt eingang.txt
if (require.main === module) { const fs = require('node:fs'), [ein, an, aus] = process.argv.slice(2); fs.writeFileSync(aus, verschliesse(JSON.parse(fs.readFileSync(ein, 'utf8')), fs.readFileSync(an, 'utf8')) + '\n'); }
