// The comparison end to end, with a fake `claude` on PATH: no model call, no cost.
//   node --test eval/compare.test.mjs

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

// `boardFinds` / `soloFinds`: the item kinds each arm's fake reports mention.
function compareWith({ boardFinds, soloFinds, judgeInvents = false, severity = 'major' }) {
  const dir = mkdtempSync(join(tmpdir(), 'br-test-'));
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'fake.mjs'), `
import { readFileSync } from 'node:fs';
const argv = process.argv.slice(2);
if (argv.includes('--version')) { console.log('9.9.9 (Fake)'); process.exit(0); }
const done = (result) => console.log(JSON.stringify({ result, total_cost_usd: 0.5, duration_ms: 1000 }));
const tools = argv[argv.indexOf('--tools') + 1];
if (tools === '') {
  const input = readFileSync(0, 'utf8');
  const questions = JSON.parse(input.split('<questions>')[1].split('</questions>')[0]);
  const review = input.split('<review>')[1];
  done('Here: ' + JSON.stringify(questions.map(({ id }) => {
    const line = 'The **report** mentions ' + id + ' here.';
    return review.includes(line) || ${judgeInvents} ? { id, answer: '${severity}', quote: line.replaceAll('*', '') } : { id, answer: 'no', quote: '' };
  })));
} else {
  const solo = !tools.includes('Agent');
  if (solo === argv.includes('--plugin-dir')) throw new Error('only the board may load the plugin');
  const items = JSON.parse(readFileSync(${JSON.stringify(join(here, 'expected.json'))}, 'utf8'));
  const name = process.cwd().split(/[\\\\/]/).at(-1);
  const kinds = solo ? ${JSON.stringify(soloFinds)} : ${JSON.stringify(boardFinds)};
  const lines = items[name].items.filter((i) => kinds.includes(i.kind)).map((i) => 'The **report** mentions ' + i.id + ' here.');
  done(lines.join('\\n') + '\\n\`\`\`yaml\\ndecision: NOT_YET\\n\`\`\`');
}
`);
  writeFileSync(join(bin, 'claude.cmd'), '@node "%~dp0fake.mjs" %*\r\n');
  writeFileSync(join(bin, 'claude'), '#!/bin/sh\nexec node "$(dirname "$0")/fake.mjs" "$@"\n');
  chmodSync(join(bin, 'claude'), 0o755);

  const env = { ...process.env };
  const pathKey = Object.keys(env).find((k) => k.toUpperCase() === 'PATH');
  env[pathKey] = bin + delimiter + env[pathKey];
  const node = (script, ...args) => {
    const r = spawnSync(process.execPath, [join(here, script), '--out', dir, ...args], { env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr + r.stdout);
    return r.stdout;
  };
  node('run.mjs', '--vs-solo', '--runs', '1', '--only', 'ledgersync,deskmate,flagpost');
  const output = node('compare.mjs');
  return { output, dir, node };
}

test('the board finds more: ahead, with the cost of both arms', () => {
  const { output, dir, node } = compareWith({ boardFinds: ['planted', 'tension'], soloFinds: ['tension'] });
  assert.match(output, /BOARD AHEAD/);
  assert.match(output, /real defects found\s+100%\s+0%/);
  assert.match(output, /decoys flagged.*\s+0%\s+0%/);
  assert.match(output, /mean cost per run\s+\$0\.50\s+\$0\.50/);
  assert.match(output, /board: NOT_YET×1\s+solo: NOT_YET×1/);
  assert.equal(JSON.parse(readFileSync(join(dir, 'runs-solo', 'costs.jsonl'), 'utf8').split('\n')[0]).claude_version, '9.9.9');
  assert.match(node('compare.mjs', '--dry-run'), /6 reports, 0 left to judge/);
});

test('finding more while flagging decoys is not a win', () => {
  assert.match(compareWith({ boardFinds: ['planted', 'decoy'], soloFinds: [] }).output, /MIXED — the board finds more/);
});

test('both find everything: no conclusion', () => {
  assert.match(compareWith({ boardFinds: ['planted'], soloFinds: ['planted'] }).output, /TOO EASY/);
});

test('both find nothing extra: one Claude is enough', () => {
  assert.match(compareWith({ boardFinds: ['tension'], soloFinds: ['tension'] }).output, /ONE CLAUDE IS ENOUGH/);
});

test('a minor mention counts as finding a defect, not as flagging a decoy', () => {
  const { output } = compareWith({ boardFinds: ['planted', 'decoy'], soloFinds: [], severity: 'minor' });
  assert.match(output, /real defects found\s+100%\s+0%/);
  assert.match(output, /decoys flagged.*\s+0%\s+0%/);
});

test('an answer whose quote is not in the report does not count', () => {
  const { output } = compareWith({ boardFinds: [], soloFinds: [], judgeInvents: true });
  assert.match(output, /real defects found\s+0%\s+0%/);
  assert.match(output, /⚠ 44 answer\(s\) not counted/);
});
