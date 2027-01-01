import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { CONFIG_FILE, DATA_DIR, HOME, config } from './lib.mjs';
import { providerCommand, providerNames } from './provider-command.mjs';
import { referenceFiles, referencePaths } from './reference-files.mjs';

export const workflowNames = {
  'call-coach': 'Coaching', 'call-notes': 'Notes Q&A', 'call-negotiate': 'Negotiation',
  'call-research': 'Web research', 'call-jokes': 'Jokes',
};
export const modeNames = {
  review: 'Quiet review (debrief only)', light: 'Live coaching nudges', full: 'Live coaching and reference lookup',
  live: 'Live help', prep: 'Prep', practice: 'Practice', swap: 'Swap seats', roast: 'Roast',
};

const generalTopic = Symbol('general coaching');
const addTopic = Symbol('add a coaching topic');
const bundledTopics = [
  ['Coding', 'coding.md'],
  ['Product architecture', 'product-architecture.md'],
  ['Behavioral', 'behavioral.md'],
];

function topicKey(name) {
  return name.trim().toLowerCase();
}

export function findCoachingTopic(profile, name) {
  if (typeof name === 'string') return availableTopics(profile).get(topicKey(name));
}

function availableTopics(profile) {
  const topics = new Map(bundledTopics.map(([name, file]) => [
    topicKey(name), { name, guidePath: path.join(HOME, 'skills', 'call-coach', 'guides', file) },
  ]));
  for (const custom of profile.coachingTopics ?? []) {
    const key = topicKey(custom.name);
    topics.set(key, { ...topics.get(key), name: custom.name, referencePath: custom.referencePath });
  }
  return topics;
}

function chooseTopic(choose, heading, profile, allowAdd = false) {
  const topics = availableTopics(profile);
  const names = [...topics.values()].map((topic) => topic.name);
  const labels = Object.fromEntries(names.map((name) => [name, name]));
  labels[generalTopic] = 'General coaching';
  labels[addTopic] = 'Add a coaching topic';
  const choices = [generalTopic, ...names];
  if (allowAdd) choices.push(addTopic);
  const preferred = typeof profile.coachingTopic === 'string'
    ? topics.get(topicKey(profile.coachingTopic))?.name ?? generalTopic
    : generalTopic;
  return choose(heading, choices, labels, preferred);
}

export function selectCoachingTopic(profile, input) {
  return withPrompts(async ({ choose }) => {
    const name = await chooseTopic(choose, 'Choose what to coach on', profile);
    return name === generalTopic ? undefined : name;
  }, input);
}

function resolveLocation(location) {
  return path.resolve(location.replace(/^"([\s\S]*)"$/, '$1').replace(/^~(?=[/\\]|$)/, os.homedir()));
}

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

async function withPrompts(action, terminalInput) {
  const input = terminalInput ?? createInterface({ input: process.stdin, output: process.stdout, terminal: !!(process.stdin.isTTY && process.stdout.isTTY) });
  const close = () => input.close();
  input.once('SIGINT', close);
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
    return await action({ ask, choose });
  } finally {
    input.off('SIGINT', close);
    if (!terminalInput) input.close();
    await lines.return();
  }
}

async function configureTopic(selection, previous, ask) {
  const stored = findCoachingTopic(previous, selection);
  let name = stored?.name;
  if (selection === addTopic) {
    while (true) {
      name = await ask('What would you like coaching on? ');
      if (name === null) return null;
      if (name && !/[\x00-\x1f\x7f]/.test(name) && !/^general(?: coaching)?$/i.test(name) && !findCoachingTopic(previous, name)) break;
      console.log('Enter a new topic name, or choose an existing topic from the setup menu.');
    }
  }

  const currentLocation = stored?.referencePath;
  const bundled = Boolean(stored?.guidePath);
  if (bundled) console.log('This topic includes a coaching guide. Adding your own references is optional.');
  console.log('Use a .md or .txt file, or a folder containing them. Relevant excerpts are shared with your chosen assistant during a call.');
  if (currentLocation) console.log(`Current reference location ${currentLocation}`);
  const defaultHint = currentLocation ? ' [Enter to keep]' : bundled ? ' [Enter to skip]' : '';
  const clearHint = bundled && currentLocation ? ' [- to clear]' : '';
  while (true) {
    const choice = await ask(`Reference file or folder${defaultHint}${clearHint}: `);
    if (choice === null) return null;
    const location = choice || currentLocation;
    if (bundled && (!location || choice === '-')) return { name };
    if (location) {
      const referencePath = resolveLocation(location);
      if (referencePaths(referencePath).length) return { name, referencePath };
    }
    console.log('Choose a Markdown or text file, or a folder containing those files.');
  }
}

export async function setupProfile(previous = {}) {
  const available = Object.keys(providerNames).filter((provider) => providerCommand(provider));
  if (!available.length) throw new Error('Install and sign in to Claude Code, Codex CLI, or Antigravity CLI, then run setup again.');
  return withPrompts(async ({ ask, choose }) => {
    console.log('Live Call Assistant setup');
    const provider = await choose('Choose your assistant', available, providerNames, previous?.provider);
    if (!provider) return false;
    const skill = await choose('Choose your default workflow', Object.keys(workflowNames), workflowNames, previous?.skill ?? 'call-coach');
    if (!skill) return false;
    const modes = skill === 'call-coach' ? ['full', 'light', 'review'] : skill === 'call-negotiate' ? ['live', 'review'] : null;
    const defaultMode = previous?.skill === skill && modes?.includes(previous.mode) ? previous.mode : modes?.[0];
    const mode = modes ? await choose('Choose your default mode', modes, modeNames, defaultMode) : 'live';
    if (!mode) return false;

    let coachingTopics = previous.coachingTopics ?? [];
    let coachingTopic = previous.coachingTopic;
    const topicChoice = skill === 'call-coach'
      ? await chooseTopic(choose, 'Choose a coaching topic to set up', previous, true)
      : generalTopic;
    if (topicChoice === null) return false;

    let referenceDir;
    if (topicChoice !== generalTopic) {
      const topic = await configureTopic(topicChoice, previous, ask);
      if (!topic) return false;
      const existingIndex = coachingTopics.findIndex((stored) => topicKey(stored.name) === topicKey(topic.name));
      if (existingIndex >= 0) {
        coachingTopics = [...coachingTopics];
        coachingTopics.splice(existingIndex, 1, ...(topic.referencePath ? [topic] : []));
      } else if (topic.referencePath) {
        coachingTopics = [...coachingTopics, topic];
      }
      coachingTopic = topic.name;
      if (previous.skill === 'call-coach') referenceDir = previous.referenceDir;
    } else if (skill === 'call-coach' || skill === 'call-notes') {
      const required = skill === 'call-notes';
      if (!required) coachingTopic = undefined;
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
        const folder = choice || fallback;
        if (!required && (!folder || folder === '-')) break;
        if (!folder) { console.log('Choose your notes folder.'); continue; }
        const resolved = resolveLocation(folder);
        if (fs.statSync(resolved, { throwIfNoEntry: false })?.isDirectory() && referenceFiles(resolved).length) {
          referenceDir = resolved;
          break;
        }
        console.log('No Markdown or text files found in that folder. Try another path.');
      }
    }

    saveProfile({
      provider, skill, mode, ...(referenceDir && { referenceDir }),
      ...(coachingTopics.length && { coachingTopics }), ...(coachingTopic && { coachingTopic }),
    });
    const start = config().source === 'phone' ? 'Run npm run call from the checkout before or during a recorded phone call.'
      : 'Start your Wispr Flow meeting, then run npm run call from the checkout.';
    console.log(`\nSetup saved. ${start}`);
    if (skill === 'call-coach') console.log('To try it without a call first, run npm run call -- --mode swap or npm run call -- --mode practice.');
    return true;
  });
}
