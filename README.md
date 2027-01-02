# KKH Aufnahmen

Web-App zum Durchsuchen von Gottesdienst-Aufnahmen nach Kapiteln. Die Daten liegen verschlüsselt (AES-GCM) in `kkh-aufnahmen-daten`; hier steht nur die App.

`pruefer/pruefe.js` läuft als GitHub Action im Daten-Repo und sucht bei neuen Livestreams nach Kapiteln.

`laptop/` teilt Liveübertragungen vom Laptop aus in Kapitel ein und schickt sie in die App: [laptop/README.md](laptop/README.md)

`pruefer/nachricht.js` verschickt Benachrichtigungen, sobald ein Gottesdienst fertig ist: nach der letzten Tabelle vom Laptop (mit `dauer`), sonst bei der Prüfung um 21 Uhr. Kommt ein älterer mit einer Tabelle neu in die App, erfahren das nur Creator. Die Geräte melden sich selbst im privaten Repo `kkh-aufnahmen-geraete` an. Eingerichtet und freigeschaltet wird in der App unter Einstellungen, Benachrichtigungen; dazu gehört das Secret `PUSH_SCHLUESSEL` im Daten-Repo.

Tests: `node --test tests/nachricht.test.js`, `node tests/push.test.js`, `node --test tests/kern.test.js` , `node --test tests/pruefer.test.js` und `node tests/app.test.js` (braucht Playwright). Für das Laptop-Programm: `node tests/live.test.js test.webm` (braucht Playwright und ein Testvideo, Erzeugen siehe [laptop/README.md](laptop/README.md)).

## Android-App

Entschieden am 25.12.2026: keine eigene Android-App, weil sie mit dem YouTube-Player weder Android Auto noch Hintergrundwiedergabe ermöglicht. Gründe und Plan: [docs/PLAN-ANDROID.md](docs/PLAN-ANDROID.md)
