#!/usr/bin/env node
import fs from 'node:fs';
import { clearLine, createInterface, cursorTo } from 'node:readline';
import { CodexClient } from './codex-client.mjs';
import { callInstructions, selection, skills, stopRequested } from './codex-skills.mjs';
import { config, HOME, wisprDir } from './lib.mjs';
import { latestTranscript, readEntries, recentEntries, renderEntries, transcriptFinished } from './transcript-data.mjs';

const args = process.argv.slice(2);
const usage = `Usage: node bin/codex.mjs <skill> [mode] [more skills]\n` +
  `Skills: ${skills.join(', ')}\n` +
  'Modes: call-coach light/full/review, call-negotiate prep/practice/review';

if (args.includes('--help') || !args.length) {
  console.log(usage);
} else {
  try { await run(selection(args)); } catch (error) {
    console.error(`Live Call Assistant: ${error.message}`);
    process.exitCode = 1;
  }
}

async function run({ selected, mode }) {
  const offline = mode === 'prep' || mode === 'practice';
  const settings = config();
  if (!offline && settings.source !== 'wispr') throw new Error('This Codex launcher uses Wispr Flow on the computer.');
  const meeting = offline ? null : latestTranscript(wisprDir());
  if (!offline && (!meeting || transcriptFinished(meeting.f))) {
    throw new Error('No active Wispr transcript found. Start a Wispr meeting and wait for the first line.');
  }

  const client = new CodexClient(HOME);
  const terminal = Boolean(process.stdin.isTTY && process.stdout.isTTY);
  const input = createInterface({ input: process.stdin, output: process.stdout, terminal });
  input.setPrompt('> ');
  const show = (message) => {
    if (terminal && !input.closed) {
      cursorTo(process.stdout, 0);
      clearLine(process.stdout, 0);
    }
    console.log(message);
    if (terminal && !input.closed) input.prompt(true);
  };

  let stop = false;
  let aborted = false;
  let timer;
  const pending = [];
  let wake = () => {};
  input.on('line', (line) => {
    const text = line.trim();
    if (!text || stop || aborted) return;
    if (stopRequested(text, selected)) stop = true;
    else pending.push(text);
    if (terminal) input.prompt();
    wake();
  });
  const abort = () => {
    aborted = true;
    client.close();
    wake();
  };
  const inputClosed = () => { if (!stop) abort(); };
  input.on('close', inputClosed);
  input.on('SIGINT', abort);
  process.on('SIGINT', abort);

  try {
    show(offline ? `Starting negotiation ${mode}. Type off to exit.` :
      `Starting Codex for ${selected.join(', ')} (${mode}).`);
    const threadId = await client.start({
      cwd: HOME, developerInstructions: callInstructions(selected), research: selected.includes('call-research'),
    });
    const wait = () => new Promise((resolve) => {
      wake = () => { clearTimeout(timer); resolve(); };
      timer = setTimeout(wake, 500);
    });
    const ask = async (text) => {
      const answer = await client.turn(threadId, { input: [{ type: 'text', text }] });
      if (answer && !aborted) show(answer);
    };
    if (offline) {
      if (!stop) await ask(`Start the call-negotiate ${mode} workflow. Ask me the first questions.`);
      while (!stop && !aborted) {
        client.assertOpen();
        if (pending.length) await ask(pending.shift());
        else await wait();
      }
    } else {
      if (!stop) show(mode === 'review' ? 'Review mode is ready. Type off to finish.' :
        'Listening. Type a character or hint for help, or off to finish.');
      const send = async (kind, entries, hint = '') => {
        const maxChars = kind === 'recap' ? 60_000 : 16_000;
        const transcript = renderEntries(entries, settings);
        const excerpt = transcript.length > maxChars ? `[Earlier speech omitted]\n${transcript.slice(-maxChars)}` : transcript;
        const answer = await client.turn(threadId, {
          input: [], toolOutput: { name: 'live_call_update', output: JSON.stringify({ kind, mode, hint, transcript: excerpt }) },
        });
        if (answer && !aborted && (!stop || kind === 'recap') && !/^(?:Listening(?:…|\.{3})?|·)$/i.test(answer)) {
          show(answer);
        }
      };
      const endsAt = Date.now() + settings.maxAgeHours * 3_600_000;
      const canRecap = selected.some((name) => name === 'call-coach' || name === 'call-negotiate');
      const jokesOnly = selected.length === 1 && selected[0] === 'call-jokes';
      let entries = [];
      let cursor = 0;
      let lastUpdate = Date.now();
      let nextJoke = lastUpdate + 45_000;
      let stamp = '';
      let reason = '';
      let first = true;

      while (!aborted) {
        client.assertOpen();
        const stats = fs.statSync(meeting.f, { throwIfNoEntry: false });
        const currentStamp = stats && `${stats.size}:${stats.mtimeMs}`;
        if (stats?.isFile() && currentStamp !== stamp) {
          entries = readEntries(meeting.f);
          stamp = currentStamp;
          lastUpdate = Date.now();
          if (entries.length < cursor) cursor = 0;
        }
        if (!stop && (!stats || transcriptFinished(meeting.f))) reason = 'The Wispr call ended.';
        else if (!stop && Date.now() >= endsAt) reason = 'The live session reached its time limit.';
        if (stop || reason) {
          stop = true;
          if (reason) show(reason);
          if (canRecap && entries.length) await send('recap', entries);
          break;
        }
        if (pending.length) {
          const line = pending.shift();
          if (selected.includes('call-coach') && /^(light|full|review)$/i.test(line)) {
            mode = line.toLowerCase();
            cursor = entries.length;
            show(`Coaching mode is ${mode}.`);
          } else if (mode !== 'review') {
            cursor = entries.length;
            nextJoke = Date.now() + 45_000;
            await send('request', recentEntries(entries, 300), line.length === 1 ? '' : line);
          } else {
            show('Review mode is quiet until the call ends or you type off.');
          }
          first = false;
          continue;
        }
        const lookBack = first && !jokesOnly;
        const settled = Date.now() - lastUpdate >= settings.settleSeconds * 1000;
        const freshSpeech = entries.length > cursor && settled && (!jokesOnly || Date.now() >= nextJoke);
        if (mode !== 'review' && (lookBack || freshSpeech)) {
          const fresh = lookBack ? recentEntries(entries, 300) : entries.slice(Math.max(0, cursor - 1));
          cursor = entries.length;
          nextJoke = Date.now() + 45_000;
          first = false;
          if (fresh.length) await send('speech', fresh);
        } else if (mode === 'review') {
          cursor = entries.length;
          first = false;
          await wait();
        } else {
          await wait();
        }
      }
    }
    if (!aborted) show('Live Call Assistant stopped.');
  } catch (error) {
    if (!aborted) throw error;
  } finally {
    process.off('SIGINT', abort);
    clearTimeout(timer);
    input.off('close', inputClosed);
    input.close();
    client.close();
  }
}
