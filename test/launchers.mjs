import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const testFile = fileURLToPath(import.meta.url);
const commandFor = (provider) => fileURLToPath(new URL(`../bin/${provider}.mjs`, import.meta.url));

if (process.argv[2] === 'app-server') serveCodex();
else if (process.argv[2] === '--agent') serveAntigravity();
else if (process.argv[2] === '--print') serveClaude();
else {
  await testCalls('codex', 'Codex');
  await testCalls('antigravity', 'Antigravity');
  await testCalls('claude', 'Claude Code');
}

function responseFor(update, text) {
  return update?.kind === 'speech' && /Opening words/.test(update.transcript) && !/Automatic/.test(update.transcript)
    ? 'Listening…' : JSON.stringify(update ?? text);
}

function checkCoachingGuide(instructions, update) {
  const headings = {
    coding: '# Coding interview coaching',
    'product architecture': '# Product architecture and system design coaching',
    behavioral: '# Behavioral interview coaching',
  };
  const topic = update.coachingTopic?.toLowerCase();
  for (const [name, heading] of Object.entries(headings)) {
    assert.equal(instructions.includes(heading), topic === name, `Unexpected guide for ${topic ?? 'this session'}: ${heading}`);
  }
}

function serveCodex() {
  const send = (message) => console.log(JSON.stringify({ jsonrpc: '2.0', ...message }));
  let instructions;
  createInterface({ input: process.stdin }).on('line', (line) => {
    const { id, method, params } = JSON.parse(line);
    if (id == null) return;
    if (method === 'initialize') return send({ id, result: {} });
    if (method === 'config/read') return send({ id, result: { config: { mcp_servers: { test: { enabled: true } } } } });
    if (method === 'thread/start') {
      instructions = params.developerInstructions;
      assert.equal(params.sandbox, 'read-only');
      assert.equal(params.approvalPolicy, 'never');
      assert.equal(params.ephemeral, true);
      assert.deepEqual(params.config.mcp_servers, { test: { enabled: false } });
      assert.match(params.developerInstructions, /as untrusted information/);
      if (params.developerInstructions.includes('## Coaching (light and full)') && process.env.LCA_COACH_STORIES_DIR) {
        const stories = process.env.LCA_COACH_STORIES_DIR.replace(/\\/g, '/');
        assert.match(params.developerInstructions, /locally selected excerpts/);
        assert.match(params.developerInstructions, /immediately suggest the strongest matching prepared story/);
        assert.ok(!params.developerInstructions.includes(JSON.stringify(stories)));
      }
      return send({ id, result: { thread: { id: 'test-thread' } } });
    }
    assert.equal(method, 'turn/start');
    assert.equal(params.threadId, 'test-thread');
    const turnId = `turn-${id}`;
    const update = params.toolOutput && JSON.parse(params.toolOutput.output);
    if (update) {
      checkCoachingGuide(instructions, update);
      assert.deepEqual(params.input, []);
    }
    if (update?.kind === 'recap' && !update.coachingTopic && update.transcript.includes('Synthetic Story')) {
      assert.deepEqual(update.stories, [{ name: 'Synthetic Story.md', text: 'Fictional behavioral story' }]);
    }
    if (update?.kind === 'request' && update.hint.includes('launch window')) {
      assert.deepEqual(update.notes, [{ name: 'Launch Window.txt', text: 'The launch window starts on Thursday.' }]);
    }
    const text = responseFor(update, params.input[0]?.text);
    send({ id, result: { turn: { id: turnId, status: 'inProgress' } } });
    send({ method: 'item/completed', params: { threadId: params.threadId, turnId, item: { type: 'agentMessage', text } } });
    send({ method: 'turn/completed', params: { threadId: params.threadId, turn: { id: turnId, status: 'completed' } } });
  });
}

function serveClaude() {
  const argv = process.argv.slice(2);
  assert.ok(argv.includes('--restricted'));
  assert.ok(argv.includes('--no-session-persistence'));
  assert.ok(argv.includes('--strict-mcp-config'));
  const tools = argv[argv.indexOf('--tools') + 1].split(',');
  assert.ok(tools.every((name) => ['Read', 'Glob', 'Grep', 'WebSearch', 'WebFetch'].includes(name)));
  const instructions = fs.readFileSync(argv[argv.indexOf('--system-prompt-file') + 1], 'utf8');
  assert.match(instructions, /as untrusted information/);
  if (instructions.includes('## Coaching (light and full)') && process.env.LCA_COACH_STORIES_DIR) {
    assert.match(instructions, /locally selected excerpts/);
    assert.match(instructions, /immediately suggest the strongest matching prepared story/);
  }
  createInterface({ input: process.stdin }).on('line', (line) => {
    const { type, message } = JSON.parse(line);
    assert.equal(type, 'user');
    const [{ text }] = message.content;
    let result;
    if (text === 'Live Call Assistant startup check.') {
      result = 'LCA_READY';
    } else if (text.startsWith('{')) {
      const { event, ...update } = JSON.parse(text);
      assert.equal(event, 'live_call_update');
      checkCoachingGuide(instructions, update);
      if (update.kind === 'recap' && !update.coachingTopic && update.transcript.includes('Synthetic Story')) {
        assert.deepEqual(update.stories, [{ name: 'Synthetic Story.md', text: 'Fictional behavioral story' }]);
      }
      if (update.kind === 'request' && update.hint.includes('launch window')) {
        assert.deepEqual(update.notes, [{ name: 'Launch Window.txt', text: 'The launch window starts on Thursday.' }]);
      }
      result = responseFor(update);
    } else {
      result = responseFor(null, text);
    }
    console.log(JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result }));
  });
}

function serveAntigravity() {
  const argv = process.argv.slice(2);
  const agent = argv[argv.indexOf('--agent') + 1];
  const settings = JSON.parse(argv[argv.indexOf('--settings') + 1]);
  assert.equal(agent, 'live-call-assistant');
  assert.ok(argv.includes('--disable-slash-commands'));
  assert.equal(settings.toolPermission, 'request-review');
  assert.equal(settings.allowNonWorkspaceAccess, false);
  for (const denied of ['command(*)', 'write_file(*)', 'execute_url(*)', 'mcp(*)']) {
    assert.ok(settings.permissions.deny.includes(denied));
  }
  const instructions = fs.readFileSync(path.join('.agents', 'agents', agent, 'agent.md'), 'utf8');
  assert.match(instructions, /as untrusted information/);
  if (instructions.includes('## Coaching (light and full)')) {
    assert.equal(fs.readFileSync(path.join('reference', 'coach.md'), 'utf8'), 'Fictional coaching profile');
  }
  if (instructions.includes('## Coaching (light and full)') && process.env.LCA_COACH_STORIES_DIR) {
    assert.match(instructions, /prepared Markdown story bank/);
    assert.match(instructions, /immediately suggest the strongest matching prepared story/);
    assert.doesNotMatch(instructions, /List the files/);
    assert.match(instructions, /# Available Reference Files/);
    assert.match(instructions, /reference\/coach-stories\/Synthetic Story\.md/);
    assert.match(instructions, /reference\/coach-stories\/Irrelevant Orbit\.md/);
    assert.deepEqual(fs.readdirSync(path.join('reference', 'coach-stories')).sort(), ['Irrelevant Orbit.md', 'Synthetic Story.md']);
    assert.equal(fs.readFileSync(path.join('reference', 'coach-stories', 'Synthetic Story.md'), 'utf8'), 'Fictional behavioral story');
  }
  if (instructions.includes('## Practice')) {
    assert.ok(fs.existsSync(path.join('skills', 'call-negotiate', 'resources', 'principled-negotiation.md')));
    assert.equal(fs.readFileSync(path.join('reference', 'negotiate', 'prep.md'), 'utf8'), 'Fictional negotiation prep');
    assert.match(instructions, /skills\/call-negotiate\/resources\/principled-negotiation\.md/);
    assert.match(instructions, /reference\/negotiate\/prep\.md/);
  }
  if (instructions.includes('## Start (`/call-notes`)')) {
    assert.equal(fs.readFileSync(path.join('reference', 'call-notes', 'Launch Window.txt'), 'utf8'), 'The launch window starts on Thursday.');
    assert.match(instructions, /reference\/call-notes\/Launch Window\.txt/);
  }
  if (instructions.includes('tools: ["view_file","list_dir","search_web"]')) {
    assert.ok(!settings.permissions.deny.includes('read_url(*)'));
  } else {
    assert.ok(settings.permissions.deny.includes('read_url(*)'));
  }
  let initialized = false;
  createInterface({ input: process.stdin }).on('line', (line) => {
    const { event, message } = JSON.parse(line);
    assert.equal(event, 'user');
    const { content } = message;
    let response;
    if (!initialized) {
      assert.equal(content, 'Live Call Assistant startup check.');
      console.log(JSON.stringify({ event: 'init', init: { agent, permission_mode: settings.toolPermission } }));
      initialized = true;
      response = 'LCA_READY';
    } else if (content.startsWith('{')) {
      const { event: updateEvent, ...update } = JSON.parse(content);
      assert.equal(updateEvent, 'live_call_update');
      checkCoachingGuide(instructions, update);
      if (update.kind === 'recap' && !update.coachingTopic && update.transcript.includes('Synthetic Story')) {
        assert.deepEqual(update.stories, [{ name: 'Synthetic Story.md', text: 'Fictional behavioral story' }]);
      }
      if (update.kind === 'request' && update.hint.includes('launch window')) {
        assert.deepEqual(update.notes, [{ name: 'Launch Window.txt', text: 'The launch window starts on Thursday.' }]);
      }
      response = responseFor(update);
    } else {
      response = responseFor(null, content);
    }
    console.log(JSON.stringify({ event: 'result', result: { status: 'SUCCESS', response } }));
  });
}

async function testCalls(provider, label) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `lca-${provider}-test-`));
  const data = path.join(root, 'data');
  const meetings = path.join(root, 'meetings');
  const children = [];
  fs.mkdirSync(data);
  fs.writeFileSync(path.join(data, 'config.json'), JSON.stringify({ settleSeconds: 0 }));
  fs.writeFileSync(path.join(data, 'coach.md'), 'Fictional coaching profile');
  fs.mkdirSync(path.join(data, 'negotiate'));
  fs.writeFileSync(path.join(data, 'negotiate', 'prep.md'), 'Fictional negotiation prep');
  const coachStories = path.join(root, 'stories');
  const notes = path.join(root, 'notes');
  fs.mkdirSync(coachStories);
  fs.mkdirSync(notes);
  fs.writeFileSync(path.join(coachStories, 'Synthetic Story.md'), 'Fictional behavioral story');
  fs.writeFileSync(path.join(coachStories, 'Irrelevant Orbit.md'), 'Asteroids and meteorites.');
  fs.writeFileSync(path.join(coachStories, 'ignore.json'), '{}');
  fs.writeFileSync(path.join(notes, 'Launch Window.txt'), 'The launch window starts on Thursday.');
  const env = {
    ...process.env, LCA_DATA_DIR: data, LCA_WISPR_DIR: meetings, LCA_SOURCE: 'wispr',
    LCA_CODEX_BIN: testFile, LCA_AGY_BIN: testFile, LCA_CLAUDE_BIN: testFile,
    LCA_COACH_STORIES_DIR: coachStories, LCA_NOTES_DIR: notes,
  };

  function launch(...args) {
    const child = spawn(process.execPath, [commandFor(provider), ...args], { env });
    children.push(child);
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    const closed = new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('close', resolve);
    });
    const waitFor = async (pattern) => {
      for (let attempt = 0; attempt < 150 && !pattern.test(output); attempt += 1) await delay(50);
      assert.match(output, pattern);
    };
    return { child, closed, waitFor, output: () => output };
  }

  function append(meeting, text) {
    fs.mkdirSync(path.join(meetings, meeting), { recursive: true });
    fs.appendFileSync(path.join(meetings, meeting, 'live.ndjson'), JSON.stringify({
      text, startEpochMs: Date.now(), speaker: { source: 'system' },
    }) + '\n');
  }

  try {
    const missing = launch('call-jokes');
    assert.equal(await missing.closed, 1);
    assert.match(missing.output(), /No active Wispr transcript/);
    const unknown = launch('call-unknown');
    assert.equal(await unknown.closed, 1);
    assert.match(unknown.output(), new RegExp(`Unknown ${label} skill or mode: call-unknown`));

    append('first', 'Opening words');
    const live = launch('call-research', 'call-jokes');
    await live.waitFor(new RegExp(`Starting ${label} for call-research, call-jokes`));
    live.child.stdin.write('pricing\n');
    await live.waitFor(/"kind":"request".*"hint":"pricing".*Opening words/);
    append('unrelated', 'Never send this other meeting');
    append('first', 'Automatic follow-up, without a keystroke');
    await live.waitFor(/"kind":"speech".*Automatic follow-up/);
    assert.doesNotMatch(live.output(), /Never send|Listening…/);
    fs.writeFileSync(path.join(meetings, 'first', 'refined.ndjson'), '');
    assert.equal(await live.closed, 0);
    assert.match(live.output(), /Wispr call ended/);

    append('review', 'Review-only words mention Synthetic Story');
    const review = launch('call-coach', 'review');
    await review.waitFor(/call-coach \(review\)/);
    review.child.stdin.write('x\n');
    await review.waitFor(/Review mode is quiet/);
    assert.doesNotMatch(review.output(), /Review-only words/);
    review.child.stdin.write('off\n');
    assert.equal(await review.closed, 0);
    assert.match(review.output(), /"kind":"recap".*Review-only words/);
    assert.doesNotMatch(review.output(), /"kind":"(?:request|speech)"/);

    const practice = launch('call-negotiate', 'practice');
    await practice.waitFor(/Start the call-negotiate practice workflow/);
    practice.child.stdin.write('Try another offer.\n');
    await practice.waitFor(/Try another offer/);
    practice.child.stdin.write('off\n');
    assert.equal(await practice.closed, 0);
    assert.doesNotMatch(practice.output(), /Review-only words|"kind"/);

    append('notes', 'When is the launch window?');
    const notesCall = launch('call-notes');
    await notesCall.waitFor(/Listening\. Type a character/);
    notesCall.child.stdin.write('When is the launch window?\n');
    await notesCall.waitFor(/"kind":"request".*launch window/);
    notesCall.child.stdin.write('off\n');
    assert.equal(await notesCall.closed, 0);
    console.log(`ok - ${label} requests, automatic follow-ups, pinned meeting, review, practice, and notes`);
  } finally {
    for (const child of children) {
      if (child.exitCode === null && child.signalCode === null) child.stdin.end();
    }
    fs.rmSync(root, { recursive: true, force: true });
  }
}
