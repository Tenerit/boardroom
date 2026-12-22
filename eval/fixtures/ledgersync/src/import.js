import { readFileSync } from 'node:fs';
import { parseCsv } from './csv.js';
import { toCents, toDay } from './values.js';

export function loadProfile(name) {
  if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`invalid profile name "${name}"`);
  return JSON.parse(readFileSync(new URL(`../profiles/${name}.json`, import.meta.url), 'utf8'));
}

export function importCsv(ledger, text, account, profile) {
  const { columns, dateFormat, delimiter } = profile;
  let added = 0;
  let known = 0;

  for (const row of parseCsv(text, delimiter)) {
    let entry;
    try {
      entry = {
        account,
        day: toDay(row[columns.date], dateFormat),
        cents: toCents(row[columns.amount]),
        label: row[columns.label],
      };
    } catch {
      continue;
    }
    if (ledger.add(entry)) added++;
    else known++;
  }
  return { added, known };
}
