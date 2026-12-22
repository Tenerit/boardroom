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
