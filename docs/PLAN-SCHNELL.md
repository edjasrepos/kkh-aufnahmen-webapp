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
- **Titel:** Folie, sonst die ersten gesungenen Worte (`unsicher`), sonst leer.
- **Gemeindelieder gehören nicht zu „Nur Lieder“** (Edja). Ohne Folie entscheidet die Ansage: eine Nummer heißt Gemeinde, „Wir hören ein Gruppenlied“ heißt Nur Lieder. Fehlt beides, gelten das Lied ganz am Anfang und der kurze Schlussvers als Gemeinsamer Gesang, alles andere als „Weitere Lieder“, `unsicher`.
- Der Test nutzt den Text, den „Gottesdienst auswerten“ schon erkannt hat. In Durchlauf 1 hört Whisper dafür nur die Lieder ohne Folie oder Titel kurz an.
- Die Werte stehen in `REGEL` in `pruefer/schnell.js` und sind an 8 Gottesdiensten eingestellt (29.12.2026). Neue Gottesdienste sind die eigentliche Probe.

## Trockentest
`node pruefer/schnell.js test 3` bei GitHub, Entwurf des Ablaufs: `docs/schnell-probe.yml`. Liest nur Fertiges, trägt nichts ein. Messwerte alter Gottesdienste werden 14 Tage nach dem Eintragen gelöscht.

## Lernen aus dem Altbestand (Wunsch von Edja, 29.12.2026)
Täglich, sofern neue Gottesdienste fertig sind:
1. `pruefer/schnell-holen.sh starten 20 ORDNER`, nach einigen Minuten `holen ORDNER`. Zuerst die **neuen** Gottesdienste mit unverändertem Programm bewerten und unten eintragen. Nur das ist eine ehrliche Probe.
2. `node pruefer/schnell.js nachrechnen ORDNER/genau.json` zeigt die Fehler. Ursache suchen, allgemein beheben (keine Sonderfälle für einen Gottesdienst), Test ergänzen, an allen nachrechnen: Es darf nichts schlechter werden. Bei Bedarf `pruefer/schnell-lernen.py` für neue Gewichte.
3. Auf den Arbeitszweig, nie auf `main`. Nichts eintragen, „Gottesdienst auswerten“ nicht anfassen. Protokolle und Repo nennen nur Zahlen.

| Prüfung („Nur Lieder“) | Ziel |
|---|---|
| Vorspiel oder Ende abgeschnitten | nie |
| Ruhe davor und danach | höchstens 3 s |
| im Filter zu sehen | mindestens 9 von 10 |
| Gemeindelieder im Filter | möglichst 0 |

| Datum | Gottesdienste | neu? | im Filter | abgeschnitten | fälschlich im Filter | Titel gleich |
|---|---|---|---|---|---|---|
| 29.12.2026 | 8 | nein, daran eingestellt | 6 von 7 | 0 | 0 | 5 von 7 |

## Zwei Durchläufe ohne Claude (Wunsch von Edja, 29.12.2026)
Zweig `claude/zwei-durchlaeufe`, Programme `pruefer/zwei.js` (Ablauf), `schnell.js` (Durchlauf 1), `gruendlich.js` (Durchlauf 2), Entwurf für das Daten-Repo: `docs/zwei.yml`.
1. **Durchlauf 1:** messen, Folien lesen, Lieder finden, zuletzt kurz hören. Trägt Lieder und grobe Kapitel ein, **alles `unsicher`**. Messwerte, gelesene Folien und Gehörtes bleiben für Durchlauf 2 liegen.
2. **Edja** prüft in der App und sagt im Chat, was falsch war. Claude im Chat macht daraus Berichtigungen (`frei.json`), verbessert das Programm und gibt frei.
3. **Durchlauf 2** misst nichts neu: Bibeltextfolie = Predigt, sie beginnt nach der Pause am Folienwechsel; davor Gebet; nach der letzten Predigt Beiträge, am Ende Schlussgebet. Ruhe ab 15 s fällt überall heraus, außer in Liedern. Unlesbare Bibelstellen werden größer nachgelesen. Gehört wird ganz zuletzt und nur, wo Art oder Titel unklar sind. `unsicher` bleibt nur, was dann noch offen ist. Berichtigungen gehen vor, Gelöschtes kommt nicht wieder. Danach wird das Video bei Cloudflare gelöscht.

Der Test läuft neben dem bisherigen Ablauf: eigenes Zeichen `.zwei` im Eingang, eigener Anstoß `tabellen/anstoss2.txt`. `main`, `auswerten.yml` und der Weg mit Claude bleiben unverändert. Hochladen auf dem Laptop mit `ton/4 Zwei Durchläufe.cmd` aus diesem Zweig, ab dem 04.01.2023 rückwärts. Auf `main` kommt es erst nach dem Test und mit Edjas Ja.

**Zuerst nur vergleichen (Wunsch vom 29.12.2026):** `ton/5 Vergleich.cmd` lädt einen Gottesdienst hoch, der mit Kapiteln von YouTube schon in der App ist. Beide Durchläufe laufen gleich nacheinander, in die App kommt nichts, die Unterschiede holt Claude im Chat verschlossen ab (`zwei.js zeigen`). Erst einer, den sieht Edja an, dann vier weitere. Aus dreien wird gelernt, zwei bleiben bis zum Schluss unberührt. „Gottesdienst auswerten“ ist so lange pausiert (`gh api -X PUT …/workflows/auswerten.yml/enable` schaltet es wieder ein).

| Durchlauf 2, 8 Gottesdienste (daran eingestellt) | |
|---|---|
| Predigt erkannt / Titel richtig | 16 von 16 / 13 von 16 |
| Gebet, Art richtig | 26 von 33, 8 Gebete sind fast nur Ruhe |
| Beiträge, Art richtig | 7 von 8 |
| lange Ruhe in Kapiteln | 0 |
| gehört je Gottesdienst | rund 95 s |

**Erster unbekannter Gottesdienst (29.12.2026):** alle 7 Lieder im Filter, beide Predigten mit Titel, keine lange Ruhe. Durchlauf 1 brauchte 12 min 41 s, Durchlauf 2 6 min 16 s. Daraus gelernt, an allen 9 nachgerechnet (102 von 102 Liedern gefunden, keines beginnt mehr zu spät):
- Das Vorspiel wird bis 12 statt 7 Sekunden vor dem klaren Beginn gesucht.
- Durchlauf 1 hört in Stücken von 29 Sekunden: erst den Anfang, die Ansage nur bei Bedarf, höchstens bis 6 Minuten nach Beginn. Den Rest hört Durchlauf 2 gründlicher.
- Gesungene Worte werden mit dem Liederverzeichnis verglichen; lange gehört und kein Wort heißt Orchester.
- **Folien mit Balken** (zweiter Gottesdienst): Gelbe Schrift auf dunkelrotem Balken las die Texterkennung im ganzen Bild nicht, acht Lieder blieben dadurch unklar. Jetzt wird der Balken gesucht, ausgeschnitten und einzeln gelesen. Das spart auch das Hören dieser Lieder.
- **Folien in Grau** (Edjas Idee): Alle Folien werden vor dem Lesen grau gemacht, das liest an 16 Folien deutlich mehr als in Farbe. Der Balken wird zusätzlich einzeln gelesen. Steht dort nur „Kinder“, sind Lieder Kinderlieder und Gesprochenes Kindergedichte. Ein einzelner Spruch ohne Versnummern oder immer derselbe Vers ist die neutrale Folie, keine Predigt.
- **Gedichte** (Kinder und Erwachsene) werden „Gedichte/Anspiele“, immer `unsicher`: durch Ansage, Reime oder viele Sprecherpausen ab 2,5 Sekunden. „Kindergedichte“ nur, wenn von Kindern die Rede ist. Klingt es nach Gebet oder Grüßen, geht das vor.
- Nach jedem Gottesdienst bekommt Edja die Dauer jedes Schritts, und eine Meldung, sobald Durchlauf 1 fertig ist.

**Zeitrahmen (Edja):** Durchlauf 1 höchstens 10 Minuten, Durchlauf 2 höchstens 20.
**Titel aus der App (Edja):** Durchlauf 2 ergänzt kurze Folientitel („Lobe den Herren“) aus vorhandenen Titeln der App, wenn sie mit denselben Worten beginnen und eindeutig sind. Der kurze Titel ist nicht falsch und bleibt sonst stehen.

**Zweiter unbekannter Gottesdienst:** alle 18 Lieder mit richtiger Art, Durchlauf 1 3 min 49 s, Durchlauf 2 4 min 53 s.

**Üblicher Ablauf (Edjas Idee), einmalig ausgewertet:** Grundlage ist die Gesamtdatei im privaten Archiv, 398 Sonntage und Donnerstage 2023–2026, ohne die Testgottesdienste. Uhrzeiten ab Videobeginn taugen nicht, der Stream beginnt unbestimmt. Anker ist der Psalm, sonst die erste Predigt.
- Sonntag und Feiertag: Psalm, Gebet, Glaubensbekenntnis, Lied, Predigt. Psalm fest seit Juli 2024, davor selten. Donnerstag ohne Psalm. An Feiertagen steht manchmal Chor oder Orchester davor.
- Ab Psalm (früh/Mitte/spät): Gebet 0:48/1:06/1:25, Glaubensbekenntnis 1:50/2:15/2:41, Predigt 5:51/6:50/11:09.
- Dauer: Psalm 1:04, Gebet 1:12, Glaubensbekenntnis 1:25 (sehr fest), Schlussgebet knapp 4 Minuten. Vor der zweiten Predigt am Donnerstag fast immer (192 von 196) ein Gebet.
Das ist nur ein Hinweis: Folie, Ton und Gehörtes gehen vor, nur Geratenes ist `unsicher`.

**Danach gebaut:** Durchlauf 1 teilt den Rest schon so ein wie Durchlauf 2 und hört die Eröffnung, wenn es unter 8 Minuten ab Messende bleibt. Durchlauf 2 hört sie sonst selbst, sucht bei Predigten ohne Bibelfolie in zwei Schritten zu 85 Sekunden Gebet und Bibelstelle und prüft kurze Reden vor einem Lied. Noch nicht an einem ganzen neuen Gottesdienst gelaufen.

**Zwölf weitere Vergleiche (30.12.2026):** 2 Donnerstage, 7 Sonntage (Mission, Beiträge, Abendmahl, Taufe, Advent), 3 Feiertage. Bei GitHub 4 bis 30 Minuten, im Schnitt 17. Lieder 164 von 166 gefunden, „Nur Lieder“ 36 von 37, 3 zu viel.
Daraus gebaut, an denselben zwölf nachgerechnet (also noch kein Beweis für neue): Art der übrigen Kapitel 106 statt 89 von 119, falsche Art und trotzdem „sicher“ 2 statt 9, „Nur Lieder“ 37 von 37 und 1 zu viel.
- Zeitgrenze in Durchlauf 2: Lieder bis 7, alles andere bis 14 Minuten nach Beginn, das Wichtigste zuerst. Rund 45 Sekunden je angefangene 29 Sekunden Ton.
- Predigt: auch kurze Bibelfolien mit nur einem Vers; kommt die Folie zu spät, wird das Amen gesucht (Gebet davor: 95 von 100 unter 125 Sekunden).
- Schlussgebet steht vor dem kurzen Schlussvers (410 von 425), danach Grüße.
- Stilles Gebet: 115 bis 200 Sekunden nach dem Lied hinter der ersten Predigt, höchstens 25 Sekunden Geräusche.
- Taufe, Beichte und Abendmahl werden getrennt gesucht. Am echten Ton noch ungeprüft, ebenso die Zeitgrenze.

## Vorgemerkt für KKH Live
Wunsch von Edja, 29.12.2026. Erst nach den Testgottesdiensten und nur, was sich bewährt hat, in `laptop/kkh-kapitel/SKILL.md` übernehmen. Den Text vorher zeigen; auf `main` nur mit seinem Ja. Am Programm `live.js` ändert sich nichts.
1. **Klare Folie: nicht mehr nach dem Titel hören.** Steht Nummer oder Titel gut lesbar da, reichen Folie und Pegel für Titel, Anfang und Ende. Weiter gehört wird am Anfang der Übertragung, bei unklarer Folie und wenn die Folie nicht zum Pegel passt. Spart Zeit und Abo.
2. Folie „Kinder“: Lieder darunter sind Kinderchor, Gesprochenes sind Gedichte/Anspiele, „Kindergedichte“.
3. Ein einzelner Bibelspruch auf der Folie zwischen den Teilen ist keine Predigt. Bibeltext mit Versnummern schon.
4. Gedichte, auch von Erwachsenen: Ansage, Reime oder viele Sprecherpausen ab 2,5 Sekunden. „Kindergedichte“ nur bei Kindern, sonst „Gedicht“.
5. Rund eine Minute Musik ohne ein gesungenes Wort ist wohl Orchester, `unsicher`.
Nicht nötig: Folien grau machen, dort sieht Claude das Bild selbst. Ohne Claude geht KKH Live nicht, weil bei YouTube nichts heruntergeladen wird.

## Danach
1. Werte einstellen, etwa zehn Anfänge von Edja anhören lassen.
2. Reinhören bei fehlenden Titeln, grobe Kapitel für den Rest, Eintragen, eigener Ablauf mit Vorrang vor dem Altbestand.
3. Lauf 2: Merker „Lauf 1 fertig“; ein Lied behält seine Kennung auch bei geänderter Art; Gelöschtes nicht wieder anlegen; von Hand Geändertes bleibt.
4. Kirchenrechner, dann zwei Sonntage neben KKH Live.

## Weiteres Vorgehen (Edja, 30.12.2026)

1. Vier Vergleiche mit neuen Gottesdiensten abwarten.
2. Beide Durchläufe tragen ohne Freigabe in die App ein; Durchlauf 2 startet von selbst.
3. Altbestand, der noch nicht in der App ist, einspielen (nur Ton).
4. Ein Creator prüft mit Hilfe von Claude, vor allem die unsicheren Kapitel.
5. Danach neue Gottesdienste: Link in der App für die Liveübertragung, nach dem Hochladen der Videodatei Kapitel aus Durchlauf 1 und Benachrichtigung, Durchlauf 2 berichtigt.
6. Benachrichtigung nach Durchlauf 1 auch für ältere Gottesdienste, nur an Creator (`meldeAlt`). Sind Benachrichtigungen für alle freigeschaltet, braucht es das Kennzeichen `creator` am Gerät aus der neuen App-Version. Bisher galt nur der Gottesdienst vom selben Tag.
   Creator bekommen nur eine Nachricht nach Durchlauf 1 und bei einem Fehler (`zwei.js fehler`, letzter Schritt im Ablauf), nicht nach Durchlauf 2 oder bei Änderungen von Hand.

Das erste Gemeindelied (Beginn in der ersten Minute) bleibt immer „unsicher“, weil die Übertragung oft mitten im Lied beginnt. Es kommt nicht auf die Prüfliste und wird in Durchlauf 2 nicht nachgehört.

## Altbestand einspielen (seit 30.12.2026)

- `node laptop/block.js "ORDNER" alle` lädt alles hoch, was in der App fehlt, von neu nach alt. Es liegen höchstens zwei Videos bei Cloudflare; das nächste folgt, wenn eins fertig ist. `node laptop/block.js stopp` hält an, ein neuer Start macht weiter.
- Durchlauf 2 folgt ohne Freigabe auf Durchlauf 1, beide tragen in die App ein.
- Dauert einer länger als 70 Minuten, wird er einmal neu angestoßen, danach übersprungen. Nach zwei solchen hintereinander hört das Programm auf.
- Vier Vergleiche mit unbekannten Gottesdiensten (Abendmahl, Taufe, Donnerstag, Sonntag): 54 von 54 Liedern gefunden, 53 mit richtiger Art, „Nur Lieder“ 8 von 8; nach Durchlauf 1 sofort sicher 40, alle richtig; andere Kapitel 31 von 35; 22 von 93 unsicher; im Schnitt 14:50 Minuten.
- Danach ergänzt: Beichte, Einsetzungsworte, Schlussverse an späteren Zeilen, russische Predigt.

**Ganz am Ende des Altbestands zu tun (Edja, 30.12.2026):** Das Aufheben des Gehörten aus Durchlauf 2 wieder ausbauen (`gehoert` in `lauf2.json`, `pruefer/zwei.js`) und das bis dahin Gespeicherte bei Cloudflare löschen.
