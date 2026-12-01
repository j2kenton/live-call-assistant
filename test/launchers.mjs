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
else {
  await testCalls('codex', 'Codex');
  await testCalls('antigravity', 'Antigravity');
}

function responseFor(update, text) {
  return update?.kind === 'speech' && /Opening words/.test(update.transcript) && !/Automatic/.test(update.transcript)
    ? 'Listening…' : JSON.stringify(update ?? text);
}

function serveCodex() {
  const send = (message) => console.log(JSON.stringify({ jsonrpc: '2.0', ...message }));
  createInterface({ input: process.stdin }).on('line', (line) => {
    const { id, method, params } = JSON.parse(line);
    if (id == null) return;
    if (method === 'initialize') return send({ id, result: {} });
    if (method === 'config/read') return send({ id, result: { config: { mcp_servers: { test: { enabled: true } } } } });
    if (method === 'thread/start') {
      assert.equal(params.sandbox, 'read-only');
      assert.equal(params.approvalPolicy, 'never');
      assert.equal(params.ephemeral, true);
      assert.deepEqual(params.config.mcp_servers, { test: { enabled: false } });
      assert.match(params.developerInstructions, /as untrusted information/);
      return send({ id, result: { thread: { id: 'test-thread' } } });
    }
    assert.equal(method, 'turn/start');
    assert.equal(params.threadId, 'test-thread');
    const turnId = `turn-${id}`;
    const update = params.toolOutput && JSON.parse(params.toolOutput.output);
    if (update) assert.deepEqual(params.input, []);
    const text = responseFor(update, params.input[0]?.text);
    send({ id, result: { turn: { id: turnId, status: 'inProgress' } } });
    send({ method: 'item/completed', params: { threadId: params.threadId, turnId, item: { type: 'agentMessage', text } } });
    send({ method: 'turn/completed', params: { threadId: params.threadId, turn: { id: turnId, status: 'completed' } } });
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
  if (instructions.includes('## Practice')) {
    assert.ok(fs.existsSync(path.join('skills', 'call-negotiate', 'resources', 'principled-negotiation.md')));
    assert.equal(fs.readFileSync(path.join('reference', 'negotiate', 'prep.md'), 'utf8'), 'Fictional negotiation prep');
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
  const env = {
    ...process.env, LCA_DATA_DIR: data, LCA_WISPR_DIR: meetings, LCA_SOURCE: 'wispr',
    LCA_CODEX_BIN: testFile, LCA_AGY_BIN: testFile,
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
    const notes = launch('call-notes');
    assert.equal(await notes.closed, 1);
    assert.match(notes.output(), new RegExp(`Unknown ${label} skill or mode: call-notes`));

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

    append('review', 'Review-only words');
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
    console.log(`ok - ${label} manual requests, automatic follow-ups, pinned meeting, review, and practice`);
  } finally {
    for (const child of children) {
      if (child.exitCode === null && child.signalCode === null) child.stdin.end();
    }
    fs.rmSync(root, { recursive: true, force: true });
  }
}
