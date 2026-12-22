# flagpost-client

Feature flags for Node services. Rules are downloaded from your flagpost server and
evaluated in process, so a check costs microseconds and never waits for the network.

```js
import { createClient } from 'flagpost-client';

const flags = createClient({ url: 'https://flags.internal/rules.json' });
await flags.ready();

if (flags.isEnabled('new-checkout', { id: user.id, plan: user.plan })) {
  // …
}
```

## What you can rely on

- **Sticky rollouts.** A user keeps the same answer for a flag on every host and after
  every restart. Raising 10% to 20% only adds users.
- **Independent rollouts.** Being in the first 10% of one flag says nothing about the next.
- **Outages don't change answers.** If the flag server goes away, the last rules it sent
  stay in force until it is back.
- **Rules refresh every 30 seconds**, spread out so hosts don't all ask at once.

## Options

| Option | Default | |
| --- | --- | --- |
| `url` | — | where the rules are |
| `refreshMs` | `30000` | time between refreshes |
| `timeoutMs` | `3000` | per request |
| `onError` | silent | called with every refresh error |

`close()` stops refreshing. See [docs/kill-switches.md](docs/kill-switches.md) to turn a
feature off in production.
