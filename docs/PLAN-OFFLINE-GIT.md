# Plan: KKH Live, KKH Offline und der Ton

Stand 29.12.2026, mit Edja so festgelegt. Ergänzt `PLAN-TON.md` und **geht vor**, wo beide sich widersprechen. Ältere Abschnitte stehen unten.

## Der Weg

| | Wer | Was |
|---|---|---|
| 1 | Laptop (KKH Live) | teilt während des Streams über YouTube ein, misst dabei die Lautstärke |
| 2 | Kirchenrechner | OBS nimmt auf, danach geht das ganze Video zu Cloudflare |
| 3 | GitHub | zieht den Ton heraus; er bleibt dauerhaft bei Cloudflare |
| 4 | GitHub | KKH Live fertig: Versatz berechnen und eintragen, die App spielt Ton. Sonst: KKH Offline |

- **KKH Offline** ist der Ersatz, wenn KKH Live nicht geht, und der Weg für den Altbestand. Er kommt ganz ohne Laptop aus; der Laptop lädt nur die alten Videos von der Festplatte hoch.
- **Versatz:** immer eintragen und Ton spielen. Reicht der Lautstärkevergleich nicht, zusätzlich die Worte an den Kapitelanfängen vergleichen. Bis der Ton da ist, läuft YouTube; umschalten geht jederzeit. In der Gesamtdatei gibt es die Spalte `Audioversatz` schon.
- **Was heute über YouTube in der App steht, bleibt so.**
- **Unklares** trägt Claude als `unsicher` ein, unbekannte Titel bleiben leer. Niemand wird gefragt.
- **Video löschen:** Altbestand gleich nach dem Eintragen (das Original liegt auf der Festplatte, die nie geändert wird). Neue Gottesdienste, sobald das nächste Video da ist und die eigenen Kapitel in der App stehen.

## Nachsehen bei GitHub
Alle 15 Minuten, aber nur sonn- und feiertags 11 bis 13 Uhr und donnerstags 20 bis 22 Uhr, dazu täglich einmal gegen 21 Uhr. Der Laptop stößt GitHub nach dem Hochladen selbst an. Ein über „+“ geteilter Link öffnet das Zeitfenster an jedem Tag (noch nicht gebaut).

## Wann springt KKH Offline ein? (noch nicht gebaut)
Die Auswertung startet immer sofort, wenn das Video da ist. Die Zahl der Kapitel taugt nicht als Grenze (2026: 4 bis 36), Lücken schon: Seit 2025 war nie mehr als 4 Minuten am Stück ohne Eintrag. Es zählen nur Lücken über 5 Minuten:

| Es fehlen | Was passiert |
|---|---|
| nichts | fertig |
| alles | sofort |
| bis 15 Minuten | 1 Stunde auf KKH Live warten, dann ergänzen |
| mehr | Nachricht an die Creator über die App: „Backup starten“ oder „Warten“. Ohne Antwort nach 1 Stunde von selbst |

- „Backup starten“ steht außerdem im Menü ⋮ des Gottesdienstes. Wer zuerst tippt, entscheidet.
- **„+“ als Startsignal:** Wird während des Streams ein Link geteilt, erscheint der Gottesdienst sofort, und GitHub sieht ab dann alle 15 Minuten nach. Hat KKH Live nichts eingeteilt, startet das Backup ohne Nachfrage und ohne Wartezeit. Läuft KKH Live doch, hat es Vorrang.
- Ohne KKH Live fehlt der Lautstärkevergleich. Fürs Umschalten auf Video gilt dann der übliche Versatz der letzten Gottesdienste.
- Von Hand geänderte Einträge überschreibt das Backup nie.

## Reihenfolge

| | Schritt | Stand |
|---|---|---|
| 1 | Automatischer Weg: nachsehen, auswerten, Claude, eintragen, löschen | läuft seit 29.12.2026 von selbst |
| 2 | Edja legt den Schlüssel der Claude-Aufgabe als Secret `CLAUDE_SCHLUESSEL` an | erledigt |
| 3 | Altbestand in Blöcken: erst 3, danach je 5 | Block 1 (10.03., 26.02., 12.02.2023) und Block 2 (26.01., 11.01., 10.01., 08.01., 05.01.2023) fertig, 51 aus Teil 1 offen |
| 4 | Umschalten und Versatz mit dem 06.10.2024 testen: In einer Kopie fehlen die ersten 12 Sekunden, GitHub muss den Versatz finden | offen |
| 5 | Kirchenrechner einrichten | offen |
| 6 | KKH Offline als Ersatz für KKH Live, „+“ und Nachricht an die Creator | offen |

## Stand Altbestand (29.12.2026)
- **Die Festplatte enthält nur Teil 1 des Google-Exports** (61 Videos vor dem 23.03.2023, bis 03.10.2021). Edja hat bei Google weitere Teile gefunden und holt sie später mit einer zweiten Festplatte. Dann muss `block.js` alle Teile zusammen durchsuchen; Tage mit zwei Videos können über mehrere Teile verteilt sein. Google löscht einen Export nach etwa 7 Tagen, dann einen neuen anfordern.
- **Je Gottesdienst:** rund 48 Minuten, etwa 70.000 Tokens neu, 0,7 bis 1,2 Millionen aus dem Zwischenspeicher, 8.500 geschrieben (Gegenwert 0,92 $, zählt aufs Abo). Der Verbrauch steht im Protokoll des Schritts `kapitel` und in `arbeit/ID/eingetragen.json`.
- **Block vom Handy starten:** Der Chat „KKH Offline“ auf dem Laptop startet `C:\dev\ai\KKH-Offline\block-start.ps1` im Hintergrund, Ausgabe in `block.log` daneben. Deshalb Chat und Ordner behalten, bis der Altbestand fertig ist. Ein Cloud-Chat darf Laptop-Chats nicht selbst anschreiben, Edja fügt den Text dort ein.
- **Stille Gebete** immer eintragen, ohne Titel und `unsicher` (Edja, 29.12.2026). Steht in `CLOUD.md` und in der Claude-Aufgabe.
- **Selbstkontrolle:** `abgeben.js` meldet Ton kurz vor einem Lied (vergessenes Vorspiel) und Ton ohne Eintrag und nimmt die Tabelle erst danach an.

## Später löschen
Erst, wenn die Bedingung erfüllt ist, und jeweils vorher hineinsehen und Edja fragen.

| Was | Wo | Ab wann |
|---|---|---|
| Chat „KKH Offline“ (archivieren) | Claude auf dem Laptop | Altbestand fertig (startet die Blöcke vom Handy aus) |
| Skill `kkh-offline` | Claude-Konto | wie oben. `CLOUD.md` im selben Ordner des Repos bleibt |
| Ordner `C:\dev\ai\KKH-Offline` (Spracherkennung, Messwerte) | Laptop | Altbestand fertig |
| Tondateien in `ton` von `ordner.ps1` | Laptop | Altbestand fertig (nach 14 Tagen auch von selbst) |
| Abläufe „Sprache erkennen“ und `ton-probe.yml` | Daten-Repo | Altbestand fertig |
| Pausierte Aufgabe „KKH: anderen Chat prüfen“ | Claude, geplante Aufgaben | jederzeit, wenn Edja zustimmt |
| `gottesdienst.js` (nur der Teil zum Hochladen), `offline.js einrichten` und `naechster` | Web-App-Repo | Altbestand fertig |

**Nie löschen:** die Videos auf der externen Festplatte, der Ordner `KKH-Live` mit den Programmen, der Chat für KKH Live, `kkh-aufnahmen` bei Cloudflare.

## So ist der automatische Weg gebaut
- Ablauf „Gottesdienst auswerten“ im Daten-Repo. `pruefer/kapitel.js` (nachsehen, fragen, warten, eintragen) rund um `pruefer/offline.js` (messen, hören, sammeln).
- **Eingang:** `video/ID.webm`, zuletzt `video/ID.fertig` mit Titel und Größe. Zwischenstände in `arbeit/ID/`. Sie gelten nur, wenn sie jünger sind als die Fertig-Datei: Neu hochladen heißt von vorn.
- **Claude** ist die geplante Aufgabe „KKH Offline: Kapitel festlegen“ in Edjas Konto. GitHub startet sie über ihre Adresse, sie zählt auf das Abo. Sie bekommt nur ein Paket mit Programm, Regeln, Verzeichnis und Messwerten sowie Adressen, die nach 6 Stunden ablaufen, weder Zugangscode noch Schlüssel. Anleitung: `laptop/kkh-offline/CLOUD.md`, Regeln: Abschnitt 6 in `laptop/kkh-kapitel/SKILL.md`. Beide reisen im Paket mit, die Aufgabe muss also kaum geändert werden.
- **Nachhören:** Claude darf GitHub bis zu dreimal Stellen noch einmal erkennen lassen, auch auf Russisch.
- **Eintragen:** Von Claude kommen nur die Kapitel. GitHub prüft sie, trägt sie ein, sieht nach und löscht erst dann das Video.
- **Fehler:** höchstens 3 Versuche je Video, dann Warnung im Ablauf. Speicher: Warnung ab 40 GB, Schluss bei 50 GB.
- **Werkzeug:** ffmpeg, Texterkennung (Tesseract, Deutsch und Russisch) und Spracherkennung (Whisper mit Modell) kommen aus dem Zwischenspeicher von GitHub, zusammen rund 0,7 GB. Eingebaut als `.github/actions/werkzeug` im Daten-Repo, mit `folien: ja` und `sprache: ja` wählbar. GitHub löscht ihn nach 7 Tagen ohne Benutzung; „Werkzeug prüfen“ läuft deshalb montags, mittwochs und samstags. Fehlt er doch, wird alles mit Zeitgrenze neu geholt (4 bis 5 Minuten).
- **Verzeichnis:** `tabellen/verzeichnis.txt` im Daten-Repo ist `VERZEICHNIS.md` aus dem Archiv, verschlossen. Nach Änderungen dort neu verschließen.

---

# Frühere Fassung (29.12.2026, morgens)

Stand 29.12.2026. Ergänzt `PLAN-TON.md`. **Geplant.** Gebaut ist nur die Spracherkennung (Schritt 3, „Sprache erkennen“ im Daten-Repo).

**Ziel (Wunsch vom 29.12.2026):** Alles läuft bei GitHub. Der Kirchenrechner schickt nur die Aufnahme und darf dann aus. Der Laptop wird nicht gebraucht, außer um die alten Videos von der Festplatte hochzuladen.

## Ablauf

| | Wo | Was |
|---|---|---|
| 1 | Kirchenrechner | lädt die fertige OBS-Aufnahme unverändert nach `kkh-eingang`, danach eine kleine Fertig-Datei mit Größe und Prüfsumme |
| 2 | GitHub | sieht regelmäßig nach, prüft die Datei, zieht den Ton heraus, misst Pegel, erkennt Folienwechsel (`offline.js`) |
| 3 | GitHub | erkennt Sprache an den Übergängen, auf mehrere Rechner verteilt |
| 4 | Claude in der Cloud | bekommt Übersicht, Text und Folienblätter, legt die Kapitel fest, gibt die Tabelle verschlossen zurück |
| 5 | GitHub | prüft die Tabelle und trägt sie ein; Benachrichtigung über die App |
| 6 | GitHub, täglich | löscht Video und Folien 14 Tage nach dem Eintragen |

## Kirchenrechner

**Vorschlag: das ganze Video schicken statt Ton und Folienfilm.** Eine Aufnahme hatte im Test 275 MB, nur etwa doppelt so viel wie der Ton allein (rund 130 MB). Dafür braucht der Rechner kein `ffmpeg` und rechnet nichts. Das ändert die frühere Entscheidung „kein Video bei Cloudflare, auch nicht vorübergehend“ und braucht deshalb ein Ja. Sonst bleibt es bei Ton und Folienfilm.

- Hochladen dauert bei 10 Mbit/s etwa 4 Minuten, bei 40 Mbit/s etwa 1 Minute. Die Leitung in der Kirche vorher messen.
- Wird der Rechner zu früh ausgeschaltet, geht es beim nächsten Einschalten weiter. Es geht nichts verloren, die Kapitel kommen nur später.
- **Falls das zu lange dauert:** OBS teilt die Aufnahme in Stücke von 15 Minuten, und das Skript lädt sie schon während des Gottesdienstes gedrosselt hoch. Am Ende fehlt nur das letzte Stück. GitHub setzt sie zusammen. Vorher prüfen, ob an den Schnittstellen nichts fehlt und die Übertragung nicht leidet.
- Der Schlüssel darf nur in `kkh-eingang` schreiben und lesen. Die Aufnahme bleibt 4 Wochen auf dem Rechner.

## GitHub

- Läuft im öffentlichen Daten-Repo, dort kosten Standard-Läufe keine Freiminuten.
- **Start:** Eine kurze Prüfung sieht tagsüber etwa alle 30 Minuten in den Eingang, dazu ein Knopf von Hand. Der Kirchenrechner braucht so keinen GitHub-Schlüssel. Geplante Läufe können sich verspäten.
- **Protokolle sind öffentlich:** nur Zahlen, nie Text, Titel, Datum, Kennung oder Zeiten. Keine Artefakte. Zwischenergebnisse liegen verschlossen in `kkh-eingang`.
- Je Schritt ein Vermerk, damit nach einem Fehler nur der fehlende Schritt neu läuft. Nie zwei Läufe für denselben Gottesdienst.
- Zeigt der Pegel Rede, aber es fehlt Text, wird die Stelle noch einmal gehört. Bekannte Erfindungen („Untertitelung …“, „Vielen Dank“, „Musik“) werden ausgefiltert.

## Claude

- Eine geplante Aufgabe in der Claude-Cloud, von GitHub über ihre eigene Adresse gestartet. Verbraucht das Abo-Kontingent, der Verlauf ist privat in der Claude-App.
- Übersicht und Folienblätter bekommt sie über Adressen, die nach einigen Stunden ablaufen. So braucht Claude weder Zugangscode noch Cloudflare-Schlüssel.
- Regeln der Einteilung: dieselben wie bei KKH Live und KKH Offline, an einer Stelle im Web-App-Repo.
- Ist das Kontingent leer oder schlägt der Start fehl, versucht es der tägliche Lauf erneut. Ersatz, falls sich die Vorschau ändert: Claude direkt in der Action mit `CLAUDE_CODE_OAUTH_TOKEN`.
- **Noch zu prüfen:** wie viel Text der Aufruf erlaubt und auf welchem Weg die fertige Tabelle am einfachsten zurückkommt.

## Speicher (10 GB frei)

| Was | Bleibt | Platz |
|---|---|---|
| Ton der 61 alten Gottesdienste | ja | je rund 130 MB, zusammen rund 8 GB |
| Videos und Folien im Eingang | 14 Tage nach dem Eintragen | je Gottesdienst rund 275 MB |
| Ton der neuen Gottesdienste | nein, sie laufen weiter über YouTube | – |

Das ist knapp. Alte Gottesdienste deshalb einzeln hochladen und den Eingang gleich nach dem Prüfen leeren. Vor dem ganzen Bestand eine Grenze einbauen, die vorher warnt. Reicht es nicht, den Ton kleiner speichern.

## KKH Live

Bleibt, bis der neue Weg es ersetzen kann. Entscheidung nach Stufe 5. Unterschied: KKH Live zeigt Kapitel schon während der Übertragung, der neue Weg erst danach, grob geschätzt eine Stunde nach dem Hochladen.
Für neue Gottesdienste gelten die Kapitelzeiten für das YouTube-Video. Die Aufnahme kann früher oder später beginnen, der Versatz muss also bekannt sein (Abschnitt „Zeitversatz“ in `PLAN-TON.md`). Ohne KKH Live fehlt dafür der live gemessene Pegel. **Das ist die wichtigste offene Frage vor Stufe 5.**

## Stufen

| Stufe | Inhalt | Weiter, wenn |
|---|---|---|
| 1 | 19.03.2023 über den Laptop fertigstellen (Version 4.0) | die Kapitel für Edja stimmen |
| 2 | Pegel und Folien bei GitHub, am selben Gottesdienst | gleiche Übergänge und Folien wie auf dem Laptop |
| 3 | Claude in der Cloud legt die Kapitel fest, noch ohne Eintragen | kaum Abweichungen von Stufe 1, Verbrauch bekannt |
| 4 | drei weitere alte Gottesdienste ganz über GitHub, Edja bestätigt jeweils die Tabelle, dann der Rest | Stichproben stimmen, danach ohne Bestätigung |
| 5 | Kirchenrechner: unter der Woche testen, dann zwei Sonntage neben KKH Live | Zeiten und Kapitel so gut wie KKH Live |
| 6 | entscheiden, ob KKH Live entfällt | |

## Was Edja einrichtet
1. Stufe 3: die geplante Aufgabe in Claude anlegen und ihren Schlüssel als Secret im Daten-Repo speichern.
2. Stufe 5: Schlüssel „Kirchenrechner“ bei Cloudflare, OBS-Einstellungen, Skript auf dem Kirchenrechner starten.

## Gemessen am 29.12.2026

- Derselbe Gottesdienst auf Laptop (kleines Modell) und GitHub (gutes Modell): 28,5 Minuten Ton, auf drei Rechner verteilt, in 11 Minuten fertig.
- Alle angesagten Nummern sind bei beiden gleich und richtig. Rede und Liedanfänge versteht das gute Modell deutlich besser.
- Beide erfinden Sätze bei Musik und Stille. Das gute Modell hat einmal 30 Sekunden leises Gebet ausgelassen.
- Die schnelle Suche spart nur 4 % und lohnt nicht. Der Laptop ist für das gute Modell zu langsam.

## Stand nach dem ersten ganzen Durchlauf (29.12.2026)

- Stufe 1 ist fertig. Der nächste Gottesdienst lief ganz über GitHub: Video hochladen 6 Minuten, Auswertung 19 Minuten (Pegel und Folien davon 18 Sekunden, 28 Minuten Ton an 20 Stellen). Den Schritt „Claude“ hat eine offene Claude-Sitzung übernommen.
- Ablauf „Gottesdienst auswerten“ im Daten-Repo ruft `pruefer/offline.js` auf (messen, hören, sammeln). „Sprache erkennen“ hört einzelne Stellen nach, auch Russisch.
- Aufräumen gibt es, es wird noch von Hand gestartet (`schritt: aufraeumen`).
- Fehlt noch: Nachsehen im Eingang ohne Anstoß, geplante Claude-Aufgabe, Löschen nach 14 Tagen von selbst, fertige Tabelle zurück auf den Laptop (sonst schlägt `naechster` denselben Gottesdienst noch einmal vor).
- Bis zur Veröffentlichung holt der Ablauf den Code vom Arbeitszweig (`STAND` in `auswerten.yml`), danach auf `main` umstellen.
