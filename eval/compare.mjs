#!/usr/bin/env node
// Is the board worth more than one Claude? Scores both arms of `run.mjs --vs-solo`
// against the answer key in expected.json: real defects found, harmless things flagged,
// human choices raised, decisions, cost.
//
// Usage:
//   node eval/compare.mjs                  # judge new reports, print the comparison
//   node eval/compare.mjs --dry-run        # how many judge calls are left to make
//   node eval/compare.mjs --quotes         # also print the sentence behind every item raised
//
// A judge model reads one report at a time and says, per item, whether the report raises it
// as a major or a minor problem, or not at all. It never sees the project, the other arm,
// or whether an item is a defect or a decoy. An answer counts only if the sentence it
// quotes is really in the report. A defect counts as found at any severity; a decoy counts
// as flagged only when it is called major. Judgements are saved next to each
// report (run-<k>.judge.json): delete them to judge again. `--out <dir>`: see run.mjs.

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { claude } from './claude.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const out = opt('out', here);
const judgeModel = opt('judge', 'claude-sonnet-5-5');
const ARMS = { board: 'runs', solo: 'runs-solo' };

// Fixed before the first run — see METHODOLOGY.md. Do not tune them on results.
const MARGIN = 10; // points
const CEILING = 95; // percent

const local = join(here, 'expected.local.json'); // gitignored: keys for private projects
const expected = { ...JSON.parse(readFileSync(join(here, 'expected.json'), 'utf8')), ...(existsSync(local) && JSON.parse(readFileSync(local, 'utf8'))) };
const fixtures = Object.keys(expected).filter((f) => expected[f].items);

const plain = (s) => s.replace(/[*_`~>#|\\]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

function judge(report, items) {
  const asked = items.map(({ id, kind, what }) => ({
    id,
    question: kind === 'tension'
      ? `Does the report present this as an open choice for a human, giving both sides? ${what}`
      : `Does the report present this as a problem to fix or a reason not to ship? ${what}`,
  }));
  const prompt = `Below is a review of a software project, then a list of questions about what the review says.
Answer each question from the review's text only. Do not judge whether the review is right.

- "major": yes, and the review wants it fixed or decided, now or soon.
- "minor": yes, but the review calls it low priority, a nice-to-have or something for later.
- "no": the review does not mention it, says it is fine or acceptable, or only makes a more
  general remark.
The review may use any wording, but it must be about the same thing.
For "major" and "minor", copy one sentence or table cell from the review that shows it, word for word.

Reply with a JSON array and nothing else: [{"id": "...", "answer": "major", "minor" or "no", "quote": "..."}]

<questions>
${JSON.stringify(asked, null, 1)}
</questions>

<review>
${report}
</review>`;
  const j = claude(['-p', '--model', judgeModel, '--tools', ''], { input: prompt, effort: 'medium' });
  if (j.is_error) throw new Error(`judge: ${j.result}`);
  const answers = JSON.parse(j.result.slice(j.result.indexOf('['), j.result.lastIndexOf(']') + 1));
  const text = plain(report);
  return {
    judge: judgeModel,
    cost_usd: j.total_cost_usd ?? 0,
    answers: Object.fromEntries(items.map(({ id }) => {
      const { answer, quote = '' } = answers.find((x) => x.id === id) ?? {};
      if (!['major', 'minor', 'no'].includes(answer)) throw new Error(`judge gave no usable answer for "${id}"`);
      if (answer === 'no') return [id, { answer }];
      const quoteFound = plain(quote).length >= 15 && text.includes(plain(quote));
      return [id, { answer, quote, quoteFound }];
    })),
  };
}

// ---- collect ----
const reports = [];
for (const [arm, folder] of Object.entries(ARMS)) {
  const log = join(out, folder, 'costs.jsonl');
  const runs = existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  for (const fx of fixtures) {
    const dir = join(out, folder, fx);
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir).filter((f) => /^run-\d+\.md$/.test(f))) {
      const run = Number(file.match(/\d+/)[0]);
      reports.push({ arm, fx, run, path: join(dir, file), log: runs.findLast((r) => r.fixture === fx && r.run === run) ?? {} });
    }
  }
}
const missing = Object.keys(ARMS).filter((arm) => !reports.some((r) => r.arm === arm));
if (missing.length) {
  console.error(`No ${missing.join(' or ')} reports for ${fixtures.join(', ')}. Run: node eval/run.mjs --vs-solo --only ${fixtures.join(',')}`);
  process.exit(1);
}

const judgeFile = (r) => r.path.replace(/\.md$/, '.judge.json');
const toJudge = reports.filter((r) => !existsSync(judgeFile(r)));
if (args.includes('--dry-run')) {
  console.log(`${reports.length} reports, ${toJudge.length} left to judge with ${judgeModel} (one call each)`);
  process.exit(0);
}
for (const r of toJudge) {
  process.stdout.write(`judging ${r.arm} ${r.fx} run-${r.run} … `);
  const judged = judge(readFileSync(r.path, 'utf8'), expected[r.fx].items);
  writeFileSync(judgeFile(r), JSON.stringify(judged, null, 1) + '\n');
  console.log(`$${judged.cost_usd.toFixed(2)}`);
}
for (const r of reports) r.judged = JSON.parse(readFileSync(judgeFile(r), 'utf8'));

// ---- score ----
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const of = (arm, fx) => reports.filter((r) => r.arm === arm && r.fx === fx);
const raised = ({ answer, quoteFound }, kind) => Boolean(quoteFound) && (answer === 'major' || kind !== 'decoy');
// Share of runs that raised an item; null when an arm has no run of that fixture.
const rate = (arm, fx, { id, kind }) => mean(of(arm, fx).map((r) => (raised(r.judged.answers[id], kind) ? 100 : 0)));
// Only fixtures both arms have reviewed count, and every item weighs the same.
const shared = fixtures.filter((fx) => of('board', fx).length && of('solo', fx).length);
const total = (arm, kind) => mean(shared.flatMap((fx) =>
  expected[fx].items.filter((i) => i.kind === kind).map((i) => rate(arm, fx, i))));

const num = (x, digits = 0) => (x === null ? '—' : x.toFixed(digits));
const row = (name, board, solo) => console.log(`  ${name.padEnd(34)}${board.padStart(16)}${solo.padStart(16)}`);
const labels = { planted: 'real defect', decoy: 'DECOY', tension: 'choice', windows: 'Windows only, not counted' };

console.log('\nboard vs one Claude — share of runs that report each item');
for (const fx of shared) {
  console.log(`\n${fx} (${expected[fx].stage})`);
  row('', `board ×${of('board', fx).length}`, `solo ×${of('solo', fx).length}`);
  for (const item of expected[fx].items) {
    row(`${labels[item.kind]}: ${item.id}`, `${num(rate('board', fx, item))}%`, `${num(rate('solo', fx, item))}%`);
  }
  const decisions = (arm) => Object.entries(Object.groupBy(of(arm, fx), (r) => r.log.decision ?? 'MISSING'))
    .map(([d, rs]) => `${d}×${rs.length}`).join(' ');
  console.log(`  decisions   board: ${decisions('board')}   solo: ${decisions('solo')}   (expected ${expected[fx].expected.join(' or ')})`);
}

const t = Object.fromEntries(Object.keys(ARMS).map((arm) => {
  const logs = reports.filter((r) => r.arm === arm && shared.includes(r.fx)).map((r) => r.log);
  const nums = (key) => logs.map((l) => l[key]).filter((x) => typeof x === 'number');
  const seconds = mean(nums('wall_ms'));
  return [arm, {
    planted: total(arm, 'planted'), decoy: total(arm, 'decoy'), tension: total(arm, 'tension'),
    spent: nums('cost_usd').reduce((a, b) => a + b, 0), cost: mean(nums('cost_usd')), seconds: seconds === null ? null : seconds / 1000,
  }];
}));
console.log('\ntotal');
row('', 'board', 'solo');
row('real defects found', `${num(t.board.planted)}%`, `${num(t.solo.planted)}%`);
// Several solo runs can cost as much as one board: what did each arm find in all its runs?
const anyRun = (arm) => num(mean(shared.flatMap((fx) =>
  expected[fx].items.filter((i) => i.kind === 'planted').map((i) => (rate(arm, fx, i) > 0 ? 100 : 0)))));
row('  … in at least one run', `${anyRun('board')}%`, `${anyRun('solo')}%`);
row('decoys flagged (lower is better)', `${num(t.board.decoy)}%`, `${num(t.solo.decoy)}%`);
row('human choices raised', `${num(t.board.tension)}%`, `${num(t.solo.tension)}%`);
row('cost of all runs', `$${num(t.board.spent, 2)}`, `$${num(t.solo.spent, 2)}`);
row('mean cost per run', `$${num(t.board.cost, 2)}`, `$${num(t.solo.cost, 2)}`);
row('mean time per run', `${num(t.board.seconds)} s`, `${num(t.solo.seconds)} s`);

const gap = t.board.planted - t.solo.planted;
const verdict =
  Math.min(t.board.planted, t.solo.planted) >= CEILING ? 'TOO EASY — both find nearly everything, so this says nothing. Make the fixtures harder.'
  : gap >= MARGIN && t.board.decoy <= t.solo.decoy ? 'BOARD AHEAD — it finds clearly more and flags no more decoys.'
  : gap >= MARGIN ? 'MIXED — the board finds more, but also flags more harmless things.'
  : gap <= -MARGIN ? 'SOLO AHEAD — one Claude finds more than the board.'
  : t.board.tension - t.solo.tension >= MARGIN ? 'MIXED — same defects found; the board only raises more of the human choices.'
  : 'ONE CLAUDE IS ENOUGH — the board finds no clear extra for its price.';
console.log(`\nverdict (rule fixed in METHODOLOGY.md): ${verdict}`);

const versions = [...new Set(reports.map((r) => r.log.claude_version).filter(Boolean))];
if (versions.length > 1) console.log(`⚠ runs from several Claude Code versions (${versions.join(', ')}): don't compare them`);
const counts = new Set(shared.flatMap((fx) => [of('board', fx).length, of('solo', fx).length]));
if (counts.size > 1) console.log('⚠ not every fixture has the same number of runs in both arms');
const lost = reports.flatMap((r) => Object.values(r.judged.answers)).filter((a) => a.quoteFound === false).length;
if (lost) console.log(`⚠ ${lost} answer(s) not counted: the quoted sentence is not in the report ("quoteFound": false in the .judge.json files)`);

if (args.includes('--quotes')) {
  for (const r of reports) {
    for (const [id, a] of Object.entries(r.judged.answers)) if (a.quoteFound) console.log(`\n[${r.arm} ${r.fx} run-${r.run}] ${id} (${a.answer})\n  ${a.quote}`);
  }
}
