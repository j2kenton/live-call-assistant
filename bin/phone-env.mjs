// What phone transcription needs, and where it's found: the call recordings folder, ffmpeg, whisper.cpp
// and a Whisper model (docs/phone.md). Used by bin/phone.mjs and by the check-up (bin/doctor.mjs).
// Importing this starts nothing.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config } from './lib.mjs';

// Termux's home folder. Ubuntu under Termux (proot-distro) has its own home, /root, but can see this one.
export const TERMUX_HOME = '/data/data/com.termux/files/home';
// True in native Termux, not in Ubuntu under Termux.
export const nativeTermux = () => /com\.termux/.test(process.env.PREFIX ?? '');

const exists = (p) => { try { fs.accessSync(p); return true; } catch { return false; } };
const which = (name) => (process.env.PATH || '').split(path.delimiter).filter(Boolean)
  .map((d) => path.join(d, name)).find(exists) || null;
const homes = () => [...new Set([os.homedir(), TERMUX_HOME])];

export function recordingsCandidates(cfg = config()) {
  if (cfg.recordingsDir) return [cfg.recordingsDir];
  const home = os.homedir();
  const roots = ['/sdcard', '/storage/emulated/0', path.join(home, 'storage', 'shared'),
    path.join(TERMUX_HOME, 'storage', 'shared')];
  const subs = [
    'Recordings/Call',                        // Samsung (One UI 6 and later)
    'Call',                                   // Samsung, older
    'Recordings/Call recordings',
    'MIUI/sound_recorder/call_rec',           // Xiaomi
    'Music/Recordings/Call Recordings',       // OnePlus / Oppo / Realme
    'Recordings/PhoneRecord',
    'Record/Call',
  ];
  return roots.flatMap((r) => subs.map((s) => path.join(r, s)));
}

export const recordingsDir = (cfg = config()) => recordingsCandidates(cfg).find(exists) || null;

export function whisperCli(cfg = config()) {
  if (cfg.whisperCli) return cfg.whisperCli;
  return homes().map((h) => path.join(h, 'whisper.cpp', 'build', 'bin', 'whisper-cli')).find(exists) ||
    which('whisper-cli') || which('whisper-cpp') || null;
}

// Bigger models are better, especially for languages other than English, but slower.
const MODEL_ORDER = ['large-v3-turbo', 'medium', 'small', 'base', 'tiny'];
export function whisperModel(cfg = config()) {
  if (cfg.whisperModel) return cfg.whisperModel;
  const dirs = homes().flatMap((h) => [path.join(h, 'whisper.cpp', 'models'), path.join(h, '.live-call-assistant', 'models')]);
  const files = dirs.filter(exists).flatMap((d) => fs.readdirSync(d)
    .filter((f) => /^ggml-.*\.bin$/.test(f) && !f.includes('silero')).map((f) => path.join(d, f)));
  const rank = (f) => { const i = MODEL_ORDER.findIndex((m) => path.basename(f).includes(m)); return i < 0 ? 99 : i; };
  return files.sort((a, b) => rank(a) - rank(b))[0] || null;
}

export const hasFfmpeg = () => !spawnSync('ffmpeg', ['-version']).error;

// Has Termux been allowed to read the phone's shared storage (termux-setup-storage)?
export const storageAllowed = () => exists(path.join(os.homedir(), 'storage', 'shared'));

// Is everything that turns recordings into text in place? (The recordings folder is checked separately.)
export const transcriptionBuilt = (cfg = config()) => hasFfmpeg() && Boolean(whisperCli(cfg)) && Boolean(whisperModel(cfg));

export function setupProblems(cfg = config()) {
  const problems = [];
  if (!recordingsDir(cfg)) {
    const storage = nativeTermux() && !storageAllowed()
      ? '\n  Termux hasn\'t been allowed to read the phone\'s storage yet: run termux-setup-storage and allow it.' : '';
    problems.push(`No call recordings folder found. Looked in:\n  ${recordingsCandidates(cfg).join('\n  ')}\n  Set "recordingsDir" in ~/.live-call-assistant/config.json.${storage}`);
  }
  if (!hasFfmpeg()) problems.push('ffmpeg not found. In Termux: pkg install ffmpeg');
  if (!whisperCli(cfg)) problems.push('whisper.cpp\'s whisper-cli not found (see docs/phone.md), or set "whisperCli" in the config.');
  if (!whisperModel(cfg)) problems.push('No Whisper model found in ~/whisper.cpp/models (see docs/phone.md), or set "whisperModel" in the config.');
  return problems;
}
