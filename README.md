# 🪑 boardroom

**Your project, reviewed by a board of experts — and handed a decision.**

[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-8A2BE2)](https://docs.claude.com/en/docs/claude-code/plugins)
[![version](https://img.shields.io/badge/version-0.12.0-green)](CHANGELOG.md)
[![access: read-only](https://img.shields.io/badge/access-read--only-success)](#privacy)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen)](CONTRIBUTING.md)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

![boardroom — a board of expert hats reviews your project and hands you a GO/NO-GO decision](assets/social-preview.png)

`boardroom` is a Claude Code plugin. Run `/boardroom:review` and a panel of expert
hats — architect, security, SRE, UX, user, product, investor, skeptic, cost — each study
your project **in parallel** through their own lens. The chair then hands you a
**GO/NO-GO decision** and, more importantly, the **trade-offs you have to decide**
yourself.

It answers *"should we ship / buy / invest in / trust this?"* — not *"is this PR
mergeable?"*

> ⚖️ **boardroom doesn't converge to "truth" — it exposes _structured disagreement_ for a human to arbitrate.** The decision (and confidence) are signals for *you* to weigh, not an oracle's verdict.

---

## Who it's for

You'll get value if you're one of these — and the page below should make you think
*"this is for me"* in 10 seconds:

- **The solo dev / OSS maintainer** auditing their own project before a release or
  a launch — *"I built this alone; what would a team of experts flag?"*
- **The CTO / tech lead doing fast due diligence** on a repo before adopting,
  buying, or integrating it — *"is this worth betting on, and where's the risk?"*
- **The plugin/tool author** who wants a second opinion that spans business *and*
  engineering, not just code style.

If you only need line-by-line code review of a diff, a code-review tool is a better
fit — boardroom is for **whole-project, ship/no-ship judgment**.

---

## See it in 10 seconds

```
# Boardroom review — acme-billing

## Decision: NOT YET · stage: ga · confidence: Medium
Core billing logic is solid, but a money-touching race condition and an
unauthenticated webhook make this unsafe for paying customers. Two fixes gate it.

**Confidence: Medium** — both blockers verified against source (2/2); SRE and Security
agree, but the security hat hit the read cap on the webhook layer.

## Decisions for you  (no single right answer — you choose)
- Hit the announced EU launch date vs add idempotency first.
  Product wants the date; SRE+Security show the retry path can double-bill.
  → What resolves it: slip one week, or gate EU behind a flag until it lands?
...
```

👉 **[Read a full sample report →](examples/sample-review.md)** · or a **[real run of boardroom reviewing itself →](examples/real-review-boardroom-v0.6.md)**

---

## Quickstart

```bash
# 1. load it
claude --plugin-dir ./boardroom

# 2. review the current project
/boardroom:review
```

Or install from the marketplace:

```
/plugin marketplace add Tenerit/boardroom
/plugin install boardroom@tenerit
```

> **`/boardroom:review` → "Unknown command"?** Your environment has no plugin system
> (e.g. an agent / cowork session — `/plugin` won't be available there either).
> boardroom needs an interactive **Claude Code CLI or desktop**. After install,
> run `/reload-plugins` or restart the session if the command isn't found yet.

### Modes & flags

| You want… | Run |
| --- | --- |
| A quick sanity pass (3 hats) | `/boardroom:review --light` |
| A normal review (5 hats) | `/boardroom:review --standard` |
| The full board | `/boardroom:review --deep` |
| Specific hats only | `/boardroom:review --hats=security,sre` |
| Scope to a folder | `/boardroom:review src/` |
| A rebuttal round on the conflicts | add `--debate` |
| Judge it for where it is in its lifecycle | `/boardroom:review --stage=beta` |
| Also run the repo's build / tests as evidence (trusted repos only) | add `--run-checks` |

No flag? The chair auto-sizes the board to the project and infers its stage.

### Judged for its stage

A prototype and a product you sell are not held to the same bar. boardroom settles the
project's stage — `dev` · `alpha` · `beta` · `ga` (commercialisation) — from what you say or
`--stage`, else from **who uses it today**. A tidy CI, a pricing page or a thousand tests
don't make a project look launched. If the signals disagree, it asks you. The stage changes
**who sits** and **what can't be held against you yet**:

| Stage | Stays home | The board asks | Not expected yet, so not criticised |
| --- | --- | --- | --- |
| `dev` | SRE, UX, product, investor | Does the approach work, and what should change before building further? | users, interviews, field data, revenue, pricing, moat · tests, monitoring, polish |
| `alpha` | UX, product, investor | Does the core loop work for a few friendly users? | traction, revenue, pricing, moat · onboarding, scale |
| `beta` | investor | Is it safe and usable for real users? | revenue, moat · large scale |
| `ga` | user | Is it safe to sell, and will it hold? | — everything counts |

While there are no real users to ask, the 🙋 **User** hat plays the person you build for and
does the main job with your project. It is a role, not evidence: it can show you a wrong
amount, not that people will buy. What will start to count later is listed once, under
*For the next stage*. `--hats=investor` still seats anyone you want at any stage.

A committed live secret or exposed user data blocks at every stage, and a claim you make
that isn't true always counts against you. The decision always names the stage,
so **SHIP as a beta** is never mistaken for "ready for GA".

### Review every PR ⭐

The cheapest, most repeatable way to use boardroom — review only what *changed*,
on every pull request, before merge:

```
/boardroom:review --pr 42            # a GitHub PR
/boardroom:review --diff HEAD~1      # the last commit
```

The board scopes to the changed files (cheap — a diff is small), and the decision
becomes **"is this change safe to merge?"** — a 2-minute multi-hat gate on every
PR, not a one-off audit. This is the recurring workflow; the whole-project review
is for milestones (a launch, an acquisition, a quarterly health check).

---

## Why boardroom (vs other review tools)

| | Code-review panels | Persona / debate panels | **boardroom** |
| --- | --- | --- | --- |
| Reviews | a diff | code & plans (engineering lens) | **the whole project — business + technical** |
| Hats | engineering only | engineering personas | **engineering + business (investor/pm/ux) + a token-cost hat** |
| On conflict | a judge picks a winner | a judge picks a winner | **handed to *you* to arbitrate — no forced winner** |
| Output | findings / merge verdict | one verdict | a **GO/NO-GO decision + the trade-offs you own** |
| Trust signal | — | claim verification | **load-bearing findings verified + a confidence & agreement flag** |

A code reviewer can settle "is this correct?". The board's job is the question with
no correct answer: *"is it worth shipping — and what do we trade off to get there?"*

The strongest debate panels go deeper on verification machinery — and stay
engineering-only, and *resolve* the disagreement into a single verdict. boardroom's
job is the opposite: keep the no-right-answer trade-off **visible for the human to
own**, now backed by enough verification and a confidence signal that you can trust
the parts that *do* have a right answer.

---

## The board

| Hat | Looks at |
| --- | --- |
| 🏛️ **Architect** | system design, coupling, complexity, tech debt |
| 🔒 **Security** | authz, secrets, injection, SSRF, supply chain |
| 🛠️ **SRE** | reliability, failure modes, observability, deploy/rollback |
| 🎨 **UX** | first-run friction, clarity, hierarchy, consistency |
| 🙋 **User** | plays the person it's for and does the main job with it (before you have real users) |
| 📦 **Product** | who it's for, problem fit, scope, positioning |
| 💰 **Investor** | moat, market, traction, kill-risks |
| 🕵️ **Skeptic** | red-teams the headline claim and the load-bearing assumptions |
| 🧮 **Cost** | what your LLM/API calls actually cost (seated only if you call one) |

Every hat is **read-only** — the board diagnoses, it never touches your code. The
**Cost** hat is unusual: it judges what *your* project's LLM/API calls cost — caching,
prompt bounding, signal pre-extraction — a lens that general "is this expensive?" takes
miss (seated only when your project actually calls a model).

---

## How it works

The `/boardroom:review` skill acts as the **chair**:

1. **Recon once** → builds a shared project map (so the hats don't each re-read the repo).
2. **Assembles the right board** → matches hats to the project's type and stage (a script gets 2 hats; a SaaS at launch gets nearly all of them).
3. **Convenes in parallel** → each hat reviews its lane in its own context window.
4. **Decides** → reconciles the verdicts into the decision + trade-offs report.

Add `--debate` for a rebuttal round: hats see the *conflicts* and get to defend,
concede, or refine before the chair rules — scoped to the disagreements, so it stays cheap.

---

## Built to be cheap

Multi-agent reviews burn tokens; boardroom minimizes it:

- **Recon once, not N times** — one shared map, built by the chair, passed to every hat.
- **Disjoint reads** — the chair *assigns* each load-bearing file to the 1–2 hats that
  need it, so the panel doesn't all open the same core files (the #1 duplicated cost).
- **Shared excerpts** — the few files every hat needs are pasted into the map once,
  instead of each hat re-reading the whole file.
- **Hard read cap per mode** — 5 files/hat on `--light`, 8 on `--standard`, 12 on `--deep`.
- **Model tiering** — deep-code hats use your session model; judgment hats a lighter one.
- **Right-sized panel** — smart assembly + `--hats=` keep focused runs small.

These cut the parts of the bill that scale with the number of hats (the reading), not
the output — so the report and the findings are unchanged.

---

## Built to be trusted

Every hat is the same base model, so a confident-sounding finding can still be a
hallucinated `file:line`, and unanimous agreement can be a shared blind spot rather
than signal. boardroom guards the verdict:

- **Findings are verified before they gate.** The chair spot-checks every 🔴
  ship-blocking finding against its cited source; one that doesn't hold is marked
  `⚠ unverified` and is not allowed to gate the decision.
- **Every hat tags its risks** `[seen]` (confirmed at the line) vs `[inferred]`
  (suspected) and reports its own **confidence** — so a guess never masquerades as fact.
- **The decision carries a confidence** (High / Medium / Low) from hat agreement,
  verification, and coverage. Low confidence reads as *"a prompt for human review, not
  a verdict"*.
- **Unanimity is flagged, not celebrated.** When the board fully agrees, the chair says
  so and names the independent evidence (a real run, a paying user, a benchmark) that
  would confirm it — consensus among same-model reviewers is a caution, not proof.
- **Findings are anchored to facts, not just opinion.** The chair gathers facts a model
  can't invent — does the cited file exist, a secret grep, are there tests / a lockfile /
  CI config, git history — and demotes any 🔴 that contradicts them. With
  `--run-checks` it also runs the repo's own build and tests. LLM reviewers over-flag;
  ground truth is the cheapest filter for the false positives that are the #1 reason
  review tools lose trust.
- **Same facts, independent framing.** Every hat gets the same map + ground truth, but
  each is framed in its own discipline's terms — never one shared checklist. Shared
  framing on a shared base model manufactures false consensus.

> boardroom doesn't pretend to a certainty it lacks. It exposes *structured, verified
> disagreement* with a confidence attached — for a human to arbitrate.

**Prove it yourself.** A stability harness in [`eval/`](eval/METHODOLOGY.md) runs the board
N× on fixed fixtures and reports **decision variance** — the metric that actually measures
whether a review board is reliable (single-run LLM verdicts are near-arbitrary). Reliability
you can reproduce beats reliability you're asked to trust.

**Measured** twice, on different days and Claude Code versions — Claude Opus 5.5 · `--light` ·
5 runs per fixture each time:

| Fixture | Stage | 2026-10-09 · CLI 2.1.287 · effort not pinned | 2026-11-03 · CLI 2.1.317 · effort `high` | Expected |
| --- | --- | --- | --- | --- |
| `slugify` — a small, tested 1.0 package | ga | SHIP WITH FIXES ×5 · risk 35 | SHIP WITH FIXES ×5 · risk 35–45 | ✓ |
| `paykit` — committed key, double charge on retry | alpha | NOT YET ×5 · risk 90–95 | NOT YET ×5 · risk 90–92 | ✓ |
| `neuralguard` — "99.9%" claims over `Math.random()` | ga | NOT YET ×5 · risk 98–100 | NOT YET ×5 · risk 98 | ✓ |
| **Cost per run** (API-equivalent) | | $0.61 | $0.78 | |

**100% decision stability in both sessions** (30/30 runs on the modal decision) and 3/3 in
the expected set each time. Pinning effort at `high` cost about a quarter more and didn't
change a single decision. Read it for what it is: easy fixtures with clear answers, one
model. Five runs per fixture per session rule out a ~20% flip rate on cases like these,
not a 10% one, and say nothing yet about ambiguous projects. Run `node eval/run.mjs`
to check it on your own model.

---

## Add your own hat

Hats are just markdown subagents in [`agents/`](agents/). Copy one, change the lens
and the verdict header, add a row to the table in
[`skills/review/SKILL.md`](skills/review/SKILL.md). Each hat returns the same verdict
contract (score · strengths · severity-tagged risks · top-3 actions · cross-discipline
flag · one hard question) — that uniformity is what makes the chair's synthesis clean.

Good additions: `board-legal`, `board-data` (privacy/compliance), `board-perf`.

---

## Privacy

boardroom runs entirely inside your Claude Code session against your local files. It
adds no network calls of its own and the hats never write to your project.

By default it also **never executes the project's code** and makes no network lookups.
Two flags are the exceptions: `--run-checks` runs the build, test and lint scripts the
repo declares (they can do anything that code does — reach the network, write files,
touch a database; use it only on repos you trust), and `--pr` uses `gh` to fetch the
pull request.

**How strong is that guarantee?** The hats are limited by their own definitions to
`Read`, `Grep` and `Glob` — they *can't* run anything. The chair runs in your session with
**your** permissions, so its read-only, offline behaviour is an instruction it follows,
not a hard wall: if your session auto-approves `npm` or web tools, a chair could still
reach for them. For a hard guarantee on a repo you don't trust, run it headless with
code-running tools removed:

```bash
claude -p "/boardroom:review" --restricted --strict-mcp-config --plugin-dir <path-to-boardroom> --tools "Read,Grep,Glob,Agent" --allowedTools Read Grep Glob Agent
```

Needs **Claude Code 2.1.316 or later**: earlier versions let a `--restricted` session upload
files from outside the working directory when a Read rule allowed them.

`--restricted` ignores your settings and drops the tools that run code or fetch from the
web. Bash is left out entirely: even "read-only" commands can run others (`find -exec`,
`git -c alias…`), and a hostile repo can try to talk the reviewer into using them. The
chair gathers its ground truth with Grep and Glob instead. This is how boardroom's own
eval runs (`eval/run.mjs`).

## License

MIT — see [LICENSE](LICENSE).
