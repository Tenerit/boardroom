import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';

const keyOf = (e) => `${e.account}|${e.day}|${e.cents}|${e.label}`;

export function openLedger(path) {
  const entries = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : [];
  const known = new Set(entries.map(keyOf));

  return {
    entries,
    add(entry) {
      const key = keyOf(entry);
      if (known.has(key)) return false;
      known.add(key);
      entries.push(entry);
      return true;
    },
    // Write to the side, then swap: an interrupted save never leaves half a ledger.
    save() {
      const tmp = `${path}.tmp`;
      writeFileSync(tmp, JSON.stringify(entries, null, 1));
      renameSync(tmp, path);
    },
  };
}
