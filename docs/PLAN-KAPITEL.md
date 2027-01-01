# Plan: Kapitel für alle Gottesdienste

Bei YouTube wird nichts geändert. Videolinks, Titel und Tabellen gehören nie in dieses öffentliche Repo.

## Stand
- **Altbestand: abgeschlossen am 28.12.2026.** Notizen und Blockdateien liegen im privaten Repo `kkh-aufnahmen`, nur zum Nachschlagen. Nichts davon erneut an die App senden, dort wurde danach noch berichtigt.
- **Neue Gottesdienste** teilt der Laptop während der Übertragung ein. Anleitung: `laptop/README.md` und `laptop/kkh-kapitel/SKILL.md`.

## Ruhe vor und nach jedem Eintrag
- Gilt für alle erkannten Einträge: **2 Sekunden davor und 3 Sekunden danach**, nie in den Nachbareintrag hinein.
- Die App rechnet das selbst (`VOR` und `NACH` in `app.js`), die Liste zeigt die gespielten Zeiten.
- In den Tabellen stehen immer die genauen gemessenen Zeiten **ohne** diese Ruhe, sonst käme sie doppelt.

## Noch nicht gebaut: einmalige Titelprüfung am 2. Tag
Vorgemerkt am 26.12.2026, noch nicht gebaut. Gilt für live eingeteilte Gottesdienste.
1. Genau **einmal**, zwei Tage nach dem Gottesdienst (Sonntag → Dienstag), automatisch auf dem Laptop. Keine tägliche Wiederholung.
2. Nur wenn Titel leer oder „unsicher“ sind. Sonst nichts tun.
3. Nur diese Titel mit dem Transkript prüfen und ergänzen. Zeiten, sichere Einträge und von Hand Geändertes bleiben. Was unklar bleibt, bleibt „unsicher“ oder leer.
4. Danach in die App senden und den YouTube-Text (`laptop/youtube.js`) neu ausgeben. Bei YouTube nichts ändern.
5. Noch kein Transkript da: nur melden und aufhören, nicht erneut versuchen.
6. Vor dem Bauen klären: Wie startet der Laptop die Prüfung zuverlässig, auch wenn er gesperrt ist oder am 2. Tag aus war? Und: Das Senden muss leere und unsichere Titel ersetzen, ohne Handänderungen zu überschreiben.

## Idee: kleiner Rechner statt Laptop
- Bedarf: 64-Bit-Linux, mindestens 4 GB Arbeitsspeicher (besser 8), Google Chrome mit der Claude-Erweiterung, Claude Code.
- Umzug: Ordner `KKH-Live` und den Skill `kkh-kapitel` übertragen, anmelden, mit einem schon ausgewerteten Gottesdienst testen und die Zeiten vergleichen. Erst danach den Laptop ablösen. Die alten Notizen und Blockdateien liegen im Archiv `kkh-aufnahmen`.
- Offen: Läuft die Claude-Erweiterung in Chrome auf ARM, und reicht die Leistung für Tonmessung und Spracherkennung?
- Ersatzweg ohne eigenes Gerät: offizielle YouTube-Schnittstelle mit Zustimmung des Kanalinhabers, dann nur Text ohne Ton und Bild.
