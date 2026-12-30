// Tests für die Rechenlogik der Geld-Ampel.
//
// Die Rechen-Funktionen stehen in index.html zwischen /*CORE-START*/ und /*CORE-END*/.
// Dieser Test liest genau diesen Teil aus der echten App und prüft ihn.
// Neue Rechen-Funktionen deshalb auch zwischen diese beiden Marken schreiben.
//
// Starten: npm test (oder: node --test)

'use strict';
const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const block = html.match(/\/\*CORE-START\*\/([\s\S]*?)\/\*CORE-END\*\//);
if (!block) throw new Error('In index.html fehlen die Marken /*CORE-START*/ und /*CORE-END*/.');
const names = [...block[1].matchAll(/^(?:function|const)\s+(\w+)/gm)].map((m) => m[1]);
const {
  NOTES, pad2, todayISO, keyOf, shiftKey, planFor, saveFor, requestedIn, lightFor,
  euro, notesFor, validMail, mailLink, uid, blank, normalize, goalState,
} = new Function(`${block[1]}\nreturn { ${names.join(', ')} };`)();

const cent = (euro) => Math.round(euro * 100);
// Beträge zeigt die App mit geschütztem Leerzeichen vor dem €-Zeichen. Für die Tests reicht ein normales.
const text = (s) => String(s).replace(/ /g, ' ');
const RANG = { go: 0, wait: 1, stop: 2 };

// Feste Zufallszahlen: Ein Fehler lässt sich so jederzeit genau wiederholen.
function zufall(seed) {
  return (n) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed % n;
  };
}

describe('Ampel', () => {
  const SPAR = cent(150);
  const farbe = (angefragt, gelb = 50, rot = 25) => lightFor(SPAR, cent(angefragt), gelb, rot).k;

  test('Beispiel 150 €: grün, solange weniger als 75 € angefragt sind', () => {
    assert.equal(farbe(0), 'go');
    assert.equal(farbe(74.99), 'go');
  });

  test('Beispiel 150 €: gelb ab 75 € angefragt (die Hälfte)', () => {
    assert.equal(farbe(75), 'wait');
    assert.equal(farbe(112.49), 'wait');
  });

  test('Beispiel 150 €: rot ab 112,50 € angefragt (nur noch 25 % übrig)', () => {
    assert.equal(farbe(112.5), 'stop');
    assert.equal(lightFor(SPAR, cent(112.5), 50, 25).why, 'low');
    assert.equal(farbe(150), 'stop');
  });

  test('rot mit Grund „zu viel“, wenn mehr angefragt ist als Spar-Geld da ist', () => {
    const L = lightFor(SPAR, cent(150.01), 50, 25);
    assert.equal(L.k, 'stop');
    assert.equal(L.why, 'over');
    assert.equal(L.rest, -1);
  });

  test('rot mit Grund „kein Spar-Geld“, wenn das Spar-Geld 0 € ist', () => {
    for (const spar of [0, cent(-50)]) {
      const L = lightFor(spar, 0, 50, 25);
      assert.equal(L.k, 'stop');
      assert.equal(L.why, 'none');
    }
  });

  test('eigene Grenzen aus den Einstellungen werden beachtet', () => {
    // Gelb bei 60 %, Rot bei 20 % Rest: bei 150 € gelb ab 60 € angefragt, rot ab 120 €.
    assert.equal(farbe(59.99, 60, 20), 'go');
    assert.equal(farbe(60, 60, 20), 'wait');
    assert.equal(farbe(119.99, 60, 20), 'wait');
    assert.equal(farbe(120, 60, 20), 'stop');
  });

  test('Rot-Grenze 0 %: rot erst, wenn alles angefragt ist', () => {
    assert.equal(farbe(149.99, 50, 0), 'wait');
    assert.equal(farbe(150, 50, 0), 'stop');
  });

  test('Betrag bis zur nächsten Farbe (wird vorgelesen)', () => {
    const gruen = lightFor(SPAR, cent(65), 50, 25);
    assert.equal(gruen.k, 'go');
    assert.equal(gruen.rest, cent(85));
    assert.equal(gruen.toNext, cent(10));
    const gelb = lightFor(SPAR, cent(75), 50, 25);
    assert.equal(gelb.k, 'wait');
    assert.equal(gelb.toNext, cent(37.5));
  });

  test('der Betrag bis zur nächsten Farbe stimmt immer auf den Cent', () => {
    const rnd = zufall(42);
    for (let i = 0; i < 20000; i++) {
      const spar = 1 + rnd(200000);
      const gelb = 1 + rnd(99);
      const rot = rnd(gelb);
      const angefragt = rnd(spar + 1);
      const L = lightFor(spar, angefragt, gelb, rot);
      if (L.k === 'stop') continue;
      const fall = `Spar-Geld ${spar}, angefragt ${angefragt}, Gelb ${gelb} %, Rot ${rot} %`;
      assert.ok(L.toNext >= 1, fall);
      assert.equal(lightFor(spar, angefragt + L.toNext - 1, gelb, rot).k, L.k, `1 Cent weniger: gleiche Farbe (${fall})`);
      assert.ok(RANG[lightFor(spar, angefragt + L.toNext, gelb, rot).k] > RANG[L.k], `genau der Betrag: neue Farbe (${fall})`);
    }
  });

  test('mehr anfragen macht die Ampel nie besser', () => {
    for (const spar of [1, 99, 8500, cent(150), 123457]) {
      for (const gelb of [1, 10, 33, 50, 75, 99]) {
        for (const rot of [0, 1, 25, 49, 98].filter((r) => r < gelb)) {
          let vorher = 0;
          const schritt = Math.max(1, Math.floor(spar / 997));
          for (let angefragt = 0; angefragt <= spar + 2; angefragt += schritt) {
            const rang = RANG[lightFor(spar, angefragt, gelb, rot).k];
            assert.ok(rang >= vorher, `Spar-Geld ${spar}, angefragt ${angefragt}, Gelb ${gelb} %, Rot ${rot} %`);
            vorher = rang;
          }
        }
      }
    }
  });
});

describe('Spar-Geld im Monat', () => {
  const alt = { from: '2026-10', cents: cent(150) };
  const neu = { from: '2026-12', cents: cent(200) };

  test('das Spar-Geld des Monats', () => {
    assert.equal(saveFor([alt, neu], '2026-11'), cent(150));
    assert.equal(saveFor([alt, neu], '2026-12'), cent(200));
  });

  test('ohne Spar-Geld: nichts', () => {
    assert.equal(saveFor([], '2026-12'), null);
    assert.equal(planFor([], '2026-12'), null);
  });

  test('Änderung gilt ab ihrem Monat, frühere Monate behalten den alten Betrag', () => {
    assert.equal(planFor([alt, neu], '2026-10'), alt);
    assert.equal(planFor([alt, neu], '2026-11'), alt);
    assert.equal(planFor([alt, neu], '2026-12'), neu);
    assert.equal(planFor([alt, neu], '2027-06'), neu);
  });

  test('vor dem ersten Eintrag gilt der erste Betrag', () => {
    assert.equal(planFor([alt, neu], '2025-01'), alt);
  });

  test('die Reihenfolge in den Daten ist egal', () => {
    assert.equal(planFor([neu, alt], '2026-11'), alt);
    assert.equal(planFor([neu, alt], '2026-12'), neu);
  });
});

describe('Anfragen im Monat', () => {
  const anfragen = [
    { id: 'a', date: '2026-11-30', cents: 6000 },
    { id: 'b', date: '2026-12-01', cents: 2000 },
    { id: 'c', date: '2026-12-31', cents: 1500 },
    { id: 'd', date: '2027-01-01', cents: 2500 },
  ];

  test('nur Anfragen aus diesem Monat zählen', () => {
    assert.equal(requestedIn(anfragen, '2026-12'), 3500);
    assert.equal(requestedIn(anfragen, '2026-06'), 0);
  });

  test('beim Ändern einer Anfrage zählt ihr alter Betrag nicht mit', () => {
    assert.equal(requestedIn(anfragen, '2026-12', 'b'), 1500);
  });
});

describe('Scheine', () => {
  test('es gibt Scheine zu 100, 50, 20, 10 und 5 €', () => {
    assert.deepEqual(NOTES, [10000, 5000, 2000, 1000, 500]);
  });

  test('ein Betrag wird in Scheine zerlegt', () => {
    assert.deepEqual(notesFor(cent(25)), { notes: [2000, 500], rest: 0 });
    assert.deepEqual(notesFor(cent(150)), { notes: [10000, 5000], rest: 0 });
    assert.deepEqual(notesFor(cent(185)), { notes: [10000, 5000, 2000, 1000, 500], rest: 0 });
    assert.deepEqual(notesFor(cent(40)), { notes: [2000, 2000], rest: 0 });
  });

  test('ohne Betrag: keine Scheine', () => {
    for (const c of [0, -500, undefined, null]) assert.deepEqual(notesFor(c), { notes: [], rest: 0 });
  });

  test('was nicht in Scheine passt, bleibt als Rest (alte Beträge wie 18,50 €)', () => {
    assert.deepEqual(notesFor(cent(18.5)), { notes: [1000, 500], rest: 350 });
    assert.deepEqual(notesFor(cent(3)), { notes: [], rest: 300 });
  });

  test('jeder 5-€-Betrag geht ohne Rest auf, mit so wenigen Scheinen wie möglich', () => {
    // Wenigste Scheine durch Ausprobieren aller Möglichkeiten (in 5-€-Schritten gerechnet).
    const werte = NOTES.map((n) => n / 500);
    const wenigste = [0];
    for (let b = 1; b <= 400; b++) wenigste[b] = Math.min(...werte.filter((w) => w <= b).map((w) => wenigste[b - w] + 1));
    for (let b = 0; b <= 400; b++) {
      const { notes, rest } = notesFor(b * 500);
      assert.equal(rest, 0, `${b * 5} €`);
      assert.equal(notes.reduce((a, n) => a + n, 0), b * 500, `${b * 5} €`);
      assert.equal(notes.length, wenigste[b], `${b * 5} € mit ${wenigste[b]} Scheinen`);
    }
  });
});

describe('Euro-Beträge anzeigen', () => {
  test('ganze Euro ohne Komma, sonst mit Cent', () => {
    assert.equal(text(euro(cent(150))), '150 €');
    assert.equal(text(euro(cent(84.5))), '84,50 €');
    assert.equal(text(euro(cent(1234.5))), '1.234,50 €');
    assert.equal(text(euro(cent(2000))), '2.000 €');
    assert.equal(text(euro(0)), '0 €');
    assert.equal(text(euro(undefined)), '0 €');
  });
});

describe('E-Mail-Adresse der Betreuung', () => {
  test('richtige Adressen werden erkannt', () => {
    for (const m of ['name@beispiel.de', 'max.muster+geld@web.de', ' betreuung@verein-xy.org ', 'a@b.co']) {
      assert.ok(validMail(m), m);
    }
  });

  test('falsche Adressen werden erkannt', () => {
    for (const m of ['', null, undefined, 'name', 'name@', '@web.de', 'name@web', 'name @web.de', 'na,me@web.de', 'a@b.de;c@d.de', 'name@@web.de']) {
      assert.ok(!validMail(m), String(m));
    }
  });
});

describe('Mail an die Betreuung', () => {
  const lies = (link) => {
    const url = new URL(link);
    return {
      an: decodeURIComponent(url.pathname),
      betreff: text(url.searchParams.get('subject')),
      zeilen: text(url.searchParams.get('body')).split('\r\n'),
    };
  };
  const anfrage = { to: 'betreuung@beispiel.de', name: 'Max Muster', cents: cent(25), note: 'Kleidung', save: cent(150), rest: cent(60) };

  test('Adresse, Betreff und Text sind fertig geschrieben', () => {
    const mail = lies(mailLink(anfrage));
    assert.equal(mail.an, 'betreuung@beispiel.de');
    assert.equal(mail.betreff, 'Geld-Anfrage von Max Muster: 25 Euro');
    assert.deepEqual(mail.zeilen, [
      'Hallo,',
      '',
      'ich brauche bitte 25 Euro von meinem Spar-Geld.',
      'Grund: Kleidung',
      '',
      'Danach habe ich diesen Monat noch 60 Euro von 150 Euro.',
      '',
      'Danke!',
      'Max Muster',
    ]);
  });

  test('nur einfache Zeichen im Link, sonst zeigt Yahoo Mail Zeichensalat', () => {
    const link = mailLink({ ...anfrage, name: 'Jörg Müller-Weiß', note: 'Geschenk für Oma', cents: cent(1234.5), save: cent(2000), rest: cent(765.5) });
    // %80 bis %FF wären Teile von Umlauten oder €-Zeichen.
    assert.ok(!/%[89A-F][0-9A-F]/i.test(link), link);
    assert.ok(/^[\x21-\x7e]+$/.test(link), 'nur einfache Zeichen');
    const mail = lies(link);
    assert.equal(mail.betreff, 'Geld-Anfrage von Joerg Mueller-Weiss: 1.234,50 Euro');
    assert.ok(mail.zeilen.includes('Grund: Geschenk fuer Oma'));
    assert.ok(mail.zeilen.includes('Danach habe ich diesen Monat noch 765,50 Euro von 2.000 Euro.'));
  });

  test('ohne Name und ohne Grund fehlen nur diese Teile', () => {
    const mail = lies(mailLink({ ...anfrage, name: '', note: '' }));
    assert.equal(mail.betreff, 'Geld-Anfrage: 25 Euro');
    assert.ok(!mail.zeilen.some((z) => z.startsWith('Grund')));
    assert.equal(mail.zeilen.at(-1), 'Danke!');
  });

  test('mehr angefragt als geplant steht in der Mail', () => {
    const mail = lies(mailLink({ ...anfrage, rest: cent(-10) }));
    assert.ok(mail.zeilen.includes('Damit habe ich diesen Monat 10 Euro mehr angefragt als geplant.'));
  });

  test('genau alles angefragt: „noch 0 Euro“, nicht „zu viel“', () => {
    const mail = lies(mailLink({ ...anfrage, rest: 0 }));
    assert.ok(mail.zeilen.includes('Danach habe ich diesen Monat noch 0 Euro von 150 Euro.'));
    assert.ok(!mail.zeilen.some((z) => z.includes('mehr angefragt')));
  });

  test('ohne Spar-Geld steht kein Rest in der Mail', () => {
    const mail = lies(mailLink({ ...anfrage, save: null, rest: null }));
    assert.ok(!mail.zeilen.some((z) => z.includes('Danach') || z.includes('geplant')));
  });

  test('Zeichen wie & ? # stören den Link nicht', () => {
    const link = mailLink({ ...anfrage, to: 'max+geld@web.de', name: 'Max & Co?', note: 'Kino #1 & Essen' });
    assert.ok(!/\s/.test(link), 'keine Leerzeichen oder Zeilenumbrüche im Link');
    const mail = lies(link);
    assert.equal(mail.an, 'max+geld@web.de');
    assert.equal(mail.betreff, 'Geld-Anfrage von Max & Co?: 25 Euro');
    assert.ok(mail.zeilen.includes('Grund: Kino #1 & Essen'));
  });
});

describe('Daten und Sicherung', () => {
  const gut = {
    v: 2,
    settings: { yellow: 60, red: 20, big: true, mail: 'betreuung@beispiel.de', name: 'Max Muster' },
    plans: [{ from: '2026-10', cents: 15000 }, { from: '2026-12', cents: 20000 }],
    requests: [{ id: 'a1', date: '2026-12-03', cents: 2500, note: 'Kleidung', t: 1796380000000 }],
    goal: { cents: 30000, note: 'Handy', from: '2026-10', base: 0 },
  };

  test('eine gute Sicherung kommt genau so wieder heraus', () => {
    assert.deepEqual(normalize(JSON.parse(JSON.stringify(gut))), gut);
  });

  test('leerer Anfang', () => {
    assert.deepEqual(blank(), { v: 2, settings: { yellow: 50, red: 25, big: false, mail: '', name: '' }, plans: [], requests: [], goal: null });
  });

  test('keine Sicherung: Fehler statt kaputter Daten', () => {
    for (const x of [null, 'Text', 42, {}, { plans: {}, requests: [] }, { plans: [], requests: 'x' }]) {
      assert.throws(() => normalize(x), String(JSON.stringify(x)));
    }
  });

  test('Beispiel-Zahlen aus Version 1 werden verworfen', () => {
    assert.deepEqual(normalize({ v: 1, demo: true, settings: {}, plans: [{ from: '2026-12' }], requests: [{ id: 'x', date: '2026-12-01', cents: 2200 }] }), blank());
  });

  test('eigene Daten aus Version 1: Anfragen und Ampel-Grenzen bleiben, das Spar-Geld wird neu eingetragen', () => {
    const v1 = {
      v: 1, demo: false, settings: { yellow: 60, red: 30, big: false },
      plans: [{ from: '2026-12', incomes: [{ cents: 95000 }], expenses: [], weekly: { cents: 6500, weekday: 1, mode: 'real' } }],
      requests: [{ id: 'r1', date: '2026-12-02', cents: 1850, note: 'Kino mit Freunden', t: 5 }],
    };
    const s = normalize(v1);
    assert.deepEqual(s.plans, []);
    assert.deepEqual(s.requests, [{ id: 'r1', date: '2026-12-02', cents: 1850, note: 'Kino mit Freunden', t: 5 }]);
    assert.equal(s.settings.yellow, 60);
    assert.equal(s.settings.red, 30);
    assert.equal(s.settings.mail, '');
  });

  test('falsche Werte werden aufgeräumt', () => {
    const s = normalize({
      settings: { yellow: 150, red: 20, mail: '  a@b.de  ', name: 'N'.repeat(99), big: 'ja' },
      plans: [{ from: '2026-12', cents: 1000 }, { from: '2026-12', cents: 2000 }, { from: 'Dezember', cents: 5 }, { from: '2026-11', cents: -5 }],
      requests: [
        { id: 'ok', date: '2026-12-01', cents: 500, note: '  Friseur  ' },
        { id: 'null', date: '2026-12-01', cents: 0 },
        { id: 'minus', date: '2026-12-01', cents: -500 },
        { id: 'datum', date: '1.12.2026', cents: 500 },
        null,
      ],
    });
    assert.equal(s.settings.yellow, 50, 'Gelb über 99 % geht nicht');
    assert.equal(s.settings.mail, 'a@b.de');
    assert.equal(s.settings.name.length, 40);
    assert.equal(s.settings.big, true);
    assert.deepEqual(s.plans, [{ from: '2026-11', cents: 0 }, { from: '2026-12', cents: 2000 }], 'pro Monat ein Betrag, nach Monat sortiert');
    assert.deepEqual(s.requests.map((r) => r.id), ['ok']);
    assert.equal(s.requests[0].note, 'Friseur');
  });

  test('Rot muss unter Gelb liegen, sonst gelten 50 % und 25 %', () => {
    const s = normalize({ settings: { yellow: 30, red: 40 }, plans: [], requests: [] });
    assert.deepEqual([s.settings.yellow, s.settings.red], [50, 25]);
  });

  test('neue Kennungen sind verschieden', () => {
    const ids = new Set(Array.from({ length: 1000 }, uid));
    assert.equal(ids.size, 1000);
  });
});

describe('Sparziel', () => {
  const plans = [{ from: '2026-10', cents: cent(100) }];
  const ziel = (mehr) => ({ cents: cent(200), note: 'Handy', from: '2026-10', base: 0, ...mehr });
  const anfrage = (date, euro) => ({ id: date, date, cents: cent(euro), note: '' });

  test('der laufende Monat zählt erst, wenn er vorbei ist', () => {
    const reqs = [anfrage('2026-10-31', 40)];
    const jetzt = goalState(ziel(), plans, reqs, '2026-10');
    assert.deepEqual([jetzt.saved, jetzt.pct, jetzt.open], [0, 0, cent(60)]);
    const danach = goalState(ziel(), plans, reqs, '2026-11');
    assert.deepEqual([danach.saved, danach.pct, danach.rest], [cent(60), 30, cent(140)]);
  });

  test('mehrere Monate, auch über den Jahreswechsel und wenn die App lange zu war', () => {
    const s = goalState(ziel(), plans, [anfrage('2026-11-05', 90), anfrage('2026-12-05', 80)], '2027-01');
    assert.deepEqual(s.months, [{ key: '2026-10', cents: cent(100) }, { key: '2026-11', cents: cent(10) }, { key: '2026-12', cents: cent(20) }]);
    assert.equal(s.saved, cent(130));
  });

  test('zu viel angefragt zieht nichts vom Ziel ab', () => {
    assert.equal(goalState(ziel(), plans, [anfrage('2026-11-05', 150)], '2026-12').saved, cent(100));
  });

  test('Monate vor dem ersten Spar-Geld zählen nicht', () => {
    assert.equal(goalState(ziel({ from: '2026-08' }), plans, [], '2026-11').saved, cent(100));
    assert.equal(goalState(ziel(), [], [], '2026-12').saved, 0);
  });

  test('geschafft erst beim vollen Betrag, vorher nie 100 %', () => {
    const fast = goalState(ziel({ base: cent(199.99) }), plans, [], '2026-10');
    assert.deepEqual([fast.done, fast.pct], [false, 99]);
    const ganz = goalState(ziel(), plans, [], '2026-12');
    assert.deepEqual([ganz.done, ganz.pct, ganz.rest], [true, 100, 0]);
  });

  test('Sicherung behält das Sparziel, kaputte Angaben fallen weg', () => {
    const laden = (goal) => normalize({ plans, requests: [], goal }).goal;
    assert.deepEqual(laden(ziel({ base: 500 })), ziel({ base: 500 }));
    assert.equal(laden(undefined), null, 'alte Daten ohne Sparziel');
    for (const g of [{}, 'x', ziel({ from: '2026-13' }), ziel({ cents: 0 }), ziel({ cents: 'x' })]) assert.equal(laden(g), null);
  });
});

describe('Monate und Datum', () => {
  test('Monat aus einem Datum', () => {
    assert.equal(keyOf('2026-12-04'), '2026-12');
  });

  test('vor und zurück blättern, auch über den Jahreswechsel', () => {
    assert.equal(shiftKey('2026-12', 1), '2027-01');
    assert.equal(shiftKey('2027-01', -1), '2026-12');
    assert.equal(shiftKey('2026-05', -17), '2024-12');
    assert.equal(shiftKey('2026-05', 24), '2028-05');
    assert.equal(shiftKey('2026-05', 0), '2026-05');
    assert.equal(pad2(7), '07');
  });

  test('„heute“ ist das Datum in Deutschland, nicht in UTC', () => {
    // 31.12.2026 um 23:30 Uhr UTC ist in Deutschland schon der 1. Januar 2027.
    const EchtesDatum = Date;
    const alteZone = process.env.TZ;
    process.env.TZ = 'Europe/Berlin';
    globalThis.Date = class extends EchtesDatum {
      constructor(...a) {
        super(...(a.length ? a : [EchtesDatum.UTC(2026, 11, 31, 23, 30)]));
      }
    };
    try {
      assert.equal(todayISO(), '2027-01-01');
    } finally {
      globalThis.Date = EchtesDatum;
      if (alteZone === undefined) delete process.env.TZ;
      else process.env.TZ = alteZone;
    }
  });
});
