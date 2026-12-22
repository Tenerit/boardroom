// One headless Claude Code call, shut off from the user's own setup. Shared by run.mjs
// (the reviews) and compare.mjs (the judge).
//
// `--allowedTools` alone is NOT enough to hold a reviewer to read-only: it adds to the
// user's own permissions (an `auto` mode or `Bash(npm *)` allow rule let the chair run
// `npm view` on the first real run). So:
//   --restricted        drops code-running tools and WebFetch, ignores user/project
//                       settings (their allow rules and permission mode), and confines
//                       file tools to the working directory;
//   --strict-mcp-config no MCP servers;
//   --settings          hooks off, so user hooks can't rewrite what the reviewer sees.
// Callers add --tools: the only tools that exist for that call.

import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function claude(args, { cwd, input, effort } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'br-settings-'));
  const settings = join(dir, 'settings.json');
  writeFileSync(settings, JSON.stringify({ disableAllHooks: true }));
  const argv = [...args, '--output-format', 'json', '--restricted', '--strict-mcp-config', '--settings', settings];
  if (argv.some((a) => /["$`%\n]/.test(a))) throw new Error('unsafe character in a shell argument');
  // shell: true so Windows resolves the npm `claude.cmd` shim; every argument is quoted.
  const cmd = ['claude', ...argv.map((a) => `"${a}"`)].join(' ');
  const env = { ...process.env };
  if (effort) Object.assign(env, { CLAUDE_CODE_EFFORT_LEVEL: effort, CLAUDE_CODE_SUBAGENT_EFFORT: effort });
  try {
    const r = spawnSync(cmd, {
      cwd: cwd ?? dir, input, env, shell: true, encoding: 'utf8', timeout: 45 * 60_000, maxBuffer: 64 * 1024 * 1024,
    });
    if (r.error) throw r.error;
    try {
      return JSON.parse(r.stdout);
    } catch {
      throw new Error(`claude did not return JSON (exit ${r.status}): ${(r.stderr || r.stdout).slice(0, 400)}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export const claudeVersion = () =>
  (spawnSync('claude --version', { shell: true, encoding: 'utf8' }).stdout || '').trim().split(' ')[0] || null;
