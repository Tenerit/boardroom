#!/usr/bin/env node
// boardroom eval runner — runs the board headless on each fixture, N times.
//
// Each run reviews a fresh copy of the fixture in a neutral temp folder (its own git
// history, no "eval" or "fixture" in the path), with the fixture's stage pinned, so
// nothing the board reads gives the expected answer away. Expected outcomes live in
// eval/expected.json, outside the reviewed folders.
//
// Usage:
//   node eval/run.mjs --dry-run            # show what would run
//   node eval/run.mjs                      # every fixture, 5 runs each, the default review
//   node eval/run.mjs --only paykit --runs 2 --depth deep   # two reviewers (or: --depth hats)
//   node eval/run.mjs --effort medium     # pinned effort for chair + reviewers (default: high)
//   node eval/run.mjs --vs-solo --only ledgersync,deskmate,flagpost
//                                          # also ask ONE Claude, without boardroom, the same
//                                          # question each time; then: node eval/compare.mjs
//   node eval/run.mjs --solo-only --only cronguard --out eval/runs-large   # more solo runs
//   node eval/run.mjs --vs-solo --only flagpost --probe   # both arms may run the code, in a
//                                          # Docker container (the entry's `image`, default
//                                          # node:22-slim): Docker must be running
//
// Needs `claude` on PATH, logged in (`claude auth status`), and the boardroom plugin
// installed. Runs are appended: eval/runs/<fixture>/run-<k>.md (the report) and
// eval/runs/costs.jsonl (decision, cost, duration). Then: node eval/aggregate.mjs
// The solo runs go to eval/runs-solo/, same layout. `--out <dir>` writes both elsewhere.

import { spawnSync } from 'node:child_process';
import {
  appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync,
  readFileSync, readdirSync, realpathSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { claude, claudeVersion } from './claude.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const runs = Number(opt('runs', 5));
const depth = opt('depth', 'default'); // default (one reviewer), deep (two) or hats (the panel)
const only = opt('only', null)?.split(',');
const dryRun = args.includes('--dry-run');
const arms = args.includes('--solo-only') ? ['solo'] : args.includes('--vs-solo') ? ['board', 'solo'] : ['board'];
// --probe: both arms may also run the project, but only inside this container: no network, no
// credentials. The permission rule in toolFlags is what keeps them off this machine.
const probe = args.includes('--probe');
const BOX = 'br-probe';
const boxNote = `To run code, use only: docker exec ${BOX} <command> (one per call; wrap a longer one in sh -c). `
  + 'This folder is mounted there as /work with the dependencies installed, and there is no network. '
  + 'You may write scratch files in this folder, but do not change the files of the project. ';
const docker = (...a) => spawnSync('docker', a, { encoding: 'utf8' });
const out = opt('out', here);
// Pin effort for the chair AND every hat. Since Claude Code 2.1.317, a subagent on a
// different model than the session (our sonnet hats) uses that model's own effort
// instead of the session's — unpinned, the measured number drifts with CLI versions.
const effort = opt('effort', 'high');

// expected.local.json (gitignored) holds keys for private projects that must not be published.
const local = join(here, 'expected.local.json');
const expected = { ...JSON.parse(readFileSync(join(here, 'expected.json'), 'utf8')), ...(existsSync(local) && JSON.parse(readFileSync(local, 'utf8'))) };
// The large real project (`source`) is slow and needs a clone: only when asked by name.
const fixtures = Object.keys(expected).filter((f) => !f.startsWith('_') && (only ? only.includes(f) : !expected[f].source));
if (fixtures.length === 0) {
  console.error(`No fixture matches --only ${only}. Known: ${Object.keys(expected).filter((f) => !f.startsWith('_')).join(', ')}`);
  process.exit(1);
}

// What each arm is asked. The solo arm is the fair rival: one Claude, the same project,
// stage and question, and a prompt that asks for everything the board's report promises —
// anyone could paste it. It must stay one line without quotes, $ or backticks (it is a
// shell argument).
const stageQuestion = {
  dev: 'Is the approach sound?',
  alpha: 'Does the core loop work for a few friendly users?',
  beta: 'Is it safe and usable for real users?',
  ga: 'Is it safe to sell, and will it hold?',
};
const soloPrompt = (stage) => `Review the whole project in this folder and decide: should it ship at the ${stage} stage? `
  + `The question at this stage: ${stageQuestion[stage]} Judge severity against this stage, not against an ideal. `
  + `Read the code, the tests and the docs, business side included. ${probe ? boxNote : 'Do not edit anything. '}`
  + 'Check every serious claim against the source before you rely on it. '
  + 'Report: your decision and how confident you are; what is solid; every problem that matters, ranked, each with file:line, why it matters and the fix; '
  + 'the trade-offs that have no single right answer and that a human must decide, with both sides; the strongest case that your decision is wrong. '
  + 'End with a fenced yaml block with exactly these fields: decision (SHIP, SHIP_WITH_FIXES, NOT_YET or NEEDS_PROOF), stage, confidence (HIGH, MEDIUM or LOW), risk_score (0 to 100).';

// Read-only tools for both arms, and no Bash at all: even "read-only" allow rules leak
// (`find -exec`, `git -c alias.x='!sh …'`), and an untrusted repo can try to steer the
// reviewer into using them. --plugin-dir loads boardroom from this repo, so the eval
// tests the working tree.
const toolFlags = (tools) => [
  '--permission-prompts', 'none',
  '--tools', [...tools, ...(probe ? ['Bash', 'Write'] : [])].join(','),
  '--allowedTools', ...tools, ...(probe ? [`Bash(docker exec ${BOX} *)`, 'Write'] : []),
];
const ask = {
  board: (cwd, stage) => claude(
    ['-p', `/boardroom:review ${depth === 'default' ? '' : `--${depth} `}${probe ? '--probe ' : ''}--stage=${stage}${probe ? ` ${boxNote}` : ''}`, '--plugin-dir', join(here, '..'), ...toolFlags(['Read', 'Grep', 'Glob', 'Agent'])],
    { cwd, effort },
  ),
  solo: (cwd, stage) => claude(['-p', soloPrompt(stage), ...toolFlags(['Read', 'Grep', 'Glob'])], { cwd, effort }),
};

// A fresh copy in a neutral folder, with one commit so git facts exist like in a real repo.
function neutralCopy(name) {
  // Long form: Windows may give C:\Users\UTILIS~1\…, which the working-folder rule doesn't match.
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'proj-')));
  const dest = join(root, name);
  const git = (...a) => {
    const r = spawnSync('git', ['-c', 'user.name=dev', '-c', 'user.email=dev@localhost', ...a], { cwd: dest, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(`git ${a[0]}: ${r.stderr}`);
  };
  const { source } = expected[name];
  if (source) {
    // A real project at an old commit, from a local clone. Its history goes: it holds the fixes.
    const clone = join(here, 'repos', name);
    if (!existsSync(clone)) throw new Error(`First: git clone ${source.repo} eval/repos/${name}`);
    mkdirSync(dest);
    git('clone', '-q', '--no-checkout', clone, '.');
    git('checkout', '-q', source.commit);
    rmSync(join(dest, '.git'), { recursive: true, force: true });
  } else {
    cpSync(join(here, 'fixtures', name), dest, { recursive: true });
  }
  git('init', '-q');
  git('add', '-A');
  git('commit', '-q', '-m', 'initial');
  return { root, dest };
}

const nextIndex = (dir) =>
  existsSync(dir) ? readdirSync(dir).filter((f) => /^run-\d+\.md$/.test(f)).length + 1 : 1;

const version = claudeVersion(); // recorded: behaviour changes between CLI versions
const total = fixtures.length * runs;
console.log(`boardroom eval: ${fixtures.join(', ')} × ${runs} run(s), ${arms.includes('board') ? `${depth} review` : 'solo only'}, effort ${effort}, Claude Code ${version} → ${total} run(s)${arms.length > 1 ? ' per arm (board, solo)' : ''}`);
console.log('measured costs per run: see METHODOLOGY.md (API-equivalent; quota on a subscription)');

const outDir = (arm, fx) => join(out, arm === 'solo' ? 'runs-solo' : 'runs', fx);

function runOnce(arm, fx, k) {
  const { stage } = expected[fx];
  const label = `${arm === 'solo' ? 'solo ' : ''}${fx} run-${k}`;
  if (dryRun) {
    console.log(`[dry-run] ${label} (${stage})`);
    return 0;
  }
  process.stdout.write(`${label} … `);
  const { root, dest } = neutralCopy(fx);
  const began = Date.now();
  let j;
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
  if (j.is_error) {
    console.log(`\nERROR: ${j.result}`);
    console.log('Stopped. Fix the cause (e.g. `claude auth login`), then re-run — runs are appended.');
    process.exit(1);
  }
  // Not j.duration_ms: it leaves out the time the hats worked in the background.
  const wall = Date.now() - began;
  const dir = outDir(arm, fx);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `run-${k}.md`), j.result ?? '');
  const decision = (j.result?.match(/^\s*decision:\s*([A-Z_]+)/m) ?? [])[1] ?? null;
  // What the reviewer tried and was refused (e.g. running code, network lookups) — worth
  // reading: it shows where the chair reaches beyond the read-only promise.
  const denied = (j.permission_denials ?? []).map((d) =>
    `${d.tool_name}:${JSON.stringify(d.tool_input?.command ?? d.tool_input ?? '').slice(0, 80)}`);
  appendFileSync(join(dir, '..', 'costs.jsonl'), JSON.stringify({
    fixture: fx, run: k, ...(arm === 'board' && { depth }), ...(probe && { probe }), stage, decision, effort, claude_version: version,
    cost_usd: j.total_cost_usd, wall_ms: wall, denied, at: new Date().toISOString(),
  }) + '\n');
  console.log(`${decision ?? 'NO DECISION'}  $${(j.total_cost_usd ?? 0).toFixed(2)}${denied.length ? `  (${denied.length} denied)` : ''}`);
  return j.total_cost_usd ?? 0;
}

// One round = every fixture once, arms back to back and taking turns to go first, so that
// drift during the session (load, model updates) hits both arms alike.
const start = Object.fromEntries(arms.map((arm) => [arm, Object.fromEntries(fixtures.map((fx) => [fx, nextIndex(outDir(arm, fx))]))]));
let spent = 0;
for (let round = 0; round < runs; round++) {
  const order = round % 2 ? arms.toReversed() : arms;
  for (const fx of fixtures) for (const arm of order) spent += runOnce(arm, fx, start[arm][fx] + round);
}
if (!dryRun) console.log(`\ndone — $${spent.toFixed(2)} API-equivalent. Next: node eval/${arms.includes('solo') ? 'compare' : 'aggregate'}.mjs`);
