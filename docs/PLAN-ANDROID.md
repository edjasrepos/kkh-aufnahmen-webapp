# Plan: Android-App mit Google Cast und Android Auto

Stand: 25.12.2026. Nur ein Plan, es ist nichts davon umgesetzt.

## Entscheidung vom 25.12.2026: keine Android-App

Eine richtige Android-App hilft nicht weiter, weil die Aufnahmen über den YouTube-Player laufen. Android Auto und das Weiterspielen bei ausgeschaltetem Bildschirm gehen damit auch in einer App nicht regelkonform, Google Cast nur mit einem inoffiziellen Behelf. Es bleibt bei der Web-App.

Neu prüfen nur, wenn es eigene Tondateien der Gemeinde gibt. Dafür ist der Plan unten gedacht.

## Ergebnis

Der Aufwand hängt fast nur an einer Frage: **Woher kommt der Ton?**

| | Ton von YouTube (wie heute) | Eigene Tondateien der Gemeinde |
|---|---|---|
| Android Auto | nicht regelkonform möglich | ja |
| Weiterspielen bei Bildschirm aus | nicht regelkonform möglich | ja |
| Google Cast | nur inoffiziell | ja, offizieller Weg |

- Android Auto verlangt eine App, die reinen Ton über `MediaSession` und `MediaLibraryService` liefert. Ein eingebettetes YouTube-Video ist dafür nicht vorgesehen.
- YouTube verbietet, Ton und Bild zu trennen. Auch das Abspielen in einem nicht sichtbaren Player ist nach bisherigem Kenntnisstand untersagt.
- Für das Übertragen von YouTube-Videos aus fremden Apps gibt es nach Angabe der Bibliothek `android-youtube-player` keine offizielle Schnittstelle. Ihre Cast-Lösung ist ein Behelf.

**Empfehlung:** Nur bauen, wenn die Gemeinde eigene Tondateien bereitstellt, etwa die Aufnahme vom Mischpult. Eine Hülle um die Web-App allein bringt weder Android Auto noch Hintergrundwiedergabe.

## Aufbau

- Die Web-App bleibt die Oberfläche und läuft in der Android-App. Suche, Playlists und Pflege werden nicht neu gebaut.
- Neu in Kotlin: Player mit Media3 (`ExoPlayer`), Dienst für Android Auto und Sperrbildschirm, Cast-Knopf.
- Die Web-App übergibt Aufnahmen und Playlists an den Dienst, damit Android Auto auch ohne geöffnete App blättern kann.
- Je Aufnahme kommt ein Verweis auf die Tondatei dazu. Aufnahmen ohne Tondatei spielen wie bisher über YouTube.
- Gebaut wird mit GitHub Actions, der Signaturschlüssel liegt als Secret dort.

## Stufen

| Stufe | Inhalt | Umsetzung durch Claude | Aufwand Edja und Gemeinde |
|---|---|---|---|
| 0 | Tonquelle, Rechte und Speicher klären | keine | der größte Teil, Dauer offen |
| 1 | Probe-App mit 1 bis 2 Tondateien: Hintergrund, Sperrbildschirm, Android Auto | 1 bis 2 Stunden | Installieren, im Auto testen |
| 2 | Google Cast | etwa 1 Stunde | mit Chromecast testen |
| 3 | Playlists, Suche, Zufall und Merken der Stelle im Auto, Tondateien zuordnen | 2 bis 3 Stunden | mehrere Testrunden |
| 4 | Verteilen an andere | etwa 1 Stunde | Konto anlegen, Tester finden |

Die Zeiten sind grobe Schätzungen. Nach Stufe 1 wird entschieden, ob es weitergeht.

## Verteilen

- **Nur für Edja:** App-Datei direkt installieren und in den Entwicklereinstellungen von Android Auto „Unbekannte Quellen“ erlauben. Gilt für Medien-Apps.
- **Kleiner Kreis:** interner Test bei Google Play, ohne Prüfung für das Auto. Google-Play-Konto einmalig etwa 25 $.
- **Öffentlich im Play Store:** Prüfung für das Auto, bei neuen privaten Konten vorher 12 Tester über 14 Tage.
- **Ohne Play Store:** Google führt 2027 weltweit eine Prüfung der Entwickler ein. Für bis zu 20 Geräte gibt es ein kostenloses Konto.

## Offene Fragen

1. Gibt es Tonaufnahmen vom Mischpult, auch von alten Gottesdiensten?
2. Darf die Gemeinde sie für diesen Kreis bereitstellen (Mitwirkende, Liedrechte)?
3. Wo liegen sie? Zwei Stunden in 96 kbit/s sind etwa 86 MB, 127 Aufnahmen also etwa 11 GB. Das Daten-Repo ist dafür nicht geeignet.
4. Stimmen die Zeiten der Tondatei mit dem Video überein? Sonst braucht jede Aufnahme einen Versatz.
5. Wer soll die App bekommen, und haben alle Android?

## Risiken

- Ohne Tondateien entfallen Android Auto und Hintergrundwiedergabe.
- Die App muss jährlich an neue Android-Vorgaben angepasst werden, die Web-App nicht.
- iPhones bleiben bei der Web-App.

## Quellen

- [Medien-Apps für Autos](https://developer.android.com/training/cars/media)
- [Testen im Auto](https://developer.android.com/training/cars/testing)
- [Verteilen und Prüfung](https://developer.android.com/training/cars/distribute)
- [YouTube-Entwicklerregeln](https://developers.google.com/youtube/terms/developer-policies), nur in Auszügen gelesen, vor dem Start im Original prüfen
- [android-youtube-player](https://github.com/PierfrancescoSoffritti/android-youtube-player)
- [Cast Web Receiver](https://developers.google.com/cast/docs/caf_receiver)
- [Prüfung der Android-Entwickler](https://android-developers.googleblog.com/2026/03/android-developer-verification.html)
- [Testregeln bei Google Play](https://support.google.com/googleplay/android-developer/answer/14151465)
