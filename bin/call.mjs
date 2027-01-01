#!/usr/bin/env node
import { createInterface } from 'node:readline';
import { AntigravityClient } from './antigravity-client.mjs';
import { ClaudeClient } from './claude-client.mjs';
import { CodexClient } from './codex-client.mjs';
import { launch } from './call-session.mjs';
import { callNotesDir, coachStoriesDir, selection } from './call-skills.mjs';
import { findCoachingTopic, modeNames, savedProfile, selectCoachingTopic, setupProfile, workflowNames } from './call-profile.mjs';
import { config, phoneCallState, phoneListenerPid, wisprDir } from './lib.mjs';
import { providerNames, requireProviderCommand } from './provider-command.mjs';
import { referenceFiles, referencePaths } from './reference-files.mjs';
import { latestTranscript, transcriptFinished } from './transcript-data.mjs';

const clients = { claude: ClaudeClient, codex: CodexClient, antigravity: AntigravityClient };
const swapRounds = ['Coding', 'Product architecture', 'Behavioral'];
const args = process.argv.slice(2);

try {
  await main();
} catch (error) {
  console.error(`Live Call Assistant: ${error.message}`);
  process.exitCode = 1;
}

async function main() {
  if (args.includes('--help') || args.includes('-h')) {
    console.log('node bin/call.mjs                       Start a call, or set up on first run');
    console.log('node bin/call.mjs setup                 Change the saved setup');
    console.log('node bin/call.mjs check                 Check the setup and Wispr without opening a session');
    console.log('node bin/call.mjs doctor                Check what is installed and what to do next (no setup needed)');
    console.log('node bin/call.mjs --assistant codex     Switch assistant for this call');
    console.log('node bin/call.mjs --mode full           Switch mode for this call');
    console.log('node bin/call.mjs --mode practice       Do a short communication drill in the Coaching workflow');
    console.log('node bin/call.mjs --mode swap           Swap seats: interview an AI candidate who makes common mistakes');
    console.log('node bin/call.mjs --mode roast          Good-natured teasing in the Jokes workflow, for casual calls');
    console.log('node bin/call.mjs --topic "My topic"    Choose a coaching topic (built-in, custom, or general)');
    return;
  }
  if (args[0] === 'doctor') {
    const { runDoctor } = await import('./doctor.mjs');
    process.exitCode = runDoctor();
    return;
  }
  const setup = args[0] === 'setup';
  const check = args[0] === 'check' || args[0] === '--check';
  const overrides = {};
  for (let i = setup || check ? 1 : 0; i < args.length; i += 2) {
    const key = args[i];
    const value = args[i + 1];
    if (setup || !['--assistant', '--mode', '--topic'].includes(key) || !value || value.startsWith('--') || overrides[key]) {
      throw new Error(`Invalid option ${key}. Run node bin/call.mjs --help.`);
    }
    overrides[key] = value;
  }

  const saved = savedProfile();
  if (setup || (!saved && !check)) {
    if (!await setupProfile(saved ?? undefined)) console.log('Setup cancelled.');
    return;
  }
  if (!saved) throw new Error('Run node bin/call.mjs setup first.');
  if (typeof saved !== 'object' || !Object.hasOwn(workflowNames, saved.skill)) {
    throw new Error('The saved workflow is invalid. Run node bin/call.mjs setup again.');
  }
  const provider = overrides['--assistant'] ?? saved.provider;
  if (!Object.hasOwn(clients, provider)) throw new Error('Choose claude, codex, or antigravity as the assistant.');
  requireProviderCommand(provider);
  const requestedMode = overrides['--mode'] ?? saved.mode;
  if (!Object.hasOwn(modeNames, requestedMode)) throw new Error('The selected mode is invalid. See --help or run setup again.');
  const { mode, selected } = selection([saved.skill, requestedMode], providerNames[provider]);

  const requestedTopic = overrides['--topic'];
  if (requestedTopic && saved.skill !== 'call-coach') throw new Error('--topic requires the Coaching workflow. Choose it in setup.');
  if (saved.skill === 'call-coach' && mode === 'practice') {
    if (requestedTopic) throw new Error('Omit --topic for communication practice. It uses a fictional coding exercise.');
    if (check) console.log('Communication practice takes place in the terminal. No call transcript is needed.');
    else await launch(callOptions(provider, saved.skill, mode));
    return;
  }
  if (saved.skill === 'call-coach' && mode === 'swap') {
    // Accept the short names the skill uses too, such as architecture for Product architecture.
    const round = requestedTopic && swapRounds.find((name) => [name, name.split(' ').at(-1)]
      .some((choice) => choice.toLowerCase() === requestedTopic.trim().toLowerCase()));
    if (requestedTopic && !round) throw new Error(`Choose ${swapRounds.join(', ')} as the --topic for swap seats.`);
    if (check) console.log('Swap seats takes place in the terminal. No call transcript is needed.');
    else await launch({ ...callOptions(provider, saved.skill, mode), swapRound: round });
    return;
  }
  const start = (coachingTopic, terminalInput) => startCall({ saved, provider, mode, selected, check, coachingTopic, terminalInput });
  let coachingTopic;
  if (saved.skill === 'call-coach') {
    if (requestedTopic) {
      if (!/^general(?: coaching)?$/i.test(requestedTopic.trim())) {
        coachingTopic = findCoachingTopic(saved, requestedTopic);
        if (!coachingTopic) throw new Error(`Unknown coaching topic "${requestedTopic}". Run npm run setup to add one.`);
      }
    } else if (!check && process.stdin.isTTY && process.stdout.isTTY) {
      const terminalInput = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
      try {
        const chosen = await selectCoachingTopic(saved, terminalInput);
        if (chosen === null) console.log('Call cancelled.');
        else await start(findCoachingTopic(saved, chosen), terminalInput);
      } finally {
        terminalInput.close();
      }
      return;
    } else {
      coachingTopic = findCoachingTopic(saved, saved.coachingTopic);
    }
  }
  await start(coachingTopic);
}

function callOptions(provider, skill, mode) {
  return { name: providerNames[provider], script: 'call.mjs', Client: clients[provider], args: [skill, mode] };
}

async function startCall({ saved, provider, mode, selected, check, coachingTopic, terminalInput }) {
  const topicReferences = coachingTopic?.referencePath ? referencePaths(coachingTopic.referencePath) : [];
  if (coachingTopic?.referencePath && !topicReferences.length) {
    throw new Error(`No Markdown or text references found at ${coachingTopic.referencePath}. Run npm run setup to update "${coachingTopic.name}".`);
  }
  if (coachingTopic?.guidePath && !referencePaths(coachingTopic.guidePath).length) {
    throw new Error(`Could not find the bundled coaching guide at ${coachingTopic.guidePath}.`);
  }
  if (coachingTopic) delete process.env.LCA_COACH_STORIES_DIR;
  else if (typeof saved.referenceDir === 'string' && saved.referenceDir) {
    if (saved.skill === 'call-coach') process.env.LCA_COACH_STORIES_DIR = saved.referenceDir;
    if (saved.skill === 'call-notes') process.env.LCA_NOTES_DIR = saved.referenceDir;
  }
  const notes = callNotesDir(selected);
  const stories = coachStoriesDir(selected);
  const folder = notes ?? stories;
  const count = folder ? referenceFiles(folder).length : 0;
  const label = notes ? (count === 1 ? 'note' : 'notes') : (count === 1 ? 'story' : 'stories');
  console.log([providerNames[provider], workflowNames[saved.skill], modeNames[mode],
    coachingTopic?.name, coachingTopic?.guidePath ? 'Bundled guide' : '',
    topicReferences.length ? `${topicReferences.length} coaching reference${topicReferences.length === 1 ? '' : 's'} available` : '',
    count ? `${count} ${label} available` : ''].filter(Boolean).join(' · '));

  if (check) {
    if (coachingTopic?.guidePath) console.log(`Coaching guide ${coachingTopic.guidePath}`);
    if (coachingTopic?.referencePath) console.log(`Reference location ${coachingTopic.referencePath}`);
    if (folder) console.log(`Reference folder ${folder}`);
    if (config().source === 'phone') {
      const state = phoneCallState();
      if (!state) {
        console.log(phoneListenerPid() ? 'Restart the phone listener in Termux to enable active-call detection.'
          : 'Start the phone listener in native Termux with node bin/phone.mjs.');
      } else {
        console.log(state.file && !transcriptFinished(state.file) ? 'Phone has an active transcript.'
          : 'Phone listener is ready. Start a recorded phone call.');
      }
      return;
    }
    const meeting = latestTranscript(wisprDir());
    console.log(meeting && !transcriptFinished(meeting.f) ? 'Wispr has an active transcript.' : 'Start a Wispr meeting and wait for the first line.');
    return;
  }
  await launch({ ...callOptions(provider, saved.skill, mode), coachingTopic, terminalInput });
}
