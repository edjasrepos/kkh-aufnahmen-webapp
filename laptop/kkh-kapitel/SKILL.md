---
name: kkh-kapitel
description: Teilt einen Gottesdienst der Klosterkirche Hennef auf YouTube sauber in Kapitel ein (live während der Übertragung oder als fertige Aufnahme) und schickt sie Kapitel für Kapitel in die App „KKH Aufnahmen“. Sofort verwenden, sobald eine Nachricht einen YouTube-Link enthält, auch wenn sonst nichts dabeisteht oder ein geplanter Ablauf als Text oder Bild mitkommt.
---

# Gottesdienst in Kapitel einteilen

Der Link ist der Startschuss. Nicht nachfragen, sofort beginnen und bis zum Ende selbst arbeiten. Der Nutzer ist unterwegs: Antworten kurz und auf Deutsch.

## Grenzen
- Bei YouTube nichts ändern. Nichts herunterladen, keine Aufnahme speichern.
- Die Videos sind nicht gelistet: Link, Titel und Tabellen nie veröffentlichen, nie in ein öffentliches Repo, auch nicht in Commit-Texte. In die App kommen sie nur verschlossen über `senden.js`.
- Verlangt YouTube eine Prüfung (CAPTCHA) oder bremst es: nicht umgehen, sofort aufhören, Stand sichern, Bescheid sagen.
- Höchstens zwei Videotabs zugleich, nie zwei Spracherkennungen zugleich. Läuft auf dem Laptop noch eine andere Auswertung, das melden: eine Liveübertragung hat Vorrang, fremde Tabs aber nie schließen oder anhalten.
- Gehörtes nicht wörtlich wiedergeben (Liedtexte, Predigt). Keine Namen aus Grüßen, Taufen, Fürbitten.
- Nichts erfinden: Unklares ist `unsicher`, ein unbekannter Titel bleibt leer.

## Ordner
`C:\dev\ai\KKH-Live\kkh-aufnahmen-webapp` (Programme, Unterordner `laptop`), `C:\dev\ai\KKH-Live\kkh-aufnahmen-daten` (nur für `senden.js`), `C:\dev\ai\KKH-Live\stand` (je Video `ID.json` = Tabelle und `ID.md` = Notizen). Liedtitel stehen vollständig in `C:\dev\ai\KKH-Live\kkh-aufnahmen\VERZEICHNIS.md` (eine Zeile je Lied, „GB 20: Titel“; nie ganz lesen, immer nach der Nummer oder den Worten suchen). Daneben stehen in `VERZEICHNIS-LIEDER.md` alle sicheren Titel ohne Nummer aus der App, eine Zeile je Gruppe und Titel („Chorlied: Titel | 3-mal, zuletzt …“). `gesamt.js` schreibt sie nach jedem Gottesdienst neu: nie von Hand ergänzen. Fehlt die Datei, gilt `C:\dev\ai\KKH-Live\kkh-aufnahmen\LIEDER.md`, nur lesen. Reserve, falls `live.js` versagt: `C:\dev\ai\KKH-Live\altes-werkzeug.js`.

## 1. Start
0. Beide Ordner immer zuerst aktualisieren: Programme `git -C C:/dev/ai/KKH-Live/kkh-aufnahmen-webapp switch -q main && git -C C:/dev/ai/KKH-Live/kkh-aufnahmen-webapp pull -q --ff-only`, Archiv mit dem Liederverzeichnis `git -C C:/dev/ai/KKH-Live/kkh-aufnahmen pull -q --rebase --autostash`. Schlägt eines fehl, nichts erzwingen oder verwerfen: die Meldung nennen und mit dem vorhandenen Stand weiterarbeiten. Dann `laptop\kkh-kapitel\SKILL.md` von dort lesen: Weicht sie von dieser Fassung ab, gilt die aus dem Repo. Fehlt ein Ordner unter `C:\dev\ai\KKH-Live`, ihn anlegen: `kkh-aufnahmen-webapp`, `kkh-aufnahmen-daten` und `kkh-aufnahmen` (privat) mit `git clone https://github.com/edjasrepos/NAME.git`, dazu den leeren Ordner `stand`.
1. Video-ID aus dem Link nehmen (youtu.be/…, watch?v=…, /live/…). Gibt es `stand\ID.md` schon, dort weitermachen.
2. Ist Chrome nicht verbunden: `cmd //c start chrome`, 10 Sekunden warten, noch einmal versuchen. Bleibt es dabei, Bescheid geben.
3. Neuen Tab **A** mit `https://www.youtube.com/watch?v=ID` öffnen und **einmal in den Player klicken** (sonst bleibt der Ton gesperrt). Dann das Werkzeug laden. Erst dieser kurze Weg:
   `const q=await (await fetch('https://raw.githubusercontent.com/edjasrepos/kkh-aufnahmen-webapp/main/laptop/live.js')).text(); (0,eval)(window.trustedTypes?trustedTypes.createPolicy('kkh'+Date.now(),{createScript:x=>x}).createScript(q):q)`
   Sperrt YouTube das, den Inhalt von `laptop\live.js` unverändert selbst einsetzen. Nach jedem Neuladen der Seite ist das wieder nötig.
   Bei **jedem** neuen Tab erst 6 Sekunden warten, dann klicken und laden, und etwa 10 Sekunden nach dem Start mit `KKH.stand()` prüfen: `bei` läuft weiter, `ton` ist wahr, `rand` ist nicht 0:00. Sonst hängt der Tab: neu laden und neu beginnen, den anderen Tab dabei weiterlaufen lassen.
4. `await KKH.info()` nennt Titel, Beschreibung und Zustand. Datum aus dem Titel nehmen, sonst aus `begonnen` oder `geplant`.
5. Gottesdienst sofort in der App anlegen: Tabelle mit leerer Kapitelliste schreiben und senden (siehe 5). `neu` bleibt in jeder Tabelle stehen: Daran erkennt die App, dass die Kapitel von hier kommen, und holt keine von YouTube. Danach eine kurze Meldung: „In der App, warte auf den Beginn um …“, „Läuft seit …, ich hole auf“ oder „Fertige Aufnahme, ich werte sie ganz aus“.

**Zustand `wartet`:** Bis 5 Minuten vor Beginn mit `sleep` im Hintergrund (`run_in_background`) warten, dann jede Minute `KKH.info()`. Sobald `live`: Seite neu laden, in den Player klicken, Werkzeug laden.
**Zustand `live`:** Abschnitt 2. **Zustand `fertig`:** Abschnitt 3.

**Ablauf (freiwillig):** Mit dem Link oder später kann der geplante Ablauf kommen, als Text oder Bild. Ohne ihn genauso arbeiten und nie danach fragen. Kommt er, zuerst nach Schritt 1 bis 5 starten, dann die Zeilen (Art und Titel, in der Reihenfolge) als „Ablauf“ in `ID.md` abschreiben. Personennamen weglassen. Passt Datum oder Uhrzeit darauf nicht zum Video, ihn nicht verwenden und das melden. Kommt er mittendrin, auch leere und unsichere Titel davor damit prüfen. So wird er benutzt: Abschnitt 6.

## 2. Live
Zwei Tabs, beide mit demselben Video und dem Werkzeug:
- **A misst:** `KKH.mitlaufen(0)` holt vom Anfang an schnell auf und läuft dann am aktuellen Punkt mit: Tonpegel und Bilder, ohne Spracherkennung. Beim ersten Blick ein Bildschirmfoto machen und den Bereich der Einblendungen setzen, damit die Kamera nicht stört: `KKH.einblendung(links, oben, breite, höhe)` als Anteile von 0 bis 1.
- **B hört:** `KKH.hoere([[von, bis], …], 'de-DE')` in Sekunden, in Echtzeit. Weitere Stellen mit `KKH.dazu([[von, bis]])`. Russisch: eigener Lauf mit `'ru-RU'`.

**Der Anfang:** Die Übertragung beginnt meist mitten im gemeinsamen Gesang, und die Folien sind noch nicht umgestellt. Sie können sogar vom letzten Mal stammen: noch nichts daraus ableiten. B hört deshalb ab 0:00 **durchgehend** mit, bis eine angesagte Liednummer oder Begrüßung zur neuen Folie passt. Das erste Kapitel beginnt bei 0:00. Den Titel des ersten Liedes möglichst aus der Ansage oder aus der ersten gehörten Zeile, dann `unsicher`.
Reicht das Zurückspulen nicht bis zum Anfang (`stand().anfang` größer als 0), beim frühesten Punkt beginnen und den fehlenden Teil nach dem Ende nachholen.

**Danach im Takt:** `sleep 100` im Hintergrund, dann in A `KKH.neu()` und in B `KKH.neu()`. Läuft eine Predigt sicher, hört B nicht mit und nur A wird alle 120 Sekunden abgerufen, ohne Zwischenmeldung im Chat: Das spart viel Platz im Gespräch, und das Ende fällt trotzdem schnell auf. Jeweils:
1. `bildwechsel` und `stellen` zeigen, wo etwas Neues beginnen kann. Eine Folie ist nur ein **Hinweis**: Sie kommt oft zu früh oder zu spät.
2. Bild ansehen: `await KKH.blatt([sek, …])`, Bildschirmfoto, `KKH.blatt()`. Meldet es „ohne Bild“, in Tab B `await KKH.bilder([sek, …])`, aber nur, wenn B gerade nichts hört. Gut für Liednummer, Bibelstelle, Chor, Gruppe, Kinder.
3. B hört 20 Sekunden vor bis 60 Sekunden nach dem Übergang: Ansage, Nummer, Titel, Bibelstelle.
4. Beginn und Ende mit `KKH.pegel([[a, b]])` auf 2 Sekunden genau bestimmen.
5. Kapitel eintragen und **senden**. Das laufende Kapitel steht schon ohne `bis` als letzte Zeile in der Tabelle, mit leerem Titel, solange er nicht klar ist. Spätere Berichtigungen einfach mit der nächsten Tabelle schicken.
Hört B bei einem Rückstand noch zu, während Neues kommt: erst die laufenden Übergänge, dann die älteren. Predigten geben Zeit zum Aufholen. Predigten nicht ganz anhören, nur Beginn, Ende und auffällige Stellen (eine Strophe oder ein Gebet mittendrin).
Nach jedem Kapitel eine Zeile in `ID.md`: bis wohin geprüft, was noch offen ist. So geht es auch nach einer Unterbrechung weiter. Wurde das Gespräch zusammengefasst, zuerst diese Datei und `stand\ID.md` neu lesen, die laufenden Tabs weiterbenutzen und nicht von vorn beginnen.

**Ende:** Nach Schlussvers und Verabschiedung oder wenn `stand().zuEnde` wahr ist. Letztes `bis` setzen, senden, dann Abschnitt 4.

## 3. Fertige Aufnahme
1. `KKH.info().beschreibung`: stehen dort Kapitel? Trotzdem alles so auswerten, als gäbe es keine, danach in beide Richtungen vergleichen. Vergessenes ergänzen, nichts still weglassen, Titel im Wortlaut übernehmen. Zeiten ohne Text markieren nur ein Ende.
2. Gibt es ein Transkript, es für die Übergänge nutzen; den Beginn und das Ende trotzdem mit dem Ton messen.
3. A: `KKH.messe(0, dauer, 8)`. Schon während der Messung beginnen: B hört die Übergänge der gemessenen Teile von vorn nach hinten.
4. Auch hier Kapitel für Kapitel eintragen, aber höchstens alle 2 Minuten senden.

## 4. Schlussprüfung
1. Ist nach dem Ende die Aufnahme abrufbar, zwei klare Übergänge (vorn und hinten) mit `KKH.pegel` nachmessen. Sind alle um denselben Betrag verschoben, alle Zeiten anpassen.
2. Lücken über 60 Sekunden ohne Eintrag nachhören. Jedes Lied, Gebet, Gedicht und jede Lesung drin?
3. `dauer` in Sekunden eintragen, mit `--nachsehen` senden und die Antwort mit der eigenen Tabelle vergleichen.
4. `node C:/dev/ai/KKH-Live/kkh-aufnahmen-webapp/laptop/youtube-kurz.js C:/dev/ai/KKH-Live/stand/ID.json` macht daraus den kurzen Kapiteltext für die YouTube-Beschreibung (Gruppen eingeklappt wie in der App, nach Vortragsliedern die Endzeit als Zeile ohne Text) und legt ihn als `stand\ID-youtube.txt` ab. Bei YouTube selbst nichts eintragen.
5. `node C:/dev/ai/KKH-Live/kkh-aufnahmen-webapp/laptop/gesamt.js` holt den ganzen Stand aus der App und schreibt ihn in die Gesamtdatei im privaten Archiv (`C:\dev\ai\KKH-Live\kkh-aufnahmen\gesamt`). Nur „GESAMTDATEI“ heißt geschafft; sonst einmal wiederholen und den Grund melden. Die Datei nie von Hand ergänzen, außer `audio`.
6. Eigene Tabs schließen. Kurz melden: Zahl der Einträge, was nicht geklappt hat. Dann den YouTube-Text **vollständig und unverändert in einem Codeblock** ausgeben, damit er am Handy kopiert werden kann, und darunter die Hinweise des Programms (unsicher, Titel fehlt, ausgelassen).

## 5. Tabelle senden
`stand\ID.json`, immer der **ganze** bisherige Gottesdienst in zeitlicher Reihenfolge:
```json
{"kkhTabelle":1,"gottesdienste":[{"id":"ID","neu":true,"name":"Titel des Videos","datum":"2026-12-27","kapitel":[
 {"von":"0:00","bis":"4:12","kat":"Gemeinsamer Gesang","titel":"","unsicher":true},
 {"von":"4:31","kat":"Begrüßung/Einleitung","titel":""}]}]}
```
`node C:/dev/ai/KKH-Live/kkh-aufnahmen-webapp/laptop/senden.js C:/dev/ai/KKH-Live/stand/ID.json`
Erst „EINGETRAGEN“ heißt, dass es in der App steht. „NICHT GESENDET“ nennt den Grund: Zeile berichtigen oder es eine Minute später noch einmal versuchen. `kapitel` ist nur beim Anlegen leer. Nur die letzte Zeile darf ohne `bis` sein.

## 6. So wird eingeteilt
**Arten (genau so schreiben):** Chorlied, Gruppenlied, Kinderchor, Orchester, Weitere Lieder, Gemeinsamer Gesang, Predigt, Psalm/Lesung, Gedichte/Anspiele, Begrüßung/Einleitung, Gebet/Abschluss, Abendmahl/Taufe/Segnung, Berichte/Beiträge.

**Zeiten:** `von` ist der wirkliche Beginn, `bis` das wirkliche Ende, ohne Zuschlag; die App rechnet ihre Ränder selbst. Ansagen, Umbau und Stille gehören zu keinem Eintrag.
- Ein Lied beginnt mit dem Vorspiel: Eine leise Stelle direkt vor dem Gesang gehört dazu. Im Pegel springt es nach der Ansage von etwa 70 auf 35–45, am Ende von etwa 25 auf 50–60. Kurze Einzelwerte dazwischen sind Strophenpausen.
- 65–80 ist Stille oder stilles Gebet, darüber ist das Mikrofon aus, `x` heißt nicht gemessen.

**Lieder**
- **Die Folie im Video gilt zuerst:** Einen eingeblendeten Titel oder eine Nummer übernehmen, ohne `unsicher`. Steht im mitgeschickten Gottesdienstplan ein anderer Titel, gilt zuerst der Punkt „Plan und Folie verschieden“. Passt sonst das Gehörte oder der Ablauf klar nicht dazu, den Titel der Folie stehen lassen, aber `unsicher` setzen und den Grund ausführlich im privaten Archiv notieren: in `C:\dev\ai\KKH-Live\kkh-aufnahmen\Liedpruefung\unsicher-gruende.json` einen Eintrag `{"video":"ID","von":"53:14","gruppe":"folie","grund":"…"}` anhängen (was die Folie zeigt, was angesagt wurde, wonach es klingt, kein Liedtext) und am Ende im Archiv nach `main` sichern. Der Nutzer prüft das nach und nach. Auch bei jedem anderen `unsicher` eines Liedes dort den Grund eintragen, dann ohne `"gruppe"`. Titel ändern erst, wenn der Nutzer es sagt; Ausnahmen sind nur die beiden nächsten Punkte: Plan und Folie verschieden, vergessene Folie. Ohne Folie gelten der Reihe nach: Ansage, Ablauf, gehörte Anfangsworte. Nur ganz am Anfang der Übertragung gilt eine Folie erst, wenn sie umgestellt ist (Abschnitt 2, „Der Anfang“).
- **Plan und Folie verschieden:** Steht im mitgeschickten Gottesdienstplan (Ablauf) an dieser Stelle ein anderer Titel als auf der Folie, das Lied immer nachhören, am besten Anfangsworte und Refrain. Zwei Schreibweisen oder Längen desselben Titels sind kein Unterschied.
  - Der Gesang passt zum Plan: Der Titel aus dem Plan gilt und ist sicher, also **nicht** `unsicher`, kein Eintrag in den Gründen. In `ID.md` kurz notieren, dass die Folie etwas anderes zeigte.
  - Der Gesang passt zur Folie: Die Folie gilt, nicht `unsicher`; der Plan wurde geändert.
  - Der Gesang passt zu keinem von beiden oder ist nicht zu verstehen: weiter mit „Vergessene Folie“. Der Plan allein, ohne passenden Gesang, ersetzt die Folie nie.
- **Vergessene Folie vom letzten Gottesdienst:** Manchmal stellt die Tontechnik die Folie nicht oder erst mitten im Lied um. Verdacht besteht, wenn Ansage, Ablauf oder Gesang nicht zur Folie passen oder ihr Titel in einem der letzten Gottesdienste vorkam (`VERZEICHNIS-LIEDER.md`, „zuletzt …“; bei Nummern die Gesamtdatei). Dann:
  1. Die Folie mitten im Lied und kurz vor seinem Ende noch einmal ansehen. Wurde sie umgestellt, gilt die neue Folie, ohne `unsicher`.
  2. Steht noch die alte da, das Lied nachhören, am besten den Refrain und die Anfangsworte. Passt der Gesang zur Folie, ist sie richtig und gilt. Passt er klar nicht, den nachgehörten Titel nehmen statt den der Folie, Schreibweise aus Ansage, Ablauf oder Verzeichnis, wenn sie dazu passt. Immer `unsicher` setzen (außer der Gesang passt zum Titel im Plan, siehe oben) und den Grund wie oben mit `"gruppe":"folie"` notieren.
  3. Ist der Gesang nicht zu verstehen, bleibt der Titel der Folie, auch dann `unsicher` mit Grund.
- **Folie ohne Titel:** Nennt die Folie nur, wer singt oder spielt oder welche Art Lied es ist, lag der Tontechnik kein Titel vor. Das ist kein Titel und kein Widerspruch zum Gehörten: nie als Titel eintragen, sondern den nehmen, der aus Ansage, Ablauf, Gesang, Verzeichnis oder Suche erkannt wird. Beispiele: Gruppenlied, Gruppe, Chorlied, Chor, Kinder, Kinderchor, Kinderlied, Kinderschar, Jungschar, Jugend, Jugendchor, Männerchor, Frauenchor, Gemischter Chor, Orchester, Instrumental, Musikstück, Solo, Duett, Quartett, Lied, Gemeinsamer Gesang, auch mit Nummer, Ort oder Name dahinter („Gruppenlied 2“, „Chor aus …“). Die Liste ist nicht vollständig, es zählt der Sinn. Der Begriff hilft nur bei der Art des Eintrags. Steht hinter dem Begriff ein Titel („Gruppenlied: Titel“), gilt dieser.
- **Kurzer Titel auf der Folie, längerer bekannt:** Ist ein Titel aus Verzeichnis, Ansage, Ablauf oder Suche derselbe wie auf der Folie und nur länger (Folie „Stille Nacht“, bekannt „Stille Nacht, heilige Nacht“), den längeren nehmen, das ist besser für die Suche. Nicht `unsicher`, wenn klar dasselbe Lied gesungen wird. Klingt es nach einem anderen Lied mit gleichem Anfang oder passen mehrere längere Titel, bleibt der Titel der Folie.
- Gemeinsame Lieder nur trennen, wenn dazwischen eine neue Nummer angesagt oder eingeblendet wird.
- Titel: „GL 12: Titel“ oder „GB 34: Titel (Str. 1-3)“. GL und GB sind zwei Bücher, nie vertauschen. Titel zur Nummer im Verzeichnis nachschlagen: Ist die Nummer gut erkannt (eingeblendet oder klar angesagt), gilt der Titel von dort, auch wenn der gehörte Text nicht dazu passt; das ist dann meist Refrain oder letzter Vers. Ist die Nummer nur undeutlich gehört und passt der Text nicht, die gehörten Worte im Verzeichnis suchen: Zahlen werden verwechselt (682 statt 622). Nur gehört oder ohne Nummer: `unsicher`.
- Russische Lieder sind fast immer Gemeinsamer Gesang: „Песнь возрождения 12: Titel“. Titel zur Nummer (1–3300) steht ebenfalls im Verzeichnis, genau so übernehmen, auch ohne Satzzeichen; suchen mit „Песнь возрождения 12:“.
- Chor- und Gruppenlieder: nur der Titel, ohne „Chorlied:“ davor. Orchester ohne bekannten Titel bleibt leer und ist deshalb nicht `unsicher`. Lied von Jungschar oder Kindern: Kinderchor.
- Gruppenlied, Chorlied oder Kinderchor **ohne angesagten oder eingeblendeten Titel**: die Anfangsworte der ersten Strophe nehmen, höchstens eine Zeile. Sind sie nicht zu verstehen, Titel oder Anfangsworte aus dem Refrain, bei den Wiederholungen noch einmal hinhören. Nicht `unsicher` nur, wenn die Worte klar zu verstehen sind und sich gleich wiederholen oder Ansage, Verzeichnis oder Suche sie bestätigen, sonst `unsicher`. Die Spracherkennung versteht Gesang schlecht: Nur nehmen, was sinnvoll klingt oder zweimal gleich gehört wurde, sonst leer lassen und den Grund in `ID.md` und in der Schlussmeldung nennen.
  **Live:** Das Kapitel sofort mit leerem Titel senden und den Titel nachreichen. B hört diese Lieder ganz mit, der nächste Übergang geht aber vor. Fehlt der Titel am Ende noch, in Abschnitt 4 nachhören.
- **Titel ohne Nummer nachschlagen:** Bei jedem Chor-, Gruppen-, Kinder- und Orchesterstück, dessen Titel nicht auf der Folie steht, in `VERZEICHNIS-LIEDER.md` nach zwei oder drei markanten gehörten Worten suchen, einzeln und ohne Groß- und Kleinschreibung, immer in **allen** Gruppen: Dasselbe Lied singt mal der Chor, mal eine Gruppe. Die Art des Eintrags kommt trotzdem aus Ton und Bild. Nie die ganze Liste lesen.
  - Der angesagte Titel steht dort: Schreibweise von dort, nicht `unsicher`.
  - Nur im Gesang gehört, und mindestens drei aufeinanderfolgende Worte oder der ganze Titel passen, aber nur zu einem Lied: Titel von dort. `unsicher`, außer der ganze Titel war klar und mehrmals gleich zu hören.
  - Nur einzelne Allerweltsworte passen (Jesus, Herr, Kreuz, Gnade) oder mehrere Lieder kommen infrage: nicht raten, es gilt die Regel oben.
  - Nichts gefunden: Das Lied kann neu sein, es gilt die Regel oben. Nie einen gehörten Titel deshalb weglassen oder an einen ähnlichen anpassen. Sobald er in der App sicher ist, kommt er von selbst ins Verzeichnis.
- **Mit Ablauf** (Abschnitt 1): Er ist ein Plan, kein Beweis. Beginn, Ende und Art kommen immer aus Ton und Bild; Zeilen können ausfallen, dazukommen oder die Plätze tauschen, und Gemeinsamer Gesang fehlt oft darin. Nie einen Eintrag nur wegen des Ablaufs anlegen. Mit Folie dient er zum Vergleichen; nennt er einen anderen Titel, gilt „Plan und Folie verschieden“. Bei jedem Chor-, Gruppen-, Kinder- oder Orchesterstück **ohne Folie** die noch offenen Zeilen derselben Art ansehen:
  - Gehörtes oder Ansage passt zum Titel: Schreibweise aus dem Ablauf nehmen, nicht `unsicher`.
  - Nichts verstanden, aber Art und Platz zwischen den Nachbarn (zum Beispiel nach der 1. Predigt) lassen nur eine Zeile zu: Titel nehmen, `unsicher`.
  - Mehrere Zeilen möglich, oder das Gehörte widerspricht: nicht raten, es gilt die Regel ohne Ablauf.
  - Nennt die Zeile keinen Titel, hilft nur die Art. Zeilen wie „Kinder, Jungschar“ können mehrere Einträge sein. „1. Predigt“ ist kein Titel, dort gilt die Bibelstelle.
  In der Schlussmeldung kurz nennen, welche Zeilen des Ablaufs nicht vorkamen.
- Schlussvers als eigener Eintrag: „GB 20: Nun Gott Lob, es ist vollbracht (letzter Vers: Unsern Ausgang segne Gott)“ oder „GB 21: Höchster Gott, wir danken dir (letzter Vers: Gib uns, eh wir gehn nach Haus)“. Nicht `unsicher`, wenn die Nummer angesagt oder eingeblendet wurde oder der Vers am Wortlaut klar zu erkennen ist, sonst `unsicher`. „GB 9: Lass mich dein sein und bleiben“ ist sicher.
  Ein Schlussvers dauert meist 40 bis 50 Sekunden. Ist er länger als 53 Sekunden, den Anfang noch einmal anhören: Oft steckt noch „In Jesu Namen, Amen“ vom Schlussgebet darin.
- **Feste Lieder ohne Ansage:** Diese Stücke werden oft ohne Nummer angestimmt. Sind die Worte klar zu erkennen, so eintragen, nicht `unsicher`:
  - Kurzes Lied am Ende „Lob und Dank …“: „GL 649: Lob und Dank, Lob und Dank“.
  - Kurzes Lied am Ende „Lass mich dein sein und bleiben“: „GB 9: Laß mich dein sein und bleiben“.
  - Kurzes Lied am Ende „Danket dem Herrn, denn er ist freundlich“: „GL 21: Danket dem Herrn! Wir danken dem Herrn“.
  - Einzelne Strophe „Den Anfang muss nun Jesus machen“ vor der Predigt: nur dieser Titel, ohne Nummer. Sie gehört nicht zu GB 575.
  - Bei Beichte und Abendmahl „Wir knien hier zu deinen Füßen“: nur dieser Titel, ohne Nummer. Nicht GB 639 („Wir liegen hier …“) daraus machen.
  - Bei Beichte und Abendmahl die erste Strophe „Christi Blut und Gerechtigkeit“: „GL 590 / GB 329: Christi Blut und Gerechtigkeit (Str. 1)“. Sie ist in beiden Büchern dieselbe. Wurde eine Nummer angesagt oder eingeblendet, gilt nur diese.

**Predigt**
- Beginnt mit der Lesung des Predigttextes. Das Gebet davor ist ein eigener Eintrag (Gebet/Abschluss).
- Der Titel beginnt immer mit der Nummer, dann folgt die Bibelstelle: „Predigt 1: Johannes 3, 16-18“, „Predigt 2: …“ und so weiter, in der Reihenfolge im Gottesdienst, auch wenn es nur eine Predigt gibt. Ist die Bibelstelle noch nicht bekannt, steht dort nur „Predigt 1“. Die Kategorie (`kat`) bleibt genau „Predigt“.
- Wird sie durch eine Strophe oder ein Gebet unterbrochen, behält der nächste Teil die Nummer: „Predigt 1: Bibelstelle (Fortsetzung)“.

**Übriges**
- Gebete: Die Kategorie (`kat`) bleibt genau „Gebet/Abschluss“. Nicht in „Gebet“ ändern, sonst verwirft die App den Eintrag. Dazu als Bezeichnung (`art`) immer „Gebet“ eintragen, nie „Gebet/Abschluss“ und nie leer. Beispiel: `{"von":"15:52","bis":"16:52","kat":"Gebet/Abschluss","art":"Gebet","titel":""}`. Der leere Titel ist hier richtig und kein Grund für `unsicher`; nur wenn unklar ist, ob es überhaupt ein Gebet ist.
- Glaubensbekenntnis: Gebet/Abschluss, Titel „Glaubensbekenntnis“. Nicht `unsicher`, wenn es angesagt, eingeblendet oder am Wortlaut klar zu erkennen ist, sonst `unsicher`.
- Am Schluss: Gebet/Abschluss „Schlussgebet, Vaterunser und Segen“, ein einziger Eintrag, ab dem hörbaren Beginn des Gebets.
  - Der gesungene Dank „Tausend, tausendmal sei dir“ nach dem Segen und das folgende „In Jesu Namen, Amen“ gehören dazu. Dafür nie einen eigenen Eintrag anlegen, auch nicht als Gemeinsamer Gesang.
  - Das „Amen“ direkt nach dem Segen ist noch nicht das Ende. Live erst weiterhören: Folgt der Dank, endet der Eintrag nach dem letzten Amen danach. Folgt kein Dank, endet er nach dem Amen des Segens.
  - Auch wenn „In Jesu Namen, Amen“ erst nach einer Pause kommt, ist es meistens noch das Ende des Schlussgebets und gehört zu diesem Eintrag, nicht zum Schlussvers. Der Schlussvers beginnt erst danach mit seiner eigenen ersten Zeile.
  - Der Schlussvers danach (zum Beispiel GB 20, GB 21 oder GB 9) bleibt ein eigener Eintrag. Seine Ansage und die Stille davor gehören nicht zum Gebet.
- „Grüße und Bekanntmachungen“: Berichte/Beiträge. Nicht `unsicher`, wenn klar zu hören ist, dass Grüße oder Bekanntmachungen kommen, sonst `unsicher`.
- Lesung oder Psalm: Psalm/Lesung mit Bibelstelle. Mehrere Gedichte: „Gedicht (1. Gedicht)“, „Gedicht (2. Gedicht)“.
- Taufe ist ein Eintrag. Abendmahl: „Beichte und Absolution“, „Abendmahl: Einsetzungsworte“, die Lieder dazwischen einzeln.

## 7. Regeln abgleichen (KKH Live und KKH Offline)
Beide teilen nach denselben Regeln ein. Gemeinsames steht nur einmal, in Abschnitt 5 bis 7 dieser Datei; KKH Offline liest sie von hier.
- **Wann:** Der Nutzer gibt eine neue Regel vor oder berichtigt eine. Dann immer selbst prüfen, ob sie auch für das andere Programm passt; nachfragen nur, wenn es unklar ist.
- **Passt für beide** (Arten, Titel, Zeiten, Verzeichnis, `unsicher`, Tabelle): hier in Abschnitt 5 oder 6 ändern, nicht in `kkh-offline\SKILL.md` wiederholen.
- **Passt nur für eines** (Chrome, YouTube, live senden, Ablauf beim Start; Videodatei, `offline.js`, Aufräumen): nur in dessen Datei. Geht dasselbe Ziel dort mit anderen Befehlen, in beiden Dateien passend ausdrücken.
- **Abschnitt „Grenzen“:** Er steht in beiden Dateien. Gilt eine neue Grenze für beide, dort beide ändern.
- Widersprechen sich die Dateien, gilt die neuere Vorgabe des Nutzers; ist das unklar, fragen. Eigene Erfahrungen nur vorschlagen, nicht selbst zur Regel machen.
- **Ablauf:** Erst die laufende Auswertung fertig machen. Dann `git pull`, nur die betroffenen `SKILL.md` ändern, Commit und `git push` nach `main`. Das Repo ist öffentlich: keine Titel aus Gottesdiensten, Links, Kennungen oder Namen. Klappt der Push nicht, das melden.
- Zum Schluss in einem Satz melden, was geändert wurde und ob es für beide gilt oder warum nur für eines.
