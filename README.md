# 🪑 boardroom

**An independent reviewer for your whole project — and a decision for its stage.**

[![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-8A2BE2)](https://docs.claude.com/en/docs/claude-code/plugins)
[![version](https://img.shields.io/badge/version-0.13.0-green)](CHANGELOG.md)
[![access: read-only](https://img.shields.io/badge/access-read--only-success)](#privacy)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen)](CONTRIBUTING.md)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

![boardroom — an independent reviewer reads your whole project and hands you a GO/NO-GO decision](assets/social-preview.png)

`boardroom` is a Claude Code plugin. Run `/boardroom:review`: Claude reads the whole project with
a fresh eye, engineering and business, and follows the main job from end to end. It checks
every serious claim against your source, then hands you a
**GO/NO-GO decision** calibrated to your project's stage, what to fix first, and the
**trade-offs you have to decide** yourself.

It answers *"should we ship / buy / invest in / trust this?"* — not *"is this PR
mergeable?"*

> ⚖️ **The decision and its confidence are signals for *you* to weigh, not an oracle's verdict.** Want the disagreement between disciplines laid out? `--hats` convenes a panel of nine specialists.

---

## Who it's for

You'll get value if you're one of these — and the page below should make you think
*"this is for me"* in 10 seconds:

- **The solo dev / OSS maintainer** auditing their own project before a release or
  a launch — *"I built this alone; what would someone who didn't build it see?"*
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

**Confidence: Medium** — both blockers verified against source (2/2); nothing was run.

**Run this first:** send the same charge twice with the gateway timing out in between.

## Decisions for you  (no single right answer — you choose)
- Hit the announced EU launch date vs add idempotency first.
  The date assumes retries are rare; the code shows one retry can double-bill.
  → What resolves it: slip one week, or gate EU behind a flag until it lands?
...
```

👉 **[Read a full sample report →](examples/sample-review.md)** · or a **[real run of boardroom reviewing itself →](examples/real-review-boardroom-v0.6.md)** (both from the panel, now `--hats`)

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
| A review: one independent reviewer | `/boardroom:review` |
| Four searches (main job, boundaries, data, lifecycle), at any size | `/boardroom:review --deep` |
| A panel of every hat that applies | `/boardroom:review --hats` |
| Specific hats only | `/boardroom:review --hats=security,sre` |
| A rebuttal round between the hats | add `--debate` to `--hats` |
| Scope to a folder | `/boardroom:review src/` |
| Judge it for where it is in its lifecycle | `/boardroom:review --stage=beta` |
| Also run the repo's build / tests as evidence (trusted repos only) | add `--run-checks` |
| Prove or drop each suspicion by running the project in a throwaway copy (your own code only) | add `--probe` |

`--light` and `--standard`, the small panels before 0.13, now run the default review.

### Why one reviewer, not a panel

Because we measured it. Before 0.13 boardroom always convened a panel. On 2026-12-17 we ran it
against a single Claude asked the same question, with the verdict rule written down first:

| | Panel | One Claude |
| --- | --- | --- |
| Three small projects, 13 planted defects | 12 found · $1.03 a run (3 hats) | 12 found · $0.34 a run |
| One large project, 24 real defects its author later fixed | 6 found · $5.18 (8 hats) | 5, 5 and 9 found · $3.15 a run |

The hats are one model in nine costumes: they share its blind spots. On the large project, any
two independent passes together found 8 to 10 defects for about the price of the panel — that
is why a large project now gets several passes. **13 of the 24 were found by nobody**, the worst one included: you only
see it by running the code. So every report names the one check to run first, and
`--run-checks` runs the project's own tests. One run of the panel, one large project: read it
as "no better", not as "worse". [Method and limits →](eval/METHODOLOGY.md#board-vs-one-claude)

**Does it find more than one Claude? Not shown.** We then tried to make it find more, and
measured each attempt on a project it had never seen, against one Claude run several times for
the same money: three projects, each with the defects its author fixed later. boardroom always
found at least as much as one run, and never more than the same money spent on several. On the
third project, both sides could run the code: boardroom found 2 of 35, three runs of one Claude
found 1 together, at 3.6 times the price per run. Most defects nobody found were noticed by the
author in use, on real input. What boardroom adds is a decision held to the project's stage (on
that project, one Claude asked for proof of users twice out of three, for an app still in
development) and, with `--probe`, problems proven by running, with the output that shows them.
[Results →](eval/METHODOLOGY.md#better-than-one-claude-four-ways-of-searching)

### Judged for its stage

A prototype and a product you sell are not held to the same bar. boardroom settles the
project's stage — `dev` · `alpha` · `beta` · `ga` (commercialisation) — from what you say or
`--stage`, else from **who uses it today**. A tidy CI, a pricing page or a thousand tests
don't make a project look launched. If the signals disagree, it asks you. The stage changes
**which lenses apply** and **what can't be held against you yet**:

| Stage | Lenses left out | The question | Not expected yet, so not criticised |
| --- | --- | --- | --- |
| `dev` | SRE, UX, product, investor | Does the approach work, and what should change before building further? | users, interviews, field data, revenue, pricing, moat · tests, monitoring, polish |
| `alpha` | UX, product, investor | Does the core loop work for a few friendly users? | traction, revenue, pricing, moat · onboarding, scale |
| `beta` | investor | Is it safe and usable for real users? | revenue, moat · large scale |
| `ga` | user | Is it safe to sell, and will it hold? | — everything counts |

While there are no real users to ask, the reviewer plays the person you build for and does
the main job with your project. It is a role, not evidence: it can show you a wrong amount,
not that people will buy. What will start to count later is listed once, under *For the next
stage*. `--hats=investor` still brings in anyone you want at any stage.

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

The review covers the changed files and what depends on them, and the decision becomes
**"is this change safe to merge?"**. This is the recurring workflow; the whole-project review
is for milestones (a launch, an acquisition, a quarterly health check).

---

## Why boardroom (vs other review tools)

| | Code-review panels | Persona / debate panels | **boardroom** |
| --- | --- | --- | --- |
| Reviews | a diff | code & plans (engineering lens) | **the whole project — business + technical** |
| Reviewers | engineering only | engineering personas | **one, independent — a panel with business hats on request** |
| On conflict | a judge picks a winner | a judge picks a winner | **handed to *you* to arbitrate — no forced winner** |
| Output | findings / merge verdict | one verdict | a **GO/NO-GO decision for the stage + the trade-offs you own** |
| Trust signal | — | claim verification | **load-bearing findings verified + a confidence + the check to run first** |

A code reviewer can settle "is this correct?". boardroom's job is the question with
no correct answer: *"is it worth shipping — and what do we trade off to get there?"*

---

## The lenses

The reviewer looks through every lens that fits your project and its stage. With `--hats`,
each lens is a separate specialist.

| Lens | Looks at |
| --- | --- |
| 🏛️ **Architect** | system design, coupling, complexity, tech debt |
| 🔒 **Security** | authz, secrets, injection, SSRF, supply chain |
| 🛠️ **SRE** | reliability, failure modes, observability, deploy/rollback |
| 🎨 **UX** | first-run friction, clarity, hierarchy, consistency |
| 🙋 **User** | plays the person it's for and does the main job with it (before you have real users) |
| 📦 **Product** | who it's for, problem fit, scope, positioning |
| 💰 **Investor** | moat, market, traction, kill-risks |
| 🕵️ **Skeptic** | red-teams the headline claim and the load-bearing assumptions |
| 🧮 **Cost** | what your LLM/API calls actually cost (only if you call one) |

Everyone is **read-only** — they diagnose, they never touch your code.

---

## How it works

The `/boardroom:review` skill acts as the **chair**:

1. **Settles the stage**, the lenses that apply and what is out of bounds — a script gets two
   lenses; a SaaS at launch gets nearly all of them.
2. **Reviews with a fresh eye.** A small project is read in full, by Claude itself in a new
   conversation, or by a reviewer who never saw it if Claude just worked on the project with
   you. A large one gets two reviewers that search it four different ways between them: the main
   job and its promises, where data goes; the boundaries between files, lifecycle and edge cases.
   Before following the main job, it writes down what mature software doing the same job has
   to handle (an order sent twice, partly filled, refused…) and looks for each one.
3. **Checks** — re-opens the source behind every blocker. With `--probe`, it also runs the
   project in a throwaway copy: smoke runs, standard probes (started twice at once, killed
   halfway, a timeout) and one small script per suspicion, which is then proven (`[ran]`),
   dropped, or left "not settled".
4. **Decides** — the report, the trade-offs, and the one check most likely to prove it wrong.

---

## Built to be trusted

A confident-sounding finding can still be a hallucinated `file:line`. boardroom guards the
verdict:

- **Findings are verified before they gate.** The chair re-opens the cited source of every 🔴
  ship-blocking finding; one that doesn't hold is marked `⚠ unverified` and can't gate the
  decision.
- **Every problem is tagged** `[seen]` (confirmed at the line) or `[inferred]` (suspected), so
  a guess never masquerades as fact.
- **Reading isn't running.** The report never says a path works when nobody ran it, caps its
  confidence, and names the one check most likely to prove the decision wrong.
- **Findings are anchored to facts.** The chair gathers facts a model can't invent — a secret
  grep, tests, a lockfile, CI config, git history — and demotes any 🔴 that contradicts them.
  With `--run-checks` it also runs the repo's own build and tests; with `--probe`, scripts
  that prove or drop each suspicion, quoted with their output.
- **Agreement isn't proof.** With several reviewers, a finding only one of them raised is
  verified and kept, and unanimity is flagged: they share one model, so they share its blind
  spots.

**Prove it yourself.** A stability harness in [`eval/`](eval/METHODOLOGY.md) runs the board
N× on fixed fixtures and reports **decision variance**: the same project should get the same
decision run to run. Reliability you can reproduce beats reliability you're asked to trust.

**Measured** twice, on different days and Claude Code versions, **with the 3-hat panel that was
the light mode before 0.13** — Claude Opus 5.5 · 5 runs per fixture each time. The one-reviewer
default hasn't been through this stability test yet:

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

Hats are just markdown subagents in [`agents/`](agents/). Copy one, change the lens and the
verdict header, add a row to the table in [`skills/review/SKILL.md`](skills/review/SKILL.md):
the default reviewer gets the new lens, and `--hats` the new specialist. Each hat returns the
same verdict contract, which is what makes the chair's synthesis clean.

Good additions: `board-legal`, `board-data` (privacy/compliance), `board-perf`.

---

## Privacy

boardroom runs entirely inside your Claude Code session against your local files. It
adds no network calls of its own and the reviewers never write to your project.

By default it also **never executes the project's code** and makes no network lookups.
Three flags are the exceptions: `--run-checks` runs the build, test and lint scripts the
repo declares (they can do anything that code does — reach the network, write files,
touch a database; use it only on repos you trust); `--probe` does that too, then runs small
scripts against the project in a throwaway copy; and `--pr` uses `gh` to fetch the pull
request.

**What `--probe`'s copy does and doesn't do.** The copy holds the files git tracks, without
`.env` files, keys or git history, and runs with an emptied environment: no API key or token
reaches it, and your real state and local databases stay out of it. It is **not a jail**: the
code can still reach the network and any file you can. Use `--probe` on code you would run
yourself; on someone else's repository, use a container, a VM or Claude Code's sandbox.

**How strong is that guarantee?** The reviewers are limited by their own definitions to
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
