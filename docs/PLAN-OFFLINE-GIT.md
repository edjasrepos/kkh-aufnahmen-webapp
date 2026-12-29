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

**Folienfilm statt fertigem Foliensatz:** Der Rechner nimmt nur etwa alle 5 Sekunden ein Bild und speichert sie als winzigen Film. Die Zeit steckt schon darin. Dafür genügt `ffmpeg`, das dort ohnehin gebraucht wird. Das Erkennen der Wechsel bleibt an einer Stelle bei GitHub, der Kirchenrechner braucht bei Verbesserungen kein Update. Das ganze Video wird nie hochgeladen. Größe am ersten Gottesdienst messen, geschätzt 1 bis 15 MB, bei starkem Bildrauschen mehr.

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

Die Auswertung läuft im **öffentlichen** Daten-Repo (Entscheidung vom 29.12.2026): Standard-Läufe kosten dort keine Freiminuten. Dafür gilt streng:
- Im Protokoll stehen nur Zahlen und Neutrales, nie Text, Titel, Datum oder Kennung. Keine Artefakte, die kann dort jeder Angemeldete herunterladen.
- Ton und Folienfilm kommen direkt aus Cloudflare und verschwinden mit dem GitHub-Rechner.
- Text, Übersicht und Folienblätter werden verschlüsselt, bevor sie abgelegt werden, und liegen im Eingang bei Cloudflare, nicht im Repo.
- Sparsam bleiben: nur Übergänge erkennen, die 61 alten über mehrere Tage verteilen.
- Das Programm bleibt `laptop/offline.js`: dieselbe Auswertung auf Laptop und GitHub.

## Regeln
- Der Kirchenrechner bekommt nur den Schlüssel für `kkh-eingang`.
- Claude bekommt keinen Zugangscode: Zum Senden genügt der öffentliche Schlüssel, mit dem auch der Laptop die Tabellen verschließt. Zum Lesen der Übersicht bekommt es einen eigenen Schlüssel, der nur dafür gilt.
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

## Gemessen am 29.12.2026

Spracherkennung bei GitHub mit dem guten Modell (large-v3-turbo, 4 Kerne): 1,7 Minuten je Minute Ton, dazu gut 1 Minute Vorbereitung. 21,5 Minuten Übergänge brauchen also rund 40 Minuten. Die schnelle Suche spart nur 4 % und lohnt nicht. Der Laptop schaffte mit diesem Modell eine Minute Ton nicht in 7 Minuten und nutzt deshalb das kleine.

**Derselbe Gottesdienst auf Laptop (kleines Modell) und GitHub (gutes Modell, „Sprache erkennen“ im Daten-Repo):** 28,5 Minuten Ton, auf drei Rechner verteilt, in 11 Minuten fertig. Alle angesagten Nummern sind bei beiden gleich und richtig. Rede und Liedanfänge versteht das gute Modell deutlich besser. Beide erfinden Sätze bei Musik und Stille. Das gute Modell hat einmal 30 Sekunden leises Gebet ausgelassen: Wo der Pegel Rede zeigt und Text fehlt, noch einmal hören.
Auftrag und Ergebnis gehen verschlossen hin und her (`pruefer/umschlag.js`), im Protokoll stehen nur Zahlen.

## Offen
1. Ob KKH Live später entfallen soll.
