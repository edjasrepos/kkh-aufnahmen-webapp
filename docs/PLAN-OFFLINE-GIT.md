# Plan: KKH Offline bei GitHub

Stand 29.12.2026. **Nur geplant, noch nichts gebaut.** Ergänzt `PLAN-TON.md` und ersetzt dort den Satz „Bei Cloudflare liegt nur Ton“: Folien dürfen vorübergehend dort liegen.

**Ziel:** Ein Rechner legt nur noch Ton und Folien ab. Den Rest erledigen GitHub und Claude in der Cloud, ohne dass der Laptop an sein muss.

## Ablauf

| | Wo | Was | Claude |
|---|---|---|---|
| 1 | Kirchenrechner (neue) oder Laptop (alte aus Takeout) | zieht den Ton heraus und macht aus dem Video einen kleinen **Folienfilm**; lädt beides nach `kkh-eingang` | nein |
| 2 | GitHub | misst Pegel, erkennt Folienwechsel mit Zeiten, wandelt Sprache **nur an den Übergängen** in Text um, legt eine kurze Übersicht und die Folienblätter ab | nein |
| 3 | GitHub | ruft Claude mit der Kennung auf | nein |
| 4 | Claude in der Cloud | liest Übersicht und Folienblätter, legt die Kapitel fest, sendet die Tabelle | **ja, mit dem Abo** |
| 5 | GitHub (wie heute) | gibt den Ton frei und trägt die Kapitel ein | nein |
| 6 | GitHub, täglich | löscht Folien 14 Tage nach dem Eintragen; der Ton bleibt | nein |

**Folienfilm statt fertigem Foliensatz:** Der Rechner nimmt nur etwa alle 5 Sekunden ein Bild und speichert sie als winzigen Film. Die Zeit steckt schon darin. Dafür genügt `ffmpeg`, das dort ohnehin gebraucht wird. Das Erkennen der Wechsel bleibt an einer Stelle bei GitHub, der Kirchenrechner braucht bei Verbesserungen kein Update. Das ganze Video wird nie hochgeladen. Größe am ersten Gottesdienst messen, erwartet sind wenige MB.

## Wofür Claude gebraucht wird

| Aufgabe | Programm | Claude |
|---|---|---|
| Pausen, Wechsel zwischen Gesang und Rede, Beginn und Ende | ✔ | |
| Folienwechsel, Sprache in Text | ✔ | |
| Liedtitel zur Nummer im Verzeichnis | ✔ | |
| Folie lesen: Nummer, Bibelstelle, Chor, Gruppe | später möglich (Texterkennung) | ✔ |
| Art bestimmen: Chorlied, Gruppenlied, Gebet, Gedicht, Predigt | | ✔ |
| Widersprüche zwischen Folie, Ansage und Pegel, `unsicher` setzen | | ✔ |

Claude hört und sieht nichts selbst, sondern entscheidet anhand weniger Seiten. Das spart am meisten Verbrauch.

## Claude mit dem Abo

Beide Wege gehen laut Anleitung mit dem Abo, ohne eigene Abrechnung über die Schnittstelle:

| | Geplante Aufgabe in der Claude-Cloud (**empfohlen**) | Claude direkt in der GitHub-Action |
|---|---|---|
| Start | GitHub ruft eine eigene Adresse mit Schlüssel auf und nennt die Kennung | als Schritt im Ablauf |
| Verlauf | in der Claude-App zu sehen, privat; man kann dort nachfragen | nur im Protokoll bei GitHub |
| Schlüssel bei GitHub | darf nur diese eine Aufgabe starten | gilt für das Abo (`claude setup-token`) |
| Haken | noch Vorschau, kann sich ändern | jeder Fehler im Ablauf betrifft den Abo-Schlüssel |

Beides verbraucht das normale Abo-Kontingent. Ist es leer, wartet der Gottesdienst und der tägliche Lauf versucht es noch einmal. Ändert sich die Vorschau, bleibt der zweite Weg als Ersatz.

## Welches Repo

Die Auswertung läuft im **privaten** Repo `kkh-aufnahmen`: Protokolle, erkannter Text und Folien bleiben unsichtbar, und das Liederverzeichnis liegt schon dort. Im Daten-Repo wären alle Protokolle öffentlich.
- Private Abläufe haben ein begrenztes Freikontingent an Minuten je Monat. Höhe und Geschwindigkeit vor dem Bau prüfen. Neue Gottesdienste sollten hineinpassen, die 61 alten auf mehrere Monate verteilen oder nachts auf dem Laptop auswerten.
- Folien und Text nicht dauerhaft ins Repo schreiben, sonst bleiben sie im Verlauf. Ablage als Artefakt, das nach 14 Tagen verfällt, oder im Eingang bei Cloudflare.
- Das Programm bleibt `laptop/offline.js`: dieselbe Auswertung auf Laptop und GitHub.

## Regeln
- Der Kirchenrechner bekommt nur den Schlüssel für `kkh-eingang`.
- Claude bekommt keinen Zugangscode: Zum Senden genügt der öffentliche Schlüssel, mit dem auch der Laptop die Tabellen verschließt.
- Erst wenn Ton und Folien vollständig da sind, startet die Auswertung. Nie zwei Läufe für denselben Gottesdienst.
- Klappt etwas nicht, bleibt alles liegen und die Verwaltung bekommt eine Benachrichtigung.
- KKH Live bleibt vorerst: Damit stehen Kapitel schon während der Übertragung in der App. Erst wenn der neue Weg mehrmals genauso gut war, entscheiden, ob er KKH Live ersetzt. Dann kämen die Kapitel erst nach dem Gottesdienst.

## Stufen

| Stufe | Inhalt | Weiter, wenn |
|---|---|---|
| A | ein Gottesdienst fertig auf dem Laptop | Kapitel stimmen, Verbrauch ist gemessen |
| B | derselbe Gottesdienst bei GitHub, nur Ton, Folienfilm und Text | gleiche Übergänge wie auf dem Laptop, Dauer und Minuten bekannt |
| C | Claude in der Cloud macht daraus Kapitel, noch ohne Eintragen | kaum Abweichungen vom Ergebnis aus Stufe A |
| D | drei weitere alte Gottesdienste bis in die App, dann der Rest | Stichproben stimmen |
| E | Kirchenrechner liefert Ton und Folienfilm der neuen Gottesdienste | zwei Sonntage vollständig angekommen und so gut wie KKH Live |
| F | Texterkennung liest eindeutige Folien, Claude nur noch bei Unklarem | gleich gut bei weniger Verbrauch |

## Offen
1. Freiminuten und Rechenleistung für private Repos bei GitHub.
2. Geschwindigkeit der Spracherkennung dort (Stufe B).
3. Ob KKH Live später entfallen soll.
