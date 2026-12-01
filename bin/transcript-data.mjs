import fs from 'node:fs';
import path from 'node:path';

export function latestTranscript(root) {
  if (!root) return null;
  return fs.readdirSync(root)
    .map((name) => path.join(root, name, 'live.ndjson'))
    .flatMap((f) => {
      try {
        const stats = fs.statSync(f, { throwIfNoEntry: false });
        return stats?.isFile() ? [{ f, mtime: stats.mtimeMs, size: stats.size }] : [];
      } catch (error) {
        if (error.code === 'ENOTDIR') return [];
        throw error;
      }
    })
    .sort((a, b) => b.mtime - a.mtime)[0] ?? null;
}

export function transcriptFinished(file) {
  return fs.existsSync(path.join(path.dirname(file), 'refined.ndjson'));
}

export function readEntries(file) {
  const entries = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    let entry;
    try { entry = JSON.parse(line); } catch { continue; }
    if (typeof entry?.text === 'string' && entry.text && entry.speaker) entries.push(entry);
  }
  return entries;
}

export function renderEntries(entries, { youLabel, themLabel }) {
  let last = null;
  const out = [];
  for (const entry of entries) {
    const who = entry.speaker.source === 'mic' ? youLabel : (entry.speaker.name || themLabel);
    const text = entry.text.trim();
    if (last && last.who === who) last.text += ' ' + text;
    else out.push((last = { at: entry.startEpochMs, who, text }));
  }
  return out.map((entry) => `[${new Date(entry.at).toTimeString().slice(0, 8)}] ${entry.who}: ${entry.text}`).join('\n');
}

export function recentEntries(entries, seconds) {
  const since = Date.now() - seconds * 1000;
  return entries.filter((entry) => (entry.endEpochMs || entry.startEpochMs || 0) >= since);
}
