# Plan: schneller erster Lauf

Stand 29.12.2026. Ergänzt `PLAN-OFFLINE-GIT.md`. **Gebaut ist nur der Trockentest**, er ist noch nicht gelaufen.

**Ziel (Edja):** Lieder kurz nach dem Gottesdienst in der App. Ein vernünftiger Anfang geht vor: Vorspiel nie abschneiden, keine lange Ruhe.

| | Lauf 1 | Lauf 2 |
|---|---|---|
| Was | Lieder genau, alles andere grob | alles sauber, wie heute mit Claude |
| Wie | Lautstärke, Töne und Folientext, ohne Claude | „Gottesdienst auswerten“, mit Lauf 1 und Folientext als Vorlage |
| Dauer (geschätzt) | Lieder nach 2–3 min, fehlende Titel nach 4–5 min | 30–50 min |

- „Nur Lieder“ in der App heißt: Musik ohne Gemeinsamen Gesang.
- **Anfang und Ende:** Je Sekunde schätzt das Programm aus Lautstärke, Streuung, kurzen Einbrüchen und stehenden Tönen, ob Musik zu hören ist. Daraus werden ganze Stücke, danach die Ränder auf den ersten und letzten Ton gesetzt. Stille ab 10 Sekunden trennt immer, ab 7 Sekunden nur ohne gleiche Folie. Keine eigene Zugabe, die App spielt schon 2 Sekunden davor und danach mit.
- **Folien:** „Liederschatz 141“ ist GL 141, „Wolga Gesangbuch 10, 1-5“ ist GB 10 (Str. 1-5), „Песнь Возрождения 851“. „Gruppenlied“ steht mit oder ohne Titel. Zwischen den Teilen steht eine neutrale Folie („Gottesdienst“ und Datum). Jeder Folienabschnitt wird einzeln gelesen: In unruhigen Videos gelten Folien, die nur in der Nummer abweichen, sonst als dieselbe.
- **Titel:** Folie, sonst Ansage, sonst leer. Ohne Folie immer `unsicher`. Unklare Art: „Weitere Lieder“. Kurzes Reinhören mit Whisper ist noch nicht gebaut; der Test nutzt den schon erkannten Text.
- Die Werte stehen in `REGEL` in `pruefer/schnell.js` und sind an 8 Gottesdiensten eingestellt (29.12.2026). Neue Gottesdienste sind die eigentliche Probe.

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
