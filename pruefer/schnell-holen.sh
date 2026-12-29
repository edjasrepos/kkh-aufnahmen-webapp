#!/bin/bash
# Lernen aus dem Altbestand, für Claude in der Cloud. Braucht gh mit Zugang zum Daten-Repo.
# schnell-holen.sh starten ANZAHL ORDNER   startet „Schnellen Lauf testen“ mit den jüngsten fertigen Gottesdiensten und verschlossenen Einzelheiten
# schnell-holen.sh holen ORDNER            zeigt die Zahlen, holt genau.json in den Ordner (privat, nie ins Repo) und löscht sie bei Cloudflare. „läuft noch“: später noch einmal
set -euo pipefail; umask 077; R=repos/edjasrepos/kkh-aufnahmen-daten; W=$(cd "$(dirname "$0")/.." && pwd)
lauf() { gh api "$R/actions/workflows/schnell-probe.yml/runs?per_page=1" --jq ".workflow_runs[0]|$1"; }
case "${1:-}" in
starten) O=$3; mkdir -p "$O"; AN=$(gh api $R/contents/tabellen/schluessel.txt --jq .content | base64 -d)
  A=$(AN="$AN" O="$O" W="$W" node -e "const e=process.env,U=require(e.W+'/pruefer/umschlag.js'),c=require(e.W+'/kern.js').neuerCode();require('fs').writeFileSync(e.O+'/code',c);process.stdout.write(U.verschliesse({offenAn:U.adresse(c)},e.AN))")
  lauf .id > "$O/vorher"; gh api -X POST $R/actions/workflows/schnell-probe.yml/dispatches -f ref=main -f "inputs[anzahl]=$2" -f "inputs[auftrag]=$A"; echo gestartet;;
holen) O=$2; ID=$(lauf .id); [ "$ID" != "$(cat "$O/vorher")" ] && [ "$(lauf .status)" = completed ] || { echo 'läuft noch'; exit 0; }
  gh api $R/actions/jobs/$(gh api $R/actions/runs/$ID/jobs --jq '.jobs[0].id')/logs > "$O/log"; grep -E 'Gottesdienst|: [0-9]+$|Stehende|##\[error' "$O/log" | cut -c30-
  O="$O" W="$W" node -e "const e=process.env,fs=require('fs'),U=require(e.W+'/pruefer/umschlag.js');(async()=>{const m=/VERSCHLOSSEN (\S+)/.exec(fs.readFileSync(e.O+'/log','utf8'));if(!m)throw Error('keine Einzelheiten');const o=U.oeffne(m[1],fs.readFileSync(e.O+'/code','utf8')),r=await fetch(o.url);if(!r.ok)throw Error('nicht geholt');fs.writeFileSync(e.O+'/genau.json',Buffer.from(await r.arrayBuffer()));console.log('geholt, bei Cloudflare gelöscht: '+(await fetch(o.weg,{method:'DELETE'})).ok)})().catch(x=>{console.log('FEHLER: '+x.message);process.exit(1)})";;
*) echo 'Aufruf: schnell-holen.sh starten ANZAHL ORDNER | holen ORDNER'; exit 1;; esac
