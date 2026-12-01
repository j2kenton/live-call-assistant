import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const call = fileURLToPath(new URL('../bin/call.mjs', import.meta.url));
const fakeCli = fileURLToPath(new URL('./launchers.mjs', import.meta.url));
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lca-setup-test-'));
const data = path.join(root, 'defaults');
const stories = path.join(root, 'Stories');
const notes = path.join(root, 'Notes');
const meetings = path.join(root, 'meetings');
const meeting = path.join(meetings, 'mock');
const settingsFile = path.join(data, 'config.json');
const env = {
  ...process.env, LCA_DATA_DIR: data, LCA_SOURCE: 'wispr', LCA_WISPR_DIR: meetings,
  LCA_CLAUDE_BIN: fakeCli, LCA_CODEX_BIN: fakeCli, LCA_AGY_BIN: fakeCli,
};
delete env.LCA_COACH_STORIES_DIR;
delete env.LCA_NOTES_DIR;

function run(args, input = '') {
  const result = spawnSync(process.execPath, [call, ...args], { cwd: root, env, input, encoding: 'utf8', timeout: 10_000 });
  assert.ifError(result.error);
  return { code: result.status, output: result.stdout + result.stderr };
}

try {
  for (const folder of [data, stories, notes, meeting]) fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(settingsFile, '{"settleSeconds":1,"custom":"keep me"}\n');
  fs.writeFileSync(path.join(stories, 'Synthetic Story.md'), 'Fictional behavioral story');
  fs.writeFileSync(path.join(stories, 'Irrelevant Orbit.md'), 'Asteroids and meteorites.');
  fs.writeFileSync(path.join(notes, 'Launch Window.txt'), 'The launch window starts on Thursday.');
  fs.writeFileSync(path.join(data, 'coach.md'), 'Fictional coaching profile');

  assert.match(run(['check']).output, /Run node bin\/call.mjs setup first/);
  const setup = run([], '\n3\n1\n3\n\n');
  assert.equal(setup.code, 0, setup.output);
  assert.match(setup.output, /Choose your assistant\s+1\. Claude Code\s+2\. Codex\s+3\. Antigravity/);
  assert.match(setup.output, /Type a number and press Enter:/);
  assert.match(setup.output, /Enter a number from 1 to 3/);
  assert.match(setup.output, /press Enter for Live coaching and story lookup/);
  assert.match(setup.output, /Setup saved/);
  const saved = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
  assert.deepEqual(saved, { settleSeconds: 1, custom: 'keep me', launcher: {
    provider: 'antigravity', skill: 'call-coach', mode: 'review', referenceDir: stories,
  } });
  assert.match(run(['check']).output, /Antigravity · Coaching · Quiet review \(debrief only\) · 2 stories available/);
  assert.match(run(['check', '--assistant', 'claude']).output, /Claude Code · Coaching · Quiet review/);
  assert.match(run(['check', '--assistant', 'codex', '--mode', 'full']).output, /Codex · Coaching · Live coaching and story lookup/);
  assert.deepEqual(JSON.parse(fs.readFileSync(settingsFile, 'utf8')), saved);
  assert.match(run(['setup'], '1\n').output, /Setup cancelled/);
  assert.deepEqual(JSON.parse(fs.readFileSync(settingsFile, 'utf8')), saved);

  fs.writeFileSync(path.join(meeting, 'live.ndjson'), JSON.stringify({
    text: 'Review-only words mention Synthetic Story', startEpochMs: Date.now(), speaker: { source: 'system' },
  }) + '\n');
  assert.match(run(['check']).output, /Wispr has an active transcript/);
  const child = spawn(process.execPath, [call, '--assistant', 'claude'], { cwd: root, env });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  const exited = new Promise((resolve, reject) => { child.once('close', resolve); child.once('error', reject); });
  try {
    for (let i = 0; i < 120 && !/Review mode is ready/.test(output); i++) await delay(50);
    assert.match(output, /Review mode is ready/);
    assert.doesNotMatch(output, /Review-only words/);
    child.stdin.end('off\n');
    assert.equal(await exited, 0, output);
    assert.match(output, /"kind":"recap".*Fictional behavioral story/);
    assert.doesNotMatch(output, /Asteroids and meteorites/);
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.stdin.end();
  }

  const changed = run(['setup'], '2\n2\n\n');
  assert.equal(changed.code, 0, changed.output);
  assert.match(run(['check']).output, /Codex · Notes Q&A · Live help · 1 note available/);
  assert.equal(JSON.parse(fs.readFileSync(settingsFile, 'utf8')).custom, 'keep me');
  console.log('ok - first-run setup, saved defaults, assistant switch, shared Claude launch, and local notes');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
