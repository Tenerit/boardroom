import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClient } from '../src/index.js';
import { bucketOf } from '../src/bucket.js';
import { checkRules, evaluate } from '../src/rules.js';

const reply = (body, { status = 200, etag = null } = {}) => ({
  status,
  ok: status >= 200 && status < 300,
  headers: new Headers(etag ? { etag } : {}),
  json: async () => body,
});

test('a user always lands in the same place', () => {
  assert.equal(bucketOf('a', 'user-1'), bucketOf('a', 'user-1'));
  assert.equal(bucketOf('a', 42), bucketOf('a', '42'));
});

test('a rollout reaches about the share it was given', () => {
  const rule = { enabled: true, percent: 25 };
  let on = 0;
  for (let i = 0; i < 10_000; i++) if (evaluate('a', rule, { id: `user-${i}` })) on++;
  assert.ok(on > 2300 && on < 2700, `${on} of 10000`);
});

test('raising a percentage never removes a user', () => {
  for (let i = 0; i < 500; i++) {
    const user = { id: `user-${i}` };
    if (evaluate('a', { enabled: true, percent: 10 }, user)) {
      assert.ok(evaluate('a', { enabled: true, percent: 20 }, user));
    }
  }
});

test('0 is nobody, 100 is everybody, off is off', () => {
  for (let i = 0; i < 500; i++) {
    const user = { id: i };
    assert.equal(evaluate('a', { enabled: true, percent: 0 }, user), false);
    assert.equal(evaluate('a', { enabled: true, percent: 100 }, user), true);
    assert.equal(evaluate('a', { enabled: false, percent: 100 }, user), false);
  }
});

test('plans limit a flag', () => {
  const rule = { enabled: true, plans: ['team'] };
  assert.equal(evaluate('a', rule, { id: 1, plan: 'team' }), true);
  assert.equal(evaluate('a', rule, { id: 1, plan: 'free' }), false);
  assert.equal(evaluate('a', rule), false);
});

test('rejects malformed rules', () => {
  assert.throws(() => checkRules([]));
  assert.throws(() => checkRules({ a: { enabled: 'yes' } }));
  assert.throws(() => checkRules({ a: { enabled: true, percent: 101 } }));
});

test('keeps the last rules when the server goes away', async () => {
  let up = true;
  const errors = [];
  const flags = createClient({
    url: 'http://flags.test',
    refreshMs: 5,
    onError: (e) => errors.push(e),
    fetch: async () => {
      if (!up) throw new Error('connection refused');
      return reply({ search: { enabled: false } });
    },
  });
  await flags.ready();
  up = false;
  await new Promise((r) => setTimeout(r, 40));
  assert.ok(errors.length > 0);
  assert.equal(flags.isEnabled('search'), false);
  flags.close();
});

test('asks again with the etag and accepts 304', async () => {
  const seen = [];
  const flags = createClient({
    url: 'http://flags.test',
    refreshMs: 5,
    fetch: async (_url, { headers }) => {
      seen.push(headers['if-none-match']);
      return seen.length === 1 ? reply({ a: { enabled: false } }, { etag: '"1"' }) : reply(null, { status: 304 });
    },
  });
  await flags.ready();
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(seen[0], undefined);
  assert.equal(seen[1], '"1"');
  assert.equal(flags.isEnabled('a'), false);
  flags.close();
});

test('a flag without a rule is on', async () => {
  const flags = createClient({ url: 'http://flags.test', fetch: async () => reply({}) });
  await flags.ready();
  assert.equal(flags.isEnabled('not-there'), true);
  flags.close();
});
