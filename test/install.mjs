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
  // Not on a phone, even when the tests run in Termux or in Ubuntu under Termux.
  PREFIX: '', LCA_TEST_TERMUX_HOME: path.join(root, 'no-termux'),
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

  // On a phone, in native Termux: nothing for transcription yet, and no assistant.
  const phoneHome = path.join(root, 'phone-home');
  fs.mkdirSync(phoneHome);
  const termuxData = path.join(root, 'termux-data');
  const termuxEnv = { ...bareEnv, HOME: phoneHome, PREFIX: '/data/data/com.termux/files/usr', LCA_DATA_DIR: termuxData };
  delete termuxEnv.LCA_SOURCE;
  const bareTermux = doctor(termuxEnv);
  assert.equal(bareTermux.code, 1, bareTermux.output);
  assert.match(bareTermux.output, /System: Android \(Termux\)/);
  assert.match(bareTermux.output, /Codex CLI not found \(pkg install codex/);
  assert.match(bareTermux.output, /Termux can't read the phone's storage yet\. Run termux-setup-storage/);
  assert.match(bareTermux.output, /Phone transcription isn't built yet \(missing ffmpeg, whisper\.cpp, a Whisper model\)/);
  assert.match(bareTermux.output, /run pkg install ffmpeg, then node bin\/phone\.mjs probe/);
  assert.match(bareTermux.output, /Transcript source is Wispr Flow\. bash bin\/setup-phone\.sh switches it/);
  assert.doesNotMatch(bareTermux.output, /Wispr Flow meetings folder/);
  assert.match(bareTermux.output, /Next: Install Codex: pkg install codex/);

  // Then Codex and a saved setup, before transcription is built: try it without a call first.
  fs.mkdirSync(termuxData);
  fs.writeFileSync(path.join(termuxData, 'config.json'), JSON.stringify({ launcher: { provider: 'codex', skill: 'call-coach', mode: 'light' } }));
  const startSmall = doctor({ ...termuxEnv, LCA_CODEX_BIN: fakeCli });
  assert.equal(startSmall.code, 0, startSmall.output);
  assert.match(startSmall.output, /Next: Try it without a call: npm run call -- --mode swap\. To coach real calls, run bash bin\/setup-phone\.sh/);

  // Everything built, with a stand-in ffmpeg, whisper-cli and model, and source set to the phone.
  const tools = path.join(root, 'phone-tools');
  fs.mkdirSync(tools);
  fs.writeFileSync(path.join(tools, 'ffmpeg'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  fs.mkdirSync(path.join(phoneHome, 'whisper.cpp', 'build', 'bin'), { recursive: true });
  fs.writeFileSync(path.join(phoneHome, 'whisper.cpp', 'build', 'bin', 'whisper-cli'), '', { mode: 0o755 });
  fs.mkdirSync(path.join(phoneHome, 'whisper.cpp', 'models'));
  fs.writeFileSync(path.join(phoneHome, 'whisper.cpp', 'models', 'ggml-small.bin'), '');
  const recordings = path.join(root, 'recordings');
  fs.mkdirSync(recordings);
  fs.writeFileSync(path.join(termuxData, 'config.json'), JSON.stringify({
    source: 'phone', recordingsDir: recordings, launcher: { provider: 'codex', skill: 'call-coach', mode: 'light' },
  }));
  if (process.platform !== 'win32') {
    const built = doctor({ ...termuxEnv, LCA_CODEX_BIN: fakeCli, PATH: tools });
    assert.equal(built.code, 0, built.output);
    assert.match(built.output, /ok\s+Call recordings folder: /);
    assert.match(built.output, /ok\s+Transcription: whisper\.cpp with ggml-small\.bin/);
    assert.match(built.output, /Phone listener is not running/);
    assert.match(built.output, /Next: Try it without a call: npm run call -- --mode swap\. For a live mock, make a recorded phone call and run npm run call\./);
  }
  console.log('ok - check-up in Termux, before and after phone transcription is built');
  passed += 1;

  // Ubuntu under Termux: it has to share Termux's data folder to see the transcripts.
  const fakeTermuxHome = path.join(root, 'termux-home');
  fs.mkdirSync(path.join(fakeTermuxHome, '.live-call-assistant'), { recursive: true });
  fs.writeFileSync(path.join(fakeTermuxHome, '.live-call-assistant', 'config.json'), JSON.stringify({ source: 'phone' }));
  const ubuntuHome = path.join(root, 'ubuntu-home');
  fs.mkdirSync(ubuntuHome);
  const ubuntuEnv = { ...bareEnv, HOME: ubuntuHome, LCA_TEST_TERMUX_HOME: fakeTermuxHome, LCA_CODEX_BIN: fakeCli };
  delete ubuntuEnv.LCA_DATA_DIR;
  delete ubuntuEnv.LCA_SOURCE;
  if (process.platform === 'linux') {
    const apart = doctor(ubuntuEnv);
    assert.match(apart.output, /System: Android \(Ubuntu under Termux\)/);
    assert.match(apart.output, /need\s+This Ubuntu has its own data folder/);
    assert.match(apart.output, new RegExp(`ln -s ${fakeTermuxHome}/\\.live-call-assistant ~/\\.live-call-assistant`));
    assert.match(apart.output, /Next: Link this Ubuntu to Termux's data folder/);
    assert.doesNotMatch(apart.output, /Transcript source is not the phone/);
    fs.symlinkSync(path.join(fakeTermuxHome, '.live-call-assistant'), path.join(ubuntuHome, '.live-call-assistant'));
    const linked = doctor(ubuntuEnv);
    assert.match(linked.output, /ok\s+Shares Termux's data folder/);
    assert.doesNotMatch(linked.output, /Transcript source is not the phone/);
    assert.doesNotMatch(linked.output, /Wispr Flow meetings folder/);
    console.log('ok - check-up in Ubuntu under Termux sees whether it shares Termux\'s data folder');
    passed += 1;
  } else {
    console.log('skip - Ubuntu under Termux check-up (Linux only)');
  }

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

    // In Termux, without a terminal: no questions and nothing installed, only the next step.
    const stubs = path.join(root, 'stubs');
    fs.mkdirSync(stubs);
    const pkgLog = path.join(root, 'pkg.log');
    // A stand-in for Termux's pkg: logs its arguments, and "installs" codex as a script that does nothing.
    fs.writeFileSync(path.join(stubs, 'pkg'), `#!/bin/sh\nprintf '%s\\n' "$*" >> '${pkgLog}'\ncase "$*" in *codex*) printf '#!/bin/sh\\nexit 0\\n' > '${stubs}/codex'; chmod +x '${stubs}/codex' ;; esac\n`, { mode: 0o755 });
    const termuxBoot = { ...bootEnv, PREFIX: '/data/data/com.termux/files/usr', LCA_DIR: path.join(home, 'phone-copy'), LCA_DATA_DIR: path.join(root, 'boot-data') };
    delete termuxBoot.LCA_CODEX_BIN;
    const quiet = spawnSync('bash', [path.join(ROOT, 'bin', 'bootstrap.sh')], { env: { ...termuxBoot, PATH: `${stubs}${path.delimiter}${process.env.PATH}` }, encoding: 'utf8', input: '', timeout: 60_000 });
    assert.match(quiet.stdout, /Android \(Termux\)/, quiet.stdout + quiet.stderr);
    assert.match(quiet.stdout, /To coach recorded phone calls, also run: bash bin\/setup-phone\.sh/);
    assert.doesNotMatch(quiet.stdout, /Install Codex now|Build it now/);
    assert.equal(fs.existsSync(pkgLog), false, 'pkg must not run when git and Node.js are there');
    console.log('ok - bootstrap.sh in Termux without a terminal asks nothing and installs nothing');
    passed += 1;

    // In Termux, in a terminal, with no assistant: offers Codex, then setup, then the transcription build.
    const script = spawnSync('script', ['--version'], { encoding: 'utf8' });
    if (process.platform !== 'linux' || script.status !== 0) {
      console.log('skip - bootstrap.sh questions in Termux (needs Linux script)');
    } else {
      // Only the tools the installer needs, so no real assistant CLI is found.
      for (const tool of ['git', 'chmod']) {
        const found = spawnSync('sh', ['-c', `command -v ${tool}`], { encoding: 'utf8' }).stdout.trim();
        fs.symlinkSync(found, path.join(stubs, tool));
      }
      fs.symlinkSync(process.execPath, path.join(stubs, 'node'));
      const bashPath = spawnSync('sh', ['-c', 'command -v bash'], { encoding: 'utf8' }).stdout.trim();
      const scriptPath = spawnSync('sh', ['-c', 'command -v script'], { encoding: 'utf8' }).stdout.trim();
      const asked = spawnSync(scriptPath, ['-qec', `${bashPath} ${path.join(ROOT, 'bin', 'bootstrap.sh')}`, '/dev/null'], {
        env: { ...termuxBoot, LCA_DIR: path.join(home, 'phone-copy-2'), PATH: stubs, SHELL: bashPath },
        input: 'y\nn\nn\nn\n', encoding: 'utf8', timeout: 60_000,
      });
      const out = asked.stdout;
      assert.match(out, /No assistant yet\. Codex CLI is in Termux's packages/, out);
      assert.match(fs.readFileSync(pkgLog, 'utf8'), /^install -y codex$/m);
      assert.match(out, /Sign in to Codex now\?/);
      assert.match(out, /ok\s+Codex CLI/);
      assert.match(out, /Run setup now\?/);
      assert.match(out, /Phone call transcription isn't built yet/);
      assert.match(out, /Build it now\? \[y\/N\]/);
      assert.match(out, /To coach recorded phone calls, also run: bash bin\/setup-phone\.sh/);
      assert.equal(asked.status, 0, out);
      console.log('ok - bootstrap.sh in Termux asks before installing Codex and before building transcription');
      passed += 1;
    }
  }
  console.log(`${passed} install tests passed`);
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
