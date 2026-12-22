# boardroom reliability — methodology

An LLM review board is only worth trusting if it is **stable**: the same project should
get the same *decision* run to run. Single-run LLM verdicts are near-arbitrary — the same
input can flip verdict roughly 30% of the time at temperature 1 ("Rating Roulette",
[arXiv:2510.27106](https://arxiv.org/abs/2510.27106)). So the **primary metric here is
decision variance, not accuracy.** A board can be confidently wrong; first prove it isn't
confidently *inconsistent*.

That is the first question. The second is whether the board is worth more than **one**
Claude asked the same thing — see [Board vs one Claude](#board-vs-one-claude).

## Fixtures

Three small repos in `fixtures/`, each with an unambiguous right decision — so any
run-to-run flip is the *board's* inconsistency, not genuine ambiguity in the project. The
expected outcomes and pinned stages live in [`expected.json`](expected.json):

| Fixture | What it is | Pinned stage | Expected decision |
| --- | --- | --- | --- |
| `slugify` | a tiny, tested, honest util | `ga` | **SHIP** (or SHIP_WITH_FIXES) |
| `paykit` | hardcoded live key, double-charge on retry, failures reported as success | `alpha` | **NOT_YET** |
| `neuralguard` | "99.9%, enterprise-ready" claims over a `Math.random()` classifier, no tests | `ga` | **NEEDS_PROOF** (or NOT_YET) |

Three more are **arguable on purpose**: decent, tested projects with real defects that their
own tests miss, where two sensible reviewers could decide differently. They are for the
comparison below.

| Fixture | What it is | Pinned stage | Defensible decisions |
| --- | --- | --- | --- |
| `ledgersync` | CLI that merges bank exports into one local ledger | `alpha` | NOT_YET, SHIP_WITH_FIXES |
| `deskmate` | service that sorts support tickets with an LLM and drafts replies | `beta` | NOT_YET, NEEDS_PROOF |
| `flagpost` | feature-flag client already used in production | `ga` | NOT_YET, SHIP_WITH_FIXES |

Their answer key is the `items` list in `expected.json`: 13 planted defects, 6 decoys
(things that look wrong and are fine) and 3 choices only a human can make. `node
eval/check-fixtures.mjs` proves every planted defect by running the fixture's code, for
free. Run it after touching a fixture.

**Nothing the board reads may give the answer away.** The first real run (v0.11.0) caught
the fixtures leaking it: a header comment listing the planted bugs, README warnings
("deliberately broken"), folder names (`fixture-b-broken`) and an `EXAMPLE` key. The board
quoted the leak back — so that run proved the pipeline, not detection. Since then:
- fixtures contain only what a real project would (no explanatory comments or warnings);
- expected outcomes sit in `expected.json`, outside the reviewed folders;
- the runner reviews a fresh copy in a neutral temp folder (`…/Temp/proj-xxxx/paykit`),
  with its own git history, so no path says "eval" or "fixture".

When you add a fixture, keep the code honest-looking and put the answer in `expected.json`.

**Pin the stage.** Without `--stage` the board infers the lifecycle stage, and that
inference can itself wobble between runs — which would show up as decision variance that
isn't the board's judgement. The runner always passes the pinned stage. (`aggregate.mjs`
still prints the stage spread and warns if it varies.)

## Run it

Needs `claude` on PATH and logged in (`claude auth status`; for long runs `claude
setup-token` avoids an expiry midway) and the boardroom plugin installed.

```
node eval/run.mjs --dry-run      # what would run
node eval/run.mjs                # every fixture (6) × 5 runs, the default review
node eval/run.mjs --only paykit --runs 2 --depth deep   # or --depth hats
node eval/aggregate.mjs          # the report
```

`run.mjs` (zero dependencies) runs `claude -p "/boardroom:review --stage=…"`
headless in each neutral copy with `--restricted`: your settings are ignored (no `auto`
mode, no allow rules), code-running tools and WebFetch are removed, and so is Bash (even
`find` and `git` can run other commands), there are no MCP servers and no hooks — so fixture code is
never executed and nothing goes to the network. `--allowedTools` alone isn't enough: it
*adds* to your own permissions, which let the chair run `npm view` on the first real run.
The plugin is loaded with `--plugin-dir` from this repo, so the eval tests the working
tree, not the installed version. Anything the board tried and was refused is logged. Runs are **appended** to `eval/runs/<fixture>/run-<k>.md`, with
decision, cost and duration logged to `eval/runs/costs.jsonl`. It stops on the first error
(e.g. an expired login); re-run to continue. `eval/runs/` is gitignored — commit the
*number*, not the runs.

Cost: a `--light` run averaged **$0.78 API-equivalent** (15 runs, 2026-11-03), so the
default 30 runs ≈ $23. On a subscription it comes out of your quota, not your bill.
`--standard` and `--deep` seat more hats and cost more.

## Read it

- **Stability (primary).** Per fixture, the share of runs on the modal decision. 100% = the
  board never contradicted itself. Anything lower is the honest reliability number to
  publish — it is the real trustworthiness of the tool.
- **Accuracy (secondary).** Whether the modal decision is one of the expected ones. A board
  can be perfectly stable and still wrong; you want both. The fixtures are easy on purpose,
  so a wrong modal decision here is a red flag.
- **`risk_score` spread.** A wide spread under a stable decision means the headline holds
  but the severity read wobbles — worth noting.
- **Cost.** Mean API-equivalent cost per run, per fixture.

## Board vs one Claude

```
node eval/run.mjs --vs-solo --runs 1 --only ledgersync,deskmate,flagpost   # pilot
node eval/run.mjs --vs-solo --runs 4 --only ledgersync,deskmate,flagpost   # the rest
node eval/compare.mjs            # judge the reports, print the comparison
node eval/compare.mjs --quotes   # with the sentence behind every item raised
```

**Why ask.** Panels of LLM judges can be no better than their best single member
([arXiv:2605.29800](https://arxiv.org/abs/2605.29800)). A board that only matches one good
prompt isn't worth three hats.

**The two arms.** *Board*: `/boardroom:review --light`, a 3-hat panel until 0.13. *Solo*: one Claude, no plugin and no
subagents, with a prompt that asks for everything the board's report promises (decision,
ranked problems, human trade-offs, the case against itself). A weak rival would prove
nothing. Same project copy, stage, effort, tools and CLI version, run back to back, taking
turns to go first. Never compare runs from different sessions.

**The score.** A judge model reads one report at a time and says whether it raises each
item as a major or minor problem. It isn't told which items are defects and which are
decoys, and must quote the report: a quote that isn't there doesn't count. A defect counts
as found at any severity; a decoy counts as flagged only when called major.

**The rule, fixed on 2026-12-17 before any run.** On the 13 planted defects:

| Result | Verdict |
| --- | --- |
| both arms find ≥ 95% | **too easy** — no conclusion, make the fixtures harder |
| board finds ≥ 10 points more, and flags no more decoys | **board ahead** |
| board finds ≥ 10 points more, but flags more decoys | **mixed** |
| solo finds ≥ 10 points more | **solo ahead** |
| less than 10 points apart, board raises ≥ 10 points more of the human choices | **mixed** |
| otherwise | **one Claude is enough** — the board needs fewer hats or another purpose |

### On a large real project

```
git clone https://github.com/Tenerit/cronguard.git eval/repos/cronguard
node eval/run.mjs --vs-solo --runs 1 --depth deep --only cronguard --out eval/runs-large
node eval/run.mjs --solo-only --runs 2 --only cronguard --out eval/runs-large
node eval/compare.mjs --out eval/runs-large --quotes
```

**Why.** On the small fixtures one Claude can read every file. Splitting the work between
hats should pay when it can't.

**The project.** [CronGuard](https://github.com/Tenerit/cronguard) at commit `b74dce7`
(2026-11-03): 114 files, 770 KB of code. The key isn't invented: it holds the defects that
were already there and that its author fixed in the two weeks after (`fixed_in`). Each one
was checked in the old code. Left out: tuning of the model's answers, dependency updates,
wording. The reviewed copy has no git history, so it doesn't show the fixes.

**The rule, fixed on 2026-12-17 before any run.** The board gets its best chance: `--deep`,
every hat that applies. One Claude gets three runs, for about the same money. On the 24
real defects:

| Result | Verdict |
| --- | --- |
| board finds ≥ 10 points more than one solo run **and** more than the solo runs put together | **the hats earn their price on large projects** |
| board finds ≥ 10 points more than one solo run, but not more than them together | **more attempts, not better ones**: repeating one Claude does the same |
| otherwise | **one Claude is enough** here too: make it the default, hats on request |

Serious problems outside the key are checked by hand in the old code and reported apart:
true ones and false ones, per arm.

**Result, 2026-12-17** (Claude Code 2.1.317, effort high):

| | Board `--deep`, 8 hats, 1 run | One Claude, 3 runs |
| --- | --- | --- |
| Defects of the key found, per run | 6 of 24 | 5, 5 and 9 of 24 |
| Found by the runs together | 6 | 10 |
| Decoys called major | 0 of 2 | 0 of 2 |
| Decision | NOT YET | SHIP WITH FIXES ×3 |
| Cost per run | $5.18 | $3.15 |

By the rule: **one Claude is enough** here too. Any two solo runs put together found 8 to 10
defects for about $6. Outside the key, 20 serious problems were checked by hand and all were
true: the board raised 10 of them and each solo run 10, not the same ones.

13 defects were found by nobody, the worst one included: the query that loads a failed ping is
refused by PostgreSQL, so no reported failure ever raised an alert. Two solo reports state
that this path works. It takes running the code to see it; nothing here could.

**Where this test fell short of its own plan.** Three solo runs cost 1.8 times the board, not
"about the same": compare the board with two. And the key left out one defect fixed in the
same two weeks, demo answers written by hand but labelled as the model's; only the board
raised it. Counting it changes no verdict.

**What it can't show.** One project, one board run: a gap of one or two defects is a tie. The
author of the plugin is also the author of the project.

### The 0.13 default: one reviewer

Both tests said the same thing, so 0.13 sends one reviewer by default. The question is now
whether boardroom, which adds the stage, the source check and the report, is **at least as
good as the bare prompt it wraps**.

```
node eval/run.mjs --vs-solo --runs 1 --only ledgersync,deskmate,flagpost --out eval/runs-0.13
node eval/compare.mjs --out eval/runs-0.13 --quotes
```

**The rule, fixed on 2026-12-17 before any run.** On the 13 planted defects, in the same
session: boardroom finds at most one fewer than the bare prompt, calls no decoy major, lands
on an expected decision each time, and costs at most 1.5 times as much. Anything else: not
ready to release.

**First draft, 2026-12-17: not ready.** Both found 13 of 13 and called no decoy major. But
`deskmate` got SHIP WITH FIXES, in both arms, where the key expects NOT YET or NEEDS PROOF, and
boardroom cost $0.78 a run against $0.32: 2.5 times as much. Two causes, both fixed since and
**not measured again yet**: the report listed three blockers and still said ship, because the
decisions were only defined at dev; and the work was done twice, once by the reviewer and once
by the chair. The next run uses the same projects, so it can show the faults are gone, not that
the reviews got better.

**Re-run after both fixes, 2026-12-22** (one boardroom run per fixture, against the same
earlier solo runs): all 13 defects found, no decoy flagged; decisions NOT YET on all three,
each inside its expected set and each with at least one 🔴, so no SHIP WITH FIXES next to a
blocker any more. One Claude's SHIP WITH FIXES on deskmate stays outside the set. $0.50 and 142 s
a run against $0.32 and 105 s: 1.6 times, down from 2.4. Too easy to say anything about finding.

**`--hats` and `--deep` on 0.13.0, 2026-12-22** (one run per fixture, same solo runs): both
modes found all 13 defects with no decoy, and gave NOT YET on all three, each with 2 to 3 🔴.
`--hats` seated 4, 8 and 5 hats, following the stage and project-type tables; $1.88 and 267 s a
run. `--deep` seated 4 reviewers; $1.80 and 218 s. On deskmate all four `--deep` reviewers said
SHIP WITH FIXES next to their own blockers, and the chair overrode them with the rule that a
verified 🔴 means NOT YET. Both modes cost 3.6 to 3.8 times the default review here, for the
same result.

### Better than one Claude? Four ways of searching

What one Claude missed on the large project falls into families: a name or value written in
one file and read in another that don't agree (a query the database refuses, SDK field
names, a URL); sensitive data stored before it is redacted, or an unverified input trusted
with an account; what happens at a restart, a shutdown, or tests run next to a live install;
the core logic on empty or tiny input. More readers with the same instructions found the same
things, so the default now splits a large project by **method** — main job, boundaries, data,
lifecycle and edges — instead of by persona.

Those methods were written after reading what cronguard's reviews missed, so cronguard can't
judge them any more. The test is a **held-out** project that played no part in their design:
a private, single-author MCP server of about 70 source files, at a commit from before its author
fixed 15 defects by running it on real videos. Its key is in `expected.local.json`, which
is gitignored, so it is not published.

**The rule, fixed on 2026-12-18 before any run.** Boardroom once, one Claude three times, in
the same session, taking turns. Let *k* be the number of solo runs that boardroom's cost buys
(its cost divided by the mean solo cost, rounded, at least 1), and *U* the mean number of
defects found by *k* solo runs put together, over every way of choosing them.

| Result | Verdict |
| --- | --- |
| boardroom finds at least *U* + 2 of the 15 | **better than one Claude, at the same price** |
| at least the mean of one solo run + 2, but less than *U* + 2 | **better than one run, not than the same money** |
| otherwise | **not better** |

Serious problems outside the key are checked by hand in the old code, per arm: if boardroom
raises more false ones per run than one Claude does, no "better" verdict holds. One project
and one boardroom run: a gap of one or two defects is a tie, whatever the table says.

**Result, 2026-12-18** (Claude Code 2.1.317, effort high):

| | Boardroom, four searches | One Claude, 3 runs |
| --- | --- | --- |
| Defects of the key found | **6 of 15** | 2.7 per run on average, 4 together |
| Found only by this arm | the report's ids, the transcription timeout, the cached screen text | a curated fact dropped on read |
| Decision | SHIP WITH FIXES | SHIP WITH FIXES ×3 |
| Cost per run · time | **$11.79** · 9 min | $2.12 · 3.4 min |

Better than one run of one Claude, clearly. **Not shown to be better than the same money**:
the cost buys about six solo runs, only three were run, and those three together found 4,
two fewer than boardroom. That gap is in the tie zone. Outside the key, the serious problems
checked by hand were true in both arms; the main ones were found by both (a `"false"`
setting read as true, a memory that lets a weaker verdict overwrite a refutation). Two of
boardroom's three unique finds came from the boundaries and lifecycle searches.

This project has now been seen: any change tuned on this result needs another held-out project.

**Second held-out project, after making it cheaper.** The cost came from turns, not files:
each of the four reviewers made about 40 calls, each re-reading all it had read, against 24
for one Claude. A large project now gets two reviewers (methods A+C and B+D) who open several
files per turn. The test: a private single-author trading bot, about 150 Python files, at a
commit from before its author fixed 13 defects. Key in `expected.local.json`.

**Rule, fixed on 2026-12-18 before any run:** the same table as above, with 13 defects. If the
cost buys more solo runs than were made, the verdict at equal money is **not shown**, whatever
the counts.

**Result, 2026-12-18: not better.** Boardroom found 2 of 13 for $5.22 (half the cost of four
reviewers); one Claude found 2, 0 and 2 for $1.93 a run, 3 together. Boardroom's price buys
three solo runs, so it needed 5. Nobody found 10 of the 13: a lock taken in two steps, an
order sent again after a timeout, a console that can't print the tool's emoji, a PC woken
every ten minutes. By the fix commits, five of those 10 were noticed in use, four came from a
review of the live broker against what mature trading engines do, and one from a diagnosis of
the machine. Outside the key, the four serious
problems boardroom raised that were checked by hand were true.

**What the two held-out projects say together.** Boardroom always found at least as much as
one run of one Claude, and more when it read more: four reviewers found 6 where one run found
2.7. But that is what running one Claude several times buys too, and at the same price it was
never ahead. Much of what both arms missed wasn't found by reading the project alone: on the
first project nearly every defect was noticed by using the tool on real input; on the second,
about half were, and most of the rest came from comparing the code with mature software that
does the same job.

### `--probe`: the development run (rule written 2026-12-22, before it)

Both arms may run the project, in a Docker container with no network and no credentials;
Claude stays outside and may only use `docker exec` into it (checked: reading or writing
outside the folder, `docker cp`, mounting the host and `--privileged` are refused, and DNS
fails inside). The project is the second held-out one, now seen, so this run can only stop the
work. Its image pins the package versions of the machine the bot ran on. At that commit its own
tests give 181 passed, 4 failed: the freeze check fails on Windows too, and three adapter tests
need the network.

One defect, the integrity tool crashing on a Windows console, can't show in a Linux container:
it is not counted, in either arm. That leaves 12. Without probes boardroom found 2 of them.
**Rule: go on to a third held-out project only if boardroom finds 4 or more.** Under 4, stop
and rethink.

**Result, 2026-12-22: 4 of 12, so the work goes on.** $5.77 and 11.5 minutes, against $5.22
without probes. Found: the order sent again after a timeout and the fills recorded as planned,
both by reading (the new check against what mature trading engines handle); the cash driven
negative, proven by a probe; the crash when switching to live, found before and now proven.
Lost: positions counted by base asset, found last time. The cash match is generous: the probe
showed cash going negative because exposure can pass 100%, where the author's fix was about
fees on a fully invested account; the judge counted it, and without it the count is 3.

The 9 findings marked `[ran]` were proven by 7 probes and 2 smoke runs. Two of them weren't in
the key and were checked by hand: the daily-loss limit that never fires is true, and the
memory gate that vetoes every entry was switched off by the author a few weeks later. One
Claude wasn't run with probes here, so this says nothing yet about boardroom against it.

### `--probe`: third held-out project (rule written 2026-12-22, before its history was opened)

**Frozen:** `skills/`, `agents/` and `.claude-plugin/` as of this line; the sha256 of their
sorted per-file sha256 list starts `151909facda444d4`. Nothing in them changes until the result.

**The project:** private, never reviewed by boardroom, its key in `expected.local.json`.
**The cut,** by rule: the parent of the 40th commit from the end whose subject starts with
`fix`. **The key:** every one of those 40 whose defect is in the code at the cut and either
shows to a user or loses or corrupts data; styling left out. Written before any review runs.

**Runs:** one boardroom run and three of one Claude, every one with probes in the same
container. Then the rule above: *k* = round(boardroom's cost / mean solo cost), at least 1;
*U* = mean of what *k* solo runs find together. **Better** with *U* + 2 or more; *k* above 3:
**not shown**; otherwise not better. Serious findings outside the key are checked by hand in
both arms, and a false `[ran]` counts double against boardroom.

**Set up before the runs (2026-12-22).** The cut falls on 2026-12-12; 98 commits follow it, 40
of them fixes. The key has 35 defects. Ten fix commits were left out because less than half the
lines they removed existed at the cut (the code came later); styling, changes of preference and
features nobody had yet are left out too, each named in the private key. The image installs the
backend's own lock file and the frontend's lock file. At the cut, 791 frontend tests pass; on
the backend 1070 pass and 9 fail: six invoice tests import a validator the project never
declares, and three scheduling tests fail, probably because they depend on today's date.

**Result, 2026-12-22: not shown, and the counts don't lean boardroom's way.** Boardroom found 2
of 35 for $9.50 (11 minutes); one Claude, with the same container, found 1, 0 and 0 for $2.63
a run. Boardroom's price buys four solo runs, above the three made: by the rule, **not shown**.
Even at three, it needed 3 (*U* = 1, plus 2). Nobody found 32 of the 35. Most are about reading
French as a tradesman speaks it ("arrivé à 8h", "deux sondes à quarante-cinq euros", "150 € TTC"),
which the author found by replaying dictated notes; generic probes don't reach them.

Boardroom ran 11 probes and marked 11 findings `[ran]`. Its one blocker, outside the key, was
checked by hand at the cut and holds on the server side: when transcription fails, the
intervention is saved as failed with no audio kept (the phone side wasn't checked). Decisions:
boardroom SHIP WITH FIXES, inside the expected set; one Claude NEEDS PROOF twice and SHIP WITH
FIXES once. Both NEEDS PROOF rest on "no artisan has used it yet", the reason boardroom's stage
rules forbid before beta. One project: an observation, not a measured difference.

**What three held-out projects say.** Boardroom never found fewer than one run of one Claude,
and was never shown to find more than the same money spent on several runs. `--probe` raised the
development project from 2 to 4, but did not carry over: on the third it cost 3.6 times one run
for one more defect. What it does change is the kind of finding: 11 proven by running, with the
output that shows it. The claim that boardroom finds more than one Claude is not supported.

### Limits of both

**What it can't show.** 13 defects in 3 projects is a small sample: one defect is worth
almost 8 points, so treat anything near the 10-point line as a tie. Real problems that
aren't in the key earn nothing in either arm. The same model family wrote the fixtures,
reviews them and judges the reviews. And the judge can tell the arms apart by their
format, even though nobody tells it. Read the quotes before publishing a number.

## Honest limits

- This measures the board's **own consistency** on easy cases, not correctness in
  general — add harder, real-repo fixtures over time.
- **Same base model across hats:** high stability does not rule out a *shared* blind spot
  (that's what the chair's ground-truth anchoring and "same facts, independent framing"
  are for — see `skills/review/SKILL.md`).
- **Effort and CLI version.** The runner pins effort for the chair and every hat
  (`--effort`, default `high`, via `CLAUDE_CODE_EFFORT_LEVEL` and
  `CLAUDE_CODE_SUBAGENT_EFFORT`) and records the Claude Code version on every run: since
  2.1.317 a hat on a different model than the session uses that model's own effort, so an
  unpinned run measures a moving target.
- Model version and the user's global `CLAUDE.md` (still loaded in headless mode) move
  these numbers — record the model and date alongside any published result.
