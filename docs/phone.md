# On an Android phone

Live Call Assistant can coach you on **recorded Android phone calls** using Claude Code, Codex CLI, or Antigravity CLI. [whisper.cpp](https://github.com/ggml-org/whisper.cpp) transcribes the recording on your phone. The launcher sends text excerpts and relevant references to the assistant you choose.

It only works for **phone calls** that your phone records: not WhatsApp, Zoom or other app calls, which the phone's recorder doesn't record.

## Quick start

Start small: get Call Coach's practice modes working on the phone first, then build the transcription for real calls.

1. **Turn on automatic call recording** and make one short call (see [step 1](#1-turn-on-automatic-call-recording)).
2. **Install [Termux](https://termux.dev/)** from [F-Droid](https://f-droid.org/packages/com.termux/) or [GitHub](https://github.com/termux/termux-app/releases), not Google Play.
3. **In Termux, run the one-line install:**

   ```sh
   bash -c "$(curl -fsSL https://raw.githubusercontent.com/j2kenton/live-call-assistant/main/bin/bootstrap.sh)"
   ```

   It installs git and Node.js if they're missing and downloads this project to `~/live-call-assistant`. Then, asking before each step, it offers to install Codex CLI from Termux's packages and sign you in, to run setup, and to build the transcription. You can say no to the build for now.
4. **Try it without a call:** `cd ~/live-call-assistant && npm run call -- --mode swap` (or `--mode practice`). This needs no recording and no transcription.
5. **Check that your phone allows live transcription,** before the long build: `pkg install ffmpeg`, then `node bin/phone.mjs probe`, and make a short call (see [Does your phone allow live?](#use-it)).
6. **Build the transcription:** `bash bin/setup-phone.sh` (several minutes, about 1 GB).
7. **Coach a real call:** run `npm run call` and make the call with recording on. Keep Termux on screen.

Run `npm run doctor` at any time to see what's in place on the phone and what to do next. If a step fails, see [Troubleshooting](troubleshooting.md#android-phone-termux).

### What it costs

| | Cost |
| :-- | :-- |
| Termux, whisper.cpp, the Whisper model | Free |
| Codex CLI (the easiest assistant on a phone) | Signs in with a ChatGPT account. OpenAI [lists Codex on ChatGPT plans, Free included](https://help.openai.com/articles/11369540) |
| Claude Code or Antigravity CLI, in Ubuntu under Termux | Claude Code needs a paid Claude plan or Anthropic API billing. Antigravity has a [free plan for individuals](https://antigravity.google/pricing) with a weekly limit |

Check the current plans before you start. There are no API keys to paste in: each assistant uses its own sign-in.

### What stays on the phone and what doesn't

| Data | Where it goes |
| :-- | :-- |
| Call recordings (audio) | Stay on the phone. whisper.cpp turns them into text there |
| Transcripts, settings, your coaching profile | Stay on the phone, in `~/.live-call-assistant/` |
| Recent transcript lines during a session, and a longer stretch for the debrief | Sent to your assistant's provider: OpenAI, Anthropic or Google |
| Excerpts of your profile and notes, when relevant, and what you type | Sent to your assistant's provider |

## How it works

1. Your phone records every call to an audio file (on Samsung phones: `Recordings/Call`).
2. `bin/phone.mjs`, running in native Termux, notices a new recording and transcribes it in pieces of a few seconds **while the call is still going**. It identifies the active call and marks the end after it finishes transcribing.
3. `npm run call` attaches to that call using your chosen assistant. Claude Code slash commands are also available with the separate Claude installer.

The phone's recorder writes the audio as the call goes, but only writes the file's index (what a player needs to open it) when the call ends. `bin/m4a.mjs` gets around that by borrowing the index of an earlier recording from the same phone. So **live** transcription needs at least one earlier recorded call on the phone. Until then, and on phones that don't let other apps read the file until the call ends, you get the transcript as soon as the call is over instead.

## What you need

- **An Android phone that records calls automatically**, with the recordings in a folder you can see in the Files app. Samsung phones do (tested on a recent Galaxy). On many other phones, the Google Phone app keeps recordings where other apps can't reach them, so this won't work there.
- **[Termux](https://termux.dev/)**, from [F-Droid](https://f-droid.org/packages/com.termux/) or [GitHub](https://github.com/termux/termux-app/releases) (the Google Play version is outdated).
- **An assistant CLI running on the phone**, signed in and available from your shell. The phone recorder and transcript listener run in native Termux. The assistant can run there or in Ubuntu through PRoot. See [assistant setup](#3-set-up-your-assistant).
- About 1 GB of free space, and a recent phone: transcribing takes real processing power.

No root and no ADB (USB or wireless debugging) needed.

## Set up step by step

### 1. Turn on automatic call recording

On a Samsung phone: **Phone** app → **⋮** → **Settings** → **Record calls** → turn on **Auto record calls** (all calls, or chosen numbers). Then make one short call, so there's a recording to check the folder with, and to lend its index to live transcription (see above).

### 2. Install the transcription (in Termux)

```sh
pkg install -y git nodejs
git clone https://github.com/j2kenton/live-call-assistant.git
cd live-call-assistant
bash bin/setup-phone.sh
```

If you used the [one-line install](#quick-start), the first three lines are done, and it may have built this already: run `bash bin/setup-phone.sh` in `~/live-call-assistant`. It skips steps that are finished.

This installs ffmpeg, builds whisper.cpp in `~/whisper.cpp` (a few minutes), downloads a Whisper model, asks for storage access the first time, and sets `"source": "phone"` in `~/.live-call-assistant/config.json`. It ends by running `node bin/phone.mjs check`, which should say "All set".

**Choosing a model.** Transcription has to keep up with the call, so the model has to be fast enough for your phone. The default, `small`, is the one to start with. Measured on a Galaxy with a Snapdragon 8 Gen 3, with Termux on screen, transcribing 11 seconds of speech:

| Model | Size | Time for 11 s | Notes |
| :---- | :--- | :------------ | :---- |
| `small` | 470 MB | 5 s | Default. Keeps up comfortably. Fine for English; other languages readable, with some words spelled by sound |
| `large-v3-turbo-q5_0` | 550 MB | 12 s | Better for other languages, but only just as fast as speech, so it falls behind on that phone |

Install another with `bash bin/setup-phone.sh large-v3-turbo-q5_0`. The biggest model in `~/whisper.cpp/models` is used, unless you set `whisperModel` in the config (to use `small` once you have both, set it to the full path of `ggml-small.bin`).

**Language.** Whisper is much faster, and more accurate, when it's told the language than when it has to detect it (on a phone, detecting takes longer than transcribing). So set the language your calls are usually in, with `"language"` (`"en"` by default; for example `"he"` for Hebrew), and it learns the language of each person you call. A first call with someone is transcribed in your default language. If you switch language during it (below), that's remembered for them; otherwise, when the call ends, the language it was in is detected (from its second half, so a recorded greeting doesn't count) and remembered. Their next call starts in that language. What's been learned is in `~/.live-call-assistant/phone-languages.json`; edit or delete entries to correct it. To fix someone's language in advance instead, add them to `"languages"` in the config: `{ "Dana": "en", "School": "he" }`. The names are checked against the recording's name, which on Samsung phones includes the contact's name. During a call, type the language to Claude Code (`English`, `he`, `switch to Hebrew`, `עברית`) and the rest of the call is transcribed in it; or run `node bin/phone.mjs language en`. With `"auto"`, the language is detected on the first words of each call and kept for the rest of it, which goes wrong when a recorded greeting is in another language.

### 3. Set up your assistant

#### Codex CLI in native Termux

Install the [Termux Codex package](https://github.com/termux/termux-packages/tree/master/packages/codex) and sign in. The launcher starts Codex’s app server over the terminal’s standard input and output.

```sh
pkg update
pkg install codex
codex --version
codex login --device-auth
cd "$HOME/live-call-assistant"
npm run setup
```

If the device-code option is unavailable, see [Codex sign-in instructions](https://developers.openai.com/codex/auth#login-on-headless-devices). Select **Codex**, **Coaching**, and your preferred mode in setup.

#### Antigravity CLI in Ubuntu under Termux

Run Google’s Linux CLI inside Ubuntu. In a native Termux session, leave the recorder listener running.

```sh
cd "$HOME/live-call-assistant"
node bin/phone.mjs
```

Open a second Termux session. Install Ubuntu if you need it, then bind the checkout and transcript data into Ubuntu.

```sh
pkg install proot-distro
proot-distro install ubuntu:24.04
proot-distro login \
  --bind "$HOME/live-call-assistant" \
  --bind "$HOME/.live-call-assistant" ubuntu
```

Inside Ubuntu, install the CLI and sign in before running setup.

```sh
apt update && apt install -y ca-certificates curl nodejs npm
curl -fsSL https://antigravity.google/cli/install.sh | bash
export PATH="$HOME/.local/bin:$PATH"
agy --version
agy
# After signing in, exit agy and run the launcher from the same shell.
export LCA_DATA_DIR=/data/data/com.termux/files/home/.live-call-assistant
cd /data/data/com.termux/files/home/live-call-assistant
npm run setup
```

Select **Antigravity** and **Coaching**. `npm run doctor` inside Ubuntu tells you whether it shares Termux's data folder. Keep the two bind options when reopening Ubuntu. Keeping both directories at the same paths lets the two shells share setup and private reference files stored there. Bind any reference folder stored elsewhere at its original path. If sign-in reports a keyring problem, follow [Google’s Linux keyring instructions](https://antigravity.google/docs/cli/troubleshooting).

#### Optional Claude Code slash commands

For Claude Code, the shared launcher works with a signed-in CLI too. See [Claude Code on the phone](#claude-code-on-the-phone) for its installation. For slash commands such as `/call-coach`, run this in the checkout wherever Claude Code runs:

```sh
node bin/install.mjs --notes ~/call-notes
```

That's the same installer as on a computer: it adds the hook and the example skills. Run it wherever Claude Code runs (see below).

## Use it

1. Run `npm run call` and choose a coaching topic. You can start it before or during the recorded call. From native Termux, the launcher starts the listener if needed. From Ubuntu, start the listener in native Termux first.
2. Make the call with recording turned on. The launcher waits for a call and follows it until it ends. In live modes, type a character or short hint and press Enter for help, or let suggestions appear as speech arrives. Type `switch to Hebrew` or another supported language to switch transcription.
3. Hang up or type `off` for the debrief. Typing `off` while the launcher is waiting for a call cancels that session. **Quiet review** gives its feedback at the end.

If you alternate between the assistants, use `npm run call -- --assistant codex` in native Termux or `npm run call -- --assistant antigravity` in Ubuntu to choose the assistant for that call.

`npm run call -- check` shows whether the phone listener is ready or a call is active. If a listener was already running when you updated Live Call Assistant, restart it from the updated checkout to enable active-call detection. To run the listener yourself, use `node bin/phone.mjs` in native Termux. When Live Call Assistant starts it in the background, its log is `~/.live-call-assistant/phone.log`.

You'll want headphones or the speakerphone, so you can read the screen while you talk.

**Keep Termux on screen during the call.** Android gives apps in the background much less processing power: on a Samsung phone, transcribing was 3 to 4 times slower with Termux in the background than on screen, which is too slow to keep up. If transcribing falls behind by more than 20 seconds, it skips ahead to what's being said now, since live help needs the latest words.

**After the call**, the transcript stays in `~/.live-call-assistant/phone-calls/<call>/live.ndjson`. You can ask Claude Code about it ("summarise my last call", "what did I promise to send?"); `node bin/transcript.mjs 3600` prints the last hour of the latest call. To transcribe an older recording, run `node bin/phone.mjs transcribe "<path to the recording>"`.

**Does your phone allow live?** Run `node bin/phone.mjs probe` (it needs ffmpeg, not Whisper: `pkg install ffmpeg`) and make a short call. It logs the recording appearing and growing, and how many seconds of it can be read so far. If nothing shows up until you hang up, your phone keeps the recording hidden during the call, and you'll get transcripts after each call instead.

**Trying it without a call:** `node bin/phone.mjs simulate "<a finished recording>"` writes a copy of a recording into the recordings folder bit by bit, at the speed it was recorded, the way the phone does during a call. With the listener running, you'll see the transcript build up.

## Claude Code on the phone

Claude Code needs to run on the phone, in Termux, so it can read the transcripts. Two ways:

- **In Ubuntu inside Termux (how it's been tested).** Termux's `proot-distro` runs a small Ubuntu on the phone, without root, where Claude Code installs as on any Linux computer:

  ```sh
  pkg install -y proot-distro
  proot-distro install ubuntu
  proot-distro login ubuntu
  # now inside Ubuntu:
  apt update && apt install -y curl git nodejs
  curl -fsSL https://claude.ai/install.sh | bash
  claude
  ```

  Ubuntu has its own home folder (`/root`), so point it at the transcripts Termux writes. Inside Ubuntu, once:

  ```sh
  ln -s /data/data/com.termux/files/home/.live-call-assistant ~/.live-call-assistant
  ```

  Run the installer (step 3) inside Ubuntu, using the Termux path to this folder (`/data/data/com.termux/files/home/live-call-assistant`). `npm run doctor` inside Ubuntu tells you whether it shares Termux's data folder. Running a skill starts the phone listener in Termux itself, not in Ubuntu, so it keeps running when you leave Ubuntu (programs started inside `proot-distro login` stop then).

- **Directly in Termux (untested).** Claude Code is a Node.js program, so `npm install -g @anthropic-ai/claude-code` in Termux may work, and then nothing above is needed. If it doesn't, use Ubuntu.

## Configuration

These go in `~/.live-call-assistant/config.json`, with the settings from the [README](../README.md#configuration):

```json
{
  "source": "phone",
  "recordingsDir": "/sdcard/Recordings/Call",
  "whisperModel": "/data/data/com.termux/files/home/whisper.cpp/models/ggml-small.bin",
  "language": "en",
  "languages": { "School": "he" },
  "threads": 4,
  "chunkSeconds": 8,
  "maxLagSeconds": 20,
  "callLabel": "Call"
}
```

| Setting | Meaning |
| :------ | :------ |
| `source` | `"phone"` to read the phone's transcripts instead of Wispr Flow's. |
| `recordingsDir` | Where the phone saves call recordings, if it isn't found automatically. |
| `whisperCli`, `whisperModel` | whisper.cpp's `whisper-cli` and the model file, if they aren't in `~/whisper.cpp`. |
| `language` | The language of your calls: `"en"` (the default), `"he"`, …, or `"auto"` (slow; see [Language](#2-install-the-transcription-in-termux)). |
| `languages` | Languages for some contacts, overriding what's learned: `{ "part of the contact's name": "en" }`. |
| `threads` | CPU cores for transcribing. |
| `chunkSeconds` | How much new audio to collect before transcribing it. Shorter is more up to date; longer is a bit more accurate. |
| `maxLagSeconds` | If transcribing falls further behind than this (20 by default), it skips ahead to the latest audio. |
| `callLabel` | The label for transcript lines (see below). |

## Limitations

- **Phone calls only**, and only on phones whose recordings land in a folder Termux can read.
- **The phone records both sides on one track.** Every line is labelled `Call`. The assistant has to infer the speaker from what was said.
- **Live needs an earlier recording** to borrow its index from, and a phone that lets Termux read the file during the call. Otherwise the transcript arrives when the call ends.
- **Accuracy depends on the model and language.** Small models struggle with languages other than English, names and noisy lines.
- **It needs Termux on screen** to keep up (see [Use it](#use-it)). In the background it falls behind and skips ahead, so parts of the call are missed.
- **It uses the battery** while transcribing. Between calls, `phone.mjs` only checks the folder every two seconds.

## Privacy and consent

Recording calls is regulated: some places require everyone on the call to agree to it. Check the rules where you and the people you call are, and tell people their call is being recorded and transcribed. Recording and transcript files stay on your phone. The shared launcher sends transcript excerpts and relevant references to the selected assistant during live coaching and for the debrief. Quiet review sends the excerpt for the debrief. See also [Privacy, safety and consent](../README.md#privacy-safety-and-consent) and the [Disclaimer](../README.md#disclaimer).

If you use Claude Code's Remote Control to reach the phone's Claude Code from another device, anyone who gets into your Claude account could reach the phone through it too: turn on two-step verification for that account.
