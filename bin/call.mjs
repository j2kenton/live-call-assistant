#!/usr/bin/env node
import { AntigravityClient } from './antigravity-client.mjs';
import { ClaudeClient } from './claude-client.mjs';
import { CodexClient } from './codex-client.mjs';
import { launch } from './call-session.mjs';
import { callNotesDir, coachStoriesDir, selection } from './call-skills.mjs';
import { modeNames, savedProfile, setupProfile, workflowNames } from './call-profile.mjs';
import { config, wisprDir } from './lib.mjs';
import { providerNames, requireProviderCommand } from './provider-command.mjs';
import { referenceFiles } from './reference-files.mjs';
import { latestTranscript, transcriptFinished } from './transcript-data.mjs';

const clients = { claude: ClaudeClient, codex: CodexClient, antigravity: AntigravityClient };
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
    console.log('node bin/call.mjs --assistant codex     Switch assistant for this call');
    console.log('node bin/call.mjs --mode full           Switch mode for this call');
    return;
  }
  const setup = args[0] === 'setup';
  const check = args[0] === 'check' || args[0] === '--check';
  const overrides = {};
  for (let i = setup || check ? 1 : 0; i < args.length; i += 2) {
    const key = args[i];
    const value = args[i + 1];
    if (setup || !['--assistant', '--mode'].includes(key) || !value || value.startsWith('--') || overrides[key]) {
      throw new Error(`Invalid option ${key}. Run node bin/call.mjs --help.`);
    }
    overrides[key] = value;
  }

  const saved = savedProfile();
  if (setup || (!saved && !check)) {
    if (!await setupProfile(saved)) console.log('Setup cancelled.');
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
  if (typeof saved.referenceDir === 'string' && saved.referenceDir) {
    if (saved.skill === 'call-coach') process.env.LCA_COACH_STORIES_DIR = saved.referenceDir;
    if (saved.skill === 'call-notes') process.env.LCA_NOTES_DIR = saved.referenceDir;
  }
  const notes = callNotesDir(selected);
  const stories = coachStoriesDir(selected);
  const folder = notes ?? stories;
  const count = folder ? referenceFiles(folder).length : 0;
  const label = notes ? (count === 1 ? 'note' : 'notes') : (count === 1 ? 'story' : 'stories');
  console.log([providerNames[provider], workflowNames[saved.skill], modeNames[mode],
    count ? `${count} ${label} available` : ''].filter(Boolean).join(' · '));

  if (check) {
    if (folder) console.log(`Reference folder ${folder}`);
    const root = config().source === 'wispr' ? wisprDir() : null;
    const meeting = latestTranscript(root);
    console.log(meeting && !transcriptFinished(meeting.f) ? 'Wispr has an active transcript.' : 'Start a Wispr meeting and wait for the first line.');
    return;
  }
  await launch({ name: providerNames[provider], script: 'call.mjs', Client: clients[provider], args: [saved.skill, mode] });
}
