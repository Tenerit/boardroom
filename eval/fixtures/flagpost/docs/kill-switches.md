# Turning a feature off in production

Put the risky path behind a flag and leave the flag on:

```js
if (flags.isEnabled('card-payments', { id: user.id })) return payByCard(order);
return payByInvoice(order);
```

When something goes wrong, set `"enabled": false` in the rules. Every host has picked it up
within a minute, without a deploy.

Rehearse it once per quarter. Teams that only discover their switch during an incident tend
to discover it doesn't cover the path they need.
