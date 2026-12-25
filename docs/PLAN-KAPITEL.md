# Plan: Kapitel für alle Gottesdienste

Bei YouTube wird nichts geändert. Videolinks, Titel und Tabellen gehören nie in dieses öffentliche Repo.

## Reihenfolge
0. Test mit fünf Gottesdiensten, Freigabe durch „Test in Ordnung“.
1. Gottesdienste ohne Kapitel in Blöcken zu 8 Videos (etwa ein Monat), vom neuesten zum ältesten.
2. Gottesdienste mit Kapiteln: Beginn und Ende verbessern, Sammelkapitel aufteilen. Erst nach Zustimmung.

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
3. Ohne Laptop (Vorgabe): GitHub fragt täglich über die offizielle YouTube-Schnittstelle, ob Untertitel da sind (`captions.list`, `captions.download`), und legt sie verschlossen ins Daten-Repo. Dafür muss der Kanalinhaber einmal zustimmen; der jetzige Schlüssel reicht nicht. Ob automatische Untertitel darüber kommen, zuerst mit einem Video testen.
4. Der Chat in der Cloud wertet den Text zu fester Zeit aus. Ohne Ton und Bild: Anfänge bleiben ungenauer, Unklares wird „unsicher“. Nach 3 Tagen ohne Transkript bleiben die Kapitel, wie sie sind.
5. Prüfen, automatisch eintragen, geänderte Einträge auflisten. Von Hand geänderte oder bestätigte Einträge bleiben unverändert.
