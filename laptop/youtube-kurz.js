// node youtube-kurz.js stand/ID.json: YouTube-Text mit den eingeklappten Gruppen der App (Regeln: K.gruppen in kern.js), eine Zeile je Gruppe.
'use strict';
const fs = require('node:fs'), K = require('../kern.js'), youtube = require('./youtube.js');
const datei = process.argv[2], g = JSON.parse(fs.readFileSync(datei, 'utf8').replace(/^\uFEFF/, '')).gottesdienste[0];
let p = 0; for (const k of g.kapitel) if (k.kat === 'Predigt') { if (!/\(Fortsetzung\)/.test(k.titel || '')) p++; k.nr = Math.max(1, p); } // über den ganzen Gottesdienst zählen, auch Predigten außerhalb einer Gruppe
const l = g.kapitel.map(k => ({ ...k, art: k.kat, titel: k.titel || '' })), gr = K.gruppen(l, g.datum), kapitel = [], namen = new Map();
for (let i = 0; i < l.length; i++) {
  const x = gr.find(y => y.von === i); if (!x) { kapitel.push(g.kapitel[i]); continue; }
  const teil = l.slice(x.von, x.bis + 1), nr = teil.map(k => (/^G[BL] \d+/.exec(k.titel) || [])[0]).filter(Boolean);
  const name = x.art === 'Predigt' ? 'Predigt ' + teil.find(k => k.kat === 'Predigt').nr + (x.stelle ? ': ' + x.stelle : '') : x.art === K.GESANG ? 'Gemeinsamer Gesang' + (nr.length ? ': ' + nr.join(', ') : '') : x.art;
  kapitel.push({ von: teil[0].von, bis: teil[teil.length - 1].bis, kat: 'Gebet/Abschluss', titel: '@' + namen.size }); namen.set('@' + namen.size, name); i = x.bis;
}
let { text, hinweise } = youtube({ ...g, kapitel }); const ein = s => s.replace(/(?:Gebet: )?(@\d+)/g, (m, a) => namen.get(a) || m);
text = ein(text);
// Nach Vortragsliedern eine Zeit ohne Text: Dort endet das Lied. Nur wenn YouTubes 10 Sekunden bis zum nächsten Kapitel und seit dem Beginn reichen.
const VORTRAG = ['Chorlied', 'Gruppenlied', 'Kinderchor', 'Orchester', 'Weitere Lieder'], sek = z => K.sekunden(z.split(' ')[0]), zeilen = text.split('\n');
for (const k of l) if (VORTRAG.includes(k.kat) && k.bis) {
  const b = K.sekunden(k.bis), i = zeilen.findIndex(z => sek(z) === K.sekunden(k.von)), n = i < 0 ? 0 : i + 1 < zeilen.length ? sek(zeilen[i + 1]) : g.dauer || b;
  if (i >= 0 && b - sek(zeilen[i]) >= 10 && n - b >= 10) zeilen.splice(i + 1, 0, K.zeit(b)); else hinweise.push('Ohne Endzeit, nächstes Kapitel folgt zu schnell: ' + k.von + ' ' + k.titel);
}
text = zeilen.join('\n'); fs.writeFileSync(datei.replace(/\.json$/i, '') + '-youtube.txt', text + '\n'); console.log(text + '\n' + hinweise.map(ein).join('\n'));
