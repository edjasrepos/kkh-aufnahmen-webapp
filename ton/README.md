# Ton aus Videos ziehen und hochladen

Ein Ordner, ein Skript: Video hineinlegen, der Ton wird unverändert herausgezogen, in `ton` abgelegt und in den Eingang bei Cloudflare geladen. Dasselbe Skript für Takeout und für OBS in der Kirche. Hintergrund: [docs/PLAN-TON.md](../docs/PLAN-TON.md)

1. `1 Einrichten.cmd` einmal starten: installiert ffmpeg und rclone, fragt nach Ordner und Schlüssel. Ohne Schlüssel bleibt der Ton auf dem Rechner und wird später nachgeholt.
2. `2 Starten.cmd` öffnen und Videos in den Ordner legen. Nach etwa 2 Minuten Ruhe beginnt es. Fenster schließen beendet es.
3. `3 Block.cmd`: ältere Gottesdienste einen nach dem anderen in die App bringen. Fragt nach der Anzahl, lädt nur hoch, den Rest machen GitHub und Claude. Die Videos auf der Festplatte werden nur gelesen. Einen anderen Ordner auf die Datei ziehen.

| Unterordner | Inhalt | gelöscht wird |
|---|---|---|
| `ton` | Tondateien | 14 Tage nach dem Hochladen |
| `fertig` | verarbeitete Videos | am eigenen Rechner nie, in der Kirche 28 Tage nach dem Hochladen |
| `kurz` | unter 20 Minuten | nie |
| `fehler` | Probleme, mit Textdatei | nie |
| `protokoll` | was passiert ist | nie |

Der Schlüssel gilt nur für `kkh-eingang` und liegt verschlüsselt unter `%LOCALAPPDATA%\KKH-Ton`, lesbar nur für diesen Windows-Benutzer. `einrichten.ps1 -Kirche` stellt auf den Kirchenrechner ein.

Tests: `node --test tests/ton.test.js` (braucht pwsh, ffmpeg und rclone; Pfade über `PWSH` und `RCLONE`).
