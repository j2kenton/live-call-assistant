#!/usr/bin/env node
// A read-only check-up for a new install: what's in place, what's missing, and the next step.
//
//   node bin/doctor.mjs      (or npm run doctor, or live-call doctor)
//
// It changes nothing. It exits with 1 only when something every setup needs is missing:
// Node.js 18 or later, or a signed-in assistant CLI.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BIN, CONFIG_FILE, DATA_DIR, HOME, config, phoneListenerPid, wisprCandidates, wisprDir } from './lib.mjs';
import { modeNames, workflowNames } from './call-profile.mjs';
import { providerCommand, providerNames } from './provider-command.mjs';

const fwd = (p) => p.replace(/\\/g, '/');
const installLinks = {
  claude: 'https://claude.com/claude-code',
  codex: 'see docs/codex.md',
  antigravity: 'see docs/antigravity.md',
};

function readJson(file) {
  try { return { value: JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) }; } catch (error) {
    return error.code === 'ENOENT' ? { missing: true } : { error };
  }
}

function claudeCodeStatus() {
  const dir = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude');
  const settings = readJson(path.join(dir, 'settings.json')).value;
  const ours = fwd(path.join(BIN, 'hook.mjs'));
  const commands = (settings?.hooks?.UserPromptSubmit ?? []).flatMap((group) => group?.hooks ?? [])
    .map((hook) => hook?.command).filter((command) => typeof command === 'string');
  const hook = commands.some((command) => command.includes(ours)) ? 'here'
    : commands.some((command) => command.includes('hook.mjs') && command.includes('live-call-assistant')) ? 'elsewhere' : 'none';
  let skill = 'none';
  let elsewhere;
  try {
    const text = fs.readFileSync(path.join(dir, 'skills', 'call-coach', 'SKILL.md'), 'utf8');
    skill = text.includes(fwd(HOME)) ? 'here' : 'elsewhere';
    if (skill === 'elsewhere') elsewhere = text.match(/\*\*live-call-assistant:\*\*\s*`([^`\n]+)`/)?.[1];
  } catch {}
  return { hook, skill, elsewhere };
}

export function runDoctor({ log = console.log } = {}) {
  const lines = [];
  const add = (mark, text) => lines.push(`  ${mark.padEnd(5)} ${text}`);
  let blocking = false;
  const termux = /com\.termux/.test(process.env.PREFIX ?? '');
  const platform = termux ? 'Android (Termux)'
    : { win32: 'Windows', darwin: 'macOS', linux: 'Linux' }[process.platform] ?? process.platform;

  const [major] = process.versions.node.split('.').map(Number);
  if (major >= 18) add('ok', `Node.js ${process.versions.node}`);
  else { add('need', `Node.js ${process.versions.node} is too old. Install Node.js 18 or later.`); blocking = true; }
  add('info', `System: ${platform}`);

  const found = Object.keys(providerNames).filter((provider) => providerCommand(provider));
  for (const provider of Object.keys(providerNames)) {
    const command = providerCommand(provider);
    if (command) add('ok', `${providerNames[provider]} CLI: ${command.at(-1)}`);
    else add('--', `${providerNames[provider]} CLI not found (${installLinks[provider]})`);
  }
  if (!found.length) {
    add('need', 'Install one assistant CLI and sign in to it. Any one of the three is enough.');
    blocking = true;
  } else {
    add('info', 'Sign-in is not checked here. Open the CLI once in a terminal to sign in.');
  }

  const raw = readJson(CONFIG_FILE);
  if (raw.error) add('need', `${CONFIG_FILE} is not valid JSON. Fix it or move it aside.`);
  const saved = raw.value && typeof raw.value === 'object' ? raw.value.launcher : undefined;
  if (saved?.provider && saved?.skill) add('ok', `Saved setup: ${[providerNames[saved.provider] ?? saved.provider, workflowNames[saved.skill] ?? saved.skill, modeNames[saved.mode] ?? saved.mode].join(', ')}`);
  else add('--', 'No saved setup yet (npm run setup)');

  const cfg = config();
  if (cfg.source === 'phone') {
    add('info', 'Transcripts come from this phone\'s call recordings. Run node bin/phone.mjs check for details.');
    if (phoneListenerPid()) add('ok', 'Phone listener is running');
    else add('--', 'Phone listener is not running (it starts with npm run call in native Termux)');
  } else {
    const folder = wisprDir();
    if (folder) add('ok', `Wispr Flow meetings folder: ${folder}`);
    else {
      add('--', 'Wispr Flow meetings folder not found. Only live calls need it: practice and swap seats work without it.');
      add('', `Looked in: ${wisprCandidates().join(', ')}`);
      if (process.platform === 'darwin') add('', 'On macOS the folder location is a guess. Set "wisprDir" in the config if yours is elsewhere.');
      if (termux) add('', 'On a phone, follow docs/phone.md to transcribe recorded calls instead.');
    }
  }

  const profile = [path.join(DATA_DIR, 'coaching-references', 'coach.md'), path.join(DATA_DIR, 'coach.md')]
    .find((file) => fs.existsSync(file));
  if (profile) add('ok', `Coaching profile: ${profile}`);
  else add('--', `No coaching profile (optional). Copy skills/call-coach/profile-example.md to ${path.join(DATA_DIR, 'coach.md')}`);

  if (found.includes('claude')) {
    const { hook, skill, elsewhere } = claudeCodeStatus();
    if (hook === 'here' && skill === 'here') add('ok', 'Claude Code slash commands are installed from this folder');
    else if (hook === 'elsewhere' || skill === 'elsewhere') {
      add('--', `Claude Code slash commands were installed from another copy${elsewhere ? ` (${elsewhere})` : ''}.`);
      add('', `To use this copy (${fwd(HOME)}) instead, run node bin/install.mjs --force in it.`);
    }
    else add('--', 'Claude Code slash commands not installed (optional: node bin/install.mjs)');
  }

  let next;
  if (major < 18) next = 'Install Node.js 18 or later (https://nodejs.org/), then run this check again.';
  else if (!found.length) next = 'Install Claude Code, Codex CLI or Antigravity CLI, sign in, then run this check again.';
  else if (!(saved?.provider && saved?.skill)) next = 'Run npm run setup. Pick your assistant, then press Enter to take the defaults.';
  else if (saved.skill === 'call-coach') next = 'Try it without a call: npm run call -- --mode swap. For a live mock, start the call, then npm run call.';
  else next = 'Start a call, then run npm run call.';

  log('Live Call Assistant check-up\n');
  for (const line of lines) log(line);
  log(`\nNext: ${next}`);
  return blocking ? 1 : 0;
}

// Run when started as a script (node bin/doctor.mjs), not when the launcher imports it.
function startedDirectly() {
  try {
    const [self, started] = [fileURLToPath(import.meta.url), process.argv[1]].map((file) => fs.realpathSync(file));
    return process.platform === 'win32' ? self.toLowerCase() === started.toLowerCase() : self === started;
  } catch { return false; }
}
if (startedDirectly()) process.exitCode = runDoctor();
