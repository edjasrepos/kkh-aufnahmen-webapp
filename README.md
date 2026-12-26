# KKH Aufnahmen

Web-App zum Durchsuchen von Gottesdienst-Aufnahmen nach Kapiteln. Die Daten liegen verschlüsselt (AES-GCM) in `kkh-aufnahmen-daten`; hier steht nur die App.

`pruefer/pruefe.js` läuft als GitHub Action im Daten-Repo und sucht bei neuen Livestreams nach Kapiteln.

`laptop/` teilt Liveübertragungen vom Laptop aus in Kapitel ein und schickt sie in die App: [laptop/README.md](laptop/README.md)

Tests: `node --test tests/kern.test.js` , `node --test tests/pruefer.test.js` und `node tests/app.test.js` (braucht Playwright).

## Android-App

Entschieden am 25.12.2026: keine eigene Android-App, weil sie mit dem YouTube-Player weder Android Auto noch Hintergrundwiedergabe ermöglicht. Gründe und Plan: [docs/PLAN-ANDROID.md](docs/PLAN-ANDROID.md)
