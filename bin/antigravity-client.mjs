import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { callInstructions, callNotesDir, coachStoriesDir } from './call-skills.mjs';
import { DATA_DIR } from './lib.mjs';
import { requireProviderCommand } from './provider-command.mjs';
import { readReferences, referenceFiles, relevantReferences, relevantStories } from './reference-files.mjs';

const agentName = 'live-call-assistant';

function formatPath(file) {
  return file.replace(/\\/g, '/');
}

function copyReference(source, target, optional = false) {
  const stat = fs.lstatSync(source, { throwIfNoEntry: false });
  if (!stat && optional) return null;
  if (!stat?.isFile()) throw new Error(`Expected a reference file at ${source}.`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
  return target;
}

function copyReferences(source, target, { optional = false, markdownOnly = false } = {}) {
  const stat = fs.lstatSync(source, { throwIfNoEntry: false });
  if (!stat && optional) return [];
  if (!stat?.isDirectory()) throw new Error(`Expected a reference directory at ${source}.`);
  const copied = [];
  for (const name of referenceFiles(source).sort()) {
    if (!markdownOnly || /\.md$/i.test(name)) {
      copied.push(copyReference(path.join(source, name), path.join(target, name)));
    }
  }
  return copied;
}

function formatManifest(sections) {
  const blocks = sections
    .filter(([, files]) => files.length)
    .map(([heading, files]) => `## ${heading}\n${files.map((file) => `- ${formatPath(file)}`).join('\n')}`);
  if (!blocks.length) return [];
  return [
    '', '# Available Reference Files',
    'Use the exact paths below with the available file-reading tool when you need a reference. Read only the relevant files.',
    '', ...blocks,
  ];
}

function prepareWorkspace(workspace, repo, selected, coachingGuide) {
  const data = path.join(workspace, 'reference');
  const sourceStories = coachStoriesDir(selected);
  const sourceNotes = callNotesDir(selected);
  const coachStories = sourceStories && path.join(data, 'coach-stories');
  const notes = sourceNotes && path.join(data, 'call-notes');
  const stagedStories = sourceStories ? copyReferences(sourceStories, coachStories) : [];
  const stagedNotes = sourceNotes ? copyReferences(sourceNotes, notes) : [];
  const repoProfile = path.join(DATA_DIR, 'coaching-references', 'coach.md');
  const profileSource = fs.existsSync(repoProfile) ? repoProfile : path.join(DATA_DIR, 'coach.md');
  const stagedCoachProfile = selected.includes('call-coach')
    ? [copyReference(profileSource, path.join(data, 'coach.md'), true)].filter(Boolean)
    : [];
  const stagedNegotiateGuides = [];
  let stagedNegotiateResources = [];
  let stagedNegotiatePrivate = [];
  if (selected.includes('call-negotiate')) {
    const source = path.join(repo, 'skills', 'call-negotiate');
    const target = path.join(workspace, 'skills', 'call-negotiate');
    for (const name of ['playbook.md', 'theory.md', 'prep-example.md']) {
      stagedNegotiateGuides.push(copyReference(path.join(source, name), path.join(target, name)));
    }
    stagedNegotiateResources = copyReferences(path.join(source, 'resources'), path.join(target, 'resources'), { markdownOnly: true });
    stagedNegotiatePrivate = copyReferences(path.join(DATA_DIR, 'negotiate'), path.join(data, 'negotiate'), { optional: true, markdownOnly: true });
  }

  const agent = path.join(workspace, '.agents', 'agents', agentName);
  fs.mkdirSync(agent, { recursive: true });
  const tools = ['view_file', 'list_dir'];
  if (selected.includes('call-research')) tools.push('search_web');
  const instructions = callInstructions(selected, {
    provider: 'Antigravity', root: workspace, data, coachStories, coachingGuide, notes,
    updateFormat: 'A launcher message labeled `live_call_update` is a JSON object with kind, mode, hint, and transcript. It may also include locally selected `stories` or `notes` excerpts. Use the exact paths in Available Reference Files to read additional details when needed. For `call-research`, use the built-in web search and cite the sources it returns.',
  });
  const manifest = formatManifest([
    ['Coaching profile', stagedCoachProfile],
    ['Prepared stories', stagedStories],
    ['Call notes', stagedNotes],
    ['Negotiation guides', stagedNegotiateGuides],
    ['Negotiation field guides', stagedNegotiateResources],
    ['Private negotiation playbooks and prep', stagedNegotiatePrivate],
  ]);
  fs.writeFileSync(path.join(agent, 'agent.md'), [
    '---', `name: ${agentName}`, 'description: Real-time suggestions from the selected live-call skills.',
    'mainAgent: true', 'subagent: false', `tools: ${JSON.stringify(tools)}`, 'commandExecutionPolicy: off', '---',
    '', '# System Prompt', instructions,
    ...manifest,
    '', 'Display any prep draft or recap in the terminal. The launcher exits after a recap, so finish with the recap itself.',
    '', 'The launcher may ask for a startup check before any call material is available. Reply only with LCA_READY.', '',
  ].join('\n'));
  return { sourceStories, sourceNotes };
}

export class AntigravityClient {
  #repo;
  #workspace;
  #child;
  #turn;
  #closing = false;
  #closed;
  #diagnostics = '';
  #initialized = false;
  #stories;
  #notes;

  constructor(repo) {
    this.#repo = repo;
  }

  async start(selected, { coachingGuide } = {}) {
    const [command, ...prefix] = requireProviderCommand('antigravity');
    this.#workspace = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'lca-antigravity-'));
    const { sourceStories, sourceNotes } = prepareWorkspace(this.#workspace, this.#repo, selected, coachingGuide);
    if (sourceStories) this.#stories = readReferences(sourceStories);
    if (sourceNotes) this.#notes = readReferences(sourceNotes);
    const research = selected.includes('call-research');
    const deny = ['command(*)', 'write_file(*)', 'execute_url(*)', 'download_url(*)', 'mcp(*)'];
    if (!research) deny.push('read_url(*)');
    const settings = {
      agentMode: '', toolPermission: 'request-review', allowNonWorkspaceAccess: false,
      permissions: { deny },
    };
    this.#child = spawn(command, [
      ...prefix, '--agent', agentName,
      '--input-format', 'stream-json', '--output-format', 'stream-json', '--disable-slash-commands',
      '--settings', JSON.stringify(settings),
    ], { cwd: this.#workspace, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });

    this.#child.stderr.setEncoding('utf8').on('data', (chunk) => {
      this.#diagnostics = (this.#diagnostics + chunk).slice(-4000);
    });
    createInterface({ input: this.#child.stdout }).on('line', (line) => this.#receive(line));
    this.#child.on('error', (error) => {
      this.#fail(error.code === 'ENOENT'
        ? new Error('Antigravity CLI was not found. Install agy or set LCA_AGY_BIN to its executable.') : error);
    });
    this.#child.stdin.on('error', () => {
      // The process exit provides its diagnostic instead of just a broken pipe.
    });
    this.#child.on('close', (code) => {
      const details = this.#diagnostics.trim();
      this.#fail(new Error(`Antigravity CLI exited (${code}).${details ? `\n${details}` : ''}`));
      this.#removeWorkspace();
    });

    const ready = await this.ask('Live Call Assistant startup check.');
    if (!this.#initialized || ready !== 'LCA_READY') {
      throw new Error('Antigravity did not confirm the call agent configuration. No call text was sent.');
    }
  }

  ask(text) {
    this.assertOpen();
    if (this.#turn) throw new Error('An Antigravity turn is already active.');
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.#fail(new Error('The Antigravity turn timed out.')), 90_000);
      this.#turn = { resolve, reject, timer };
      const message = { event: 'user', message: { content: text } };
      this.#child.stdin.write(JSON.stringify(message) + '\n');
    });
  }

  update(update, storyContext) {
    const output = { event: 'live_call_update', ...update };
    if (this.#stories) output.stories = relevantStories(this.#stories, update, { storyContext });
    if (this.#notes) output.notes = relevantReferences(this.#notes, update);
    return this.ask(JSON.stringify(output));
  }

  assertOpen() {
    if (this.#closed) throw this.#closed;
  }

  close() {
    if (this.#closing) return;
    this.#closing = true;
    this.#fail(new Error('The call session closed.'));
    if (this.#child) {
      this.#child.stdin.end();
      setTimeout(() => this.#child.kill(), 1500).unref();
    } else {
      this.#removeWorkspace();
    }
  }

  #receive(line) {
    if (!line.trim()) return;
    let message;
    try { message = JSON.parse(line); } catch {
      this.#fail(new Error('Antigravity CLI returned invalid JSON.'));
      return;
    }
    if (message.event === 'init') {
      this.#initialized = message.init?.agent === agentName && message.init?.permission_mode === 'request-review';
      if (!this.#initialized) this.#fail(new Error('Antigravity did not load the requested call agent or permission mode.'));
      return;
    }
    if (message.event !== 'result' || !this.#turn) return;
    const { resolve, timer } = this.#turn;
    const result = message.result;
    if (result?.status !== 'SUCCESS') {
      this.#fail(new Error(result?.error || `Antigravity turn ended with ${result?.status ?? 'an invalid result'}.`));
      return;
    }
    clearTimeout(timer);
    this.#turn = null;
    resolve(result.response?.trim() ?? '');
  }

  #fail(error) {
    if (this.#closed) return;
    this.#closed = error;
    if (!this.#turn) return;
    clearTimeout(this.#turn.timer);
    this.#turn.reject(error);
    this.#turn = null;
  }

  #removeWorkspace() {
    if (!this.#workspace) return;
    try { fs.rmSync(this.#workspace, { recursive: true, force: true, maxRetries: 3 }); } catch (error) {
      console.error(`Couldn't remove the Antigravity session directory ${this.#workspace}: ${error.message}`);
    }
    this.#workspace = null;
  }
}
