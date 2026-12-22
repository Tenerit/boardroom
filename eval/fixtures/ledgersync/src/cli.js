#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { importCsv, loadProfile } from './import.js';
import { openLedger } from './ledger.js';
import { formatReport, monthReport } from './report.js';

const usage = `usage:
  ledgersync import <file.csv> --profile <name> [--ledger ledger.json]
  ledgersync report <YYYY-MM> [--ledger ledger.json]`;

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      profile: { type: 'string' },
      ledger: { type: 'string', default: 'ledger.json' },
    },
  });
  const [command, target] = positionals;
  const ledger = openLedger(values.ledger);

  if (command === 'import' && target && values.profile) {
    const profile = loadProfile(values.profile);
    const { added, known } = importCsv(ledger, readFileSync(target, 'utf8'), values.profile, profile);
    ledger.save();
    console.log(`imported ${added}, already in the ledger ${known}`);
  } else if (command === 'report' && /^\d{4}-\d{2}$/.test(target ?? '')) {
    console.log(formatReport(target, monthReport(ledger.entries, target)));
  } else {
    console.error(usage);
    process.exitCode = 2;
  }
} catch (err) {
  console.error(`ledgersync: ${err.message}`);
  process.exitCode = 1;
}
