import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { callInstructions } from './call-skills.mjs';

function codexCommand() {
  const override = process.env.LCA_CODEX_BIN;
  if (override) return override.endsWith('.js') || override.endsWith('.mjs') ? [process.execPath, override] : [override];
  if (process.platform !== 'win32') return ['codex'];

  // Windows npm installs a .cmd shim. Start its JS entry point without a shell.
  for (const entry of (process.env.PATH || '').split(path.delimiter).filter(Boolean)) {
    const folder = entry.replace(/^"|"$/g, '');
    const exe = path.join(folder, 'codex.exe');
    if (fs.existsSync(exe)) return [exe];
    const launcher = path.join(folder, 'node_modules', '@openai', 'codex', 'bin', 'codex.js');
    if (fs.existsSync(launcher)) return [process.execPath, launcher];
  }
  throw new Error('Codex CLI was not found on PATH. Install it or set LCA_CODEX_BIN to its executable.');
}

export class CodexClient {
  #child;
  #cwd;
  #threadId;
  #nextId = 0;
  #requests = new Map();
  #turn = null;
  #closed = null;
  #closing = false;
  #diagnostics = '';

  constructor(cwd) {
    this.#cwd = cwd;
    const [command, ...prefix] = codexCommand();
    this.#child = spawn(command, [
      ...prefix, 'app-server', '--listen', 'stdio://', '--disable', 'hooks', '--disable', 'apps', '--disable', 'plugins',
    ], {
      cwd, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
    });
    createInterface({ input: this.#child.stdout }).on('line', (line) => this.#receive(line));
    this.#child.stderr.setEncoding('utf8').on('data', (chunk) => {
      this.#diagnostics = (this.#diagnostics + chunk).slice(-4000);
    });
    this.#child.stdin.on('error', (error) => this.#fail(error));
    this.#child.on('error', (error) => this.#fail(error));
    this.#child.on('close', (code) => {
      const diagnostics = this.#diagnostics.trim();
      this.#fail(new Error(`Codex App Server exited (${code}).${diagnostics ? `\n${diagnostics}` : ''}`));
    });
  }

  async start(selected) {
    const cwd = this.#cwd;
    const developerInstructions = callInstructions(selected);
    await this.#request('initialize', { clientInfo: { name: 'live_call_assistant', version: '0.1.0' } });
    this.#send({ method: 'initialized' });
    const { config } = await this.#request('config/read', { cwd, includeLayers: false });
    const servers = Object.keys(config.mcp_servers ?? {});
    const overrides = {
      web_search: selected.includes('call-research') ? 'live' : 'disabled',
      mcp_servers: Object.fromEntries(servers.map((name) => [name, { enabled: false }])),
    };
    const { thread } = await this.#request('thread/start', {
      cwd, developerInstructions, ephemeral: true, approvalPolicy: 'never', sandbox: 'read-only',
      config: overrides,
    });
    this.#threadId = thread.id;
  }

  ask(text) {
    return this.#runTurn({ input: [{ type: 'text', text }] });
  }

  update(update) {
    return this.#runTurn({ input: [], toolOutput: { name: 'live_call_update', output: JSON.stringify(update) } });
  }

  async #runTurn(input) {
    this.assertOpen();
    if (this.#turn) throw new Error('A Codex turn is already active.');
    let timer;
    const completed = new Promise((resolve, reject) => {
      this.#turn = { threadId: this.#threadId, messages: [], resolve, reject };
      timer = setTimeout(() => reject(new Error('The Codex turn timed out.')), 90_000);
    });
    try {
      const [, answer] = await Promise.all([this.#request('turn/start', { threadId: this.#threadId, ...input }), completed]);
      return answer;
    } finally {
      clearTimeout(timer);
      this.#turn = null;
    }
  }

  assertOpen() {
    if (this.#closed) throw this.#closed;
  }

  close() {
    if (this.#closing) return;
    this.#closing = true;
    this.#fail(new Error('The call session closed.'));
    this.#child.stdin.end();
    setTimeout(() => this.#child.kill(), 1500).unref();
  }

  #send(message) {
    this.#child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
  }

  #request(method, params) {
    if (this.#closed) return Promise.reject(this.#closed);
    const id = ++this.#nextId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.#requests.delete(id);
        reject(new Error(`Codex did not respond to ${method}.`));
      }, 20_000);
      this.#requests.set(id, { resolve, reject, timer });
      this.#send({ id, method, params });
    });
  }

  #receive(line) {
    if (!line.trim()) return;
    let message;
    try { message = JSON.parse(line); } catch {
      this.#fail(new Error('Codex App Server returned invalid JSON.'));
      return;
    }
    const { id, method, params, result, error } = message;
    if (id != null && method) {
      this.#send({ id, error: { code: -32601, message: 'This call client does not accept server requests.' } });
      return;
    }
    if (id != null) {
      const request = this.#requests.get(id);
      if (!request) return;
      this.#requests.delete(id);
      clearTimeout(request.timer);
      if (error) request.reject(new Error(error.message || 'Codex rejected a request.'));
      else request.resolve(result);
      return;
    }
    const turn = this.#turn;
    if (!turn || params?.threadId !== turn.threadId) return;
    if (method === 'item/completed' && params.item.type === 'agentMessage') {
      if (params.item.phase !== 'commentary') turn.messages.push(params.item.text);
    }
    if (method === 'turn/completed') {
      if (params.turn.status === 'completed') turn.resolve(turn.messages.join('\n').trim());
      else turn.reject(new Error(params.turn.error?.message || `Codex turn ${params.turn.status}.`));
    }
  }

  #fail(error) {
    if (this.#closed) return;
    this.#closed = error;
    for (const request of this.#requests.values()) {
      clearTimeout(request.timer);
      request.reject(error);
    }
    this.#requests.clear();
    this.#turn?.reject(error);
  }
}
