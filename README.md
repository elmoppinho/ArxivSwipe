## ArxivSwipe 4.10.12 – zbMATH Open

1. Bestehende Homescreen-App beibehalten und unter Setup ein Vollbackup erstellen.
2. Inhalt von UPLOAD_IN_REPOSITORY ins bestehende Repository hochladen.
   https://github.com/elmoppinho/ArxivSwipe/upload/main
   Ab 4.10.11 werden app.js, index.html, sw.js und package.json ersetzt.
   Neu sind data/zbnetwork.json und scripts/zbnetwork.py.
   Die vorhandenen Daten im Ordner data behalten. Nur die neue Datei ergänzen.
   Bei älteren Versionen das Direktupdate verwenden. Keine Secrets ändern.
3. Daily arXiv digest → Run workflow → main. Deployment abwarten.
   https://github.com/elmoppinho/ArxivSwipe/actions/workflows/digest.yml
4. Online öffnen und Archiv synchronisieren. Unter Setup → Koautorennetzwerk
   sollte zbMATH Open mit dem Datenstand erscheinen. Bei Bedarf Setup →
   App-Version neu laden. Änderungen an bestehenden Daten sind nicht nötig.

Optionaler monatlicher Abgleich
Auf GitHub über Add file → Create new file die Datei
.github/workflows/zbmath.yml anlegen. Den Inhalt von
WORKFLOWS_MANUELL/zbmath.yml.txt einfügen und speichern.
Der Workflow läuft am zweiten Tag jedes Monats um 01:17 UTC oder manuell.
Er aktualisiert data/zbnetwork.json. Das nächste erfolgreiche Deployment
des Daily arXiv digest veröffentlicht den Stand. Kein API-Key erforderlich.
Die vorhandenen Workflows können unverändert bleiben.

Datenquelle und Grenzen
zbMATH Open, FIZ Karlsruhe · https://api.zbmath.org/
Bearbeitete Autorendaten unter CC BY-SA 4.0 · https://creativecommons.org/licenses/by-sa/4.0/
API-Bedingungen vor dem eigenen Abruf beachten
https://api.zbmath.org/v1/static/terms-and-conditions.html
Am 01.01.2027 ergaben sich aus 93 Treffern 91 Arbeiten mit eigener
Autorenschaft, zwei reine Herausgeberschaften wurden ausgeschlossen.
Nur Autoreneinträge mit genau einem Code bilden Verbindungen.
52 direkte und 1156 indirekte Codes. Jede Verbindung enthält einen
gemeinsamen Publikationsnachweis. Ein Code ist keine Garantie für eine
fehlerfreie Personenzuordnung. Bei arXiv wird weiter über Namen abgeglichen.
Lokale Einträge ergänzen die Liste, daher können die Gesamtzahlen abweichen.

## arXiv Swipe 4.10.11 – Signalwörter und Koautorennetzwerk

Signalwörter zählen unabhängig von Groß- und Kleinschreibung einmal.
Das gilt auch für die Zusatzpunkte der Super Matches.

Setup → Koautorennetzwerk ansehen / exportieren
Suche nach Namen, vermittelnden Personen oder arXiv-IDs. Unter Schreibweisen
findest du die gespeicherten Namen und die erzeugten Initialen. Ein ? zeigt
eine unsichere Zuordnung. Gleichnamige Menschen können verwechselt werden.

Das Netzwerk kombiniert die Publikationsliste, die bisherige Netzwerkdatei,
eigene Listen und das lokal geladene Archiv. Bei bis zu 30 Autoren pro
Artikel werden gemeinsame Arbeiten mit Marcus Waurick und Arbeiten mit
vollständig ausgeschriebenen direkten Koautoren ausgewertet. Für die
indirekte Ebene werden nur direkte Kontakte als Ausgangspunkt verwendet.
Pro Person werden bis zu acht Quellen angezeigt. Die Liste ist unvollständig.

Beispiele aus öffentlichen Autorenlisten
https://arxiv.org/abs/1909.07662
https://arxiv.org/abs/2409.07084
https://arxiv.org/abs/1511.06697
https://arxiv.org/abs/1210.0667

Setup → Namensliste oder BibTeX importieren
Eine kopierte Koautorenliste (z. B. aus zbMATH) mit einem Namen pro Zeile
oder BibTeX mit author-Feldern einfügen. Für eigene Koautoren das Feld
darüber frei lassen. Bei einer Liste eines direkten Koautors dessen
Namen eintragen. Vorschau prüfen, in die Liste übernehmen und Speichern.
Es werden nur die Namen übernommen. Für importierte Listen wird keine
Verbindung zur Bezugsperson gespeichert. Kein automatischer zbMATH-Abruf.
Der bisherige optionale OpenAlex-Workflow bleibt nutzbar.

## arXiv Swipe 4.10.10 – Bedienung von Abstract und Datumswahl

Der Schließen-Knopf bleibt beim Lesen unten sichtbar. Bei verworfenen
Artikeln führt er zurück zur Liste. Die Datumswahl zeigt größere Zeilen.
Bei kurzen Schreibvorgängen wartet die Auswahl bis zu 3,5 Sekunden.
Der letzte Tipp zählt. Schließen bricht eine wartende Auswahl ab.
Neue Ausgaben erscheinen beim nächsten Öffnen der Liste.

Die Logik wurde mit simulierten Eingaben getestet. Das Verhalten in
iOS Safari und auf dem Homescreen ist noch nicht praktisch geprüft.

## 4.10.9 – Höhere arXiv-Versionen ausblenden

- Setup → „Höhere Versionen (v2+) ausblenden“ blendet v2, v3 und weitere Revisionen beim Swipen aus, auch wenn sie in einer anderen Kategorie als Cross-Listing erscheinen.
- Die neue Einstellung ist unabhängig vom bisherigen Schalter „Auch revidierte Artikel anzeigen“. Bei aktiviertem Versionsfilter werden eindeutig erkannte höhere Versionen auch dann ausgeblendet, wenn revidierte Artikel sonst zugelassen sind.
- Die Einstellung ist standardmäßig ausgeschaltet und wird lokal sowie im Vollbackup gespeichert. Artikel, Matches, verworfene Artikel und das vollständige Tagesarchiv bleiben unverändert erhalten. Die offenen Artikel und Statusfarben der Datumswahl berücksichtigen den Filter. Beim Abschalten werden nicht entschiedene Artikel wieder sichtbar, soweit die übrigen Filter sie zulassen.
- Versionsnummern werden aus der arXiv-ID, der Versionsangabe der RSS-Ausgabe oder einem passenden Artikellink ermittelt. Newsletter-Replacements ohne Nummer werden ebenfalls ausgefiltert. Bei älteren Datensätzen ohne Versionsinformation werden New/Cross-Listings nicht auf Verdacht ausgeblendet. Der nachträgliche Metadatenabruf darf nicht die jüngste Version als historische Announcement-Version übernehmen.
- Keine Änderung am Speicher- oder Backupformat, keine neuen Berechtigungen oder Workflows.

**Prüfungen:** Alle zehn Node-Testskripte sowie die fünf RSS-/Release-Tests bestanden. Der neue Test prüft unter anderem höhere Versionen in Cross-Listings, fehlende Versionsnummern, Filterwechsel, Entscheidungen, Datumsstatus und Newsletter-Import. Reales iPhone und Live-Deployment sind nicht verifiziert.

## 4.10.8 – Farbige Datumsübersicht

- Im Swipe-Bildschirm öffnet „Ausgaben ▾“ eine eigene, scrollbarere Datumswahl mit farbigen Statuszeilen. Die aktuelle Ausgabe ist zusätzlich umrandet.
- **Gold:** noch offene Artikel in den in Setup gewählten Kategorien und mit der gewählten Revisions-Einstellung. Die Zahl der offenen Artikel steht direkt am Datum.
- **Mintgrün:** sämtliche Artikel der Ausgabe haben eine Entscheidung (Match oder Verwerfen). Leere Ausgaben sind entsprechend gekennzeichnet.
- **Grau:** keine offenen Artikel im aktuellen Kategorie-/Revisionsfilter, aber mindestens ein ausgefilterter Artikel ist ungesehen. „Nur Super Matches“ beeinflusst die Farbmarkierung nicht.
- Das Tagesarchiv verwendet dieselben Statusfarben. Änderungen durch Swipe, Wiederherstellen, Verwerfen ganzer Tage, Filterwechsel und neue Announcements werden berücksichtigt.
- Keine Änderung am Speicher- oder Backupformat, keine neuen Berechtigungen oder Workflows. Alle Reparaturen von 4.10.7 bleiben erhalten.

**Prüfungen:** Node-Test zur Datumskennzeichnung (offen, fertig, ausgefiltert, leer; Super-Match-Filter, Wiederherstellung, geänderte Kategorien), Wiederaufnahme- und Speichermigrationstests und Service-Worker-Test bestanden. Die Browser-Testdatei für die Datumswahl ist angepasst; die Darstellung auf einem echten iPhone ist noch nicht live verifiziert.

## 4.10.7 – iPhone-Navigation und Bedienbarkeit in allen Bereichen

- Der Bildschirm hat einen eigenen scrollbaren Inhaltsbereich. Die untere Navigation liegt außerhalb davon in einer eigenen Zeile und soll beim vertikalen Scrollen, auch beim iOS-Rubberband-Effekt, unten bleiben. Horizontale Kartengesten sowie bewusstes Pinch-Zoom bleiben verfügbar.
- Lokale Speicherung: Die Tagesausgaben werden je Datum gespeichert; persönliche Metadaten werden getrennt geschrieben. Ein Publikationsstatus oder eine neue Review-Anfrage schreibt nicht mehr das gesamte lokale arXiv-Archiv. Das IndexedDB-Verzeichnis, die PDF-Store-Namen und das portable Vollbackupformat bleiben erhalten.
- Beim ersten Start nach dem Update wird der bisherige Datenbestand einmal atomar in das neue Format übernommen. Der ursprüngliche Zustand wird nicht gelöscht. Scheitert die Migration, bleibt das bisherige Format nutzbar und die App meldet dies. Nach erfolgter Migration nicht auf eine ältere Version zurückgehen, ohne den aktuellen Stand zuvor als Vollbackup zu sichern und gegebenenfalls zu importieren.
- Lokale Änderungen erhalten Vorrang: Publikationsstatus, Einreichung und Historie, Corresponding Author, Reviews, Events, Teilnehmer/PDFs, Drittmittel und Einstellungen wurden auf kontrollierte kurze Schreibvorgänge mit Rücknahme bei Fehlern umgestellt. Status- und Journalformulare bleiben bei Speicherfehlern erhalten. PDF und zugehörige Metadaten werden gemeinsam atomar geschrieben.
- Netzwerkabrufe laufen ohne globalen Schreibschutz. Der manuelle Publikationsabgleich zeigt seinen Status, übermalt keine gerade geöffneten Formulare und lässt sich nicht mehrfach parallel starten. Der PDF-Download erhält ein Zeitlimit; die lokale Importmöglichkeit bleibt.
- Eine nach Inaktivität geschlossene IndexedDB-Verbindung wird neu geöffnet. Zeitüberschreitungen brechen blockierte Transaktionen ab; bei unklarem Speicherausgang wird ein Neustart verlangt, statt unkontrolliert erneut zu speichern.
- Lange Listen (verworfene Artikel, Matches, Publikationen) werden abschnittsweise angezeigt. Die Suche erfasst weiterhin den gesamten Datenbestand; der Match-Export erfasst alle ausgewählten Artikel. MathJax rendert in kleinen Blöcken.
- Alle bisherigen 4.10.6-Reparaturen bleiben enthalten. Keine Änderungen an GitHub-Workflow, Push, data/ oder Secrets.

**Prüfungen:** Alle vorhandenen Node-Tests zur Newsletter-/JSON-/E-Mail-Verarbeitung, zu Forschungsdaten und Statistik, Service-Worker-Versionierung und zur Wiederaufnahme bestanden. Zusätzliche simulierte IndexedDB-Tests zur Migration, zum Fehlerfall, Metadaten-only-Speicherung, PDF-Transaktion, Backup/Wiederherstellung und Zeitlimit bestanden. RSS-Tests bestanden. HTML/CSS-Struktur des Scrollcontainers geprüft. Der reale Browser-Test war nicht ausführbar (Chromium-Binärdatei fehlt); iOS-Layout und Live-Deployment müssen noch auf dem iPhone geprüft werden.

## 4.10.6 – Weiter swipen nach längerer Pause

- Der Archivabgleich liest den Index und fehlende Ausgaben im Hintergrund. Die aktuellste Ausgabe wird zuerst, weitere Tage in Paketen von bis zu vier parallel geladen. Netzwerkwartezeiten blockieren nicht mehr die Swipe-Entscheidungen.
- Nur das lokale Speichern benötigt kurzzeitig einen Schreibschutz. Während einer aktiven Wischgeste wartet der Hintergrundabgleich mit dem Speichern; die angezeigte Karte wird nicht ersetzt. Nach Rückkehr aus dem Hintergrund wird eine eventuell abgebrochene Geste zurückgesetzt.
- Ist die gespeicherte Ausgabe leer oder abgearbeitet, wird beim App-Start bzw. automatischen Nachladen eine andere offene Ausgabe gewählt. Manuell gewählte Tage und bestehende Filter bleiben respektiert. Wenn weitere passende offene Tage verfügbar sind, erscheint „Nächste offene Ausgabe“.
- Fehlende oder fehlerhafte Ausgaben lassen vorhandene Artikel und Entscheidungen unberührt. Der Status des Archivabgleichs steht auch auf dem Swipe-Bildschirm.
- Keine Änderung am privaten IndexedDB-Schema, Backupformat, Push oder GitHub-Workflow. Kein Löschen der Homescreen-App, des Archivs oder der lokalen Daten.

**Tests:** JavaScript-Syntax; simulierte verzögerte und fehlgeschlagene Archivantworten, Entscheidungen während Netzwerkwartezeit, Schutz aktiver Geste, nächste offene Ausgabe, Erhalt privater Review/Event-Daten und Rücknahme einer fehlgeschlagenen Speicherung; bestehende Tests für Newsletter, JSON-/E-Mail-Import, PDF-Backup, Service-Worker-Installation und RSS-Status. Der vollständige Chromium-Test konnte nicht gestartet werden (Browser-Binary fehlt). iPhone und Live-Deployment nicht verifiziert.

## 4.10.5 – Reparatur von App-Start und Synchronisierung

- Versionsgebundener App-Shell-Cache, alter Cache bleibt erhalten; neue Shell wird nur nach vollständig geladenen Dateien aktiviert.
- Startdiagnose und Wiederholungsfunktion statt leerer Seite.
- Letzter veröffentlichter manueller Abruf und lokaler erfolgreicher Archivabgleich separat; letzter manueller Abruf bleibt bei geplanten Durchläufen erhalten.
- Abgleich bei Rückkehr aus GitHub auch im Abrufdialog.
- Keine Änderung an IndexedDB, Backup-Format oder Push-Konfiguration.
- Simulierte Tests: `node scripts/test_repair4105.cjs`, `python scripts/test_release49.py`. Browserintegration `python scripts/test_repair4105.py` (in Testumgebung blockiert).

# arXiv Swipe 4.10.3 – Navigation und Drittmittel

- Links über Artikelkarte: verwerfen; rechts: Match. Außerhalb der Karte links zum nächsten Hauptmenü, rechts zum vorherigen; Setup → Swipe bzw. Swipe → Setup. Kopfzeile und Wischleiste sind sichere Gestenflächen. Vertikales Scrollen sowie Bedienelemente werden nicht abgefangen.
- Im Dialog der verworfenen Artikel: vom rechten Rand nach links zurück; Zurück-Schaltfläche und Suche bleiben erhalten.
- My Research → Drittmittel → Anträge: nach Programm gruppiert, Fördergeber, Call-Website, PI/Co-PI, nächste Antragsfrist, Notizen; Statushistorie mit bearbeitbaren datierten Einträgen.
- Mehrere Berichte, Begutachtungen, Anträge, Bescheide und andere Dokumente pro Antrag mit Datum, Frist, Notizen und optionalem PDF. Antrags- und Dokumentfristen können als ICS oder Google Calendar exportiert werden.
- Antragsdaten und PDFs verbleiben in der bestehenden IndexedDB und werden in das Vollbackup aufgenommen. Alte Backups ohne grants werden mit leerer Antragsliste importiert. Keine fiktiven Anträge vorbefüllt.
- Tests: JavaScript-Syntax; Chromium-UI mit simuliertem transaktionalem Datenspeicher (zyklische Navigation, Kartenentscheidung, Rücknavigation, Antrag anlegen/bearbeiten, Status, PDF, Backup-Validierung, Rollback). Kein Live-Deployment und kein iOS-Test.

## Installation
Bei bestehender 4.10.2: nach geprüftem Vollbackup app.js, research.js, index.html, style.css, sw.js und package.json ersetzen, Daily Digest ausführen, bestehende App neu laden. Bei älterer Version kumulatives Direktupdate inklusive Workflows verwenden. Die nachfolgende ältere Dokumentation beschreibt die Basisfunktionen; bei abweichenden Versionsnummern gilt 4.10.3.

---

# arXiv Swipe 4.10.2

arXiv Swipe 4.10.2 – Suchfunktion und Navigation

Änderungen:
- Verworfene Artikel: lokale Suche nach Titel, Autoren, arXiv-ID, Abstract, Kommentaren, Kategorien und Datum. Akzente werden für die Suche normalisiert.
- Fixierter Zurück-Button oben. Rechtswisch-Geste vom linken Rand des Dialogs (nicht auf Bedienelementen). Details → verworfene Liste → vorheriger Hauptbereich.
- Suchtext, Tagesfilter und Scrollposition bleiben bei Rückkehr aus den Details erhalten.
- Konferenzübersicht: Titel mit gültiger HTTP(S)-Website ist mintfarben, unterstrichen und öffnet die Website separat. Details weiterhin über Details.

Update von 4.10.1:
1. Vollbackup in der bestehenden Homescreen-App erstellen, extern sichern und prüfen.
2. Nur app.js, style.css und sw.js auf GitHub im Hauptverzeichnis ersetzen.
3. Daily arXiv digest ausführen; build und deploy kontrollieren.
4. Bestehende App öffnen → Setup → App-Version neu laden. Version 4.10.2 kontrollieren.
Die bestehende Homescreen-App nicht löschen. Keine neuen VAPID-Schlüssel, Secrets oder Workflows nötig, sofern das kumulative 4.10.1-Update bereits installiert ist.

Tests: Chromium DOM/CSS mit simuliertem Speicher und synthetischen Artikeln (Suche, Filter, sichtbarer Zurück-Button, Rückkehr zur Scrollposition, synthetische Touch-Gesten, Escape, Event-Links). JavaScript-Syntax und vorhandene Parser-, Statistik-, Backup- und Feed-Tests erfolgreich. Vollständiges Deployment, echte iPhone-Gesten und Safari noch nicht verifiziert; Browser-Navigation zur Test-URL wurde von der Umgebung blockiert.

---

# arXiv Swipe 4.9 — konsolidiertes Release

**Bestehendes Repository elmoppinho/ArxivSwipe:** Verwende bevorzugt das separate Update-Paket `ArxivSwipe_Update_4.9.zip`. Das vollständige Paket ist für Neuinstallationen gedacht und enthält eine leere `data/config.json` und einen leeren Archivindex. Diese Dateien dürfen bei einem Update nicht überschrieben werden.

## Upgrade von Version 4.x (auch 4.8.1)

1. Auf dem iPhone in der bestehenden Homescreen-App: Setup → Vollbackup erstellen → in Dateien sichern → Datei prüfen. Die Datei enthält vertrauliche Daten (unverschlüsselt), nicht auf GitHub ablegen.
2. Auf GitHub die Dateien aus `UPLOAD_IN_REPOSITORY` des Update-Pakets im Repository-Stamm hochladen (Unterordnerstruktur erhalten). Kein bestehendes `data/` ersetzen, weder `data/config.json`, `data/index.json`, `data/days/`, `data/network.json` noch `data/publications.json`. GitHub-Secrets und Variables unverändert lassen. Nicht das komplette Repository löschen.
3. Beide Workflow-Dateien separat ersetzen: `WORKFLOWS_MANUELL/digest.yml.txt` vollständig nach `.github/workflows/digest.yml` kopieren, `network.yml.txt` nach `.github/workflows/network.yml`. Auf GitHub über Code → Datei → Stift → Commit changes; falls sie fehlen, Add file → Create new file und den kompletten Pfad eingeben. Die sichtbaren Textdateien sind nur Kopiervorlagen, nicht in den Repository-Stamm hochladen.
4. Settings → Pages → Source: GitHub Actions. Dann Actions → Daily arXiv digest → Run workflow (main). Auf build und deploy achten. Das neue Status-JSON wird vom Workflow automatisch erstellt; eine Warnung wegen eines RSS-Fehlers bedeutet nicht zwangsläufig einen Deployment-Fehler.
5. Bestehende Homescreen-App öffnen → Setup → App-Version neu laden. Falls noch eine alte Version angezeigt wird, nach erfolgreichem Deployment erneut neu laden. **App nicht löschen.** Version 4.9 muss in Setup sichtbar sein. Die IndexedDB `arxiv-swipe`, die Stores und das Backup-Format bleiben unverändert. Nur bei fehlenden Daten die geprüfte Sicherung importieren.
6. Push: bestehende Subscription/VAPID-Konfiguration unverändert. Bei neuer Homescreen-Installation ggf. neu registrieren und das entsprechende Secret aktualisieren. Test-Push ist optional.

## Was ist neu?

- Keine Chat-Oberfläche mehr. Einheitlicher Import aus E-Mail, Text, Webseite oder Datei, Vorschlagsliste mit alter Angabe bei Konflikten; widersprechende vorhandene Angaben sind standardmäßig nicht ausgewählt. JSON-Import bleibt optional; kein externer KI-Dienst. Erkennung ist heuristisch; CORS/Login können direkten Webseitenabruf verhindern. Manuelle Korrektur immer möglich.
- Corresponding Author pro Einreichung und direkt zugänglich; Journal-Daten und einzelne Historieneinträge bearbeitbar. Die bestehende Datumsvalidierung bleibt erhalten.
- Erneuern oben rechts: Workflow tatsächlich starten (GitHub API) oder nur das Archiv abgleichen; kein Cache beim expliziten Archivabgleich. Für direkte Auslösung ein Fine-grained Personal Access Token nur für ArxivSwipe mit Actions: Read and write. Nur im Arbeitsspeicher der Sitzung, nie in Backup, Quellcode oder GitHub-Secret. Alternativ GitHub öffnen und Run workflow klicken. Ein Token ermöglicht Aktionen im Repository; entsprechend beschränken und bei Bedarf widerrufen.
- Setup: veröffentlichter Abrufstatus, Zeitpunkt, Auslöser, letzter vollständiger/automatischer Abruf und Ergebnis, Ergebnis je Feed, neueste lokale und serverseitige Ausgabe. Der Status erscheint nach dem ersten Deployment mit 4.9. Er zeigt veröffentlichte Abrufresultate, nicht jeden fehlgeschlagenen GitHub-Job; für Job- oder Deployment-Fehler GitHub Actions prüfen. Ein grüner Workflow allein beweist keinen vollständigen RSS-Abruf.
- Zeitplan 02:37, 05:37, 08:37, 11:37, 17:37, 23:37 UTC (Winterzeit: 03:37, 06:37, 09:37, 12:37, 18:37, 00:37; Sommerzeit +1 h). GitHub kann geplante Läufe verzögern oder auslassen. Manuell jederzeit abrufbar.
- Einzelne RSS-Fehler oder unterschiedliche Ausgabedaten verhindern nicht mehr das Archivieren erfolgreicher Feeds. Vollständige Ausgabe erst bei vier synchronen erfolgreichen Feeds; Fehler sind sichtbar. Die Benachrichtigung wird beim ersten vollständigen Abruf einer neueren Ausgabe ausgelöst, keine Zustellgarantie bei fehlgeschlagenem Push/Deployment. RSS-Archiv kann ältere, bereits aus RSS verschwundene Ausgaben nicht nachträglich rekonstruieren; dafür E-Mail-Import verwenden.
- Workflows mit neueren Actions-Versionen und expliziter Veröffentlichung aller App-Dateien inklusive statistics.js; versionierter App-Shell-Cache, ohne Löschung von IndexedDB. Persönliche Daten und PDFs bleiben lokal.

## Tests

Vom Repository-Stamm aus: `node scripts/test_research.cjs`, `node scripts/test_statistics.cjs`, `node scripts/test_review_mail.cjs`, `node scripts/test_import49.cjs`, `node scripts/test_app49.cjs`, `python3 scripts/test_feed.py`, `python3 scripts/test_release49.py`. Alle diese Tests waren bei der Erstellung erfolgreich, ebenso `node --check` für die App-JavaScript-Dateien und YAML-Parsing. Testdaten sind synthetisch, kein echter GitHub-Push und kein Live-RSS-Test. Ein zusätzlicher Browser-Integrationstest `python3 scripts/test_browser.py` (Playwright, Chromium, ggf. CHROMIUM_PATH) ist enthalten, konnte hier nicht durchlaufen, weil Chromium den lokalen HTTP-Aufruf mit ERR_BLOCKED_BY_ADMINISTRATOR verweigerte. iOS/Safari- und echtes Deployment-Verhalten bleiben zu testen.

## Handbuch

# arXiv Swipe · Research Radar

Eine private iPhone-PWA für math.AP (Analysis of PDEs), math.FA (Functional Analysis), math-ph (Mathematical Physics) und math.SP (Spectral Theory). Dark Mode, Swipe, Tagesarchiv, Super Matches, Telegram-Export und lokale Gutachtenverwaltung. Keine Tracker, keine extern geladenen Skripte und kein KI-Dienst. MathJax 3.2.1 (SVG, Apache-2.0) wird lokal mitgeliefert. Die App speichert persönliche Daten in IndexedDB auf dem Gerät. Die manuelle Workflow-Auslösung ist auf elmoppinho/ArxivSwipe (main) eingestellt; für ein anderes Repository DIGEST_REPO und den Branch im App-Code anpassen. Öffentliche arXiv-Metadaten und das Autorennetz liegen in GitHub; **keine Gutachten oder persönliche Entscheidungen dort hochladen.**

## 1. Installation auf GitHub (Mac)

1. Erstelle auf GitHub ein leeres öffentliches Repository `arxiv-swipe` (keine README beim Erstellen). Bei öffentlichem Repository sind GitHub Pages im kostenlosen Tarif möglich.
2. Entpacke die ZIP-Datei. Öffne Terminal, wechsle in den entpackten Ordner `ArxivSwipe`. Dann (USERNAME ersetzen):

```sh
git init -b main
git add .
git commit -m "Initial arXiv Swipe"
git remote add origin https://github.com/USERNAME/arxiv-swipe.git
git push -u origin main
```

Alternativ GitHub Desktop verwenden. Beim manuellen Browser-Upload unbedingt `.github/workflows` mit hochladen; versteckte Ordner fehlen sonst gern.

3. GitHub → Repository → Settings → Pages → Build and deployment → Source: **GitHub Actions**. Unter Settings → Actions → General prüfen, ob Actions zulässig sind. Der Workflow benötigt Schreibrechte für das Archiv (contents: write).
4. Actions → Daily arXiv digest → Run workflow → main. Nach erfolgreichem Deploy steht die URL im Job `deploy` bzw. unter Settings → Pages.
5. Auf dem iPhone die Pages-URL in Safari öffnen → Teilen → Zum Home-Bildschirm → Hinzufügen. Die App über das neue Symbol öffnen. Der erste Abgleich benötigt Internet.

## 2. Verwendung

- Links verwerfen, rechts merken; alternativ × und ♡. Das mittlere Symbol macht die letzte Entscheidung rückgängig. Tippen öffnet Abstract, arXiv-Kommentare, ID, Kategorien und Links.
- Das Archiv enthält die **offiziellen Announcement-Daten** der RSS-Einträge (nicht Einreichungsdaten). Kategorien überlappen; die gleiche arXiv-Version kommt pro Tag nur einmal vor. Replacements sind standardmäßig ausgeblendet und im Setup aktivierbar.
- Alle Ausgaben werden seit dem ersten erfolgreichen Import gespeichert, auch wenn die App tagelang nicht geöffnet wird. Der Workflow fragt sechs Mal täglich nach dem oben angegebenen Zeitplan ab. Vergangene Ausgaben vor der Inbetriebnahme werden nicht rekonstruiert. Ausfälle des Workflows länger als das RSS-Fenster können Lücken erzeugen. GitHub kann zeitgesteuerte Workflows bei Inaktivität deaktivieren; gelegentlich unter Actions prüfen.
- Matches: nach Tag filtern, TXT herunterladen, Text kopieren oder iOS-Teilen-Menü (Telegram auswählen). Keine automatische Veröffentlichung. Telegram-Längenlimits können bei langen Listen mehrere Nachrichten oder TXT-Export erforderlich machen. Die TXT-Datei wird beim Export aus der persistenten Matchliste erzeugt.
- Offline: Ausgaben, Entscheidungen und lokal importierte PDFs bleiben im Browser-Speicher. Keine Garantie gegen Löschung durch iOS; gelegentlich JSON-Backup exportieren. Das Vollbackup (Format 2) enthält auch die lokal gespeicherten PDFs und ist wegen vertraulicher Gutachten sicher zu verwahren.
- PDF: arXiv öffnen; direkter Offline-Download nur bei erlaubtem CORS. Sonst PDF in Safari öffnen, in Dateien speichern und über PDF importieren lokal in der App hinterlegen. Lokale PDFs öffnen im PDF-Viewer des Browsers bzw. als Download. Kein Drittanbieter-Proxy.

## 3. Push auf dem iPhone (optional, einmalig)

iOS ab 16.4; die PWA muss vom Home-Bildschirm gestartet werden. GitHub Actions übernimmt den Versand über Web Push. Es wird kein Apple-Entwicklerkonto benötigt. Ein einzelnes iPhone wird unterstützt.

Auf dem Mac Node.js installieren (falls nicht vorhanden), im Repository:

```sh
npm install
npm run keys
```

Das Skript schreibt nur den öffentlichen Schlüssel in `data/config.json` und gibt den privaten Schlüssel im Terminal aus. **Den privaten Schlüssel niemals committen.** In GitHub unter Settings → Secrets and variables → Actions → Secrets → New repository secret den Wert als `VAPID_PRIVATE_KEY` anlegen. Unter Variables eine Variable `VAPID_SUBJECT` mit einer gültigen Kontaktadresse als `mailto:DEINE-ADRESSE` anlegen. Optional `ARXIV_CONTACT` mit Kontaktadresse für arXiv-Anfragen.

```sh
git add data/config.json
git commit -m "Configure public push key"
git push
```

Wenn die erste GitHub Action bereits Änderungen ins Repo geschrieben hat, vor dem Push gegebenenfalls `git pull --rebase` ausführen. Workflow `Daily arXiv digest` erneut starten, damit die Schlüsselkonfiguration auf Pages veröffentlicht wird. Dann auf dem iPhone in der installierten App: Setup → Push aktivieren → Erlauben. Subscription kopieren und als zweites GitHub Secret `PUSH_SUBSCRIPTION` hinterlegen (gesamtes JSON). Nicht in den Code kopieren. Anschließend den Workflow manuell mit `test_push` starten. Neue Ausgaben lösen nach Deployment einen Push aus. Push ist best effort: GitHub-Zeitpläne können sich verzögern, fehlgeschlagene Zustellung wird im Workflow angezeigt, ein manueller Test kann erneut ausgelöst werden. Ein gelöschtes PWA-Profil kann eine neue Subscription erfordern.

## 4. Koautoren und Super Matches

Die mitgelieferte Startliste umfasst ausgewählte bekannte Koautoren. Für vollständigeres Netzwerk: kostenlosen OpenAlex API-Key holen (`https://openalex.org/settings/api`) und als GitHub Secret `OPENALEX_API_KEY` speichern. Actions → Refresh coauthor graph → Run workflow. Der Job löst die ORCID auf, ermittelt direkte Koautoren anhand ihrer gemeinsamen Veröffentlichungen und alle Koautoren dieser Personen (Graphdistanz zwei), schließt die eigene Person und direkte Koautoren aus. Monatliche Aktualisierung; bei API-Fehler bleibt der vorherige Stand bestehen. Die Ergebnisse erscheinen nach dem nächsten erfolgreichen Pages-Deployment. Die Startliste bleibt zusätzlich erhalten. Datenbank kann unvollständig sein, Namensgleichheiten und Namensvarianten sind möglich; die RSS-Daten haben keine eindeutigen Personen-IDs. Grün/fett = direkt, lila/fett = indirekt; beide Listen lokal ergänzbar. Ohne API-Key werden indirekte Namen nicht automatisch befüllt.

Super Match: Titel-Treffer 4 Punkte, Abstract-Treffer 2, Kernbegriffe zusätzlich 3. Ab 6 Punkten wird der Artikel gold markiert und zuerst gezeigt. Die Kriterien umfassen u.a. evolutionäre Gleichungen, Homogenisierung, Maxwell, Halbgruppenstabilität, Randtripel, Port-Hamiltonsche Systeme, G-/H-Konvergenz, finite Ausbreitungsgeschwindigkeit und Materialgesetze. Editierbare Schlüsselwörter unter Setup. Kein semantisches KI-Modell; falsche Treffer sind möglich. Treffergründe sind sichtbar.

## 5. Reviews und Referee Reports

### E-Mail-Import

1. In Apple Mail die Gutachtenanfrage öffnen, Text auswählen und kopieren. In arXiv Swipe → Reviews → **E-Mail** den Text einfügen. Alternativ eine `.eml`-Datei in Dateien speichern und über den Datei-Import auswählen (z.B. auf dem Mac aus Mail exportiert). Die PWA kann auf iOS nicht direkt auf das Mailpostfach zugreifen.
2. „Informationen erkennen“ wählen. Der lokale regelbasierte Parser versucht Titel, Journal, Autoren, Editor, Manuskript-ID, Antwortfrist, Gutachtenfrist, Editorial- und PDF-Link sowie Betreff/Absender zu erkennen. Unklare Fristen bleiben leer (z.B. relative Fristen oder mehrdeutige numerische Daten). Alle Felder vor Speicherung prüfen. Links aus E-Mails vor Öffnen auf Echtheit prüfen; die App öffnet keine Links automatisch.
3. Status auswählen: Anfrage offen, angenommen oder abgelehnt. Optional PDF-Anhang aus `.eml` wählen. Wenn eine spätere Nachricht die gleiche Manuskript-ID und ein passendes Journal hat, wird die Aktualisierung des vorhandenen Datensatzes angeboten. Bei Nachrichten ohne erkennbare ID bitte manuell bearbeiten.
4. Über „Kalender-Erinnerung“ die für den aktuellen Status relevante Frist als ICS exportieren. Bei Annahme bzw. Friständerung neue Kalenderdatei exportieren und alte Kalendereinträge gegebenenfalls entfernen. Eine unbekannte Frist wird nicht erfunden.

Der Parser unterstützt übliche MIME-Nachrichten (Plain Text, einfache HTML-Fallbacks, Multipart, Base64 und Quoted-Printable), aber nicht alle Mailformate oder Verlagstemplates. Er lädt keine Bilder, externen Inhalte oder Links und überträgt keinen E-Mail-Inhalt. Nur die bestätigten Felder und optional der ausgewählte PDF-Anhang werden gespeichert, nicht die gesamte Originalnachricht. Für PDF-Anhänge aus verschlüsselten oder proprietären Formaten bitte separaten PDF-Import verwenden.

### Lokale Verwaltung

Frist, Journal, Titel, Typ, Notizen, Editorial-Link, PDF-Link, Status. PDF-Import aus Dateien und lokales Öffnen.  Offene Fristen werden in der App hervorgehoben. Über „Kalender-Erinnerung“ eine ICS-Datei mit Alarmen sieben und zwei Tage vorher exportieren und in einen geeigneten Kalender importieren (z.B. Apple Kalender über Mac/iCloud, falls iOS den direkten Import nicht anbietet). Der Kalendertext enthält absichtlich keinen vertraulichen Titel. Fristenänderungen im Kalender nachführen. Keine serverseitige Review-Push-Mitteilung, da Gutachten-Daten lokal bleiben. Die App ist keine verschlüsselte Dokumentenablage; für besonders vertrauliche Manuskripte gelten die Vorgaben des Journals und Geräteschutz.

## 6. Lokaler Test

```sh
python3 scripts/test_feed.py
python3 -m http.server 8000
```

Im Browser http://localhost:8000 öffnen. Die eigentliche Datenerfassung (`python3 scripts/fetch_arxiv.py`) braucht Internet und speichert echte Daten, keine Demo. Für iPhone-Installation und Push HTTPS (GitHub Pages) verwenden. RSS liefert Abstracts; Kommentare werden zusätzlich über die arXiv Atom API geholt. Wenn dieser Abruf fehlschlägt, wird dies in der Detailansicht angezeigt und bei späteren Läufen für die jüngsten Ausgaben erneut versucht.

Quellen: https://info.arxiv.org/help/rss.html · https://info.arxiv.org/help/api/user-manual.html · https://help.openalex.org/api/ · https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers

## 7. Mathematik

- Abstracts und Titel (auch auf Swipe-Karten und in Listen) werden lokal mit MathJax als SVG dargestellt. Unterstützt werden `$...$`, `$$...$$`, `\(...\)` und `\[...\]`, gängige AMS-Befehle und lokale Makros. Unbekannte Befehle können ungerendert bzw. als Fehler angezeigt werden; es wird kein beliebiges LaTeX-Dokument kompiliert. Lange Displayformeln sind horizontal scrollbar.
- Die MathJax-Datei ist Bestandteil des App-Shell-Caches. Nach einem erfolgreichen Online-Start und abgeschlossener Service-Worker-Installation sind auch Formeln offline verfügbar.
## 8. My Research

Registerkarte **My Research** mit den Ansichten Manuskripte, Publikationen und Statistik.

- `data/publications.json` enthält den öffentlichen Stand der Homepage `https://www.marcus-waurick.de/team` (Abruf 1.12.2026): 11 Preprints und 92 weitere bibliografische Einträge, einschließlich angenommener Beiträge und Abschlussarbeiten. Direkte Links sind bei 82 der 103 Einträge hinterlegt. Bei einem fehlenden direkten Link steht die Homepage als Quelle zur Verfügung. Ein auf der Homepage fehlerhaft auf die Homepage zurückführender arXiv-Link wurde nicht als Paper-Link übernommen.
- Preprints werden beim Laden in den persönlichen Manuskriptbestand übernommen; arXiv-ID (ohne Versionssuffix) und normalisierter Titel verhindern Dubletten. Kein unbekannter Einreichungsstatus wird als tatsächliche Einreichung interpretiert. Zusätzlich können eigene Manuskripte ohne arXiv-ID angelegt werden.
- Pro Manuskript können mehrere Journal-Vorgänge mit Journal, Einreichungsdatum, Manuskript-ID, Editor, Editorial-Link und chronologischen Statusereignissen angelegt werden. Statuswechsel bewahren frühere Ereignisse; neue Einreichungsversuche separat anlegen. Ablehnungen/Desk Rejections/Zurückziehungen sind filterbar. Unbekannte Daten bleiben leer. Revisionstermine lassen sich als ICS exportieren.
- E-Mail-Import für eigene Einreichungen: Nachrichtentext einfügen, Manuskript wählen, erkannte Angaben und Status prüfen und entweder eine neue Einreichung oder ein Ereignis ergänzen. Datums- und Fristfelder werden bewusst manuell bestätigt bzw. eingetragen. Keine direkte Mailbox-Anbindung.
- Publikationen lassen sich nach Typ, Autor, Titel, Journal und Jahr durchsuchen; Referenzen kopieren, arXiv/DOI öffnen, PDF manuell importieren bzw. bei zulässigem CORS herunterladen. Lokale PDFs bleiben im Browser.
- Der öffentliche Abgleich ist Bestandteil des Digest-Workflows. `scripts/refresh_publications.py` versucht die nummerierten Journal-, Kapitel- und Preprintlisten zu aktualisieren. Bei unklarer HTML-Struktur oder unplausibler Liste bleibt der bisherige Snapshot erhalten; der Workflow meldet einen Warnhinweis. Bücher, herausgegebene Bände und Abschlussarbeiten sind kuratiert und müssen bei Änderungen manuell in `data/publications.json` angepasst werden. Der Live-Abruf ist in der Entwicklungsumgebung nicht möglich gewesen; die Schutzprüfungen wurden mit einer synthetischen HTML-Liste getestet. Ein Homepage-Abgleich markiert mögliche veröffentlichte Manuskripte zur Bestätigung, löscht aber keine private Historie.
- Private Daten (Manuskripte, Journal-Historien, E-Mails, Links, PDFs) bleiben in IndexedDB. Metadaten und lokale PDFs sind im Vollbackup (Format 2) enthalten. JSON-Backups sind vertraulich und nicht verschlüsselt; niemals in das öffentliche Repository laden. Bei Update dieselbe GitHub-Pages-Adresse nutzen und vorab Backup exportieren.

## 9. Persönliche Forschungsstatistik

Unter **My Research → Statistik** befindet sich ein lokal berechnetes Dashboard. Die bestehende IndexedDB und die Backup-Struktur bleiben unverändert. Beim Update das bisherige Repository aktualisieren, öffentliche `data/days/`, `data/index.json`, `data/config.json` und eigene Netzwerkliste erhalten (nicht mit leeren Beispieldateien überschreiben). Der Service Worker lädt `statistics.js` in den Offline-Cache.

- Publikationszahlen nach Typ und Jahr aus `data/publications.json`; ohne eindeutiges Jahr separat gezählt. Der Abstand arXiv → Journal ist die Differenz der Kalenderjahre, keine genaue Dauer. Nur Journalartikel mit arXiv-ID und eindeutigem Jahr werden berücksichtigt.
- Manuskript-Pipeline: jedes Manuskript einmal; laufende Vorgänge separat. Annahmequote und Desk-Rejection-Quote beziehen sich ausschließlich auf entschiedene Einreichungen (angenommen/veröffentlicht, Desk Rejection, abgelehnt). Laufende und zurückgezogene Vorgänge stehen getrennt. Jahresfilter nach Einreichungsjahr, unabhängig von Entscheidungsjahr. Unbekannte Einreichungsdaten separat auswählbar.
- Bearbeitungsdauer: Median, Mittelwert und Zahl gültiger Datumspaare. Erste Entscheidung = erste erfasste Revision, Annahme oder Ablehnung. Abschluss = Annahme, Ablehnung oder Rückzug, nicht spätere Veröffentlichung. Laufende Fälle haben nur eine bisherige Laufzeit. Versuche bis zur ersten Annahme zählen nur dokumentierte, datierte Versuche. Fehlende Daten werden nicht ergänzt; bei null Fällen steht ein Gedankenstrich. Journalnamen werden nach Groß-/Kleinschreibung und Leerraum zusammengefasst, unterschiedliche Abkürzungen nicht automatisch vereinheitlicht.
- Journalvergleich mit ausklappbaren Details und CSV-Export (lokal, private Datei). Kleine Stichproben sind nicht repräsentativ.
- Wiedervorlage nach 90/180/270/365 Tagen ohne dokumentiertes Statusereignis, ausgenommen aktuell eigene Revisionen. Direkter Zugang zum Manuskript. Kalenderdatei für eine Wiedervorlage am nächsten Tag um 9 Uhr Ortszeit; muss manuell in den Kalender importiert werden, kein automatischer Push für private Vorgänge. Revisionsfristen werden zusätzlich angezeigt.

Tests: `node scripts/test_statistics.cjs` (synthetische Einreichungen und vorhandene Bibliografie), `node scripts/test_research.cjs`, `node scripts/test_review_mail.cjs`, `python scripts/test_feed.py`. Das Dashboard überträgt keine privaten Daten an einen Server. Die Publikationszahlen entsprechen dem gespeicherten Homepage-Stand, nicht einem neuen Live-Abruf.

Der Headless-Browsertest gegen einen lokalen HTTP-Server wurde durch `ERR_BLOCKED_BY_ADMINISTRATOR` verhindert. Die Rechenlogik und bestehende Parser-Tests sind erfolgreich; Safari- und Offline-Funktion im installierten Web-App-Kontext müssen noch praktisch geprüft werden.

## 10. Events

Konferenzen, Workshops und Seminare mit individuellem Teilnehmer-, Reise- und Vortragsdatensatz. Die Teilnehmerliste ist ein Homepage-Snapshot (aktuelle und ehemalige Mitglieder); externe Namen können ergänzt werden. Reisedaten sind standardmäßig mit Eventdaten verknüpft, individuell änderbar. Vortragstitel/Abstract unterstützen LaTeX. Teilnehmer-PDFs bleiben lokal und sind im Vollbackup enthalten. Proceedings-Reihe ist pro Event hinterlegbar. Kalenderexport (Google Calendar Vorlage bzw. ICS-Datei) ist nicht bidirektional; spätere Änderungen müssen auch im Kalender vorgenommen werden. Keine Abstracts oder PDFs im Kalenderexport.

## 4.10.4 – Bedienung und iOS-Layout

- Menüwechsel ausschließlich über die Navigationsleiste; kein Wischbereich und keine zyklischen Menügesten.
- Verworfene Artikel: Suche und sichtbarer Zurück-Button bleiben, die Rand-Wischgeste entfällt.
- Artikelkarten: links verwerfen, rechts merken; vertikales Scrollen und absichtliches Pinch-Zoom bleiben verfügbar. Die Kartenanimation ist auf den Kartenbereich begrenzt.
- Eingabefelder mindestens 16 px (auch Drittmittel), Breitenbegrenzungen gegen seitlichen Überlauf. Keine Sperre des Benutzer-Zooms.
- Datenbank, Datenformat und Workflows unverändert. Vor Aktualisierung externes Vollbackup prüfen.
