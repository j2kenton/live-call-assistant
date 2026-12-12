import fs from 'node:fs';
import path from 'node:path';

export function latestTranscript(root) {
  return listTranscripts(root)[0] ?? null;
}

export function listTranscripts(root) {
  if (!root) return [];
  return fs.readdirSync(root)
    .flatMap((id) => {
      const f = path.join(root, id, 'live.ndjson');
      try {
        const stats = fs.statSync(f, { throwIfNoEntry: false });
        return stats?.isFile() ? [{ id, f, mtime: stats.mtimeMs, size: stats.size }] : [];
      } catch (error) {
        if (error.code === 'ENOTDIR') return [];
        throw error;
      }
    })
    .sort((a, b) => b.mtime - a.mtime || a.id.localeCompare(b.id));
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

function recordingTime(timestamp) {
  if (typeof timestamp !== 'string' || !/^(?:\d+:)?\d+:[0-5]\d(?:\.\d+)?$/.test(timestamp)) return NaN;
  return 1000 * timestamp.split(':').reduce((total, part) => 60 * total + Number(part), 0);
}

function dominantSource({ mic, system }, minimum) {
  if (mic >= minimum && mic > 2 * system) return 'mic';
  if (system >= minimum && system > 2 * mic) return 'system';
}

function phrases(text) {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.slice(2).map((_, i) => words.slice(i, i + 3).join(' '));
}

export function readReviewTranscript(file) {
  const live = readEntries(file);
  const fallback = { entries: live, source: 'live' };
  let refined;
  try {
    refined = readEntries(path.join(path.dirname(file), 'refined.ndjson'));
  } catch (error) {
    if (['ENOENT', 'EACCES', 'EPERM', 'EBUSY'].includes(error.code)) return fallback;
    throw error;
  }
  const rows = refined.map((entry) => ({ entry, at: recordingTime(entry.timestamp) }));
  if (!rows.length || rows.some(({ at }) => !Number.isFinite(at))) return fallback;

  const spans = live.flatMap((entry) => {
    const source = entry.speaker.source;
    if (source !== 'mic' && source !== 'system') return [];
    const start = entry.startRecordingMs ?? recordingTime(entry.timestamp);
    if (!Number.isFinite(start)) return [];
    const end = Math.max(start + 300, entry.endRecordingMs ?? start);
    return [{ source, start, end, phrases: phrases(entry.text) }];
  });
  const finalLiveStart = spans.reduce((latest, span) => Math.max(latest, span.start), 0);
  const finalRefinedStart = rows.reduce((latest, row) => Math.max(latest, row.at), 0);
  // A stale or partially written refinement can belong to an earlier part of the recording.
  if (finalRefinedStart + 30_000 < finalLiveStart) return fallback;

  const votes = new Map();
  for (const row of rows) {
    const spoken = new Set(phrases(row.entry.text));
    const overlap = { mic: 0, system: 0 };
    const matches = { mic: new Set(), system: new Set() };
    for (const span of spans) {
      // The refined segment can start before the corresponding live chunks arrive.
      if (span.start > row.at + 12_000 || span.end < row.at - 6000) continue;
      const shared = Math.min(span.end, row.at + 2200) - Math.max(span.start, row.at - 1200);
      if (shared > 0) overlap[span.source] += shared;
      for (const phrase of span.phrases) if (spoken.has(phrase)) matches[span.source].add(phrase);
    }
    const words = { mic: matches.mic.size, system: matches.system.size };
    row.textSource = dominantSource(words, 1);
    row.strongTextSource = dominantSource(words, 3);
    row.timeSource = dominantSource(overlap, 500);
    const id = row.entry.speaker.id;
    if (id != null) {
      const scores = votes.get(id) ?? { words: { mic: 0, system: 0 }, time: { mic: 0, system: 0 } };
      if (row.textSource) scores.words[row.textSource] += 1;
      if (row.timeSource) scores.time[row.timeSource] += 1;
      votes.set(id, scores);
    }
  }

  const entries = rows.map(({ entry, textSource, strongTextSource, timeSource }) => {
    const id = entry.speaker.id;
    const scores = votes.get(id);
    const wordVote = scores && dominantSource(scores.words, 2);
    // Give corroborated speaker matches priority over nearby speech from the other side.
    const source = strongTextSource ?? wordVote ?? textSource ?? (scores && dominantSource(scores.time, 2)) ?? timeSource ?? 'unknown';
    const name = source === 'unknown' ? (id == null ? 'Unknown speaker' : `Speaker ${id}`) : null;
    return { ...entry, speaker: { source, name } };
  });
  return { entries, source: 'refined' };
}

export function renderEntries(entries, { youLabel, themLabel }) {
  let last = null;
  const out = [];
  for (const entry of entries) {
    const who = entry.speaker.source === 'mic' ? youLabel : (entry.speaker.name || themLabel);
    const text = entry.text.trim();
    if (last && last.who === who) last.text += ' ' + text;
    else {
      const time = Number.isFinite(entry.startEpochMs)
        ? new Date(entry.startEpochMs).toTimeString().slice(0, 8)
        : entry.timestamp ?? '?';
      out.push((last = { time, who, text }));
    }
  }
  return out.map((entry) => `[${entry.time}] ${entry.who}: ${entry.text}`).join('\n');
}

export function recentEntries(entries, seconds) {
  const since = Date.now() - seconds * 1000;
  return entries.filter((entry) => (entry.endEpochMs || entry.startEpochMs || 0) >= since);
}
