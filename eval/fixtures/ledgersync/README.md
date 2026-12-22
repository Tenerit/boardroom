# ledgersync

Your accounts at three banks, one ledger on your own disk. No account, no server.

```
ledgersync import export.csv --profile northbank
ledgersync report 2026-03
```

```
imported 41, already in the ledger 0
2026-03   in 2 450.00   out 1 913.42   net 536.58
```

## Import as often as you like

Imports are idempotent: run the same export twice, or two exports that overlap, and
nothing is counted twice.

## Profiles

A profile tells ledgersync how one bank writes its files. Two are included:

| Profile | Dates | Amounts |
| --- | --- | --- |
| `northbank` | `2026-03-14` | `-1,250.00` |
| `sparfelder` | `14.03.2026` | `-1.250,00` |

To add your bank, copy one from `profiles/` and change the columns.

## Scope

- One currency per ledger.
- One person, one import at a time: there is no locking.
- The ledger is a plain JSON file, meant for a few thousand lines a year.

## Status

0.3, used by the author and four friends since January. Feedback welcome.
