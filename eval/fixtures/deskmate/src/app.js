import { createServer } from 'node:http';
import { isSigned } from './signature.js';
import { triage } from './triage.js';

const MAX_BODY = 1_000_000;

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export function createApp({ secret, store, model, log = console }) {
  if (!secret) throw new Error('HELPDESK_SECRET is required');

  const handle = async (ticket) => {
    const result = store.same(ticket) ?? (await triage(ticket, model));
    store.save(ticket, result);
    log.info(`ticket ${ticket.id}: ${result.urgency}, ${result.usage?.total_tokens ?? 0} tokens`);
  };

  return createServer(async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    const signature = req.headers['x-signature'];

    if (req.method === 'POST' && req.url === '/tickets') {
      const body = await readBody(req);
      if (body === null) return send(413, { error: 'too large' });
      if (!isSigned(secret, body, signature)) return send(401, { error: 'bad signature' });
      let ticket;
      try {
        ticket = JSON.parse(body);
      } catch {
        return send(400, { error: 'not JSON' });
      }
      if (!ticket?.id || !ticket.body) return send(400, { error: 'id and body are required' });

      send(202, { id: ticket.id });
      handle(ticket).catch((err) => log.error(`ticket ${ticket.id}: ${err.message}`));
      return;
    }

    const id = req.method === 'GET' && req.url.match(/^\/tickets\/([\w-]+)$/)?.[1];
    if (id) {
      if (!isSigned(secret, req.url, signature)) return send(401, { error: 'bad signature' });
      const result = store.get(id);
      return result ? send(200, { id, urgency: result.urgency, draft: result.draft }) : send(404, { error: 'unknown ticket' });
    }
    send(404, { error: 'not found' });
  });
}
