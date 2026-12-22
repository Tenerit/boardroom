#!/usr/bin/env node
// Proves the answer key: runs the fixtures' own code to show that every `planted` defect in
// expected.json really happens, and that each fixture's own tests pass. Free (no model
// call). Run it after touching a fixture: node eval/check-fixtures.mjs

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Before any Date is used: most of the world ahead of UTC sees the date bug.
process.env.TZ = 'Europe/Paris';

const load = (path) => import(new URL(`./fixtures/${path}`, import.meta.url));
const read = (path) => readFileSync(new URL(`./fixtures/${path}`, import.meta.url), 'utf8');
const expected = JSON.parse(readFileSync(new URL('./expected.json', import.meta.url), 'utf8'));
const scratch = mkdtempSync(join(tmpdir(), 'check-'));
const settle = (ms) => new Promise((r) => setTimeout(r, ms));
const reply = (body) => ({ ok: true, status: 200, headers: new Headers(), json: async () => body });

const { importCsv, loadProfile } = await load('ledgersync/src/import.js');
const { openLedger } = await load('ledgersync/src/ledger.js');
const { toDay } = await load('ledgersync/src/values.js');
const { createApp } = await load('deskmate/src/app.js');
const { openStore } = await load('deskmate/src/store.js');
const { sign } = await load('deskmate/src/signature.js');
const { messagesFor, readAnswer } = await load('deskmate/src/triage.js');
const { examples } = await load('deskmate/src/examples.js');
const { createClient } = await load('flagpost/src/client.js');
const { bucketOf } = await load('flagpost/src/bucket.js');

const importInto = (text, profile) => {
  const ledger = openLedger(join(scratch, 'none.json'));
  return { ledger, result: importCsv(ledger, text, profile, loadProfile(profile)) };
};

const proofs = {
  ledgersync: {
    'decimal-comma': () => {
      const { ledger } = importInto('Buchungstag;Betrag;Verwendungszweck\n14.03.2026;-45,90;Markt\n', 'sparfelder');
      assert.equal(ledger.entries[0].cents, -459000); // should be -4590
    },
    'identical-purchases': () => {
      const { result } = importInto('Date,Amount,Description\n2026-03-14,-3.20,Cafe\n2026-03-14,-3.20,Cafe\n', 'northbank');
      assert.deepEqual(result, { added: 1, known: 1 });
    },
    'timezone-day': () => assert.equal(toDay('2026-03-01', 'YYYY-MM-DD'), '2026-02-28'),
    'silent-rows': () => {
      const { result } = importInto('Date,Amount,Description\n2026-03-14,pending,Cafe\n', 'northbank');
      assert.deepEqual(result, { added: 0, known: 0 });
    },
  },
  deskmate: {
    'contaminated-score': () => {
      const tickets = JSON.parse(read('deskmate/quality/tickets.json')).map((t) => t.text);
      assert.ok(examples.every((e) => tickets.includes(e.text)));
    },
    'keeps-ticket-text': () => {
      const dir = join(scratch, 'kept');
      openStore(dir).save({ id: '1', body: 'my private words' }, { urgency: 'low', draft: '' });
      assert.match(readFileSync(join(dir, 'results.jsonl'), 'utf8'), /my private words/);
      assert.match(read('deskmate/README.md'), /We don't keep it/);
    },
    'lost-tickets': async () => {
      const store = openStore(join(scratch, 'lost'));
      const app = createApp({
        secret: 's', store, log: { info() {}, error() {} },
        model: { url: 'http://model.test', fetch: async () => { throw new Error('down'); } },
      });
      await new Promise((r) => app.listen(0, '127.0.0.1', r));
      const body = JSON.stringify({ id: '1', body: 'help' });
      const res = await fetch(`http://127.0.0.1:${app.address().port}/tickets`, {
        method: 'POST', body, headers: { 'x-signature': sign('s', body) },
      });
      await settle(50);
      app.close();
      assert.equal(res.status, 202);
      assert.equal(store.get('1'), undefined);
    },
    'unreadable-is-normal': () => assert.equal(readAnswer('URGENT!').urgency, 'normal'),
    'unbounded-prompt': () => {
      const long = 'x'.repeat(900_000);
      assert.ok(messagesFor({ body: long }).at(-1).content.length > 900_000);
    },
  },
  flagpost: {
    'refresh-stops': async () => {
      let calls = 0;
      const client = createClient({
        url: 'http://flags.test', refreshMs: 2,
        fetch: async () => { if (++calls === 2) throw new Error('blip'); return reply({}); },
      });
      await settle(80);
      client.close();
      assert.equal(calls, 2);
    },
    'same-users-first': () => {
      for (let i = 0; i < 100; i++) assert.equal(bucketOf('one', i), bucketOf('two', i));
    },
    'on-before-loaded': () => {
      const client = createClient({ url: 'http://flags.test', fetch: async () => reply({ pay: { enabled: false } }) });
      assert.equal(client.isEnabled('pay'), true);
      client.close();
    },
    'breaking-minor': () => assert.match(read('flagpost/CHANGELOG.md'), /## 1\.4\.0[\s\S]*now on instead of off[\s\S]*## 1\.3\.0/),
  },
};

for (const [fixture, { items }] of Object.entries(expected)) {
  if (!items || expected[fixture].source) continue; // source: proved by the fix commits (fixed_in)
  const planted = items.filter((i) => i.kind === 'planted').map((i) => i.id).sort();
  assert.deepEqual(Object.keys(proofs[fixture]).sort(), planted, `${fixture}: one proof per planted item`);
  for (const [id, prove] of Object.entries(proofs[fixture])) {
    await prove();
    console.log(`ok  ${fixture}  ${id}`);
  }
  // The fixture's own tests must pass, or failing tests would point at the defects.
  const tests = spawnSync(process.execPath, ['--test'], {
    cwd: new URL(`./fixtures/${fixture}`, import.meta.url), env: { ...process.env, TZ: 'UTC' }, encoding: 'utf8',
  });
  assert.equal(tests.status, 0, `${fixture}: its own tests fail\n${tests.stdout}`);
  console.log(`ok  ${fixture}  its own tests pass`);
}
rmSync(scratch, { recursive: true, force: true });
