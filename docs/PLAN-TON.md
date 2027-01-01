# Plan: Tondateien in der Web-App

Stand: 28.12.2026. Umgesetzt ist bisher nur das Ordner-Skript für Stufe 0 (`ton/`), noch nicht auf einem Windows-Rechner erprobt. An der App ist nichts geändert.

> ## ⚠️ Warnung: Nur Ton, ganz ohne YouTube, geht mit diesem Plan nicht
>
> Jeder Gottesdienst hat als Schlüssel in der Datenbank seine **YouTube-Video-Kennung**. Ohne YouTube-Link lässt er sich nicht anlegen. **Bevor die Übertragung bei YouTube aufhört, muss das umgebaut werden,** sonst kommen keine neuen Gottesdienste mehr in die App.
>
> Dann fehlen außerdem:
> - die Live-Einteilung, sie hört im YouTube-Tab zu. Kapitel müssten aus der OBS-Datei entstehen (siehe „Kapitel aus der Datei“, vorher Blindtest machen)
> - Titel, Datum und Länge, die heute beim Anlegen von YouTube kommen
> - der Abgleich von Länge und Zeitversatz. Er entfällt, wenn die Kapitel aus derselben Datei stammen
> - „Live mithören“, der Video-Knopf und das Teilen von Predigten als Link
>
> **Nötiger Umbau:** eigene Kennungen für Gottesdienste ohne Video, Anlegen von Hand oder aus der OBS-Datei und ein anderer Weg zum Teilen von Predigten. Vorhandene Gottesdienste behalten ihre Kennung, damit Playlists heil bleiben.
>
> Schon Aufgenommenes ist nicht betroffen: Mit Tondatei bleibt es auch ohne YouTube hörbar, mit allen Angaben.

## Entschieden

- **Ein Weg für alle:** die Web-App, auf Android und iPhone. Keine eigene App, auch nicht mit Tondateien.
- **Ton hat Vorrang.** Gibt es eine geprüfte Tondatei, spielt die App sie. Sonst läuft YouTube wie heute.
- **Video bleibt wählbar** und kommt immer von YouTube.
- **In den Einstellungen wählbar:** Gemischt, nur Audio oder nur YouTube.
- **Die Live-Einteilung läuft weiter.** Die Kapitel stehen schon während der Übertragung in der App, der Ton kommt später dazu.
- **Bei Cloudflare liegt nur Ton,** dazu eine kleine Liste. Kein Video, auch nicht vorübergehend.
- Neue Gottesdienste kommen aus der OBS-Aufnahme, der Altbestand aus Google Takeout.

## Ablauf für neue Gottesdienste

| Wann | Wo | Was |
|---|---|---|
| während der Übertragung | Laptop | teilt live in Kapitel ein wie bisher und schickt am Ende zusätzlich den Pegelverlauf verschlossen mit |
| während der Übertragung | Kirchenrechner | OBS nimmt automatisch auf |
| danach | Kirchenrechner | zieht den Ton ohne Umwandlung aus der Aufnahme und lädt ihn in den Eingang bei Cloudflare |
| danach | GitHub (Action im Daten-Repo) | ordnet den Ton dem Video zu, bestimmt den Zeitversatz, prüft und gibt frei |
| nach der Freigabe | App | spielt Ton statt YouTube |

- War ein Rechner aus, geht es beim nächsten Start weiter. Bis dahin spielt die App YouTube.
- Fehlt der Ton am Abend noch oder passt etwas nicht, kommt eine Benachrichtigung über die App an die Verwaltung.
- **Auslöser bei GitHub:** die letzte Tabelle vom Laptop (mit `dauer`). Sie heißt: Übertragung zu Ende, Kapitel fertig. Ab dann sieht GitHub **alle 5 Minuten** in den Eingang, höchstens 90 Minuten lang, und hört auf, sobald der Ton freigegeben ist.
- **Reserve:** einmal täglich gegen 21 Uhr, zusammen mit der heutigen täglichen Prüfung, sowie von Hand per Knopf. Das fängt ausgefallene Live-Einteilung, spätes Hochladen und den Altbestand auf. Geplante Läufe können sich verspäten.
- Das Warten läuft getrennt vom Eintragen der Tabellen und hält es nie auf. Nie zwei Tonläufe zugleich.
- **Die App stößt nichts an,** dafür bräuchte jedes Handy einen GitHub-Schlüssel. Sie sieht nur nach, ob neuer Ton freigegeben ist: beim Öffnen und, solange sie offen ist, nach dem Ende einer Übertragung alle 5 Minuten, höchstens 2 Stunden lang.
- Der Laptop wird nur noch für die Live-Einteilung gebraucht. Er darf danach aus sein und braucht keinen Schlüssel für Cloudflare.
- Das Original bleibt 4 Wochen auf dem Kirchenrechner. Ein Test ergab 275 MB je Gottesdienst.

### Ein Ordner, ein Skript

Neue Gottesdienste und Altbestand laufen durch **dasselbe Skript**. Es überwacht einen Ordner. Beim Kirchenrechner legt OBS die Datei hinein, bei Takeout ein Mensch.

1. Warten, bis die Datei fertig ist. OBS schreibt von der ersten Minute an in die endgültige Datei, sie liegt also schon während des Gottesdienstes im Ordner. Weiter geht es erst, wenn **alles** zutrifft:
   - kein anderes Programm hat sie noch geöffnet (auch bei angehaltener Aufnahme bleibt sie in OBS offen)
   - Größe und Änderungszeit sind seit 2 Minuten gleich
   - `ffprobe` kann sie lesen und nennt eine Länge
2. Den Ton mit `ffmpeg` unverändert herausziehen und **immer** im Unterordner `ton` ablegen. Nur wenn er nicht als AAC vorliegt, wird umgewandelt.
3. Von dort mit `rclone` in den Eingang bei Cloudflare laden und vergleichen, ob er vollständig ankam.
4. Das Video nach `fertig` verschieben, bei einem Fehler nach `fehler` mit einer kurzen Textdatei dazu. Schlägt nur das Hochladen fehl, später erneut versuchen.

| Einstellung | Kirchenrechner | eigener Rechner (Takeout) |
|---|---|---|
| Videos in `fertig` löschen | nach 4 Wochen | **nie** |
| Ton in `ton` löschen | nach 14 Tagen, nur wenn vollständig hochgeladen | ebenso |
| Start | Windows-Aufgabe beim Einschalten | von Hand oder ebenso |
| Dateien unter 20 Minuten | überspringen | überspringen |
| Zuordnung zum Gottesdienst | Startzeit im Dateinamen | Titel, Datum und Länge |

- Das Skript arbeitet nur in diesem Ordner. Zugeordnet, geprüft und freigegeben wird in beiden Fällen bei GitHub.
- Probelauf: Solange kein Cloudflare-Schlüssel eingerichtet ist, bleibt der Ton nur in `ton` liegen. Ist er eingerichtet, wird das Liegengebliebene nachgeholt.
- Dateinamen nicht ändern, sie helfen beim Zuordnen.

### Zeitversatz

Die Kapitelzeiten gelten für das YouTube-Video, die Aufnahme kann etwas früher oder später beginnen. GitHub schiebt den live gemessenen Pegelverlauf und den der Tondatei gegeneinander, bis sie am besten passen, und speichert den Unterschied in der Liste der Tondateien. Beispiel: OBS beginnt 12 Sekunden früher, dann liegt 9:30 im Video bei 9:42 im Ton. Das rechnet ein Programm, ohne Tokens. Ziel ist weniger als eine Sekunde Abweichung. Die Kapitel selbst bleiben unverändert. Dafür schickt der Laptop den Pegelverlauf künftig mit, heute bleibt er nur im Speicher der Seite. GitHub lädt nichts von YouTube.

**Fehlt der Pegelverlauf,** vergleicht GitHub ersatzweise Beginn und Ende der vorhandenen Kapitel mit den Pausen in der Tondatei. Ist das nicht eindeutig, wird nicht freigegeben, sondern gemeldet.

**Freigegeben wird nur, wenn** die Datei sich abspielen lässt, die Länge passt und der Versatz an einer Stelle vorn und einer hinten übereinstimmt.

**Länge** heißt: verglichen mit der Länge genau dieses Gottesdienstes bei YouTube, nie mit einer üblichen Dauer. 45 Minuten sind genauso in Ordnung wie 2 Stunden. Einige Minuten Unterschied sind erlaubt, solange alle Kapitel im Ton enthalten sind. Entscheidend ist der Versatz vorn und hinten.

## Player

- An der Stelle des YouTube-Bildes steht bei Ton ein Motiv je Art (`motive/`, aus den Folien der Gottesdienste) mit dem Kirchenlogo in der Mitte, quadratisch. Ohne Motiv, etwa bei Berichten, das weiße Bild mit Logo.
- Der Ton läuft bei gesperrtem Bildschirm weiter, mit Titel, Datum, Anlass und Tasten auf dem Sperrbildschirm.
- Alle anderen Knöpfe, Balken, Geschwindigkeit und Kleinziehen bleiben. Teilen wird erweitert, siehe unten.

**Der Video-Knopf ersetzt den Tippschutz:**

| Zustand | Bild | Knopf rechts unten |
|---|---|---|
| Ton | Logo | **Video:** wechselt an derselben Stelle zu YouTube |
| Video, Ton vorhanden | YouTube | **Ton:** wechselt an derselben Stelle zurück |
| noch kein Ton, auch live | YouTube | Tippschutz wie heute |

Wer Video sieht, obwohl Ton da ist, findet den Tippschutz im Menü ⋮.

**Umschalten**
- Wird der Ton freigegeben, während jemand über YouTube hört, läuft der Eintrag dort zu Ende. Ab dem nächsten kommt der Ton.
- „Video“ gilt, bis man zurückschaltet oder die App neu öffnet. Danach ist wieder Ton eingestellt.
- Lässt sich eine Tondatei nicht laden, spielt die App YouTube und zeigt einen kurzen Hinweis.
- **Eingebaut in 4.11 (29.12.2026):** Gemischte Listen aus Ton und YouTube. Solange noch ein YouTube-Eintrag kommt, bleibt der Bildschirm auch während der Tondateien an, in der Auto-Ansicht immer. Wer selbst sperrt, hört nur Ton: Der Reihe nach wird YouTube übersprungen und später angeboten, bei Zufall rückt es nach hinten. Kommt gesperrt nur noch YouTube, hält die App an. Gilt nur auf Handy und Tablet.
- **Einträge ohne Ton bei gesperrtem Bildschirm** werden übersprungen, damit die Playlist weiterläuft. Beim nächsten Öffnen zeigt die App: „2 Lieder übersprungen, weil sie noch keinen Ton haben“ mit dem Knopf „Jetzt abspielen“. Nichts startet von selbst. Der Knopf spielt sie über YouTube, danach geht die Playlist an der alten Stelle weiter. Bei eingeschaltetem Bildschirm wird nichts übersprungen.

## Einstellung: Wiedergabe

Bestätigt am 28.12.2026: In den Einstellungen wählt jeder für sein Gerät. Voreinstellung ist **Gemischt**.

| | Gemischt | Nur Audio | Nur YouTube |
|---|---|---|---|
| Wiedergabe | Ton zuerst, sonst YouTube | nur Tondateien | nur YouTube wie heute |
| Live-Gottesdienst | ja | **nein** | ja |
| Neuer Gottesdienst erscheint | sofort, auch während der Übertragung | **erst nach dem Ende, wenn der Ton freigegeben ist** | sofort |
| Gottesdienste ohne Ton | über YouTube | ausgeblendet | sichtbar |
| Gesperrter Bildschirm | bei Ton | immer | nein |
| Knopf rechts unten | Video oder Ton, ohne Ton Tippschutz | **entfällt**, weder Video noch Tippschutz | Tippschutz |
| Lied teilen | Datei, ohne Ton YouTube-Link | Datei | YouTube-Link |
| Predigt teilen | YouTube-Link | YouTube-Link | YouTube-Link |

**Bei „Nur Audio“**
- Der Knopf rechts unten entfällt ganz: Der Ton läuft im Hintergrund weiter, der Bildschirm kann aus sein. Die übrigen Knöpfe verteilen sich auf die Breite, auch in der Auto-Ansicht. Auch im Menü ⋮ steht kein Tippschutz.
- Es wird nichts von YouTube geladen, auch nicht bei einem Fehler. Lässt sich eine Tondatei nicht laden, zeigt die App das an.
- Unter der Liste steht, wie viele Gottesdienste noch ohne Ton ausgeblendet sind. Das betrifft anfangs den Altbestand.
- Playlists bleiben vollständig. Einträge ohne Ton sind grau und werden übersprungen, nie gelöscht.
- Die Benachrichtigung über einen neuen Gottesdienst kommt erst, wenn der Ton da ist. Dafür wird die Einstellung beim Gerät mit gespeichert.
- In der Einstellung steht ein kurzer Hinweis: „Kein Live-Gottesdienst. Neue Gottesdienste erscheinen erst, wenn der Ton fertig ist.“

Umschalten wirkt sofort auf die Liste. Was gerade läuft, spielt zu Ende.

Die Einstellung ändert nur die Anzeige und die Wiedergabe. Ein Betrieb ganz ohne YouTube wird damit **nicht** möglich, siehe Warnung am Anfang.

## Angaben bleiben auch ohne YouTube

**Grundsatz:** Die Tondatei liefert nur den Ton. Alle Angaben kommen aus der App-Datenbank, bei Ton und Video dieselben. Fehlende oder gelöschte YouTube-Videos löschen dort nichts.

Geprüft am 28.12.2026 an Version 2.05 mit Beispieldaten und gesperrtem YouTube:

| Angabe | Quelle | ohne YouTube |
|---|---|---|
| Datum, Feiertag, Angabe aus dem Videotitel, Wochentag (2.05) | Datenbank, `K.anlass` | ja |
| Titel, Art, Kapitelzeiten, Suche | Datenbank | ja |
| Text beim Teilen | Datenbank | ja, bei Liedern als Datei siehe Punkt 1 |
| Vorschaubild | `i.ytimg.com` | nein, dafür Kirchenlogo |
| Länge, wenn sie in der Datenbank fehlt | YouTube-Player | nein, siehe Punkt 2 |

**Beim Bauen zu beachten:**
1. **Geteiltes Lied:** Heute stehen Datum und Anlass im Text. Sie müssen in Dateiname und Dateiangaben (Titel, Album), der Begleittext bleibt zusätzlich, weil manche Apps ihn bei Dateien weglassen.
2. **Länge:** Beim letzten Eintrag und bei „Ganzer Gottesdienst“ ohne Kapitel fehlt oft das Ende. Dann gilt die Länge aus der Liste der Tondateien, umgerechnet mit dem Versatz.
3. **Sperrbildschirm:** Titel, darunter Art und die Angabe aus 2.05, zum Beispiel „Chorlied, 25.12.2026, 1. Weihnachtstag“.
4. **Beginn:** Startete OBS später als YouTube, fehlt der Anfang im Ton. Die App beginnt dann am Anfang der Tondatei. Fehlt dadurch ein ganzer Eintrag, wird nicht freigegeben.
5. **Video gelöscht:** Der Ton läuft weiter. „Video“ zeigt einen Hinweis und kehrt zum Ton zurück. Geteilte YouTube-Links alter Predigten gehen dann nicht mehr.
6. **Gemerkte Stelle, Playlists und Geschwindigkeit** rechnen weiter in Videozeit und funktionieren beim Umschalten unverändert.
7. **Tests:** jede dieser Angaben einmal mit Ton und gesperrtem YouTube prüfen. Neue Anzeigen im Player immer aus der Datenbank, nie vom YouTube-Player.

**Grenze:** Ein Gottesdienst ohne YouTube-Video lässt sich nicht anlegen, siehe Warnung am Anfang.

## Teilen und Herunterladen

Entschieden: **Lieder werden als Audiodatei geteilt, alles andere als YouTube-Link.** Es gibt keine Auswahl dazwischen.

| Eintrag | Teilen | Herunterladen |
|---|---|---|
| Lied oder Musikstück mit Ton | Audiodatei | Audiodatei |
| Lied, noch kein Ton | YouTube-Link | nicht angeboten |
| Predigt, Gebet, Lesung, ganzer Gottesdienst und alles Übrige | YouTube-Link wie heute | nicht angeboten |

- **Festgelegt am 28.12.2026, eingebaut in 3.10:** Als Ton geteilt werden dürfen nur Gemeinsamer Gesang, Gruppenlied, Chorlied, Psalm/Lesung, Gedichte/Anspiele, Kinderchor, Orchester und Weitere Lieder (`darfTeilen` in `kern.js`). Das geht dem Rest dieses Abschnitts vor. Bei Gottesdiensten nur mit Ton fehlt „Teilen“ sonst ganz, auch beim ganzen Gottesdienst.
- Beim Bauen der Dateien die Kategorie aus den freigegebenen Daten nehmen, nicht aus einem eigenen, noch nicht bestätigten Vorschlag.
- **Eingebaut für 4.0 (29.12.2026):** `schnitt.js` schneidet auf dem Gerät. Gilt für Gottesdienste nur mit Ton; bei YouTube wird weiter der Link geteilt. „Teilen“ öffnet ein Fenster mit „Senden“ und „Herunterladen“.
- **Voraussetzung bei Cloudflare:** Der Bucket `kkh-aufnahmen` braucht eine CORS-Regel, die der Adresse der App das Lesen erlaubt (GET, Kopfzeile `range`). Zum Abspielen ist sie nicht nötig, zum Schneiden schon.
- Die App lädt nur den Abschnitt des Liedes, schneidet auf dem Handy und wandelt nichts um. Bei Cloudflare wird nichts zusätzlich gespeichert.
- Geschnitten wird wie beim Abspielen, mit 2 Sekunden Ruhe davor und 3 Sekunden danach.
- Dateiname mit Anlass: `2026-12-25 1. Weihnachtstag - Das ist der Tag.m4a`. Ohne Titel steht dort die Art, zum Beispiel „Orchester“.
- WhatsApp zeigt den Dateinamen nicht an (geprüft am 29.12.2026 auf Android). Seit 4.1 gehen Titel, Art, Datum und Anlass als Text mit und liegen zusätzlich in der Zwischenablage. WhatsApp auf Android lässt den mitgeschickten Text weg (geprüft am 29.12.2026), dort hilft nur Einfügen. Bild und Audiodatei zusammen (4.3) lehnt WhatsApp mit „leere Nachricht“ ab, deshalb in 4.4 zurückgenommen. WhatsApp zeigt auch Titel und Titelbild aus der Datei nicht an. Seit 4.5 gibt es zusätzlich „Link zur App senden“ (`#g=Gottesdienst.Eintrag`, ohne Zugangscode). Seit 4.7 gibt es „Teilen“ überall; was nicht als Audiodatei geteilt werden darf, hat nur den Link zur App und einen Hinweis. Auch bei YouTube gibt es zwei Knöpfe: „YouTube-Link senden“ und „Link zur App senden“. Zwei Dateien auf einmal (Audio mit Bild oder Text, fünf Varianten, geprüft am 29.12.2026) gehen in WhatsApp auf Android nicht: Es kommt nur der Text an oder „leere Nachricht“.
- Größe bei 128 kbit/s: ein Lied von 4:35 Minuten etwa 4,5 MB.
- Weil das Laden dauern kann, zeigt die App erst „Wird vorbereitet“ und danach den Knopf „Senden“. Manche Browser öffnen das Teilen-Fenster nur direkt nach einem Tippen.
- Kann ein Gerät keine Dateien teilen, wird die Datei stattdessen heruntergeladen.
- Eine verschickte Datei ist nicht mehr geschützt und lässt sich nicht zurückholen. Die Zustimmung der Gemeinde sollte das Weitergeben umfassen.

## Zugang für Nutzer

Nutzer brauchen **kein Token, kein Cloudflare-Konto und keine neue Eingabe.** Der Zugangscode, den die App schon hat, genügt; den Nachweis für Cloudflare bildet sie daraus selbst.

| Wer | Braucht |
|---|---|
| Nutzer | nur den Zugang zur App wie heute |
| Verwalter in der App | für den Ton nichts zusätzlich |
| Kirchenrechner | Schlüssel nur für den Eingang |
| Laptop | nichts |
| GitHub | Schlüssel für Eingang und Aufnahmen, als Secret im Daten-Repo |

Wird der Zugangscode geändert, muss der Nachweis bei Cloudflare mit geändert werden.

## Cloudflare

- **Einrichtung:** Konto der Gemeinde, zwei Buckets `kkh-eingang` und `kkh-aufnahmen`, beide mit Gerichtsbarkeit EU (später nicht änderbar, Adresse endet auf `.eu.r2.cloudflarestorage.com`), kein öffentlicher Zugriff.
- **Schlüssel:** je Gerät ein eigener, jeweils „Object Read & Write“: Kirchenrechner und eigener Rechner nur für `kkh-eingang`, GitHub für beide Buckets. So lässt sich einer sperren, ohne die anderen zu ändern.
- **Secrets im Daten-Repo:** `R2_KONTO`, `R2_SCHLUESSEL_ID`, `R2_SCHLUESSEL`.
- **Kostensperre:** Für R2 bietet Cloudflare keine (Stand 28.12.2026), nur Warnungen per E-Mail. Deshalb eigene Grenzen:
  - GitHub prüft vor jeder Freigabe den belegten Platz beider Buckets: ab 40 GB Meldung, ab 50 GB keine Freigabe mehr. 50 GB kosten etwa 0,60 $ im Monat.
  - Das Ordner-Skript lädt keine Datei über 500 MB und höchstens 20 Dateien am Tag hoch.
  - `kkh-eingang` löscht Dateien nach 30 Tagen selbst (Lifecycle-Regel). Vorher kommt die Meldung, dass etwas nicht zugeordnet ist.
  - Die App holt Ton nur über den Worker im kostenlosen Tarif. Ist dessen Tagesgrenze erreicht, wird abgelehnt statt berechnet, und die App weicht auf YouTube aus. Grenze vor dem Bauen nachprüfen.
- **Eingang:** Nur darauf hat der Kirchenrechner Zugriff. Nach der Freigabe wird die Datei dort gelöscht.
- **Aufnahmen:** nicht öffentlich. Die App weist sich mit einem aus dem Zugangscode abgeleiteten Nachweis aus und bekommt einen Link, der nach einigen Stunden abläuft. Der Zugangscode selbst geht nie an Cloudflare.
- **GitHub:** verarbeitet die Tondatei nur während des Laufs und speichert sie nicht. Das Daten-Repo ist öffentlich lesbar: In Protokollen und Commit-Texten stehen nie Kennungen, Titel, Links oder Zeiten.
- **Liste:** je Tondatei Kennung, Länge und Versatz. Die verschlüsselten Kapiteldaten brauchen keine Änderung.
- **Größe:** etwa 90 bis 150 MB je Gottesdienst, je nach Bitrate. 10 GB sind frei, danach 0,015 $ je GB und Monat, also Cent-Beträge.

## Zuerst: ältere Gottesdienste nur mit Ton (seit 28.12.2026)

Geht vor allen anderen Stufen und ersetzt dort, wo es abweicht, die übrigen Abschnitte. Gottesdienste, die es in der App noch nicht gibt, kommen nur mit Ton hinein. Alle vorhandenen laufen unverändert über YouTube.

- **Kennung** statt Video-ID: `ton` + Datum (`ton20230319`), der zweite am selben Tag `to2` + Datum. Damit gilt die Warnung am Anfang für diese Gottesdienste nicht.
- **Weg:** `laptop/gottesdienst.js "Video"` holt den Ton heraus (Original bleibt liegen), lädt ihn nach `kkh-eingang/ton/` und schickt die Tabelle. GitHub (`pruefer/ton.js`) schiebt den Ton nach `kkh-aufnahmen` und trägt erst dann ein.
- **Kein Worker:** Die App unterschreibt die Adressen selbst, mit einem Schlüssel, der nur `kkh-aufnahmen` lesen darf (Secrets `R2_LESEN_ID`, `R2_LESEN`). Er liegt mit dem Zugangscode verschlossen in `ton/zugang.txt` im Daten-Repo. Nach einem Wechsel des Zugangscodes diesen Schlüssel erneuern.
- **Kapitel** sind nur Sprungmarken, der Ton wird nie zerschnitten.
- **KKH Offline** (`laptop/offline.js`, Skill `laptop/kkh-offline`): Pegel, Folien und Spracherkennung laufen auf dem Laptop, Claude bekommt nur Übersichten und entscheidet. Regeln der Einteilung wie bei KKH Live. Beim 19.03.2023 Verbrauch und Genauigkeit prüfen, erst danach der Automatismus. Alle 61 kommen hinein, auch der 14.02.2022.
- **Reihenfolge:** ein Gottesdienst ganz, dann KKH Offline (Kapitel direkt aus der Datei, ohne Chrome), dann drei weitere, dann der Rest von neu nach alt. KKH Live hat Vorrang.
- **Ziel: alles bei GitHub,** Laptop und Kirchenrechner liefern nur die Aufnahme: `PLAN-OFFLINE-GIT.md`.
- **Version 4.0**, sobald der erste Gottesdienst aus Cloudflare mit Kapiteln in der App steht. Korrekturen davor zählen als 3.10, 3.11 weiter.

**Merken für später**
- 17.09.2023: Die Datei ist 1,5 Stunden länger als der Gottesdienst in der App. Hineinschauen, vielleicht steckt davor eine fehlende Aufnahme.
- Vor dem ganzen Bestand die Speichergrenzen aus dem Abschnitt Cloudflare einbauen; frei sind 10 GB.
- Auf dem iPhone erproben, ob vom Home-Bildschirm aus gesperrt auch der Wechsel zu einer anderen Tondatei klappt.

## Altbestand

1. Takeout mit dem Konto des Kanals bestellen, nur Videos, als ZIP auf eine externe Festplatte.
2. ZIP entpacken und die Videos nach und nach in den überwachten Ordner legen. Den Rest erledigt dasselbe Skript wie in der Kirche.
3. GitHub ordnet zu, prüft und gibt frei. Unklares wird gemeldet. Der Versatz ist meist 0, wird aber geprüft, falls ein Video nachträglich gekürzt wurde.
4. Fehlende Videos, etwa nicht gelistete, einzeln über YouTube Studio holen und in denselben Ordner legen.

## Stufen

| Stufe | Inhalt | Weiter, wenn |
|---|---|---|
| 0 | Ordner-Skript am eigenen Windows-Rechner mit einem Video aus Takeout oder YouTube Studio: erst ohne, dann mit Cloudflare | der Ton vollständig im Eingang liegt und gut klingt |
| 1 | Probe: wenige Tondateien, einfache Testseite, Android, iPhone und Bluetooth im Auto | eine Stunde gesperrt läuft, der nächste Eintrag von selbst startet und es nach Anruf und Pause weitergeht |
| 2 | Cloudflare, Player und Einstellung „Wiedergabe“ in der Web-App | alle bisherigen Tests und neue für das Umschalten bestehen |
| 2b | Lieder als Audiodatei teilen und herunterladen | die Datei auf Android und iPhone in WhatsApp ankommt und dort abspielt |
| 3 | Dasselbe Skript auf dem Kirchenrechner: Probe unter der Woche, ein Sonntag nur Aufnahme, ein Sonntag mit Hochladen | Ton und Versatz zweimal stimmen |
| 4 | Altbestand | |

## Getrennt davon: Kapitel aus der Datei

Der Blindtest (Ton und Folien aus der Datei gegen die vorhandenen Kapitel) ist für diesen Plan nicht nötig. Er klärt, ob die Einteilung aus der Datei die Live-Einteilung später ersetzen oder nachbessern kann. Nur dann müsste das Video vorübergehend über Cloudflare zum Laptop.

## Geklärt am 27.12.2026

- **Kirchenrechner:** Der Verantwortliche ist einverstanden, Windows läuft. Der Rechner kann nach dem Gottesdienst etwa 10 Minuten länger anbleiben.
- **Cloudflare:** Das Konto läuft auf die Gemeinde.
- **iPhone** für die Probe ist vorhanden.

## Noch zu tun

1. In OBS „Automatisch aufnehmen, wenn gestreamt wird“ einschalten, „Aufnahme fortsetzen, wenn der Stream beendet wird“ ausgeschaltet lassen. Format MKV, Qualität wie Stream. „Automatisch in MP4 umwandeln“ (Remux) ausgeschaltet lassen, sonst liegt jede Aufnahme doppelt im Ordner. Unter der Woche testen.
2. Freien Platz und Tonbitrate auf dem Kirchenrechner notieren.
3. ~~Cloudflare-Konto der Gemeinde, Buckets und Secrets im Daten-Repo~~ angelegt laut Edja am 28.12.2026. Zugriff von GitHub auf beide Buckets am 28.12.2026 geprüft (Schreiben, Lesen, Auflisten, Löschen), wiederholbar mit „Cloudflare-Zugriff testen“ im Daten-Repo.
4. Zwei bis fünf Tondateien für Stufe 0 und 1 auswählen, zum Beispiel aus der vorhandenen OBS-Testdatei.
5. Mit der Gemeinde bestätigen, dass Lieder als Datei weitergegeben werden dürfen.

## Risiken

- Auf dem iPhone kann die Wiedergabe nach längerer Pause enden, dann muss man die App kurz öffnen.
- Android Auto und CarPlay bekommen keine eigene Oberfläche. Ton über Bluetooth geht.
- Ohne Live-Einteilung fehlt der Pegelverlauf, dann hängt der Zeitabgleich am Ersatzweg.
