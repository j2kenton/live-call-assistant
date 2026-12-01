import fs from 'node:fs';
import path from 'node:path';

export const providerNames = { claude: 'Claude Code', codex: 'Codex', antigravity: 'Antigravity' };
const commands = {
  claude: { name: 'claude', env: 'LCA_CLAUDE_BIN', npm: ['@anthropic-ai/claude-code/bin/claude.exe', '@anthropic-ai/claude-code/cli.js'] },
  codex: { name: 'codex', env: 'LCA_CODEX_BIN', npm: ['@openai/codex/bin/codex.js'] },
  antigravity: { name: 'agy', env: 'LCA_AGY_BIN', npm: [] },
};

function executable(file) {
  try {
    fs.accessSync(file, process.platform === 'win32' || /\.[cm]?js$/i.test(file) ? fs.constants.R_OK : fs.constants.X_OK);
    return fs.statSync(file).isFile();
  } catch { return false; }
}

export function providerCommand(provider) {
  const { name, env, npm } = commands[provider];
  const override = process.env[env];
  const args = (file) => /\.[cm]?js$/i.test(file) ? [process.execPath, file] : [file];
  if (override) {
    const file = path.resolve(override);
    return executable(file) ? args(file) : null;
  }

  for (const entry of (process.env.PATH || '').split(path.delimiter).filter(Boolean)) {
    const folder = entry.replace(/^"|"$/g, '');
    const file = path.join(folder, process.platform === 'win32' ? `${name}.exe` : name);
    if (executable(file)) return [path.resolve(file)];
    if (process.platform !== 'win32') continue;
    for (const relative of npm) {
      const installed = path.join(folder, 'node_modules', relative);
      if (executable(installed)) return args(path.resolve(installed));
    }
  }
  return null;
}

export function requireProviderCommand(provider) {
  const command = providerCommand(provider);
  if (!command) {
    const { name, env } = commands[provider];
    throw new Error(`${providerNames[provider]} CLI was not found. Install ${name}, add it to PATH, or set ${env} to its executable.`);
  }
  return command;
}
