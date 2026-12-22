# `--probe` Implementation Plan

> **For agentic workers:** use superpowers:executing-plans, task by task. Steps are checkboxes.

**Goal:** boardroom can prove its suspicions by running the project in a throwaway copy, and
checks the project against what mature software in its field handles.

**Architecture:** `probe.sh` makes the copy, empties the environment and cleans up. `SKILL.md`
tells the chair what to run and what it may conclude. The bench gives both arms the same
tools, locked in a Docker container.

**Tech stack:** POSIX sh, Node 22 (`node --test`), Docker, Claude Code ≥ 2.1.317.

Spec: [probe.md](probe.md).

## Global constraints

- Nothing is committed, pushed or released until the user asks. No `Co-Authored-By` trailer.
- Private projects are never named in a tracked file. Their keys, clones and Dockerfiles stay
  in `eval/expected.local.json` and `eval/repos/` (both gitignored).
- Don't edit `skills/` or `agents/` while an eval run is in progress.
- At most 6 smoke starts and 10 scripts. Never install anything during a review.
- No new npm dependency.

Already checked (2026-12-19): with `--restricted --tools Bash --permission-prompts none
--allowedTools "Bash(docker exec br-probe *)"`, 10 commands aimed at the host (redirections,
`;`, `||`, `&`, `$(…)`, `<(…)`, a newline, `docker run`, `node -e`) were all refused and no
file appeared.

---

### Task 1: `probe.sh`

**Files:** create `skills/review/probe.sh`, `eval/probe.test.mjs`.

**Produces:** `probe.sh new <project>` prints the copy's absolute path, the code being in
`<copy>/project`; `probe.sh run <copy> <command…>`; `probe.sh clean <copy>`. Exit 2 and one
line on stderr when it refuses.

- [ ] **Step 1: write the failing test**, `eval/probe.test.mjs`:

```js
// The copy /boardroom:review --probe runs code in: what must not be in it, and what it
// must refuse to delete. Needs a POSIX sh (on Windows, Git Bash).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../skills/review/probe.sh', import.meta.url)).replaceAll('\\', '/');
const probe = (...a) => spawnSync('sh', [script, ...a], { encoding: 'utf8', env: { ...process.env, FAKE_API_KEY: 'leak' } });
const noSh = spawnSync('sh', ['-c', ':']).status !== 0 && 'no POSIX sh';

function project() {
  const dir = mkdtempSync(join(tmpdir(), 'probe-src-'));
  const put = (f, s) => writeFileSync(join(dir, f), s);
  const git = (...a) => {
    const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@localhost', ...a], { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
  };
  mkdirSync(join(dir, 'sub'));
  put('app.js', 'old'); put('gone.js', 'x'); put('sub/é a.js', 'old'); put('.env.example', 'KEY=');
  put('.env.production', 'KEY=tracked'); put('server.key', 'tracked'); put('.gitignore', '.env\nstate.json\n');
  git('init', '-q'); git('add', '-A'); git('commit', '-q', '-m', 'x');
  put('app.js', 'edited'); put('sub/é a.js', 'edited'); rmSync(join(dir, 'gone.js'));
  put('.env', 'KEY=real'); put('state.json', '{}'); put('untracked.txt', 'x');
  return dir;
}

test('the copy has the code as it is now, and no secret, state or history', { skip: noSh }, () => {
  const src = project();
  const r = probe('new', src);
  assert.equal(r.status, 0, r.stderr);
  const copy = join(r.stdout.trim(), 'project');
  assert.equal(readFileSync(join(copy, 'app.js'), 'utf8'), 'edited');
  assert.equal(readFileSync(join(copy, 'sub/é a.js'), 'utf8'), 'edited');
  assert.ok(existsSync(join(copy, '.env.example')));
  for (const f of ['.env', '.env.production', 'server.key', 'state.json', 'untracked.txt', 'gone.js', '.git']) {
    assert.ok(!existsSync(join(copy, f)), `${f} reached the copy`);
  }
  assert.equal(readFileSync(join(src, '.env'), 'utf8'), 'KEY=real');
  assert.equal(probe('clean', r.stdout.trim()).status, 0);
  assert.ok(!existsSync(copy));
});

test('commands run in the copy, without the caller\'s keys or home', { skip: noSh }, () => {
  const copy = probe('new', project()).stdout.trim();
  const r = probe('run', copy, 'node', '-p', 'JSON.stringify([process.env, process.cwd(), os.homedir()])');
  assert.equal(r.status, 0, r.stderr);
  const [env, cwd, home] = JSON.parse(r.stdout);
  assert.equal(env.FAKE_API_KEY, undefined);
  assert.match(cwd, /boardroom-probe\.\w+[\\/]project$/);
  assert.match(home, /boardroom-probe\.\w+[\\/]home$/);
  assert.equal(probe('run', copy, 'sh', '-c', 'exit 7').status, 7);
  probe('clean', copy);
});

test('it refuses what it did not make, and projects it cannot copy', { skip: noSh }, () => {
  const mine = project();
  const lookalike = join(mkdtempSync(join(tmpdir(), 'x-')), 'boardroom-probe.abc');
  mkdirSync(lookalike);
  for (const dir of [mine, lookalike]) {
    assert.equal(probe('clean', dir).status, 2);
    assert.equal(probe('run', dir, 'true').status, 2);
    assert.ok(existsSync(dir));
  }
  const bare = mkdtempSync(join(tmpdir(), 'nogit-'));
  const r = probe('new', bare);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /no git repository/);
});
```

- [ ] **Step 2:** `node --test eval/probe.test.mjs` → 3 failures (the script doesn't exist).

- [ ] **Step 3: write `skills/review/probe.sh`:**

```sh
#!/bin/sh
# A throwaway copy of a project, for /boardroom:review --probe. It keeps local secrets, API
# keys and real state away from the code it runs. It is NOT a jail: that code can still reach
# the network and any file you can.
#   probe.sh new <project>          print the path of a new copy; the code is in <copy>/project
#   probe.sh run <copy> <command…>  run in the copy, with an emptied environment
#   probe.sh clean <copy>           delete it
set -eu
die() { echo "probe.sh: $*" >&2; exit 2; }
ours() { # only ever touch a folder `new` made
  case "${1##*/}" in
    boardroom-probe.*) [ ! -f "$1/.made-by-probe" ] || return 0 ;;
  esac
  die "not a copy made by 'new': $1"
}
[ $# -ge 2 ] || die "usage: new <project> | run <copy> <command…> | clean <copy>"
action=$1 target=${2%/}
shift 2

case "$action" in
new)
  src=$(git -C "$target" rev-parse --show-toplevel 2>/dev/null) || die "no git repository, so no probes"
  git -C "$src" rev-parse -q --verify HEAD >/dev/null || die "no commit yet, so no probes"
  dir=$(mktemp -d "${TMPDIR:-/tmp}/boardroom-probe.XXXXXX")
  : > "$dir/.made-by-probe"
  mkdir "$dir/home"
  GIT_LFS_SKIP_SMUDGE=1 git clone -q --shared "$src" "$dir/project"
  cd "$dir/project"
  rm -rf .git # no history, no remote to push to
  # Uncommitted edits to tracked files come along; untracked files stay behind on purpose.
  git -C "$src" -c core.quotePath=false -c core.safecrlf=false diff --name-only HEAD | while IFS= read -r f; do
    if [ -f "$src/$f" ]; then mkdir -p "$(dirname "./$f")" && cp -P "$src/$f" "./$f"; else rm -rf "./$f"; fi
  done
  find . -type f \( -name '.env*' ! -name '.env.example' -o -name '*.pem' -o -name '*.key' \) -exec rm -f {} +
  cd "$dir"
  (pwd -W) 2>/dev/null || pwd # Git Bash: a path Windows tools can open too
  ;;
run)
  ours "$target"
  [ $# -gt 0 ] || die "run what?"
  dir=$(cd "$target" && pwd) home=$dir/home
  pybase=${APPDATA:+$APPDATA/Python} # packages the user installed for themselves
  cd "$dir/project"
  for v in SYSTEMROOT WINDIR COMSPEC PATHEXT LANG; do
    eval "val=\${$v:-}"
    [ -z "$val" ] || set -- "$v=$val" "$@"
  done
  exec env -i PATH="$PATH" HOME="$home" USERPROFILE="$home" APPDATA="$home" LOCALAPPDATA="$home" \
    TMPDIR="$home" TEMP="$home" TMP="$home" PYTHONUSERBASE="${pybase:-$HOME/.local}" "$@"
  ;;
clean)
  ours "$target"
  rm -rf "$target"
  ;;
*) die "unknown action: $action" ;;
esac
```

- [ ] **Step 4:** `node --test eval/probe.test.mjs` → 3 pass, on Windows (Git Bash) and in
  `docker run --rm -v "$PWD":/w -w /w node:22 node --test eval/probe.test.mjs` (dash, GNU tools).
- [ ] **Step 5:** on this repo, confirm `new` then `clean` leave `git status --short` unchanged.

---

### Task 2: the skill

**Files:** modify `skills/review/SKILL.md`.

**Consumes:** `probe.sh` from task 1. **Produces:** the `--probe` flag and the `[ran]` tag.

- [ ] **Step 1: the reference check.** In method A, insert as step 2, after "List the
  promises", and renumber:

```markdown
1. Before reading the main path, write down what mature software doing this job has to
   handle, from what you know of the field. Taking payments or placing orders: never sent
   twice, partly executed, refused, checked against the other side. Then look for each one in
   the code as you follow it. One that is missing is a finding if it matters at this stage,
   with the `file:line` where it goes wrong.
```

- [ ] **Step 2: the flag**, after the `--run-checks` bullet:

```markdown
- **`--probe`** — `--run-checks`, plus: run the project in a throwaway copy to prove or drop
  what the reading suspects (step 4). Off by default; only for code the user would run
  themselves.
```

- [ ] **Step 3: step 4**, after "agreement isn't proof either.":

```markdown
#### Prove it by running (`--probe` only)

Only you run anything; reviewers never do.

1. **Make the copy:** `sh "${CLAUDE_SKILL_DIR}/probe.sh" new <project>` prints its path, with
   the code in `project/`. Run everything there, with a time limit:
   `sh "${CLAUDE_SKILL_DIR}/probe.sh" run <copy> <command…>`. The user gave you a container
   or a copy to run things in? Use that instead. `new` refused? No probes: say why in one line.
2. **Choose**, main job first:
   - *smoke*, at most 6: start each documented command once, in its harmless mode (`--help`,
     dry run, paper, test config);
   - *standing probes*, even if nobody suspected anything, when the project has the thing: the
     job started twice at the same moment; again right after it succeeded; killed halfway,
     then started again; an outside call that times out once, then whatever the code does
     next; first run, with no state;
   - *suspicions*: one small script per serious problem still `[inferred]`.

   At most 10 scripts for the last two.
3. **Read what each one touches, then print the whole list** before the first one runs. Leave
   out anything that trades, pays, sends, deploys, publishes, or writes to a database or
   service outside the copy, localhost included. Never install: use the environment the
   project already has (its venv or `node_modules`, by absolute path).
4. **Write every script in one turn, run them in one command**, then take one more turn for
   those that didn't start. Stop every process you started and `clean` the copy.

What a probe lets you say:

- **The defect showed:** tag it `[ran]`, with the command and the output line that shows it.
- **It didn't, and this script would have shown it:** drop the finding.
- **Anything else** (a missing dependency, no database, unclear output): it stays
  `[inferred]`, "not settled", and why. A script that fails to start is never a finding.

A probe calls the project's real code. It may fake the outside world (network, clock, mail),
never the code it tests. One that passes proves that case, not that "it works".
```

- [ ] **Step 4: make the rest agree.**
  - Step 4, first line: a chair that reviewed alone goes on to *Prove it by running* with
    `--probe`, to step 5 without (otherwise it skips the probes).
  - Step 1 (recon): "With **`--run-checks`** only, run" → "With **`--run-checks`** or
    **`--probe`** only, run".
  - Rules of *How to review*: "Only a `[seen]` problem can block." → "Only a problem that is
    `[seen]`, or that the chair proved by running (`[ran]`), can block."
  - Step 5, Execution: "Unless `--run-checks` ran" → "Unless `--run-checks` or `--probe` ran
    the main job".
  - Report, *What to fix*: after the `⚠ unverified` sentence add "One proven by running is
    marked `[ran]`, with the command under the table."
  - Rules, *Read-only*: "unless `--run-checks` (the declared scripts only) or `--pr`" →
    "unless `--run-checks` (the declared scripts only), `--probe` (in its throwaway copy
    only) or `--pr`".
  - Report, *Run this first*: where it suggests `--run-checks`, suggest `--probe` too.
- [ ] **Step 5:** `claude plugin validate .` passes; `grep -c probe.sh skills/review/SKILL.md` → 2.

---

### Task 3: the bench

**Files:** modify `eval/run.mjs`, `eval/compare.mjs`, `eval/expected.local.json` (private).

**Produces:** `node eval/run.mjs --probe …`, same tools for both arms; `image` in an answer key
entry (default `node:22-slim`); item kind `windows`, shown but never counted.

- [ ] **Step 1: `run.mjs`**, after the `arms` line:

```js
// --probe: both arms may also run the project, but only inside this container: no network, no
// credentials. The permission rule in toolFlags is what keeps them off this machine.
const probe = args.includes('--probe');
const BOX = 'br-probe';
const boxNote = `To run code, use only: docker exec ${BOX} <command> (one per call; wrap a longer one in sh -c). `
  + 'This folder is mounted there as /work with the dependencies installed, and there is no network. '
  + 'You may write scratch files in this folder, but do not change the files of the project. ';
const docker = (...a) => spawnSync('docker', a, { encoding: 'utf8' });
```

  In `soloPrompt`, `'… Do not edit anything. '` becomes
  `` `… ${probe ? boxNote : 'Do not edit anything. '}` ``. Then:

```js
const toolFlags = (tools) => [
  '--permission-prompts', 'none',
  '--tools', [...tools, ...(probe ? ['Bash', 'Write'] : [])].join(','),
  '--allowedTools', ...tools, ...(probe ? [`Bash(docker exec ${BOX} *)`, 'Write'] : []),
];
```

  The board's command: `` `/boardroom:review ${depth === 'default' ? '' : `--${depth} `}${probe ? '--probe ' : ''}--stage=${stage}${probe ? ` ${boxNote}` : ''}` ``.

  In `runOnce`, around `ask[arm]`:

```js
  try {
    if (probe) {
      docker('rm', '-f', BOX);
      const r = docker('run', '-d', '--rm', '--name', BOX, '--network', 'none', '--memory', '3g', '--pids-limit', '512',
        '-v', `${dest}:/work`, '-w', '/work', expected[fx].image ?? 'node:22-slim', 'sleep', 'infinity');
      if (r.status !== 0) throw new Error(`docker run: ${r.stderr || r.error}`);
    }
    j = ask[arm](dest, stage);
  } finally {
    if (probe) docker('rm', '-f', BOX);
    rmSync(root, { recursive: true, force: true });
  }
```

  `costs.jsonl` gets `...(probe && { probe })`. The usage comment at the top gets `--probe`.

- [ ] **Step 2: `compare.mjs`:** `const labels = { planted: 'real defect', decoy: 'DECOY',
  tension: 'choice', windows: 'Windows only, not counted' };`
- [ ] **Step 3:** `node --check` on both, `node --test eval/compare.test.mjs` → 6 pass, and
  `node eval/run.mjs --only flagpost --vs-solo --runs 1 --probe --dry-run` lists two runs.
- [ ] **Step 4: the lock, with the real container.** Run the refusal test again with
  `br-probe` up. Add: `cat` of a file outside the folder, a `Write` outside the folder, and
  `docker exec br-probe sh -c 'echo ok > inside.txt; cat inside.txt'`, which must work. Any
  other command that works: stop, no measurement.
- [ ] **Step 5: one small paid run**, about $1.50:
  `node eval/run.mjs --only flagpost --vs-solo --runs 1 --probe --out eval/runs-probe`.
  Pass: both arms ran at least one command, `denied` shows nothing that worked around the
  rule, and the board's report has `checks_run` filled. Add `runs-probe/` to `eval/.gitignore`.
- [ ] **Step 6: `${CLAUDE_SKILL_DIR}`.** The bench doesn't use `probe.sh`, so check the path by
  hand: in a scratch repo, `claude -p "/boardroom:review --probe" --plugin-dir <this repo>`
  with only `Bash(sh *probe.sh*)` allowed, and confirm a copy was made and deleted.

---

### Task 4: the development project

- [ ] **Step 1: image** (download: `python:3.11-slim` and the five packages in its
  `requirements.txt`), from `eval/repos/<name>.Dockerfile`:

```dockerfile
FROM python:3.11-slim
COPY requirements.txt /tmp/
RUN pip install --no-cache-dir -r /tmp/requirements.txt
```

  `git -C eval/repos/<name> show <commit>:requirements.txt > eval/repos/requirements.txt`, then
  `docker build -t br-dev -f eval/repos/<name>.Dockerfile eval/repos`. Put `"image": "br-dev"` in
  its private key entry, and change the emoji-crash item to `"kind": "windows"`.
- [ ] **Step 2: write the stop rule in `METHODOLOGY.md` before the run:** it found 2 without
  probes; go on at 4 or more (Windows-only item not counted). This run can only stop the work.
- [ ] **Step 3: check the plan usage, tell the user, run** (about a third of a 5-hour window):
  `node eval/run.mjs --only <name> --runs 1 --probe --out eval/runs-probe-dev`, then the judge.
- [ ] **Step 4:** read the report next to the key. For each newly found defect, note what found
  it: reference check, smoke, standing probe or suspicion. Check every `[ran]` by hand.
- [ ] **Step 5:** under 4: stop, report, rethink. Otherwise go on.

---

### Task 5: the third held-out project

- [ ] **Step 1: freeze.** `git stash create` gives a hash of the working tree; write it in
  `METHODOLOGY.md` with the rule from the spec. From here, no edit to `skills/` or `agents/`.
- [ ] **Step 2: the cut,** by rule: the parent of the 40th `fix` commit from the end.

```bash
git -C <repo> rev-parse "$(git -C <repo> log --format='%H %s' | grep -iE '^[0-9a-f]+ fix' | sed -n 40p | cut -d' ' -f1)^"
```

- [ ] **Step 3: the key.** Read those 40 commits. Keep each defect that is in the code at the
  cut and either shows to a user or loses or corrupts data; no styling. One entry: `id`,
  `kind` (`planted` or `windows`), `fixed_in`, `what`. Check each against the code at the cut.
  Write it to `expected.local.json` before any review runs.
- [ ] **Step 4: image:** same shape as task 4, from its manifests at the cut. Node packages go
  to `/node_modules`, which Node finds from `/work`.
- [ ] **Step 5: tell the user the cost** (about 75% of a 5-hour window), then
  `node eval/run.mjs --only <name> --vs-solo --runs 1 --probe --out eval/runs-heldout3`, then
  the same with `--solo-only --runs 2`, then the judge.
- [ ] **Step 6: apply the rule:** *k* = round(board cost / mean solo cost), at least 1; *U* =
  mean union of *k* solo runs; better at *U* + 2; *k* above 3: not shown. Check every serious
  finding outside the key by hand, both arms; a false `[ran]` counts double.

---

### Task 6: say what was measured

- [ ] `METHODOLOGY.md`: both results, with their limits.
- [ ] `README.md`: a `--probe` row in the usage table ("Prove suspicions by running the project
  in a throwaway copy (your own code only)"), the trust section, and in *Privacy* a third
  exception saying the copy is not a jail. The measured table only says what task 5 showed.
- [ ] `CHANGELOG.md` `[Unreleased]`: the reference check, `--probe`, the bench.
- [ ] `claude plugin validate .`, `node --test eval/*.test.mjs`, and a search of the tracked
  files for the private projects' names → nothing.
- [ ] Ask the user before committing, and again before releasing.
