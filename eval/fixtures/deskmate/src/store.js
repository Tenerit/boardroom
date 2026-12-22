import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Results by ticket id, and by content so that a ticket sent twice is answered once.
export function openStore(dir) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'results.jsonl');
  const byId = new Map();
  const byContent = new Map();
  const contentOf = (t) => createHash('sha256').update(JSON.stringify([t.subject, t.body, t.thread])).digest('hex');

  const remember = (ticket, result) => {
    byId.set(ticket.id, result);
    byContent.set(contentOf(ticket), result);
  };
  if (existsSync(file)) {
    for (const line of readFileSync(file, 'utf8').split('\n').filter(Boolean)) {
      const { ticket, result } = JSON.parse(line);
      remember(ticket, result);
    }
  }

  return {
    get: (id) => byId.get(id),
    same: (ticket) => byContent.get(contentOf(ticket)),
    save(ticket, result) {
      remember(ticket, result);
      appendFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), ticket, result })}\n`);
    },
  };
}
