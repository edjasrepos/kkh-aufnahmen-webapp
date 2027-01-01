# Plan: Lied und Gebet vor der 1. Predigt

Die Gruppen zum Aufklappen werden nicht gespeichert. Die App berechnet sie bei jedem Anzeigen (`gruppen` in `kern.js`). Es sind also keine Daten umzuschreiben, eine Regel genügt.

## Gilt seit 1.1.2027 (4.38)
- Das letzte gemeinsame Lied und das Gebet direkt vor der 1. Predigt gehören zur Predigt, wie schon immer bei der 2. Predigt. Folgen nach der Predigt die letzten Strophen desselben Liedes, gehören sie auch dazu.
- Alles davor bleibt in der Einleitung, auch ein zweites Lied. Das Glaubensbekenntnis zählt nie zur Predigt, ein Gebet ohne Lied davor bleibt in der Einleitung.
- Der Stichtag steht in `VORLAUF_AB`. Ältere Gottesdienste sehen aus wie bisher.

## Altbestand: noch offen
Geprüft am 1.1.2027 mit allen 535 älteren Gottesdiensten, nichts geändert.

1. **Lied und Gebet vor der 1. Predigt: 18 Gottesdienste** (2023: 1, 2024: 3, 2025: 8, 2026: 6).
   - Umsetzen: Stichtag `VORLAUF_AB` samt Parameter `datum` entfernen, Version hochzählen, Tests anpassen. Rückgängig: Stichtag wieder einsetzen.
   - Bei einem davon (2025) bleibt von der Einleitung nur das Glaubensbekenntnis übrig, es steht dann einzeln.
   - Die YouTube-Beschreibungen ändern sich nicht von selbst.
2. **Lied ohne Gebet direkt vor der 1. Predigt: eigene Entscheidung.** Das ist der häufigste Fall, rund 250 Gottesdienste (Glaubensbekenntnis, ein Lied, Predigt). Das Lied bleibt dort in der Einleitung. In 130 Gottesdiensten steht nach der Predigt dieselbe Liednummer noch einmal.
   - Vorschlag: nur bei gleicher Nummer davor und danach beide zur Predigt nehmen, sonst das Lied in der Einleitung lassen. Dann für alle Gottesdienste, alte und neue.
