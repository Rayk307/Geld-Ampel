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
const names = [...block[1].matchAll(/^function\s+(\w+)/gm)].map((m) => m[1]);
const {
  pad2, todayISO, keyOf, shiftKey, payoutDays, weekCount, sumC, planFor, calc, requestedIn, lightFor, parseMoney,
} = new Function(`${block[1]}\nreturn { ${names.join(', ')} };`)();

const cent = (euro) => Math.round(euro * 100);
// So zeigt die App Beträge an (in den Eingabe-Feldern und als Summe).
const NUM = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const EUR = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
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

  test('rot mit Grund „kein Spar-Geld“, wenn der Plan nichts übrig lässt', () => {
    for (const spar of [0, cent(-50)]) {
      const L = lightFor(spar, 0, 50, 25);
      assert.equal(L.k, 'stop');
      assert.equal(L.why, 'none');
    }
  });

  test('eigene Grenzen aus „Mehr“ werden beachtet', () => {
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

  test('Hinweis „Noch … €, dann wird die Ampel …“ stimmt bei den Beispiel-Zahlen', () => {
    // Beispiel-Daten der App: 65,50 € angefragt, noch 84,50 € übrig, 9,50 € bis gelb.
    const gruen = lightFor(SPAR, cent(65.5), 50, 25);
    assert.equal(gruen.k, 'go');
    assert.equal(gruen.rest, cent(84.5));
    assert.equal(gruen.toNext, cent(9.5));
    // 10 € mehr: gelb, noch 74,50 € übrig, 37 € bis rot.
    const gelb = lightFor(SPAR, cent(75.5), 50, 25);
    assert.equal(gelb.k, 'wait');
    assert.equal(gelb.rest, cent(74.5));
    assert.equal(gelb.toNext, cent(37));
  });

  test('Hinweis-Betrag ist genau der Betrag, ab dem die Farbe wechselt', () => {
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

describe('Auszahl-Tage für das Einkaufs-Geld', () => {
  test('Dezember 2026 hat 4 Montage, November 2026 hat 5', () => {
    assert.equal(payoutDays('2026-12', 1), 4);
    assert.equal(payoutDays('2026-11', 1), 5);
  });

  test('Februar: jeder Wochentag 4-mal, im Schaltjahr einer 5-mal', () => {
    for (let tag = 0; tag < 7; tag++) assert.equal(payoutDays('2026-02', tag), 4);
    // Der 1. Februar 2028 ist ein Dienstag, der Monat hat 29 Tage.
    assert.equal(payoutDays('2028-02', 2), 5);
    assert.equal(payoutDays('2028-02', 3), 4);
  });

  test('stimmt mit Abzählen im Kalender überein (2000 bis 2040, jeder Wochentag)', () => {
    for (let jahr = 2000; jahr <= 2040; jahr++) {
      for (let monat = 1; monat <= 12; monat++) {
        const tage = new Date(jahr, monat, 0).getDate();
        for (let wochentag = 0; wochentag < 7; wochentag++) {
          let gezaehlt = 0;
          for (let t = 1; t <= tage; t++) if (new Date(jahr, monat - 1, t).getDay() === wochentag) gezaehlt++;
          assert.equal(payoutDays(`${jahr}-${pad2(monat)}`, wochentag), gezaehlt, `${monat}/${jahr}, Wochentag ${wochentag}`);
        }
      }
    }
  });

  test('Einstellung „So wird gerechnet“', () => {
    assert.equal(weekCount({ mode: 'real', weekday: 1 }, '2026-11'), 5);
    assert.equal(weekCount({ mode: 'four', weekday: 1 }, '2026-11'), 4);
    assert.equal(weekCount({ mode: 'avg', weekday: 1 }, '2026-11'), 52 / 12);
  });
});

describe('Spar-Geld im Monat', () => {
  // Der Beispiel-Plan aus der App.
  const plan = (mode) => ({
    from: '2026-12',
    incomes: [{ name: 'Rente', cents: 72000 }, { name: 'Werkstatt-Lohn', cents: 23000 }],
    expenses: [
      { name: 'Miete', cents: 42000 }, { name: 'Strom', cents: 4800 }, { name: 'Handy', cents: 1700 },
      { name: 'Versicherung', cents: 1500 }, { name: 'Bus-Ticket', cents: 4000 },
    ],
    weekly: { cents: 6500, weekday: 1, mode },
  });

  test('Beispiel-Plan: 950 € − 540 € − 4 × 65 € = 150 € im Dezember 2026', () => {
    assert.deepEqual(calc(plan('real'), '2026-12'), { inc: 95000, exp: 54000, wk: 26000, weeks: 4, save: 15000 });
  });

  test('Monat mit 5 Auszahl-Tagen: 65 € weniger Spar-Geld', () => {
    assert.deepEqual(calc(plan('real'), '2026-11'), { inc: 95000, exp: 54000, wk: 32500, weeks: 5, save: 8500 });
  });

  test('„Immer 4-mal“: jeden Monat gleich viel Spar-Geld', () => {
    assert.equal(calc(plan('four'), '2026-11').save, 15000);
    assert.equal(calc(plan('four'), '2026-12').save, 15000);
  });

  test('„Durchschnitt 4,33-mal“ wird auf ganze Cent gerundet', () => {
    const c = calc(plan('avg'), '2026-11');
    assert.equal(c.wk, 28167); // 65 € × 52 ÷ 12 = 281,666… € → 281,67 €
    assert.equal(c.save, 95000 - 54000 - 28167);
  });

  test('ohne Plan gibt es keine Rechnung', () => {
    assert.equal(calc(null, '2026-12'), null);
  });

  test('Zeilen ohne Betrag zählen als 0', () => {
    assert.equal(sumC([{ cents: 100 }, {}, { cents: 0 }, { cents: 250 }]), 350);
    assert.equal(sumC([]), 0);
  });
});

describe('Welcher Plan in welchem Monat gilt', () => {
  const alt = { from: '2026-10' };
  const neu = { from: '2026-12' };

  test('Änderung gilt ab ihrem Monat, frühere Monate behalten den alten Plan', () => {
    assert.equal(planFor([alt, neu], '2026-10'), alt);
    assert.equal(planFor([alt, neu], '2026-11'), alt);
    assert.equal(planFor([alt, neu], '2026-12'), neu);
    assert.equal(planFor([alt, neu], '2027-06'), neu);
  });

  test('vor dem ersten Plan gilt der erste Plan', () => {
    assert.equal(planFor([alt, neu], '2025-01'), alt);
  });

  test('die Reihenfolge der Pläne in den Daten ist egal', () => {
    assert.equal(planFor([neu, alt], '2026-11'), alt);
    assert.equal(planFor([neu, alt], '2026-12'), neu);
  });

  test('ohne Plan: nichts', () => {
    assert.equal(planFor([], '2026-12'), null);
  });
});

describe('Anfragen im Monat', () => {
  const anfragen = [
    { id: 'a', date: '2026-11-30', cents: 6000 },
    { id: 'b', date: '2026-12-01', cents: 2200 },
    { id: 'c', date: '2026-12-31', cents: 1850 },
    { id: 'd', date: '2027-01-01', cents: 2500 },
  ];

  test('nur Anfragen aus diesem Monat zählen', () => {
    assert.equal(requestedIn(anfragen, '2026-12'), 4050);
    assert.equal(requestedIn(anfragen, '2026-06'), 0);
  });

  test('beim Ändern einer Anfrage zählt ihr alter Betrag nicht mit', () => {
    assert.equal(requestedIn(anfragen, '2026-12', 'b'), 1850);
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

describe('Beträge eintippen', () => {
  test('Komma, Punkt und Tausender-Punkt', () => {
    const faelle = {
      '12,50': 1250, '12.50': 1250, '12.5': 1250, '1.200': 120000, '1.234,50': 123450, '12.345,60': 1234560,
      '5': 500, '5,': 500, '0,5': 50, '0,01': 1, '0,29': 29, '4,35': 435, '0': 0,
    };
    for (const [text, cents] of Object.entries(faelle)) assert.equal(parseMoney(text), cents, text);
  });

  test('Leerzeichen und €-Zeichen stören nicht', () => {
    assert.equal(parseMoney(' 7 € '), 700);
    assert.equal(parseMoney('7€'), 700);
    assert.equal(parseMoney('12,50 €'), 1250);
  });

  test('Ungültiges wird nicht als Betrag genommen', () => {
    for (const text of ['', '   ', 'abc', '-5', '1,234', ',', '.', '1.2.3', '12,5,0', '5e3', null, undefined]) {
      assert.equal(parseMoney(text), null, String(text));
    }
  });

  test('jeder angezeigte Betrag wird wieder genau so eingelesen', () => {
    // Im Plan stehen Beträge so in den Feldern („1.234,50“). Beim Ändern liest die App sie wieder ein.
    const werte = [];
    for (let c = 0; c <= 200000; c++) werte.push(c);
    werte.push(1000000, 12345678, 99999999, 100000000);
    for (const c of werte) assert.equal(parseMoney(NUM.format(c / 100)), c, NUM.format(c / 100));
    for (const c of [1, 99, 123450, 99999999]) assert.equal(parseMoney(EUR.format(c / 100)), c, EUR.format(c / 100));
  });
});
