#!/usr/bin/env node
// Read the live transcript of the call in progress (from Wispr Flow's local files).
//
//   node bin/transcript.mjs [seconds]
//       Print the last N seconds (default 300), then "# cursor N".
//
//   node bin/transcript.mjs --wait [maxSeconds] --after N [--min S] [--min-chars C]
//       Wait for speech after line N (the cursor the previous call printed), and print it once the
//       speaker pauses, with the line before it for context, then the new cursor. Gives up after
//       maxSeconds (default 120). --min S keeps collecting for at least S seconds first, which suits
//       "suggest something now and then" modes on busy calls. --min-chars C waits for at least C
//       letters or digits in new speech before returning early. Always pass --after, so lines that land
//       between two calls are never missed.
//
// Wispr writes each meeting to <meetings>/<id>/live.ndjson while the call runs, a few seconds behind
// speech. "mic" lines are you; "system" lines are everyone else on the call. On a phone (source
// 'phone'), bin/phone.mjs writes the same layout from the phone's call recordings (docs/phone.md).
import { config, phoneListenerPid, transcriptDir, wisprCandidates } from './lib.mjs';
import { latestTranscript, listTranscripts, readEntries, readReviewTranscript, recentEntries, renderEntries, transcriptFinished } from './transcript-data.mjs';

const cfg = config();
const args = process.argv.slice(2);
const usage = 'Usage:\n' +
  '  node bin/transcript.mjs [seconds]\n' +
  '  node bin/transcript.mjs --wait [seconds] --after N [--min S] [--min-chars C]\n' +
  '  node bin/transcript.mjs --list\n' +
  '  node bin/transcript.mjs --review\n' +
  '  node bin/transcript.mjs --meeting <id>';
if (args.includes('--help')) {
  console.log(usage);
  process.exit(0);
}
const listMode = args.includes('--list');
const reviewMode = args.includes('--review');
const meetingIndex = args.indexOf('--meeting');
const meetingId = meetingIndex >= 0 ? args[meetingIndex + 1] : undefined;
const reviewRequested = reviewMode || meetingIndex >= 0;
const expectedLength = Number(listMode) + Number(reviewMode) + (meetingIndex >= 0 ? 2 : 0);
if ((listMode || reviewRequested) && (args.length !== expectedLength || (listMode && reviewRequested) ||
    (meetingIndex >= 0 && (!meetingId || meetingId.startsWith('--'))))) {
  console.error(usage);
  process.exit(1);
}
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? Number(args[i + 1]) : null;
};
const waitMode = args[0] === '--wait';
const after = flag('--after');
const minSeconds = flag('--min') || 0;
const minChars = flag('--min-chars') ?? 0;
if (!Number.isInteger(minChars) || minChars < 0 || (args.includes('--min-chars') && !waitMode)) {
  console.error('--min-chars requires --wait and a nonnegative integer.');
  process.exit(1);
}
const num = args.find((a, i) => /^\d+$/.test(a) && !['--after', '--min', '--min-chars'].includes(args[i - 1]));
const seconds = Number(num || (waitMode ? 120 : 300));
const SETTLE_MS = cfg.settleSeconds * 1000;

const phone = cfg.source === 'phone';
// On a phone, the same question as "is Wispr recording?": is the listener running (bin/phone.mjs)?
const listening = phone && phoneListenerPid();
const notListening = 'the phone listener (`node bin/phone.mjs`) isn\'t running: run `node bin/live.mjs on <skill>` or start it in Termux';
const root = transcriptDir();
if (!root) {
  console.log(`NO_WISPR: no Wispr Flow meetings folder found. Looked in:\n${wisprCandidates().join('\n')}\n` +
    'Set "wisprDir" in ~/.live-call-assistant/config.json if yours is elsewhere.');
  process.exit(2);
}

const newest = () => latestTranscript(root);
const render = (entries) => renderEntries(entries, cfg);

if (listMode) {
  const meetings = listTranscripts(root);
  if (!meetings.length) console.log('No recorded meetings found.');
  for (const { id, f, mtime } of meetings) {
    console.log(`${id}\t${new Date(mtime).toISOString()}\t${transcriptFinished(f) ? 'finished' : 'in progress'}`);
  }
  process.exit(0);
}

const start = meetingId ? listTranscripts(root).find(({ id }) => id === meetingId) : newest();
if (meetingId && !start) {
  console.error(`Meeting ${JSON.stringify(meetingId)} was not found. Use --list to see available meeting IDs.`);
  process.exit(2);
}
if (!start) {
  console.log(phone
    ? `NO_TRANSCRIPT: no phone calls transcribed yet. ${listening ? 'Is the phone recording calls?' : `And ${notListening}.`}`
    : 'NO_TRANSCRIPT: Wispr has no meeting transcripts yet. Is it recording this call?');
  process.exit(2);
}
const inProgress = !transcriptFinished(start.f);
const ageS = Math.round((Date.now() - start.mtime) / 1000);

if (reviewRequested) {
  const { entries, source } = readReviewTranscript(start.f);
  console.log(`# meeting ${start.id}, ${inProgress ? 'in progress' : 'finished'} (${source} transcript)`);
  console.log(entries.length ? render(entries) : '[no speech in this meeting]');
  process.exit(0);
}

if (!waitMode) {
  console.log(`# call ${inProgress ? 'in progress' : 'FINISHED'}, last written ${ageS}s ago` +
    (inProgress ? '' : ` (WARNING: the latest call has ended; ${phone
      ? (listening ? 'is the phone recording the current one?' : notListening)
      : 'is Wispr recording the current one?'})`));
  const all = readEntries(start.f);
  const recent = recentEntries(all, seconds);
  console.log(recent.length ? render(recent) : `[nothing said in the last ${seconds}s]`);
  console.log(`# cursor ${all.length}`);
  process.exit(0);
}

const initial = readEntries(start.f).length;
const baseCount = after != null && after <= initial ? after : initial;
const t0 = Date.now();
let lastSize = start.size;
let lastChange = 0;
const timer = setInterval(() => {
  const cur = newest();
  if (!cur) return;
  if (cur.f !== start.f || cur.size < lastSize) {
    clearInterval(timer);
    console.log('[the call changed or ended while waiting]');
    process.exit(0);
  }
  const now = Date.now();
  if (cur.size !== lastSize) { lastSize = cur.size; lastChange = now; }
  const all = readEntries(cur.f);
  const fresh = all.slice(baseCount);
  const settled = now - Math.max(lastChange, start.mtime) >= SETTLE_MS;
  const report = (label) => {
    clearInterval(timer);
    const ctx = baseCount > 0 ? `(before) ${render(all.slice(baseCount - 1, baseCount))}\n` : '';
    console.log(`# ${label}\n${ctx}${render(fresh)}\n# cursor ${all.length}`);
    process.exit(0);
  };
  const freshChars = minChars ? fresh.map(({ text }) => text).join('').replace(/[^\p{L}\p{N}]/gu, '').length : 0;
  if (fresh.length && settled && now - t0 >= minSeconds * 1000 && freshChars >= minChars) {
    report(`new speech (waited ${Math.round((now - t0) / 1000)}s)`);
  }
  if (now - t0 >= seconds * 1000) {
    if (fresh.length) report(`new speech (still going after ${seconds}s)`);
    clearInterval(timer);
    // Say whether the call is still running: Wispr can go quiet for minutes during a long monologue,
    // so "nothing new" alone is not a reason to stop listening.
    const stillOn = !transcriptFinished(cur.f);
    console.log(`[nothing new in ${seconds}s; call ${stillOn ? 'still in progress' : 'FINISHED'}]\n# cursor ${all.length}`);
    process.exit(0);
  }
}, 1000);
