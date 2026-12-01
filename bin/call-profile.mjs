import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { CONFIG_FILE, DATA_DIR } from './lib.mjs';
import { providerCommand, providerNames } from './provider-command.mjs';
import { referenceFiles } from './reference-files.mjs';

export const workflowNames = {
  'call-coach': 'Coaching', 'call-notes': 'Notes Q&A', 'call-negotiate': 'Negotiation',
  'call-research': 'Web research', 'call-jokes': 'Jokes',
};
export const modeNames = {
  review: 'Quiet review (debrief only)', light: 'Live coaching nudges', full: 'Live coaching and story lookup',
  live: 'Live help', prep: 'Prep', practice: 'Practice',
};

function readConfig() {
  let text;
  try { text = fs.readFileSync(CONFIG_FILE, 'utf8').replace(/^\uFEFF/, ''); } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
  try {
    const parsed = JSON.parse(text);
    if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error();
    return parsed;
  } catch {
    throw new Error(`Could not read ${CONFIG_FILE} as a JSON object. Fix it before changing the setup.`);
  }
}

export function savedProfile() {
  return readConfig().launcher;
}

function saveProfile(profile) {
  const config = readConfig();
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const temporary = path.join(DATA_DIR, `.config-${randomUUID()}.tmp`);
  try {
    fs.writeFileSync(temporary, JSON.stringify({ ...config, launcher: profile }, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    fs.renameSync(temporary, CONFIG_FILE);
  } finally { fs.rmSync(temporary, { force: true }); }
}

export async function setupProfile(previous = {}) {
  const available = Object.keys(providerNames).filter((provider) => providerCommand(provider));
  if (!available.length) throw new Error('Install and sign in to Claude Code, Codex CLI, or Antigravity CLI, then run setup again.');
  const input = createInterface({ input: process.stdin, output: process.stdout, terminal: !!(process.stdin.isTTY && process.stdout.isTTY) });
  input.once('SIGINT', () => input.close());
  const lines = input[Symbol.asyncIterator]();
  const ask = async (label) => {
    input.setPrompt(label);
    input.prompt();
    const { value, done } = await lines.next();
    if (done) return null;
    return value.trim();
  };

  async function choose(heading, choices, labels, preferred) {
    const defaultChoice = choices.includes(preferred) ? preferred : undefined;
    console.log(`\n${heading}`);
    choices.forEach((choice, i) => console.log(`  ${i + 1}. ${labels[choice]}`));
    const prompt = defaultChoice
      ? `Type a number, or press Enter for ${labels[defaultChoice]}: `
      : 'Type a number and press Enter: ';
    while (true) {
      const answer = await ask(prompt);
      if (answer === null) return null;
      if (!answer && defaultChoice) return defaultChoice;
      if (/^[1-9][0-9]*$/.test(answer) && choices[Number(answer) - 1]) return choices[Number(answer) - 1];
      console.log(`Enter a number from 1 to ${choices.length}.`);
    }
  }

  try {
    console.log('Live Call Assistant setup');
    const provider = await choose('Choose your assistant', available, providerNames, previous?.provider);
    if (!provider) return false;
    const skill = await choose('Choose your default workflow', Object.keys(workflowNames), workflowNames, previous?.skill ?? 'call-coach');
    if (!skill) return false;
    const modes = skill === 'call-coach' ? ['full', 'light', 'review'] : skill === 'call-negotiate' ? ['live', 'review'] : null;
    const defaultMode = previous?.skill === skill && modes?.includes(previous.mode) ? previous.mode : modes?.[0];
    const mode = modes ? await choose('Choose your default mode', modes, modeNames, defaultMode) : 'live';
    if (!mode) return false;

    let referenceDir;
    if (skill === 'call-coach' || skill === 'call-notes') {
      const required = skill === 'call-notes';
      const suggested = path.resolve(required ? 'Notes' : 'Stories');
      const previousFolder = previous?.skill === skill ? previous.referenceDir : undefined;
      const locations = required ? [suggested, path.join(os.homedir(), 'call-notes')] : [suggested];
      const fallback = previousFolder || locations.find((folder) => fs.statSync(folder, { throwIfNoEntry: false })?.isDirectory());
      const label = required ? 'Notes folder' : 'Stories or reference folder';
      if (fallback) console.log(`\nCurrent ${label.toLowerCase()} ${fallback}`);
      console.log('Use a folder with .md or .txt files. Relevant excerpts are shared with your chosen assistant during a call.');
      while (true) {
        const choice = await ask(`${label}${fallback ? ' [Enter to keep]' : required ? '' : ' [Enter to skip]'}${!required && fallback ? ' [- to clear]' : ''}: `);
        if (choice === null) return false;
        const folder = (choice || fallback).replace(/^"([\s\S]*)"$/, '$1');
        if (!required && (!folder || folder === '-')) break;
        if (!folder) { console.log('Choose your notes folder.'); continue; }
        const resolved = path.resolve(folder.replace(/^~(?=[/\\]|$)/, os.homedir()));
        if (fs.statSync(resolved, { throwIfNoEntry: false })?.isDirectory() && referenceFiles(resolved).length) {
          referenceDir = resolved;
          break;
        }
        console.log('No Markdown or text files found in that folder. Try another path.');
      }
    }

    saveProfile({ provider, skill, mode, ...(referenceDir && { referenceDir }) });
    console.log('\nSetup saved. Start Wispr, then run npm run call from the checkout to begin your call.');
    return true;
  } finally {
    input.close();
  }
}
