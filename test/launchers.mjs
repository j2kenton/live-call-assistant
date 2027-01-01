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

function responseFor(update, text, instructions) {
  if (text?.startsWith('Start the call-coach practice workflow.')) {
    assert.match(instructions, /# Communication practice/);
    assert.match(instructions, /Fair review.*benefit of the doubt/);
    assert.match(instructions, /Devil's advocate.*strict listener/);
    assert.doesNotMatch(instructions, /# Call Coach|Fictional coaching profile|Synthetic Story/);
  }
  if (text?.startsWith('Start the call-coach swap workflow.')) {
    assert.match(instructions, /# Swap seats/);
    assert.match(instructions, /the warm-up line in the guide, since the launcher shows its own/);
    assert.match(instructions, /## Coaching profile \(reference data\)\s+[^]*Fictional coaching profile/);
    assert.doesNotMatch(instructions, /# Call Coach|# Communication practice|Synthetic Story/);
  }
  return update?.kind === 'speech' && /Opening words/.test(update.transcript) && !/Automatic/.test(update.transcript)
    ? 'Listening…' : JSON.stringify(update ?? text);
}

function checkCoachingGuide(instructions, update) {
  assert.equal(/follow the Roast mode section only when the mode is roast/.test(instructions), instructions.includes('# Call Jokes'));
  if (instructions.includes('# Call Coach')) {
    assert.match(instructions, /already described on this call/);
    assert.match(instructions, /Flag the uncertainty for the user to verify/);
  }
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
    const text = responseFor(update, params.input[0]?.text, instructions);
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
      result = responseFor(null, text, instructions);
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
      response = responseFor(null, content, instructions);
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
  fs.writeFileSync(path.join(data, 'coach.md'), 'Older fictional coaching profile');
  fs.mkdirSync(path.join(data, 'coaching-references'));
  fs.writeFileSync(path.join(data, 'coaching-references', 'coach.md'), 'Fictional coaching profile');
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
    return launchWith(commandFor(provider), args);
  }

  function launchWith(command, args, overrides = {}) {
    const child = spawn(process.execPath, [command, ...args], { env: { ...env, ...overrides } });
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

  function append(meeting, text, directory = meetings, speaker = { source: 'system' }) {
    fs.mkdirSync(path.join(directory, meeting), { recursive: true });
    fs.appendFileSync(path.join(directory, meeting, 'live.ndjson'), JSON.stringify({
      text, startEpochMs: Date.now(), speaker,
    }) + '\n');
  }

  try {
    const missing = launch('call-jokes');
    assert.equal(await missing.closed, 1);
    assert.match(missing.output(), /No active Wispr transcript/);
    const unknown = launch('call-unknown');
    assert.equal(await unknown.closed, 1);
    assert.match(unknown.output(), new RegExp(`Unknown ${label} skill or mode: call-unknown`));

    fs.writeFileSync(path.join(data, 'config.json'), JSON.stringify({
      settleSeconds: 0,
      launcher: { provider, skill: 'call-coach', mode: 'full', referenceDir: path.join(root, 'missing-reference') },
    }));
    const drill = launchWith(fileURLToPath(new URL('../bin/call.mjs', import.meta.url)),
      ['--mode', 'practice'], { LCA_SOURCE: 'phone' });
    await drill.waitFor(/Start the call-coach practice workflow.*first coding snippet/);
    drill.child.stdin.write('I would trace one result through the filter.\n');
    await drill.waitFor(/I would trace one result through the filter/);
    drill.child.stdin.write('off\n');
    assert.equal(await drill.closed, 0, drill.output());
    assert.doesNotMatch(drill.output(), /phone listener|"kind"|Fictional coaching profile/);
    assert.match(drill.output(), /Warm-up: \S/);

    const callCommand = fileURLToPath(new URL('../bin/call.mjs', import.meta.url));
    const swap = launchWith(callCommand, ['--mode', 'swap', '--topic', 'architecture'], { LCA_SOURCE: 'phone' });
    await swap.waitFor(/Start the call-coach swap workflow\. Round: product architecture\..*interviewer card/);
    assert.match(swap.output(), /Warm-up: \S[^]*for swap seats/);
    swap.child.stdin.write('What happens to a request with no end line?\n');
    await swap.waitFor(/request with no end line/);
    swap.child.stdin.write('debrief\n');
    await swap.waitFor(/debrief/);
    swap.child.stdin.write('off\n');
    assert.equal(await swap.closed, 0, swap.output());
    assert.doesNotMatch(swap.output(), /phone listener|"kind"/);
    const unknownRound = launchWith(callCommand, ['--mode', 'swap', '--topic', 'Gardening']);
    assert.equal(await unknownRound.closed, 1);
    assert.match(unknownRound.output(), /Choose Coding, Product architecture, Behavioral as the --topic for swap seats/);
    const negotiateSwap = launch('call-negotiate', 'swap');
    assert.equal(await negotiateSwap.closed, 1);
    assert.match(negotiateSwap.output(), /swap is for call-coach on its own/);
    const saved = JSON.parse(fs.readFileSync(path.join(data, 'config.json'), 'utf8'));
    assert.equal(saved.launcher.mode, 'full');

    append('first', 'Opening words');
    const live = launch('call-research', 'call-jokes');
    await live.waitFor(new RegExp(`Starting ${label} for call-research, call-jokes`));
    live.child.stdin.write('pricing\n');
    await live.waitFor(/"kind":"request".*"hint":"pricing".*Opening words/);
    append('unrelated', 'Never send this other meeting');
    append('first', 'Automatic follow-up, without a keystroke');
    await live.waitFor(/"kind":"speech".*Automatic follow-up/);
    assert.doesNotMatch(live.output(), /Never send|Listening…|Warm-up/);
    fs.writeFileSync(path.join(meetings, 'first', 'refined.ndjson'), '');
    assert.equal(await live.closed, 0);
    assert.match(live.output(), /Wispr call ended/);

    append('roast', 'I bought a bread maker and have only ever made one loaf');
    const roast = launch('call-jokes', 'roast');
    await roast.waitFor(/Starting .* for call-jokes \(roast\)/);
    roast.child.stdin.write('x\n');
    await roast.waitFor(/"kind":"request","mode":"roast".*bread maker/);
    roast.child.stdin.write('jokes\n');
    await roast.waitFor(/Roast mode is off/);
    roast.child.stdin.write('bread\n');
    await roast.waitFor(/"kind":"request","mode":"live","hint":"bread"/);
    roast.child.stdin.write('Roast\n');
    await roast.waitFor(/Roast mode is on/);
    roast.child.stdin.write('off\n');
    assert.equal(await roast.closed, 0, roast.output());
    assert.doesNotMatch(roast.output(), /"kind":"recap"|"hint":"(?:roast|jokes)"/i);
    for (const args of [['call-coach', 'roast'], ['call-coach', 'call-jokes', 'roast'], ['call-negotiate', 'call-jokes', 'roast'], ['call-notes', 'roast']]) {
      const refused = launch(...args);
      assert.equal(await refused.closed, 1);
      assert.match(refused.output(), /roast is for call-jokes, without call-coach or call-negotiate/);
    }
    const coached = launch('call-coach', 'call-jokes');
    await coached.waitFor(/Listening\. Type a character/);
    coached.child.stdin.write('roast\n');
    await coached.waitFor(/it stays off with call-coach and call-negotiate/);
    coached.child.stdin.write('x\n');
    await coached.waitFor(/"kind":"request","mode":"light"/);
    coached.child.stdin.write('off\n');
    assert.equal(await coached.closed, 0, coached.output());

    append('review', 'Review-only words mention Synthetic Story');
    const launcherConfig = fs.readFileSync(path.join(data, 'config.json'), 'utf8');
    fs.writeFileSync(path.join(data, 'config.json'), JSON.stringify({ ...JSON.parse(launcherConfig), warmUp: false }));
    const review = launch('call-coach', 'review');
    await review.waitFor(/call-coach \(review\)/);
    review.child.stdin.write('x\n');
    await review.waitFor(/Review mode is quiet/);
    assert.doesNotMatch(review.output(), /Review-only words/);
    review.child.stdin.write('off\n');
    assert.equal(await review.closed, 0);
    assert.match(review.output(), /"kind":"recap".*Review-only words/);
    assert.doesNotMatch(review.output(), /"kind":"(?:request|speech)"|Warm-up/);
    fs.writeFileSync(path.join(data, 'config.json'), launcherConfig);

    append('refinement', 'A rough interview question', meetings, { source: 'system', id: 2 });
    const refinementFolder = path.join(meetings, 'refinement');
    const refinedLive = path.join(refinementFolder, 'live.ndjson');
    const rawEntry = JSON.parse(fs.readFileSync(refinedLive, 'utf8'));
    fs.writeFileSync(refinedLive, JSON.stringify({ ...rawEntry, startRecordingMs: 0, endRecordingMs: 1500 }) + '\n');
    const refined = launch('call-coach', 'review');
    await refined.waitFor(/Review mode is ready/);
    fs.writeFileSync(path.join(refinementFolder, 'refined.ndjson'), JSON.stringify({
      timestamp: '00:00', text: 'A refined interview question?', speaker: { source: 'refined', id: 1 },
    }) + '\n');
    assert.equal(await refined.closed, 0, refined.output());
    assert.match(refined.output(), /"kind":"recap".*Them: A refined interview question\?/);
    assert.doesNotMatch(refined.output(), /rough interview question/);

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
    console.log(`ok - ${label} requests, automatic follow-ups, pinned meeting, review, practice, swap seats, roast, warm-up, and notes`);

    fs.writeFileSync(path.join(data, 'config.json'), JSON.stringify({
      settleSeconds: 0,
      launcher: { provider, skill: 'call-coach', mode: 'full', coachingTopics: [{ name: 'Behavioral', referencePath: coachStories }] },
    }));
    for (const topic of ['General', 'Behavioral']) {
      const meeting = 'follow-up-' + topic;
      const earlierQuestion = 'Describe a project involving asteroids and meteorites.';
      const followUp = 'Can you give me a different example?';
      append(meeting, earlierQuestion);
      const call = topic === 'Behavioral'
        ? launchWith(commandFor('call'), ['--topic', topic])
        : launch('call-coach', 'full');
      await call.waitFor(/"kind":"speech".*Describe a project/);
      append(meeting, 'My first project was the fictional behavioral story.', meetings, { source: 'mic' });
      await call.waitFor(/"kind":"speech".*first project/);
      append(meeting, followUp);
      await call.waitFor(/"kind":"speech".*different example/);
      const update = call.output().split(/\r?\n/).filter((line) => line.startsWith('{')).map((line) => JSON.parse(line))
        .find((entry) => entry.kind === 'speech' && entry.transcript.includes(followUp));
      const references = topic === 'Behavioral' ? update.references : update.stories;
      assert.deepEqual(references, [
        { name: 'Synthetic Story.md', text: 'Fictional behavioral story' },
        { name: 'Irrelevant Orbit.md', text: 'Asteroids and meteorites.' },
      ]);
      assert.ok(!update.transcript.includes(earlierQuestion));
      assert.ok(!Object.hasOwn(update, 'storyContext'));
      call.child.stdin.write('off\n');
      assert.equal(await call.closed, 0, call.output());
    }
    console.log('ok - ' + label + ' short follow-ups retrieve stories from earlier interviewer context');

    if (provider !== 'claude') {
      const shared = commandFor('call');
      const phone = { LCA_SOURCE: 'phone' };
      const phoneCalls = path.join(data, 'phone-calls');
      const phoneSpeaker = { source: 'system', name: 'Call' };
      const publish = (id) => fs.writeFileSync(path.join(data, 'phone-live-call.json'), JSON.stringify({ pid: process.pid, id }));
      fs.writeFileSync(path.join(data, 'config.json'), JSON.stringify({
        settleSeconds: 0, launcher: { provider, skill: 'call-coach', mode: 'full', coachingTopic: 'Coding' },
      }));
      append('archived', 'An old unfinished transcript must stay local', phoneCalls, phoneSpeaker);

      const stopped = launchWith(shared, ['check'], phone);
      assert.equal(await stopped.closed, 0);
      assert.match(stopped.output(), /Start the phone listener in native Termux/);

      fs.writeFileSync(path.join(data, 'phone-listener.pid'), String(process.pid));
      publish(null);
      const ready = launchWith(shared, ['check'], phone);
      assert.equal(await ready.closed, 0);
      assert.match(ready.output(), /Phone listener is ready/);
      assert.doesNotMatch(ready.output(), /Wispr|active transcript/);

      publish('deleted');
      const cancelled = launchWith(shared, [], phone);
      await cancelled.waitFor(/Waiting for a recorded phone call/);
      cancelled.child.stdin.end('off\n');
      assert.equal(await cancelled.closed, 0, cancelled.output());
      assert.doesNotMatch(cancelled.output(), /Starting .*call-coach/);

      const mobile = launchWith(shared, [], phone);
      await mobile.waitFor(/Waiting for a recorded phone call/);
      assert.doesNotMatch(mobile.output(), /Starting .*call-coach/);
      append('current', 'First mobile coaching line', phoneCalls, phoneSpeaker);
      publish('current');
      const checkCall = launchWith(shared, ['check'], phone);
      assert.equal(await checkCall.closed, 0);
      assert.match(checkCall.output(), /Phone has an active transcript/);
      await mobile.waitFor(/"kind":"speech".*"coachingTopic":"Coding"/);
      mobile.child.stdin.write('What should I practise?\n');
      await mobile.waitFor(/"kind":"request".*Call: First mobile coaching line/);
      append('archived', 'A newer archived update must stay local', phoneCalls, phoneSpeaker);
      append('current', 'Final mobile coaching line', phoneCalls, phoneSpeaker);
      fs.writeFileSync(path.join(phoneCalls, 'current', 'refined.ndjson'), '');
      assert.equal(await mobile.closed, 0, mobile.output());
      assert.match(mobile.output(), /The phone call ended/);
      assert.match(mobile.output(), /"kind":"recap".*Final mobile coaching line/);
      assert.doesNotMatch(mobile.output(), /must stay local/);

      const rapid = launchWith(shared, [], phone);
      await rapid.waitFor(/Waiting for a recorded phone call/);
      append('rapid', 'A short mobile call ended between polls', phoneCalls, phoneSpeaker);
      fs.writeFileSync(path.join(phoneCalls, 'rapid', 'refined.ndjson'), '');
      publish('rapid');
      await rapid.waitFor(/"kind":"recap".*A short mobile call ended between polls/);
      assert.equal(await rapid.closed, 0, rapid.output());
      assert.doesNotMatch(rapid.output(), /Final mobile coaching line/);

      const review = launchWith(commandFor(provider), ['call-coach', 'review'], phone);
      await review.waitFor(/Waiting for a recorded phone call/);
      append('quiet', 'Private review-only practice', phoneCalls, phoneSpeaker);
      publish('quiet');
      await review.waitFor(/Review mode is ready/);
      review.child.stdin.write('switch to Hebrew\n');
      await review.waitFor(/Phone transcription language is now he/);
      assert.equal(JSON.parse(fs.readFileSync(path.join(data, 'phone-language.json'), 'utf8')).language, 'he');
      assert.doesNotMatch(review.output(), /Private review-only practice/);
      review.child.stdin.write('off\n');
      assert.equal(await review.closed, 0, review.output());
      assert.match(review.output(), /"kind":"recap".*Private review-only practice/);
      assert.doesNotMatch(review.output(), /"kind":"(?:speech|request)"/);
      console.log(`ok - ${label} phone wait, active-call selection, live cues, language switch, and recap`);
    }
  } finally {
    for (const child of children) {
      if (child.exitCode === null && child.signalCode === null) child.stdin.end();
    }
    fs.rmSync(root, { recursive: true, force: true });
  }
}
