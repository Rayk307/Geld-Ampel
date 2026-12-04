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

## Datenschutz

Alle Daten bleiben nur auf dem jeweiligen Handy, im Speicher des Browsers. Es gibt keinen Server und kein Konto. Unter „Mehr“ und „Daten sichern“ lässt sich eine Sicherung speichern oder kopieren und später wieder laden.

## Neue Version veröffentlichen

1. Die geänderten Dateien in den Branch `gh-pages` hochladen.
2. In `sw.js` die Nummer in `CACHE` erhöhen (zum Beispiel `geld-ampel-v2`). Dann holen sich die installierten Apps die neue Version.

## Dateien

- `index.html`: die ganze App
- `manifest.json`: Name, Farben und Icons für die Installation
- `sw.js`: Offline-Speicher
- `icons/`: App-Icons
- `fonts/`: Schrift Lexend (SIL Open Font License, siehe `fonts/OFL.txt`)
