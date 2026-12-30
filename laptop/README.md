# Laptop: Gottesdienste live einteilen

Ein YouTube-Link im angepinnten Laptop-Chat genügt. Der Skill `kkh-kapitel` öffnet das Video in Chrome, hört rein und schickt die Kapitel nacheinander in die App.

- `kkh-kapitel/SKILL.md`: Ablauf und Regeln der Einteilung. Liegt als Plugin im Claude-Konto und liest beim Start die Fassung von hier.
- `live.js`: Tonpegel, Bilder und Spracherkennung im YouTube-Tab. Es wird nichts gespeichert.
- `senden.js`: prüft die Tabelle, verschließt sie (`pruefer/umschlag.js`) und schickt sie als `tabellen/eingang.txt` ins Daten-Repo. GitHub trägt sie ein.
- `youtube.js`: macht aus der fertigen Tabelle den Kapiteltext für die YouTube-Beschreibung.
- `youtube-kurz.js`: derselbe Text kurz, mit den eingeklappten Gruppen der App (`K.gruppen`), nach Vortragsliedern mit der Endzeit als leerem Kapitel.
- `berichtige.js`: einzelne Einträge in der App ansehen oder ändern, gleicher Weg wie `senden.js`.
- `gesamt.js`: holt den ganzen Stand aus der App und schreibt ihn lesbar ins private Repo `kkh-aufnahmen` (`gesamt/gottesdienste.json` und `gesamt/eintraege.csv`). Dazu `VERZEICHNIS-LIEDER.md`: alle sicheren Liedtitel ohne Nummer, zum Nachschlagen beim Einteilen.
- `gottesdienst.js`: bringt einen Gottesdienst, den es nur als Datei gibt, mit Ton in die App (Ablauf: `docs/PLAN-TON.md`). Braucht die Einrichtung aus `ton/README.md`.
- `offline.js` und `kkh-offline/SKILL.md`: ältere Gottesdienste direkt aus der Videodatei einteilen, ohne Chrome. Pegel, Folien und Spracherkennung (whisper.cpp) laufen auf dem Laptop, nichts davon verlässt ihn.
- `block.js`: lädt ältere Videos einzeln hoch, wartet jeweils, bis der Gottesdienst in der App steht (`ton/3 Block.cmd`). Der Weg dahinter: `docs/PLAN-OFFLINE-GIT.md`, Regeln für Claude in der Cloud: `kkh-offline/CLOUD.md`.
- `alt-sichern.js`: einmalige Reserve der früheren Seitenfunktionen.

Hier stehen nie Videolinks, Titel von Videos oder Tabellen.

Tests: `node --test tests/senden.test.js tests/youtube.test.js tests/offline.test.js` und `node tests/live.test.js test.webm` (braucht Playwright). Testvideo (0–60 s Gesang, 4 s Stille, bis 120 s Rede, dann Gesang):

```bash
ffmpeg -f lavfi -i "aevalsrc='if(lt(t,60),0.1*sin(2*PI*440*t),if(lt(t,64),0,if(lt(t,120),0.05*sin(2*PI*200*t)*gt(sin(2*PI*t/5),0),0.2*sin(2*PI*500*t))))':d=180:s=48000" -f lavfi -i color=c=navy:s=640x360:d=60:r=10 -f lavfi -i color=c=gray:s=640x360:d=60:r=10 -f lavfi -i color=c=white:s=640x360:d=60:r=10 -filter_complex "[1][2][3]concat=n=3:v=1:a=0[v]" -map "[v]" -map 0:a -c:v libvpx -b:v 300k -g 20 -c:a libopus test.webm
```
