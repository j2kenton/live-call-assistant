import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { callInstructions, callNotesDir, coachStoriesDir } from './call-skills.mjs';
import { DATA_DIR } from './lib.mjs';
import { requireProviderCommand } from './provider-command.mjs';
import { readReferences, relevantReferences, relevantStories } from './reference-files.mjs';

export class ClaudeClient {
  #cwd;
  #temporary;
  #child;
  #active;
  #failure;
  #closing = false;
  #diagnostics = '';
  #stories;
  #notes;

  constructor(cwd) {
    this.#cwd = cwd;
  }

  async start(selected, { coachingGuide } = {}) {
    const [command, ...prefix] = requireProviderCommand('claude');
    const stories = coachStoriesDir(selected);
    const notes = callNotesDir(selected);
    if (stories) this.#stories = readReferences(stories);
    if (notes) this.#notes = readReferences(notes);
    const tools = ['Read', 'Glob', 'Grep'];
    if (selected.includes('call-research')) tools.push('WebSearch', 'WebFetch');
    const allowedTools = tools.join(',');
    this.#temporary = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'lca-claude-'));
    const prompt = path.join(this.#temporary, 'instructions.md');
    fs.writeFileSync(prompt, callInstructions(selected, {
      provider: 'Claude Code', coachStoryExcerpts: Boolean(this.#stories), coachingGuide,
      updateFormat: 'A launcher message with event live_call_update is JSON with kind, mode, hint, and transcript.',
    }) + '\n\nFor the launcher startup check, reply with exactly LCA_READY without calling a tool.\n');

    const referenceAccess = selected.some((name) => name === 'call-coach' || name === 'call-negotiate') &&
      fs.statSync(DATA_DIR, { throwIfNoEntry: false })?.isDirectory() ? ['--add-dir', DATA_DIR] : [];
    this.#child = spawn(command, [
      ...prefix, '--print', '--verbose', '--input-format', 'stream-json', '--output-format', 'stream-json',
      '--no-session-persistence', '--disable-slash-commands', '--permission-mode', 'dontAsk', '--restricted',
      '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}',
      '--tools', allowedTools, '--allowedTools', allowedTools, '--system-prompt-file', prompt,
      '--settings', '{"disableAllHooks":true,"autoMemoryEnabled":false}', ...referenceAccess,
    ], { cwd: this.#cwd, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });

    this.#child.stderr.setEncoding('utf8').on('data', (chunk) => {
      this.#diagnostics = (this.#diagnostics + chunk).slice(-4000);
    });
    createInterface({ input: this.#child.stdout }).on('line', (line) => this.#receive(line));
    this.#child.on('error', (error) => this.#fail(error));
    this.#child.stdin.on('error', () => {}); // Report the CLI exit diagnostics instead of a broken pipe.
    this.#child.on('close', (code) => {
      const details = this.#diagnostics.trim();
      this.#fail(new Error(`Claude Code exited (${code}).${details ? `\n${details}` : ''}`));
      this.#removePrompt();
    });

    const ready = await this.ask('Live Call Assistant startup check.');
    if (ready !== 'LCA_READY') throw new Error('Claude Code did not confirm the call setup. No call text was sent.');
  }

  ask(text) {
    this.assertOpen();
    if (this.#active) throw new Error('A Claude Code turn is already active.');
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.#fail(new Error('The Claude Code turn timed out.')), 90_000);
      this.#active = { resolve, reject, timer };
      const message = { type: 'user', message: { role: 'user', content: [{ type: 'text', text }] } };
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
    if (this.#failure) throw this.#failure;
  }

  close() {
    if (this.#closing) return;
    this.#closing = true;
    this.#fail(new Error('The call session closed.'));
    if (this.#child) {
      this.#child.stdin.end();
      setTimeout(() => this.#child.kill(), 1500).unref();
    } else {
      this.#removePrompt();
    }
  }

  #receive(line) {
    if (!line.trim()) return;
    let event;
    try { event = JSON.parse(line); } catch {
      this.#fail(new Error('Claude Code returned invalid JSON.'));
      return;
    }
    if (event.type !== 'result' || !this.#active) return;
    if (event.is_error || event.subtype !== 'success') {
      this.#fail(new Error(event.result || event.errors?.join('\n') || `Claude Code turn ended with ${event.subtype}.`));
      return;
    }
    const { resolve, timer } = this.#active;
    clearTimeout(timer);
    this.#active = null;
    resolve(event.result?.trim() ?? '');
  }

  #fail(error) {
    if (this.#failure) return;
    this.#failure = error;
    if (!this.#active) return;
    clearTimeout(this.#active.timer);
    this.#active.reject(error);
    this.#active = null;
  }

  #removePrompt() {
    if (this.#temporary) fs.rmSync(this.#temporary, { recursive: true, force: true, maxRetries: 3 });
  }
}
