# KKH Aufnahmen

Web-App zum Durchsuchen von Gottesdienst-Aufnahmen nach Kapiteln. Die Daten liegen verschlüsselt (AES-GCM) in `kkh-aufnahmen-daten`; hier steht nur die App.

`pruefer/pruefe.js` läuft als GitHub Action im Daten-Repo und sucht bei neuen Livestreams nach Kapiteln.

Tests: `node --test tests/kern.test.js` , `node --test tests/pruefer.test.js` und `node tests/app.test.js` (braucht Playwright).
