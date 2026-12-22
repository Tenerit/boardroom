import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.js';
import { askModel } from '../src/model.js';
import { isSigned, sign } from '../src/signature.js';
import { openStore } from '../src/store.js';
import { messagesFor, readAnswer } from '../src/triage.js';

const secret = 'test-secret';
const answer = (content) => ({
  ok: true,
  status: 200,
  json: async () => ({ choices: [{ message: { content } }], usage: { total_tokens: 310 } }),
});

let calls = 0;
let app;
let base;

before(async () => {
  app = createApp({
    secret,
    store: openStore(mkdtempSync(join(tmpdir(), 'deskmate-'))),
    model: {
      url: 'http://model.test',
      name: 'm',
      key: 'k',
      fetch: async () => {
        calls++;
        return answer('{"urgency":"urgent","draft":"We are on it."}');
      },
    },
    log: { info() {}, error() {} },
  });
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
});
after(() => app.close());

const post = (ticket, signature) => {
  const body = JSON.stringify(ticket);
  return fetch(`${base}/tickets`, { method: 'POST', body, headers: { 'x-signature': signature ?? sign(secret, body) } });
};
const read = (id) => fetch(`${base}/tickets/${id}`, { headers: { 'x-signature': sign(secret, `/tickets/${id}`) } });
const settle = () => new Promise((r) => setTimeout(r, 30));

test('a signed ticket is sorted and drafted', async () => {
  assert.equal((await post({ id: 't1', body: 'The site is down' })).status, 202);
  await settle();
  assert.deepEqual(await (await read('t1')).json(), { id: 't1', urgency: 'urgent', draft: 'We are on it.' });
});

test('the same ticket sent twice costs one call', async () => {
  const earlier = calls;
  await post({ id: 't2', body: 'Same words' });
  await settle();
  await post({ id: 't3', body: 'Same words' });
  await settle();
  assert.equal(calls, earlier + 1);
});

test('unsigned requests are refused, reads included', async () => {
  assert.equal((await post({ id: 't4', body: 'hello' }, 'nope')).status, 401);
  assert.equal((await fetch(`${base}/tickets/t1`)).status, 401);
});

test('signatures', () => {
  assert.ok(isSigned(secret, 'a', sign(secret, 'a')));
  assert.ok(!isSigned(secret, 'b', sign(secret, 'a')));
  assert.ok(!isSigned(secret, 'a', undefined));
});

test('reads an answer wrapped in prose', () => {
  assert.equal(readAnswer('Sure: {"urgency":"low","draft":"Hi"} Anything else?').urgency, 'low');
});

test('the ticket goes last, inside its own tag', () => {
  assert.match(messagesFor({ subject: 'Help', body: 'It broke' }).at(-1).content, /^<ticket>Help\n\nIt broke<\/ticket>$/);
});

test('retries when the provider is busy, not when it refuses', async () => {
  const replies = [{ ok: false, status: 429 }, answer('ok')];
  const model = { url: 'http://model.test', name: 'm', key: 'k', pauseMs: 1 };
  assert.equal((await askModel([], { ...model, fetch: async () => replies.shift() })).text, 'ok');
  let tries = 0;
  await assert.rejects(askModel([], { ...model, fetch: async () => { tries++; return { ok: false, status: 401 }; } }));
  assert.equal(tries, 1);
});
