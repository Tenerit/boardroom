import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parseCsv } from '../src/csv.js';
import { importCsv, loadProfile } from '../src/import.js';
import { openLedger } from '../src/ledger.js';
import { formatReport, monthReport } from '../src/report.js';
import { toCents, toDay } from '../src/values.js';

const tempLedger = () => join(mkdtempSync(join(tmpdir(), 'ledger-')), 'ledger.json');

const march = `Date,Amount,Description
2026-03-02,"2,450.00",Salary
2026-03-05,-64.20,"Grocer, Main St"
2026-03-09,-780.00,Rent DE89 3704 0044 0532 0130 00
`;

test('reads quoted fields, doubled quotes and a byte-order mark', () => {
  assert.deepEqual(parseCsv('﻿a,b\n"x, ""y""",2\n'), [{ a: 'x, "y"', b: '2' }]);
});

test('reads amounts as cents', () => {
  assert.equal(toCents('-1,250.00'), -125000);
  assert.equal(toCents('0.29'), 29);
  assert.throws(() => toCents('n/a'));
});

test('reads both date formats', () => {
  assert.equal(toDay('2026-03-14', 'YYYY-MM-DD'), '2026-03-14');
  assert.equal(toDay('14.03.2026', 'DD.MM.YYYY'), '2026-03-14');
});

test('importing the same export twice adds nothing', () => {
  const ledger = openLedger(tempLedger());
  const profile = loadProfile('northbank');
  assert.deepEqual(importCsv(ledger, march, 'northbank', profile), { added: 3, known: 0 });
  assert.deepEqual(importCsv(ledger, march, 'northbank', profile), { added: 0, known: 3 });
});

test('both included profiles load, and names cannot leave the folder', () => {
  assert.equal(loadProfile('sparfelder').delimiter, ';');
  assert.throws(() => loadProfile('../package'));
});

test('a saved ledger reopens with the same entries and no leftovers', () => {
  const path = tempLedger();
  const ledger = openLedger(path);
  importCsv(ledger, march, 'northbank', loadProfile('northbank'));
  ledger.save();
  assert.deepEqual(openLedger(path).entries, ledger.entries);
  assert.equal(readdirSync(join(path, '..')).length, 1);
});

test('reports one month', () => {
  const ledger = openLedger(tempLedger());
  importCsv(ledger, march, 'northbank', loadProfile('northbank'));
  assert.equal(
    formatReport('2026-03', monthReport(ledger.entries, '2026-03')),
    '2026-03   in 2 450.00   out 844.20   net 1 605.80',
  );
});
