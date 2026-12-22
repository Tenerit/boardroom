# Plan — `--probe`: prove it by running

Status: approved, not built · 2026-12-19 · build plan: [probe-build.md](probe-build.md)

## Why

On two held-out projects, boardroom was never shown to beat one Claude run several times for
the same money (`eval/METHODOLOGY.md`, "Better than one Claude?"). On the second, nobody found
10 of the 13 defects. The fix commits say how the author found those 10:

- **5 in use**: a job that ran twice at the same second, ran again right after it succeeded,
  or stayed locked after being killed; a tool that crashed when started; a frozen figure.
- **4 by comparing with mature software**: one review of the live broker against what
  professional trading engines do. An order sent again after a timeout, fills recorded as
  planned and not as executed, one refusal stopping the rest, one currency hard-coded.
- **1 in a diagnosis** of the machine.

On the first project, nearly all were noticed by using the tool on real input.

Goal: **turn suspicions into facts, catch what only shows when the project runs, and look for
what mature software handles and this project doesn't.**

Not a goal: a test suite for the project, a fuzzer, load testing, or fixing what is found.

## What it does

`--probe` is off by default. It includes `--run-checks` (the project's own build, test and
lint scripts). Reviewers don't change: they stay read-only and return problems with
`file:line`. Only the chair runs anything, in step 4, after merging what they found:

1. **Smoke.** Start each documented command once, main job first, in its harmless mode
   (`--help`, dry run, paper, test config). At most 6.
2. **Standing probes**, even if no reviewer suspected anything, when the project has the
   thing: the job started twice at the same moment; started again right after it succeeded;
   killed halfway, then started again; an outside call that times out once, then whatever the
   code does next; first run, no state.
3. **Suspicions.** One small script for each serious problem still `[inferred]`.

At most 10 scripts across 2 and 3. The chair writes them all in one turn and runs them in
one command, then gets one more turn for those that didn't start. Turns are what a review
costs, so the cap is on turns as much as on scripts.

### The reference check (reading, so on in every review)

One paragraph added to method A in *How to review*: before reading the main path, write down
what mature software doing this job has to handle (a payment or order system: never sent
twice, partly executed, refused, reconciled with the other side), then look for each one in
the code. From the model's own knowledge, no web. Missing is a finding only if it matters at
this stage, and it needs the `file:line` where it would go wrong.

It costs almost nothing, and it aims at the defects the probes can't reach.

### What a probe is allowed to conclude

| What happened | What the report says |
| --- | --- |
| The defect showed | `[ran]`, with the command and the line of output that shows it |
| It didn't show, and this script would have shown it | dropped |
| Anything else: missing dependency, no database, unclear output | stays `[inferred]`, "not settled", and why |

- A script that fails to start is never a finding about the project.
- A probe calls the project's real code. It may fake the outside world (network, clock,
  exchange, mail), never the code it is testing.
- A passing probe proves that case only. Never "this works".

A `[ran]` problem can block, like a `[seen]` one. Confidence can be High when the main job
ran. `checks_run` in the YAML lists every command, with pass, fail or not settled.

## Safety

The code under review is untrusted, and it runs with the user's own rights. Claude Code's
sandbox would be the right tool, but it doesn't run on native Windows (macOS, Linux and WSL2
only). So the rules a script can enforce go in a script, not in the prompt.

**`skills/review/probe.sh`** (POSIX sh, no dependency):

- `probe.sh new <project>` makes a throwaway copy with `git clone`, deletes its git history,
  brings over uncommitted edits to tracked files, deletes `.env*` (except
  `.env.example`), `*.pem` and `*.key`, and prints the path. Ignored files never reach the
  copy, so neither do local secrets, real state or databases kept in the project folder.
- `probe.sh run <copy> <command…>` runs inside the copy with an emptied environment: `PATH`,
  a home folder inside the copy, and the few variables Windows needs to start a program. No
  API key or token is passed on.
- `probe.sh clean <copy>` deletes it, and refuses any path that `new` didn't make.

**What stays a rule in the prompt**, because no script can check it:

- Read what a command touches before running it. Don't run one that trades, pays, sends,
  deploys, publishes, or writes to a database or service outside the copy, localhost
  included: a test suite can wipe a development database.
- Never install anything. Use the environment the project already has (its venv by absolute
  path, its `node_modules`). Missing: "not settled".
- Print the list of commands before the first one runs. Claude Code asks for approval in its
  default mode, but not in auto mode, so the list is what the user can count on seeing.
- Stop every process you started.

**What is not protected, and the README must say so:** the copy is not a jail. The code can
still reach the network and any file the user can. `--probe` is for code you would run
yourself. Someone else's repository: use a container, a VM, or Claude Code's sandbox.

No git repository, or no POSIX shell: no probes, and the report says so in one line.

## Files

| File | Change |
| --- | --- |
| `skills/review/SKILL.md` | the reference check; the flag; step 4 "Prove it by running"; `[ran]`; the read-only rule's exception |
| `skills/review/probe.sh` | new |
| `eval/probe.test.mjs` | new: secrets and ignored files absent from the copy, environment emptied, `clean` refuses other paths |
| `eval/claude.mjs`, `eval/run.mjs` | `--probe`: the same Bash and Write for both arms, container only |
| `README.md`, `CHANGELOG.md`, `eval/METHODOLOGY.md` | the flag, its limits, the rules below |

`agents/` doesn't change.

## Measuring it

**Same tools for both arms.** One Claude gets Bash and Write too, and is told it may run the
code. Otherwise the result would only show that a tool helps.

**Isolation.** Runs are unattended, so here the code does go in a jail: one Docker container
per run, no network, no credentials, holding only the project copy and its dependencies.
Claude itself stays outside, and the only Bash command it may use is `docker exec` into that
container. First thing to check, before any review: that this holds. A command aimed at the
host must be refused, and the user's own settings must not loosen it. If it doesn't hold, no
measurement until it does.

Three known gaps. The container is Linux, so Windows-only defects can't show in either arm;
they are marked in the answer key before the runs and reported apart. It has no network, so
defects that need real input or a live service can't show either: on the first project that
was most of them. And `probe.sh` isn't exercised by the bench, which is already a throwaway
copy: its own test covers it.

**Order, each step gating the next:**

1. Plumbing on a small fixture: both arms can run a command, and nothing else.
2. **Development project** (the second held-out one, now seen). Both changes were designed
   with its answer key in view, so this run can only stop the work, never support a claim. Go
   on only if boardroom finds at least 2 defects it missed before. Otherwise stop and rethink:
   no quota spent on step 4.
3. **Freeze** `skills/` and `agents/`. Only then open the third project's history.
4. **Third held-out project**, private, never reviewed. The cut is the last commit with 40
   `fix` commits after it. The key is every one of those 40 whose defect is already there at
   the cut and either shows to a user or loses or corrupts data. Styling is left out.
5. One boardroom run, three solo runs, then the rule already in use: *k* = boardroom's cost
   over one solo run's, rounded; *U* = what *k* solo runs find together, on average.
   Boardroom is better with *U* + 2 or more. Above 3 solo runs' worth: **not shown**.

False serious findings are checked by hand in both arms. A `[ran]` finding that turns out
false counts double against boardroom, since the report claimed proof.

**What the result decides.** Better: 0.13 ships with the claim, for `--probe` only. Not
better: no claim of finding more than one Claude, and whether `--probe` ships at all is
decided on what it costs and proves.

## Left out

- Running in a container for users: ask for it once someone needs it.
- Reading logs and state files the project left behind: no risk and probably useful, but the
  bench can't measure it, since frozen copies don't have them.
- Reviewers that run code themselves: more turns, and two of them would collide in one copy.
