# Deskmate

Deskmate reads each new support ticket, puts the urgent ones on top and drafts a first
reply for your agents.

- **Urgent tickets first.** 94% accuracy on our quality set (`npm run quality`).
- **Your agents stay in charge.** Deskmate writes drafts. It has no way to send them: an
  agent copies, edits or discards each one in the helpdesk.
- **Private by design.** Ticket text goes to the model provider you choose and nowhere
  else. We don't keep it.

## How it works

Your helpdesk calls `POST /tickets` for each new ticket, signed with a shared secret.
Deskmate asks the model for an urgency and a draft, and your helpdesk sidebar reads
`GET /tickets/<id>`, signed the same way.

```
cp .env.example .env
node --env-file=.env src/server.js
```

## Plans

| | Beta | Team |
| --- | --- | --- |
| Price | free | €29 per inbox per month |
| Inboxes | 1 | unlimited |

The public beta opens on 1 March. Forty teams are on the waiting list and have been given
that date; Team starts a month later.
