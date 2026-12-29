# Plan: schneller erster Lauf

Stand 29.12.2026. Ergänzt `PLAN-OFFLINE-GIT.md`. **Gebaut ist nur der Trockentest**, er ist noch nicht gelaufen.

**Ziel (Edja):** Lieder kurz nach dem Gottesdienst in der App. Ein vernünftiger Anfang geht vor: Vorspiel nie abschneiden, keine lange Ruhe.

| | Lauf 1 | Lauf 2 |
|---|---|---|
| Was | Lieder genau, alles andere grob | alles sauber, wie heute mit Claude |
| Wie | Lautstärke, Töne und Folientext, ohne Claude | „Gottesdienst auswerten“, mit Lauf 1 und Folientext als Vorlage |
| Dauer (geschätzt) | Lieder nach 2–3 min, fehlende Titel nach 4–5 min | 30–50 min |

- „Nur Lieder“ in der App heißt: Musik ohne Gemeinsamen Gesang.
- **Anfang und Ende:** vom sicheren Gesang aus rückwärts und vorwärts bis zum letzten Ton, der noch dazugehört. Kurze Pausen (vor dem Gesang bis 5, zwischen Strophen bis 7 Sekunden) gehören zum Lied, wenn danach mindestens 3 Sekunden Musik kommen. Rede erkennt das Programm an kurzen Einbrüchen und gleitenden Tönen. Keine eigene Zugabe, die App spielt schon 2 Sekunden davor und danach mit.
- **Titel:** Folie, sonst Ansage, sonst leer. Ohne Folie immer `unsicher`. Unklare Art: „Weitere Lieder“. Kurzes Reinhören mit Whisper ist noch nicht gebaut; der Test nutzt den schon erkannten Text.
- Die Werte stehen in `REGEL` in `pruefer/schnell.js` und sind bisher nur an künstlichem Ton geprüft.

## Trockentest
`node pruefer/schnell.js test 3` bei GitHub, Entwurf des Ablaufs: `docs/schnell-probe.yml`. Liest nur Fertiges, trägt nichts ein. Messwerte alter Gottesdienste werden 14 Tage nach dem Eintragen gelöscht.

| Prüfung | Ziel |
|---|---|
| Vorspiel, Strophe oder Nachspiel abgeschnitten | nie |
| Ruhe davor und danach | höchstens 3 s |
| Lieder gefunden | mindestens 9 von 10 |

## Danach
1. Werte einstellen, etwa zehn Anfänge von Edja anhören lassen.
2. Reinhören bei fehlenden Titeln, grobe Kapitel für den Rest, Eintragen, eigener Ablauf mit Vorrang vor dem Altbestand.
3. Lauf 2: Merker „Lauf 1 fertig“; ein Lied behält seine Kennung auch bei geänderter Art; Gelöschtes nicht wieder anlegen; von Hand Geändertes bleibt.
4. Kirchenrechner, dann zwei Sonntage neben KKH Live.
