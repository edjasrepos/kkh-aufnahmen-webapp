# Plan: Kapitel für alle Gottesdienste

Bei YouTube wird nichts geändert. Videolinks, Titel und Tabellen gehören nie in dieses öffentliche Repo.

## Reihenfolge
0. Test mit fünf Gottesdiensten, Freigabe durch „Test in Ordnung“.
1. Gottesdienste ohne Kapitel in Blöcken zu 8 Videos (etwa ein Monat), vom neuesten zum ältesten.
2. Gottesdienste mit Kapiteln: Beginn und Ende verbessern, Sammelkapitel aufteilen, Fehlendes ergänzen. Blöcke 2.1, 2.2 …, neueste zuerst. Freigegeben am 26.12.2026, darf mit Phase 1 abwechseln. Vorhandene Titel bleiben.

## Ablauf je Block
1. Auftrag mit 8 Videos im Auswertungs-Chat auf dem Laptop einfügen.
2. Auswerten: Beschreibung, dann Transkript, sonst Tonmessung und Hinsehen. Unklares wird „unsicher“.
   Eine leise Stelle direkt vor dem Lied gilt als Vorspiel und gehört dazu. Nur eine klar verstandene Ansage wird weggelassen; im Zweifel früher beginnen.
3. Ergebnis prüfen: Zeiten aufsteigend, keine Überschneidungen, nur erlaubte Arten.
4. Tabelle mit `pruefer/umschlag.js` verschließen und als `tabellen/eingang.txt` ins Daten-Repo legen. GitHub trägt sie ein (`pruefer/tabelle.js`). Niemand muss etwas einlesen.
5. Geänderte Gottesdienste auflisten, nächsten Auftrag schicken.

## Ruhe vor und nach jedem Eintrag
- Gilt für alle erkannten Einträge: **2 Sekunden davor und 2 Sekunden danach**, nie in den Nachbareintrag hinein.
- Die App rechnet das selbst (`VOR` und `NACH` in `app.js`), die Liste zeigt die gespielten Zeiten.
- In den Tabellen stehen immer die genauen gemessenen Zeiten **ohne** diese Ruhe, sonst käme sie doppelt.

## Offener Punkt: neue Gottesdienste nach dem Transkript überarbeiten
Gewünscht, noch nicht gebaut und noch nicht freigegeben. Das Transkript kommt meist erst Stunden bis zwei Tage nach dem Gottesdienst.
1. Neue Aufnahme erscheint wie bisher sofort mit den Kapiteln aus der Beschreibung.
2. Sie kommt auf eine verschlossene Warteliste „wartet auf Transkript“.
3. Ein Gerät zu Hause sieht täglich nach, ob das Transkript da ist, und wertet dann mit Ton und Bild nach diesem Plan aus. **Bis auf Weiteres der Laptop (bleibt an), später ein eigener kleiner Rechner** (geplant: Raspberry Pi), damit der Laptop aus sein kann.
4. Nach 3 Tagen ohne Transkript: Ton messen.
5. Prüfen, automatisch eintragen, geänderte Einträge auflisten. Von Hand geänderte oder bestätigte Einträge bleiben unverändert.

### Live eingeteilte Gottesdienste: einmalige Titelprüfung am 2. Tag
Vorgemerkt am 26.12.2026, noch nicht gebaut. Für diese Gottesdienste gilt nur dieser Abschnitt, nicht die volle Auswertung oben.
1. Genau **einmal**, zwei Tage nach dem Gottesdienst (Sonntag → Dienstag), automatisch auf dem Laptop. Keine tägliche Wiederholung.
2. Nur wenn Titel leer oder „unsicher“ sind. Sonst nichts tun.
3. Nur diese Titel mit dem Transkript prüfen und ergänzen. Zeiten, sichere Einträge und von Hand Geändertes bleiben. Was unklar bleibt, bleibt „unsicher“ oder leer.
4. Danach in die App senden und den YouTube-Text (`laptop/youtube.js`) neu ausgeben. Bei YouTube nichts ändern.
5. Noch kein Transkript da: nur melden und aufhören, nicht erneut versuchen.
6. Vor dem Bauen klären: Wie startet der Laptop die Prüfung zuverlässig, auch wenn er gesperrt ist oder am 2. Tag aus war? Und: Das Senden muss leere und unsichere Titel ersetzen, ohne Handänderungen zu überschreiben.

### Kleiner Rechner statt Laptop
- Bedarf: 64-Bit-Linux, mindestens 4 GB Arbeitsspeicher (besser 8), Google Chrome mit der Claude-Erweiterung, Claude Code.
- Umzug: Ordner mit PLAN.md, ARBEITSWEISE.md, LIEDER.md, STAND.md und den Blockdateien kopieren, anmelden, mit einem schon ausgewerteten Gottesdienst testen und die Zeiten vergleichen. Erst danach den Laptop ablösen.
- Offen: Läuft die Claude-Erweiterung in Chrome auf ARM, und reicht die Leistung für Tonmessung und Spracherkennung?
- Ersatzweg ohne eigenes Gerät: offizielle YouTube-Schnittstelle mit Zustimmung des Kanalinhabers, dann nur Text ohne Ton und Bild.
