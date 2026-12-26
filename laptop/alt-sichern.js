// Einmalig auf dem Laptop: holt die im alten Chat bewährten Seitenfunktionen (__ton, __blatt, __sprache …) aus dessen Verlauf in eine Datei, als Reserve.
// node alt-sichern.js verlauf.jsonl ziel.js
'use strict';
const fs = require('node:fs'), rl = require('node:readline'), [ein, aus] = process.argv.slice(2), da = new Map();
const suche = o => { if (Array.isArray(o)) return o.forEach(suche); if (!o || typeof o !== 'object') return; for (const [k, v] of Object.entries(o)) if (k === 'text' && typeof v === 'string' && o.action === 'javascript_exec' && /window\.__(ton|blatt|sprache|neu|erg|lies|geh|f|stand|restf|zw|qa)\s*=\s*(async\s*)?(function|\(|\w+\s*=>)/.test(v)) da.set(v, 1); else suche(v); };
rl.createInterface({ input: fs.createReadStream(ein) }).on('line', z => { if (z.includes('window.__')) try { suche(JSON.parse(z)); } catch (e) { /* unvollständige Zeile */ } }).on('close', () => { fs.writeFileSync(aus, [...da.keys()].join('\n\n// ----------\n\n')); console.log(da.size + ' Stücke gesichert'); });
