# Plan: KKH Offline ganz bei GitHub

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
