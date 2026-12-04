# Geld-Ampel

Eine kleine Web-App für Menschen mit rechtlicher Betreuung. Eine Ampel zeigt, ob im laufenden Monat noch Geld vom Spar-Geld angefragt werden kann.

## So funktioniert es

- **Plan:** Einnahmen minus feste Ausgaben minus Einkaufs-Geld pro Woche ergibt das Spar-Geld des Monats.
- **Anfragen:** Jede Geld-Anfrage wird eingetragen und vom Spar-Geld abgezogen. Schon beim Eintippen zeigt die App, welche Farbe die Ampel danach hat.
- **Ampel:** Gelb, wenn nur noch 50 % oder weniger übrig sind. Rot ab 25 % Rest. Die Grenzen lassen sich unter „Mehr“ ändern.
- **Einkaufs-Geld:** Standardmäßig zählt die App, wie oft der Auszahl-Tag im Monat vorkommt (4- oder 5-mal). Im Plan kann man auf „immer 4-mal“ oder den Durchschnitt umstellen.
- Leichte Sprache, große Schrift zum Einschalten, Knopf zum Vorlesen.

## Auf dem Handy installieren

Adresse: https://rayk307.github.io/Geld-Ampel/

- **Android (Chrome):** Seite öffnen, oben rechts auf die 3 Punkte tippen, dann „App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen.
- **iPhone (Safari):** Seite öffnen, auf das Teilen-Zeichen tippen, dann „Zum Home-Bildschirm“ wählen.

Danach startet die App vom Startbildschirm wie eine normale App und läuft auch ohne Internet.

Die Adresse funktioniert erst, wenn die App online gestellt ist (siehe unten).

## Datenschutz

Alle Daten bleiben nur auf dem jeweiligen Handy, im Speicher des Browsers. Es gibt keinen Server und kein Konto. Unter „Mehr“ und „Daten sichern“ lässt sich eine Sicherung speichern oder kopieren und später wieder laden.

## Online stellen (einmal einrichten)

1. Auf GitHub im Repo auf „Settings“ gehen, dann links auf „Pages“.
2. Bei „Source“ den Punkt „Deploy from a branch“ wählen.
3. Bei „Branch“ `main` und den Ordner `/ (root)` wählen, dann „Save“.

Nach ein paar Minuten ist die App unter der Adresse oben erreichbar.

Wichtig: Mit einem kostenlosen GitHub-Konto geht das nur, wenn das Repo öffentlich ist. Im Repo steht nur Programmcode, keine persönlichen Daten.

## Neue Version veröffentlichen

1. Die Änderungen in den Branch `main` bringen. Die Adresse zeigt immer den Stand von `main`.
2. In `sw.js` die Nummer in `CACHE` erhöhen (zum Beispiel `geld-ampel-v2`). Dann holen sich die installierten Apps die neue Version.
3. Auf GitHub nachsehen, ob die Tests grün sind: grüner Haken beim Commit, Einzelheiten im Reiter „Actions“.

## Tests

Die Tests prüfen:

- die Rechenlogik: Ampel-Grenzen, Auszahl-Tage, Spar-Geld, welcher Plan in welchem Monat gilt, Beträge eintippen
- die Dateien zum Installieren und für den Offline-Betrieb: Gibt es alle Dateien? Sind alle Pfade relativ? Haben die Icons die richtige Größe?

Sie laufen bei jeder Änderung automatisch auf GitHub. Selbst starten geht mit `npm test`. Dafür braucht man nur Node.js ab Version 18, sonst nichts.

Die Rechenlogik steht in `index.html` zwischen `/*CORE-START*/` und `/*CORE-END*/`. Die Tests lesen genau diesen Teil aus der App. Neue Rechen-Funktionen gehören deshalb auch dorthin.

## Dateien

- `index.html`: die ganze App
- `manifest.json`: Name, Farben und Icons für die Installation
- `sw.js`: Offline-Speicher
- `icons/`: App-Icons
- `fonts/`: Schrift Lexend (SIL Open Font License, siehe `fonts/OFL.txt`)
- `tests/`: Tests für Rechenlogik und Dateien
- `package.json`: startet die Tests mit `npm test`
- `.github/workflows/tests.yml`: lässt die Tests auf GitHub laufen
