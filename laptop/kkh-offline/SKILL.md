---
name: kkh-offline
description: Teilt einen älteren Gottesdienst der Klosterkirche Hennef direkt aus der Videodatei auf dem Laptop in Kapitel ein, ohne Chrome und YouTube, und bringt ihn nur mit Ton in die App „KKH Aufnahmen“. Verwenden, sobald eine Nachricht „KKH Offline“ sagt, einen Dateipfad zu einem Gottesdienst-Video enthält oder im Chat „KKH Offline“ ein Datum oder „nächster“ steht. Nicht bei YouTube-Links, dafür gibt es kkh-kapitel.
---

# Gottesdienst aus der Videodatei einteilen

Datei, Datum oder „nächster“ ist der Startschuss. Nicht nachfragen, bis zum Ende selbst arbeiten. Antworten kurz und auf Deutsch.

## Grenzen
- Die Videos auf `D:` nur lesen: nie verschieben, umbenennen, ändern oder löschen.
- Titel, Pfade, Tabellen, Texte und Bilder nie veröffentlichen, auch nicht in Commit-Texten. In die App kommen sie nur über `senden.js`.
- Kein Chrome, kein YouTube. Den Cloudflare-Schlüssel nie auslesen oder anzeigen.
- Gehörtes nicht wörtlich wiedergeben (Liedtexte, Predigt). Keine Namen aus Grüßen, Taufen, Fürbitten.
- Nichts erfinden: Unklares ist `unsicher`, ein unbekannter Titel bleibt leer.
- KKH Live hat Vorrang. Die Auswertung läuft von selbst mit niedriger Priorität und kann daneben weiterlaufen.
- **Sparsam lesen:** nie den ganzen Text ausgeben, nie eine Predigt durchlesen, Bilder nur als Blatt. Mehrere Stellen in einem Aufruf abfragen.

## 1. Start
1. Beide Ordner immer zuerst aktualisieren: Programme `git -C C:/dev/ai/KKH-Live/kkh-aufnahmen-webapp switch -q main && git -C C:/dev/ai/KKH-Live/kkh-aufnahmen-webapp pull -q --ff-only`, Archiv mit dem Liederverzeichnis `git -C C:/dev/ai/KKH-Live/kkh-aufnahmen pull -q --rebase --autostash`. Schlägt eines fehl, nichts erzwingen oder verwerfen: die Meldung nennen und mit dem vorhandenen Stand weiterarbeiten. Dann von dort lesen: `laptop\kkh-offline\SKILL.md` (gilt vor dieser Fassung) und in `laptop\kkh-kapitel\SKILL.md` **nur Abschnitt 5 bis 7** (Tabelle senden, so wird eingeteilt, Regeln abgleichen). Diese Regeln gelten hier unverändert. Wo dort von `KKH.pegel`, `KKH.blatt` oder „B hört“ die Rede ist, gelten die Befehle unten. Das dort genannte Verzeichnis der Liedtitel (GB, GL und Песнь возрождения) ist `C:\dev\ai\KKH-Live\kkh-aufnahmen\VERZEICHNIS.md`: nie ganz lesen, immer nach der Nummer oder den Worten suchen. Titel ohne Nummer stehen daneben in `VERZEICHNIS-LIEDER.md`.
2. `O` steht unten für `node C:/dev/ai/KKH-Live/kkh-aufnahmen-webapp/laptop/offline.js`. Fehlt `C:\dev\ai\KKH-Offline\whisper\einstellung.json`, einmal `O einrichten` im Hintergrund laufen lassen (lädt rund 550 MB, je nach Laptop noch einmal 470 MB). Dieser Laptop kann kein AVX2: Hier wird das eigene `whisper\eigen\whisper-cli.exe` benutzt, nie löschen. Nie committen.
3. Video finden: Ordner `D:\takeout-20261227T205732Z-1-001\Takeout\YouTube und YouTube Music\Videos`. „nächster“: `O naechster "ORDNER"`. Meldet es zwei Videos mit derselben Kennung, aufhören und fragen, welches der erste Gottesdienst des Tages ist.
4. `node …/laptop/gottesdienst.js "VIDEO" --nur-zeigen` nennt die Kennung. Gibt es `C:\dev\ai\KKH-Live\stand\KENNUNG.md`, dort weitermachen. Fehlt `stand\KENNUNG.json`, denselben Befehl ohne `--nur-zeigen` im Hintergrund starten: Er bringt den Ton in die App und legt die Tabelle an. `id`, `neu`, `name`, `datum` und `dauer` darin nie ändern, nur `kapitel` füllen.
5. `O starte "VIDEO"` im Hintergrund (`run_in_background`). Erst kommen Pegel und Folien, danach wird Text **nur an den Übergängen** erkannt (Pausen, Wechsel zwischen Gesang und Rede, Folienwechsel), nicht in Predigten und mitten in Liedern. Auf diesem Laptop dauert eine Minute Ton etwa 2 bis 3 Minuten. Nach einer Unterbrechung denselben Befehl noch einmal: Er macht dort weiter. Warten, bis er endet, dazwischen nichts melden und nicht ständig nachsehen.

## 2. Einteilen
1. `O KENNUNG ueberblick`: je Minute Pegel, Streuung, Folie und Textanfang („(nicht gehört)“: dort wurde absichtlich kein Text erkannt). Daraus zuerst den groben Ablauf in `stand\KENNUNG.md` notieren. Rede streut stark, Gesang ist gleichmäßig.
2. `O KENNUNG folien` und die genannten Blätter ansehen (Read). Jede Folie nur einmal ansehen und in `KENNUNG.md` notieren, was darauf steht: Nummer, Titel, Bibelstelle, Chor, Gruppe, Kinder. Zu klein: `O KENNUNG bild ZEIT` und die genannte Datei ansehen.
3. Übergänge in Gruppen von 4 bis 6: `O KENNUNG bei 12:30 15:52 …`. Beginn und Ende aus dem Pegel auf 2 Sekunden genau, Ansage aus dem Text. Der Text ist auf einige Sekunden ungenau: Zeiten kommen immer aus dem Pegel.
4. Fehlt an einer Stelle Text oder ist eine Ansage, Nummer oder sind Anfangsworte unklar: `O KENNUNG hoere VON BIS`, höchstens 1 Minute je Stelle und nur, wenn die Folie es nicht schon sagt (dauert etwa 3-mal so lang wie die Stelle), `ru` am Ende für Russisch. Klingt der Text nach fremder Sprache oder Unsinn, dort `ru` versuchen.
5. Predigten: nur Beginn, Ende und auffällige Stellen (Pause, Folienwechsel, plötzlich gleichmäßiger Pegel) prüfen.

**Vorsicht mit dem Text:** Die Erkennung erfindet bei Musik und Stille ganze Sätze („Untertitel …“, „Vielen Dank“, ständige Wiederholungen). So etwas nie verwenden. Bei Gesang nur nehmen, was sinnvoll klingt oder zweimal gleich erkannt wurde, dann `unsicher`.
**Gottesdienstplan (freiwillig):** Mit der Datei oder dem Datum oder später kann der geplante Ablauf kommen, als Text oder Bild. Ohne ihn genauso arbeiten und nie danach fragen. Kommt er, die Zeilen (Art und Titel, in der Reihenfolge, ohne Personennamen) als „Ablauf“ in `KENNUNG.md` abschreiben. Passt das Datum darauf nicht zur Aufnahme, ihn nicht verwenden und das melden. Benutzt wird er nach Abschnitt 6 von KKH Live („Mit Ablauf“, „Plan und Folie verschieden“). Nennt er einen anderen Titel als die Folie, mit `O KENNUNG hoere VON BIS` nachhören, auch wenn die Folie einen Titel zeigt.
**Folien:** Sie sind auf etwa 5 Sekunden genau und oft zu früh oder zu spät. Ganz am Anfang kann noch die Folie vom letzten Mal stehen. Auch später kann eine vergessen worden sein (Regel „Vergessene Folie“ in Abschnitt 6 von KKH Live): bei Verdacht mit `O KENNUNG bild ZEIT` mitten im Lied und kurz vor dem Ende nachsehen, ob sie umgestellt wurde, sonst mit `O KENNUNG hoere VON BIS` nachhören, auch wenn die Folie einen Titel zeigt.
Bei der ersten Aufnahme an einer Rede und einem Lied prüfen, ob die Pegelwerte aus Abschnitt 6 passen. Liegen alle gleichmäßig höher oder tiefer, zählt der Unterschied, nicht der feste Wert.

Zwischenstände nicht senden: Die Aufnahme ist alt, eine fertige Tabelle genügt. Nach jeder Gruppe `stand\KENNUNG.json` und eine Zeile in `KENNUNG.md` sichern.

## 3. Schlussprüfung
1. Lücken über 60 Sekunden ohne Eintrag mit `bei` prüfen. Jedes Lied, Gebet, Gedicht und jede Lesung drin? Letztes `bis` gesetzt?
2. `node …/laptop/senden.js C:/dev/ai/KKH-Live/stand/KENNUNG.json --nachsehen` und die Antwort mit der eigenen Tabelle vergleichen. Erst „EINGETRAGEN“ heißt, dass es in der App steht.
3. `node …/laptop/gesamt.js`. Nur „GESAMTDATEI“ heißt geschafft; sonst einmal wiederholen und den Grund melden.
4. Nach „EINGETRAGEN“: `O KENNUNG aufraeumen` löscht den eigenen Zwischenton und die Bilder (rund 300 MB). Keinen YouTube-Text erstellen.
5. Kurz melden: Zahl der Einträge, Dauer der Auswertung, unsichere und leere Titel mit Zeit zum Nachhören, wie viele Gottesdienste noch offen sind. Danach aufhören und nicht von selbst den nächsten beginnen, außer der Auftrag nennt mehrere.
