# arXiv Swipe · Research Radar

Eine private iPhone-PWA für math.AP (Analysis of PDEs), math.FA (Functional Analysis), math-ph (Mathematical Physics) und math.SP (Spectral Theory). Dark Mode, Swipe, Tagesarchiv, Super Matches, Telegram-Export und lokale Gutachtenverwaltung. Keine Tracker, keine extern geladenen Skripte und kein KI-Dienst. MathJax 3.2.1 (SVG, Apache-2.0) wird lokal mitgeliefert. Die App speichert persönliche Daten in IndexedDB auf dem Gerät. Öffentliche arXiv-Metadaten und das Autorennetz liegen in GitHub; **keine Gutachten oder persönliche Entscheidungen dort hochladen.**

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
- Alle Ausgaben werden seit dem ersten erfolgreichen Import gespeichert, auch wenn die App tagelang nicht geöffnet wird. Der Workflow fragt alle drei Stunden ab. Vergangene Ausgaben vor der Inbetriebnahme werden nicht rekonstruiert. Ausfälle des Workflows länger als das RSS-Fenster können Lücken erzeugen. GitHub kann zeitgesteuerte Workflows bei Inaktivität deaktivieren; gelegentlich unter Actions prüfen.
- Matches: nach Tag filtern, TXT herunterladen, Text kopieren oder iOS-Teilen-Menü (Telegram auswählen). Keine automatische Veröffentlichung. Telegram-Längenlimits können bei langen Listen mehrere Nachrichten oder TXT-Export erforderlich machen. Die TXT-Datei wird beim Export aus der persistenten Matchliste erzeugt.
- Offline: Ausgaben, Entscheidungen und lokal importierte PDFs bleiben im Browser-Speicher. Keine Garantie gegen Löschung durch iOS; gelegentlich JSON-Backup exportieren. Das Backup enthält keine PDF-Dateien und ist wegen vertraulicher Gutachten sicher zu verwahren.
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

### E-Mail-Import (neu in V2)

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

## 7. Mathematik und Update von V1

- Abstracts und Titel in der Detailansicht werden lokal mit MathJax als SVG dargestellt. Unterstützt werden `$...$`, `$$...$$`, `\(...\)` und `\[...\]`, gängige AMS-Befehle und lokale Makros. Unbekannte Befehle können ungerendert bzw. als Fehler angezeigt werden; es wird kein beliebiges LaTeX-Dokument kompiliert. Lange Displayformeln sind horizontal scrollbar.
- Die MathJax-Datei ist Bestandteil des App-Shell-Caches. Nach einem erfolgreichen Online-Start und abgeschlossener Service-Worker-Installation sind auch Formeln offline verfügbar.
- Für ein V1-Update zuerst lokales Backup exportieren. Dateien im bestehenden Repository ersetzen/ergänzen (insbesondere `vendor/`, `review-mail.js`, `math-config.js` und `.github/workflows/`), **vorhandene `data/days/`, `data/index.json`, `data/network.json`, `data/config.json` und Secrets nicht durch leere Startdateien ersetzen**. Danach Workflow ausführen und PWA erneut online öffnen. Der IndexedDB-Name bleibt unverändert. V1-Tage können die beiden neuen Kategorien nicht rückwirkend vollständig enthalten; alte Entscheidungen bleiben gespeichert. Reine math.OA-Einträge werden in der Swipe-Liste ausgeblendet.
- Tests: `node scripts/test_review_mail.cjs` und `cd scripts && python -m unittest test_feed.py`.

## Version 3.0 – My Research

Neue Registerkarte **My Research** mit den Ansichten Manuskripte und Publikationen.

- `data/publications.json` enthält den öffentlichen Stand der Homepage `https://www.marcus-waurick.de/team` (Abruf 1.12.2026): 11 Preprints und 92 weitere bibliografische Einträge, einschließlich angenommener Beiträge und Abschlussarbeiten. Direkte Links sind bei 82 der 103 Einträge hinterlegt. Bei einem fehlenden direkten Link steht die Homepage als Quelle zur Verfügung. Ein auf der Homepage fehlerhaft auf die Homepage zurückführender arXiv-Link wurde nicht als Paper-Link übernommen.
- Preprints werden beim Laden in den persönlichen Manuskriptbestand übernommen; arXiv-ID (ohne Versionssuffix) und normalisierter Titel verhindern Dubletten. Kein unbekannter Einreichungsstatus wird als tatsächliche Einreichung interpretiert. Zusätzlich können eigene Manuskripte ohne arXiv-ID angelegt werden.
- Pro Manuskript können mehrere Journal-Vorgänge mit Journal, Einreichungsdatum, Manuskript-ID, Editor, Editorial-Link und chronologischen Statusereignissen angelegt werden. Statuswechsel bewahren frühere Ereignisse; neue Einreichungsversuche separat anlegen. Ablehnungen/Desk Rejections/Zurückziehungen sind filterbar. Unbekannte Daten bleiben leer. Revisionstermine lassen sich als ICS exportieren.
- E-Mail-Import für eigene Einreichungen: Nachrichtentext einfügen, Manuskript wählen, erkannte Angaben und Status prüfen und entweder eine neue Einreichung oder ein Ereignis ergänzen. Datums- und Fristfelder werden bewusst manuell bestätigt bzw. eingetragen. Keine direkte Mailbox-Anbindung.
- Publikationen lassen sich nach Typ, Autor, Titel, Journal und Jahr durchsuchen; Referenzen kopieren, arXiv/DOI öffnen, PDF manuell importieren bzw. bei zulässigem CORS herunterladen. Lokale PDFs bleiben im Browser.
- Der öffentliche Abgleich ist Bestandteil des Digest-Workflows. `scripts/refresh_publications.py` versucht die nummerierten Journal-, Kapitel- und Preprintlisten zu aktualisieren. Bei unklarer HTML-Struktur oder unplausibler Liste bleibt der bisherige Snapshot erhalten; der Workflow meldet einen Warnhinweis. Bücher, herausgegebene Bände und Abschlussarbeiten sind kuratiert und müssen bei Änderungen manuell in `data/publications.json` angepasst werden. Der Live-Abruf ist in der Entwicklungsumgebung nicht möglich gewesen; die Schutzprüfungen wurden mit einer synthetischen HTML-Liste getestet. Ein Homepage-Abgleich markiert mögliche veröffentlichte Manuskripte zur Bestätigung, löscht aber keine private Historie.
- Private Daten (Manuskripte, Journal-Historien, E-Mails, Links, PDFs) bleiben in IndexedDB. Metadaten sind im lokalen JSON-Backup enthalten; PDFs separat sichern. JSON-Backups sind vertraulich und nicht verschlüsselt; niemals in das öffentliche Repository laden. Bei Update dieselbe GitHub-Pages-Adresse nutzen und vorab Backup exportieren.

**Update V2 → V3:** neue Dateien über die vorhandenen kopieren; bestehende `data/days`, `data/index.json`, `data/network.json`, `data/config.json` und GitHub-Secrets beibehalten. Workflow manuell starten, App online öffnen, ggf. erneut öffnen, damit der neue Service Worker aktiv wird. Die IndexedDB-Version bleibt 1; neue Metadatenfelder werden beim Laden ergänzt.

## Version 4.0 – persönliche Forschungsstatistik

Unter **My Research → Statistik** befindet sich ein lokal berechnetes Dashboard. Die bestehende IndexedDB und die Backup-Struktur bleiben unverändert. Beim Update das bisherige Repository aktualisieren, öffentliche `data/days/`, `data/index.json`, `data/config.json` und eigene Netzwerkliste erhalten (nicht mit leeren Beispieldateien überschreiben). Der Service Worker lädt `statistics.js` in den Offline-Cache.

- Publikationszahlen nach Typ und Jahr aus `data/publications.json`; ohne eindeutiges Jahr separat gezählt. Der Abstand arXiv → Journal ist die Differenz der Kalenderjahre, keine genaue Dauer. Nur Journalartikel mit arXiv-ID und eindeutigem Jahr werden berücksichtigt.
- Manuskript-Pipeline: jedes Manuskript einmal; laufende Vorgänge separat. Annahmequote und Desk-Rejection-Quote beziehen sich ausschließlich auf entschiedene Einreichungen (angenommen/veröffentlicht, Desk Rejection, abgelehnt). Laufende und zurückgezogene Vorgänge stehen getrennt. Jahresfilter nach Einreichungsjahr, unabhängig von Entscheidungsjahr. Unbekannte Einreichungsdaten separat auswählbar.
- Bearbeitungsdauer: Median, Mittelwert und Zahl gültiger Datumspaare. Erste Entscheidung = erste erfasste Revision, Annahme oder Ablehnung. Abschluss = Annahme, Ablehnung oder Rückzug, nicht spätere Veröffentlichung. Laufende Fälle haben nur eine bisherige Laufzeit. Versuche bis zur ersten Annahme zählen nur dokumentierte, datierte Versuche. Fehlende Daten werden nicht ergänzt; bei null Fällen steht ein Gedankenstrich. Journalnamen werden nach Groß-/Kleinschreibung und Leerraum zusammengefasst, unterschiedliche Abkürzungen nicht automatisch vereinheitlicht.
- Journalvergleich mit ausklappbaren Details und CSV-Export (lokal, private Datei). Kleine Stichproben sind nicht repräsentativ.
- Wiedervorlage nach 90/180/270/365 Tagen ohne dokumentiertes Statusereignis, ausgenommen aktuell eigene Revisionen. Direkter Zugang zum Manuskript. Kalenderdatei für eine Wiedervorlage am nächsten Tag um 9 Uhr Ortszeit; muss manuell in den Kalender importiert werden, kein automatischer Push für private Vorgänge. Revisionsfristen werden zusätzlich angezeigt.

Tests: `node scripts/test_statistics.cjs` (synthetische Einreichungen und vorhandene Bibliografie), `node scripts/test_research.cjs`, `node scripts/test_review_mail.cjs`, `python scripts/test_feed.py`. Das Dashboard überträgt keine privaten Daten an einen Server. Die Publikationszahlen entsprechen dem gespeicherten Homepage-Stand, nicht einem neuen Live-Abruf.

Der Headless-Browsertest gegen einen lokalen HTTP-Server wurde durch `ERR_BLOCKED_BY_ADMINISTRATOR` verhindert. Die Rechenlogik und bestehende Parser-Tests sind erfolgreich; Safari- und Offline-Funktion im installierten Web-App-Kontext müssen noch praktisch geprüft werden.
