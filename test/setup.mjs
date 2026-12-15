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

async function finishReview(args) {
  const child = spawn(process.execPath, [call, ...args], { cwd: root, env });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { output += chunk; });
  const exited = new Promise((resolve, reject) => { child.once('close', resolve); child.once('error', reject); });
  try {
    for (let i = 0; i < 120 && !/Review mode is ready/.test(output) && child.exitCode === null; i++) await delay(50);
    assert.match(output, /Review mode is ready/);
    assert.doesNotMatch(output, /Review-only words/);
    child.stdin.end('off\n');
    assert.equal(await exited, 0, output);
    return JSON.parse(output.split(/\r?\n/).find((line) => line.includes('"kind":"recap"')));
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.stdin.end();
  }
}

try {
  for (const folder of [data, stories, notes, meeting]) fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(settingsFile, '{"settleSeconds":1,"custom":"keep me"}\n');
  fs.writeFileSync(path.join(stories, 'Synthetic Story.md'), 'Fictional behavioral story');
  fs.writeFileSync(path.join(stories, 'Irrelevant Orbit.md'), 'Asteroids and meteorites.');
  fs.writeFileSync(path.join(notes, 'Launch Window.txt'), 'The launch window starts on Thursday.');
  fs.writeFileSync(path.join(data, 'coach.md'), 'Fictional coaching profile');

  assert.match(run(['check']).output, /Run node bin\/call.mjs setup first/);
  const setup = run([], '\n3\n1\n3\n\n\n');
  assert.equal(setup.code, 0, setup.output);
  assert.match(setup.output, /Choose your assistant\s+1\. Claude Code\s+2\. Codex\s+3\. Antigravity/);
  assert.match(setup.output, /Type a number and press Enter:/);
  assert.match(setup.output, /Enter a number from 1 to 3/);
  assert.match(setup.output, /press Enter for Live coaching and reference lookup/);
  assert.match(setup.output, /General coaching\s+2\. Coding\s+3\. Product architecture\s+4\. Behavioral/);
  assert.match(setup.output, /Setup saved/);
  assert.match(setup.output, /Start your Wispr Flow meeting, then run npm run call/);
  assert.match(setup.output, /without a call first, run npm run call -- --mode swap/);
  const saved = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
  assert.deepEqual(saved, { settleSeconds: 1, custom: 'keep me', launcher: {
    provider: 'antigravity', skill: 'call-coach', mode: 'review', referenceDir: stories,
  } });
  assert.match(run(['check']).output, /Antigravity · Coaching · Quiet review \(debrief only\) · 2 stories available/);
  assert.match(run(['check', '--assistant', 'claude']).output, /Claude Code · Coaching · Quiet review/);
  assert.match(run(['check', '--assistant', 'codex', '--mode', 'full']).output, /Codex · Coaching · Live coaching and reference lookup/);
  assert.deepEqual(JSON.parse(fs.readFileSync(settingsFile, 'utf8')), saved);
  assert.match(run(['setup'], '1\n').output, /Setup cancelled/);
  assert.deepEqual(JSON.parse(fs.readFileSync(settingsFile, 'utf8')), saved);

  fs.writeFileSync(path.join(meeting, 'live.ndjson'), JSON.stringify({
    text: 'Review-only words mention Synthetic Story', startEpochMs: Date.now(), speaker: { source: 'system' },
  }) + '\n');
  assert.match(run(['check']).output, /Wispr has an active transcript/);
  const legacyRecap = await finishReview(['--assistant', 'claude']);
  assert.deepEqual(legacyRecap.stories, [{ name: 'Synthetic Story.md', text: 'Fictional behavioral story' }]);

  const stockCoding = run(['setup'], '\n\n\n2\n\n');
  assert.equal(stockCoding.code, 0, stockCoding.output);
  assert.match(run(['check']).output, /Coding · Bundled guide/);
  assert.match(run(['check', '--topic', 'Behavioral']).output, /Behavioral · Bundled guide/);
  const codingRecap = await finishReview(['--assistant', 'codex']);
  assert.equal(codingRecap.coachingTopic, 'Coding');
  assert.deepEqual(codingRecap.references, []);
  const behavioralRecap = await finishReview(['--assistant', 'antigravity', '--topic', 'Behavioral']);
  assert.equal(behavioralRecap.coachingTopic, 'Behavioral');
  assert.deepEqual(behavioralRecap.references, []);

  const designFile = path.join(root, 'Design playbook.md');
  fs.writeFileSync(designFile, 'Ask which user flow needs the strictest consistency.');
  const design = run(['setup'], '\n\n\n3\nmissing.pdf\n"Design playbook.md"\n');
  assert.equal(design.code, 0, design.output);
  assert.match(design.output, /Choose a Markdown or text file/);
  assert.match(run(['check']).output, /Product architecture · Bundled guide · 1 coaching reference available/);
  assert.match(run(['check', '--topic', 'general']).output, /2 stories available/);
  assert.match(run(['check', '--topic', 'unknown']).output, /Unknown coaching topic/);
  for (const provider of ['claude', 'codex', 'antigravity']) {
    const recap = await finishReview(['--assistant', provider, '--topic', 'product architecture']);
    assert.equal(recap.coachingTopic, 'Product architecture');
    assert.deepEqual(recap.references, [{ name: 'Design playbook.md', text: 'Ask which user flow needs the strictest consistency.' }]);
    assert.equal(recap.stories, undefined);
  }

  const codingFolder = path.join(root, 'Coding prep');
  fs.mkdirSync(codingFolder);
  fs.writeFileSync(path.join(codingFolder, 'Coding.md'), 'Bring a test case.');
  fs.writeFileSync(path.join(codingFolder, 'Notes.txt'), 'Explain the complexity.');
  const coding = run(['setup'], '\n\n\n5\nproduct architecture\nCoding interviews\nCoding prep\n');
  assert.equal(coding.code, 0, coding.output);
  assert.match(coding.output, /Enter a new topic name/);
  assert.match(run(['check']).output, /Coding interviews · 2 coaching references available/);
  const renamedFile = path.join(root, 'Updated design notes.txt');
  fs.renameSync(designFile, renamedFile);
  assert.match(run(['check', '--topic', 'Product architecture']).output, /Run npm run setup to update/);
  const updated = run(['setup'], '\n\n\n3\nUpdated design notes.txt\n');
  assert.equal(updated.code, 0, updated.output);
  assert.match(run(['check']).output, /Product architecture · Bundled guide · 1 coaching reference available/);
  const cleared = run(['setup'], '\n\n\n3\n-\n');
  assert.equal(cleared.code, 0, cleared.output);
  assert.match(run(['check']).output, /Product architecture · Bundled guide\s+Coaching guide/);
  assert.match(run(['check', '--topic', 'Coding interviews']).output, /Coding interviews · 2 coaching references available/);

  const changed = run(['setup'], '2\n2\n\n');
  assert.equal(changed.code, 0, changed.output);
  assert.match(run(['check']).output, /Codex · Notes Q&A · Live help · 1 note available/);
  assert.match(run(['check', '--topic', 'Coding interviews']).output, /--topic requires the Coaching workflow/);
  const finalConfig = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
  assert.equal(finalConfig.custom, 'keep me');
  assert.deepEqual(finalConfig.launcher.coachingTopics, [
    { name: 'Coding interviews', referencePath: codingFolder },
  ]);
  console.log('ok - setup, bundled guides, named coaching topics and references, all three providers, and local notes');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
