// Prüft die Dateien, die zum Installieren und für den Offline-Betrieb nötig sind.
// Fehler hier merkt man sonst erst auf dem Handy: Die App lässt sich nicht installieren
// oder läuft ohne Internet nicht.
//
// Starten: npm test (oder: node --test)

'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const lies = (datei) => fs.readFileSync(path.join(ROOT, datei), 'utf8');
const gibtEs = (datei) => fs.existsSync(path.join(ROOT, datei));

// Alle Pfade, auf die index.html verweist (href, src und url() im CSS), ohne #-Anker und data:-Bilder.
function verweiseIn(html) {
  const pfade = [
    ...[...html.matchAll(/\s(?:href|src)="([^"]+)"/g)].map((m) => m[1]),
    ...[...html.matchAll(/url\(\s*["']?([^)"']+)["']?\s*\)/g)].map((m) => m[1]),
  ];
  return pfade.filter((p) => !p.startsWith('#') && !p.startsWith('data:'));
}

test('alle Dateien für den Offline-Speicher (sw.js) gibt es', () => {
  // Fehlt nur eine davon, startet der Offline-Speicher gar nicht.
  const liste = lies('sw.js').match(/const ASSETS\s*=\s*\[([\s\S]*?)\]/);
  assert.ok(liste, 'Liste ASSETS in sw.js nicht gefunden');
  const dateien = [...liste[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(dateien.includes('./index.html'), 'index.html fehlt in der Liste');
  for (const f of dateien) {
    const datei = f === './' ? 'index.html' : f.replace(/^\.\//, '');
    assert.ok(gibtEs(datei), `${f} steht in sw.js, die Datei fehlt aber`);
  }
});

test('alle Dateien, auf die index.html verweist, gibt es', () => {
  const pfade = verweiseIn(lies('index.html')).filter((p) => !/^[a-z]+:/i.test(p));
  assert.ok(pfade.length >= 4, 'zu wenige Verweise gefunden, stimmt die Suche noch?');
  for (const p of pfade) assert.ok(gibtEs(p), `index.html verweist auf ${p}, die Datei fehlt aber`);
});

test('nur relative Pfade, keine fremden Server', () => {
  // Mit „/“ am Anfang sucht der Browser an der falschen Stelle, weil die App unter /Geld-Ampel/ liegt.
  // Fremde Server (zum Beispiel für Schriften) gehen ohne Internet nicht und erfahren, wer die App nutzt.
  const manifest = JSON.parse(lies('manifest.json'));
  const pfade = [
    ...verweiseIn(lies('index.html')),
    ...[...lies('sw.js').matchAll(/'(\.?\/[^']*)'/g)].map((m) => m[1]),
    manifest.start_url, manifest.scope, ...manifest.icons.map((i) => i.src),
  ];
  for (const p of pfade) {
    assert.ok(!p.startsWith('/'), `${p} beginnt mit „/“, bitte relativ schreiben`);
    assert.ok(!/^[a-z]+:/i.test(p), `${p} liegt auf einem fremden Server`);
  }
});

test('App-Icons aus manifest.json gibt es in der angegebenen Größe', () => {
  const manifest = JSON.parse(lies('manifest.json'));
  const groessen = manifest.icons.map((i) => i.sizes);
  // Android braucht zum Installieren mindestens ein Icon mit 192 und eins mit 512 Pixeln.
  assert.ok(groessen.includes('192x192') && groessen.includes('512x512'), 'Icons 192 und 512 fehlen');
  for (const icon of manifest.icons) {
    assert.ok(gibtEs(icon.src), `${icon.src} fehlt`);
    const png = fs.readFileSync(path.join(ROOT, icon.src));
    assert.equal(png.toString('latin1', 1, 4), 'PNG', `${icon.src} ist kein PNG`);
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, icon.sizes, `${icon.src} hat die falsche Größe`);
  }
});
