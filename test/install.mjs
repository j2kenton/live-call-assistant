// The check-up (bin/doctor.mjs) and the one-line installer (bin/bootstrap.sh). Run: npm test
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fakeCli = path.join(ROOT, 'test', 'launchers.mjs');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lca-install-test-'));
const data = path.join(root, 'data');
const claudeDir = path.join(root, 'claude');
const meetings = path.join(root, 'meetings');
const bareEnv = {
  ...process.env, LCA_DATA_DIR: data, CLAUDE_CONFIG_DIR: claudeDir, LCA_SOURCE: 'wispr',
  LCA_WISPR_DIR: path.join(root, 'no-meetings'), PATH: path.join(root, 'empty-bin'),
};
for (const name of ['LCA_CLAUDE_BIN', 'LCA_CODEX_BIN', 'LCA_AGY_BIN']) delete bareEnv[name];

function doctor(env, args = []) {
  const result = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'doctor.mjs'), ...args], { env, encoding: 'utf8', timeout: 10_000 });
  assert.ifError(result.error);
  return { code: result.status, output: result.stdout + result.stderr };
}

let passed = 0;
try {
  // Nothing installed: the one thing missing that every setup needs is an assistant.
  const empty = doctor(bareEnv);
  assert.equal(empty.code, 1, empty.output);
  assert.match(empty.output, /Install one assistant CLI/);
  assert.match(empty.output, /Wispr Flow meetings folder not found\. Only live calls need it/);
  assert.match(empty.output, /No coaching profile \(optional\)/);
  assert.match(empty.output, /Next: Install Claude Code, Codex CLI or Antigravity CLI/);
  assert.equal(fs.existsSync(data), false, 'the check-up must not create the data folder');
  console.log('ok - check-up with nothing installed');
  passed += 1;

  // One assistant and a Wispr folder, no setup yet.
  fs.mkdirSync(meetings, { recursive: true });
  const env = { ...bareEnv, LCA_CODEX_BIN: fakeCli, LCA_WISPR_DIR: meetings };
  const fresh = doctor(env);
  assert.equal(fresh.code, 0, fresh.output);
  assert.match(fresh.output, /ok\s+Codex CLI/);
  assert.match(fresh.output, /--\s+Claude Code CLI not found/);
  assert.match(fresh.output, /ok\s+Wispr Flow meetings folder/);
  assert.match(fresh.output, /Next: Run npm run setup/);
  assert.doesNotMatch(fresh.output, /slash commands/);

  // A broken config is reported, not thrown.
  fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(path.join(data, 'config.json'), '{ not json');
  assert.match(doctor(env).output, /is not valid JSON/);

  // Saved Coaching setup with a profile kept in a private references folder.
  fs.writeFileSync(path.join(data, 'config.json'), JSON.stringify({ launcher: { provider: 'codex', skill: 'call-coach', mode: 'light' } }));
  fs.mkdirSync(path.join(data, 'coaching-references'));
  fs.writeFileSync(path.join(data, 'coaching-references', 'coach.md'), 'Fictional coaching profile');
  const ready = doctor(env);
  assert.equal(ready.code, 0, ready.output);
  assert.match(ready.output, /Saved setup: Codex, Coaching, Live coaching nudges/);
  assert.match(ready.output, /Coaching profile: .*coaching-references/);
  assert.match(ready.output, /Next: Try it without a call: npm run call -- --mode swap/);
  console.log('ok - check-up with an assistant, a saved setup and a profile');
  passed += 1;

  // Claude Code slash commands: reported as missing, then as installed from this folder.
  const withClaude = { ...env, LCA_CLAUDE_BIN: fakeCli };
  assert.match(doctor(withClaude).output, /Claude Code slash commands not installed/);
  const install = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'install.mjs'), '--notes', root], { env: withClaude, encoding: 'utf8' });
  assert.equal(install.status, 0, install.stderr);
  assert.match(doctor(withClaude).output, /Claude Code slash commands are installed from this folder/);
  const skillFile = path.join(claudeDir, 'skills', 'call-coach', 'SKILL.md');
  fs.writeFileSync(skillFile, fs.readFileSync(skillFile, 'utf8').replaceAll(ROOT.replace(/\\/g, '/'), '/old/copy'));
  assert.match(doctor(withClaude).output, /installed from another copy \(\/old\/copy\)/);
  const viaLauncher = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'call.mjs'), 'doctor'], { env: withClaude, encoding: 'utf8' });
  assert.equal(viaLauncher.status, 0, viaLauncher.stderr);
  assert.match(viaLauncher.stdout, /Live Call Assistant check-up/);
  console.log('ok - check-up sees the Claude Code hook and skills, also as live-call doctor');
  passed += 1;

  // The one-line installer, against a copy of this checkout instead of GitHub.
  const git = spawnSync('git', ['-C', ROOT, 'rev-parse', 'HEAD'], { encoding: 'utf8' });
  const bash = spawnSync('bash', ['--version'], { encoding: 'utf8' });
  if (process.platform === 'win32' || git.status !== 0 || bash.status !== 0) {
    console.log('skip - bootstrap.sh (needs bash and a git checkout)');
  } else {
    const home = path.join(root, 'home');
    fs.mkdirSync(home);
    const target = path.join(home, 'live-call-assistant');
    const bootEnv = { ...env, HOME: home, LCA_REPO: `file://${ROOT}`, LCA_DIR: target, PATH: process.env.PATH, PREFIX: '' };
    const boot = () => spawnSync('bash', [path.join(ROOT, 'bin', 'bootstrap.sh')], { env: bootEnv, encoding: 'utf8', input: '', timeout: 60_000 });

    const first = boot();
    assert.equal(first.status, 0, first.stdout + first.stderr);
    assert.match(first.stdout, /Downloading to/);
    assert.match(first.stdout, /Live Call Assistant check-up/);
    assert.ok(fs.existsSync(path.join(target, 'bin', 'call.mjs')));
    assert.doesNotMatch(first.stdout, /Run setup now/, 'no prompt without a terminal');

    const again = boot();
    assert.equal(again.status, 0, again.stdout + again.stderr);
    assert.match(again.stdout, /Updating/);

    fs.appendFileSync(path.join(target, 'README.md'), '\nlocal edit\n');
    const dirty = boot();
    assert.equal(dirty.status, 0, dirty.stdout + dirty.stderr);
    assert.match(dirty.stdout, /has local changes, so it wasn't updated/);
    assert.match(fs.readFileSync(path.join(target, 'README.md'), 'utf8'), /local edit/);

    const occupied = path.join(home, 'something-else');
    fs.mkdirSync(occupied);
    const blocked = spawnSync('bash', [path.join(ROOT, 'bin', 'bootstrap.sh')], { env: { ...bootEnv, LCA_DIR: occupied }, encoding: 'utf8', input: '' });
    assert.equal(blocked.status, 1);
    assert.match(blocked.stderr, /isn't a copy of Live Call Assistant/);
    assert.deepEqual(fs.readdirSync(occupied), []);
    console.log('ok - bootstrap.sh downloads, updates, keeps local changes and leaves other folders alone');
    passed += 1;
  }
  console.log(`${passed} install tests passed`);
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
