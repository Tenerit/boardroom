# Contributing to boardroom

Thanks for helping! boardroom is small and made of plain markdown — adding value
is mostly writing a good prompt, not code.

## Develop locally

```bash
claude --plugin-dir ./boardroom    # load the plugin
/boardroom:review                  # try it on any project
/reload-plugins                    # pick up edits without restarting
```

Validate before opening a PR (the marketplace review runs the same check):

```bash
claude plugin validate ./boardroom
```

## Repo layout

```
boardroom/
├── .claude-plugin/
│   ├── plugin.json        # plugin manifest
│   └── marketplace.json   # lets the repo be added as a marketplace
├── agents/                # board-reviewer.md (the default) + one subagent per hat
├── skills/review/SKILL.md # the chair: recon → stage and lenses → reviewer → verify → decide
├── examples/              # sample reports
├── CHANGELOG.md
└── README.md
```

## Add a new hat

1. Copy an existing `agents/board-*.md` to `agents/board-<role>.md`.
2. Change the role, the lens bullets, and the verdict header.
3. Keep the **verdict contract** identical in shape — this is what lets the chair
   reconcile every hat cleanly:
   ```
   ## <Role> verdict
   **Score:** X/10 — <one line>
   **Strengths:** …
   **Risks:** <🔴/🟡/🟢 + file:line; tag each [seen] or [inferred]>
   **Top 3 actions:** <ordered; a concrete time estimate each — ~30 min, ~2 h, ~half a day>
   **Key assumption:** <the one assumption your top risk rests on>
   **Confidence:** <High / Medium / Low, given what you could read>
   **Cross-discipline flag:** <trade-off with another discipline, or "none">
   **Hard question for the team:** …
   ```
   Also carry the shared **How to work** block (assigned files only, the
   `[seen]`/`[inferred]` rule, independent scoring, "say unknown, don't guess") — copy it
   from any existing hat — and add one line saying what your lens looks for at each
   **stage** (dev / alpha / beta / ga). These feed the chair's verification, confidence
   and stage calibration.
4. Add a row to the lens table **and** to the type and stage tables in
   `skills/review/SKILL.md`: the default reviewer gets the new lens, `--hats` the new hat.
5. Keep hats **read-only** (`tools: Read, Grep, Glob`) — the board never edits code.

Changing the default review? Measure it first, with the rule written down before the run:
see [Board vs one Claude](eval/METHODOLOGY.md#board-vs-one-claude).

## Prompt-writing guidelines

- Be specific about the lens; demand `file:line` evidence, not vibes.
- Tell the hat to navigate by the chair's file map (don't re-walk the repo).
- Pick `model: inherit` for deep-code hats, `model: sonnet` for judgment hats.

## Conventions

- Conventional Commit messages (`feat:`, `fix:`, `docs:`, `chore:`…).
- Bump `version` in both `plugin.json` and `marketplace.json`, and add a
  `CHANGELOG.md` entry.
