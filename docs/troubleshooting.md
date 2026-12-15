# Troubleshooting

Start with the check-up. It changes nothing and says what to do next:

```sh
npm run doctor
```

Once setup is saved, `npm run call -- check` also shows whether a call's transcript can be read. These are the steps that most often go wrong, by system.

## Every system

- **The assistant isn't found.** The check-up looks for `claude`, `codex` and `agy` on your `PATH`. If yours is installed somewhere else, set `LCA_CLAUDE_BIN`, `LCA_CODEX_BIN` or `LCA_AGY_BIN` to the full path of the program.
- **The assistant is found but nothing happens.** The check-up can't tell whether you're signed in. Run the CLI once on its own (`claude`, `codex` or `agy`), sign in, then try again.
- **Setup asks for a stories or notes folder.** It's optional for Coaching: press Enter to skip. Notes Q&A needs a folder with `.md` or `.txt` files at its top level.
- **Your own voice or the assistant's replies show up in the transcript.** Wear headphones, so the microphone doesn't pick up the speakers.

## Windows

- **"node" or "git" isn't recognised right after installing it.** Open a new PowerShell window, so it picks up the new `PATH`.
- **"npm.ps1 cannot be loaded because running scripts is disabled".** PowerShell's execution policy blocks npm's script. Use `npm.cmd run call` in place of `npm run call`, or allow scripts for your account once: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
- **"Start a Wispr meeting and wait for the first line" when a call is running.** Wispr Flow's notetaker has to be recording this meeting, and the first line takes a few seconds to appear. Wispr keeps meetings in `%APPDATA%\Wispr Flow\meetings`. If yours are elsewhere, set `"wisprDir"` in `~/.live-call-assistant/config.json`.
- **Wispr Flow falls minutes behind and then catches up.** That's Wispr writing the file late. The assistant keeps listening. `node bin/save-log.mjs show` shows when Wispr wrote during recent calls.
- **A Wispr Flow update stops the transcript from being read.** This reads Wispr's own files, which aren't an official interface. Report it as an issue, with the Wispr version.

## macOS

- **Not tested yet.** The code guesses that Wispr Flow keeps meetings in `~/Library/Application Support/Wispr Flow/meetings`. If the check-up doesn't find the folder, find where your Wispr meetings are saved and set `"wisprDir"` in `~/.live-call-assistant/config.json`. A note in an issue on what worked helps the next person.

## Linux

- **No live calls on a computer.** Wispr Flow has no Linux app. Practice, swap seats and negotiation prep work, and so does the [phone setup](phone.md).

## Android phone (Termux)

`npm run doctor` in Termux checks the recordings folder, storage access, ffmpeg, whisper.cpp and the model, and says what to do next.

- **`curl` isn't found when you paste the one-line install.** Run `pkg install -y curl` first.
- **`pkg install codex` finds nothing.** Run `pkg update` first. If Termux's packages still don't have it, see [Codex sign-in on headless devices](https://developers.openai.com/codex/auth#login-on-headless-devices) or use another assistant in Ubuntu ([phone guide](phone.md#3-set-up-your-assistant)).
- **Install Termux from F-Droid or GitHub,** not Google Play, whose version is outdated.
- **The recordings folder isn't found.** Many phones using the Google Phone app keep recordings where other apps can't read them. Samsung phones save them to `Recordings/Call`, which works. Allow storage access when Termux asks (`termux-setup-storage`).
- **Building whisper.cpp takes several minutes** and the model needs about 1 GB of space. `bash bin/setup-phone.sh` can be run again: finished steps are skipped.
- **Live transcription needs one earlier recorded call** on the phone. Until then, the transcript arrives when the call ends. `node bin/phone.mjs probe` shows what your phone allows.
- **Keep Termux on screen** during the call. In the background, Android slows it down too much to keep up.
- **Antigravity or Claude Code in Ubuntu can't see the transcripts.** Ubuntu has its own home folder. `npm run doctor` inside Ubuntu says whether it shares Termux's data folder and gives the `ln -s` command to fix it. Start the phone listener in native Termux, not in Ubuntu.

## Claude Code slash commands

- **`/call-coach` isn't found after installing.** Restart Claude Code, or open `/hooks` once, so it picks up the hook and skills.
- **You moved or re-downloaded the folder.** The installed skills point at the folder they were installed from. Run `node bin/install.mjs --force` in the new folder. The check-up tells you when they point somewhere else.
- **`/call-research` doesn't search.** Turn on web search in Claude Code.
- **To remove everything the installer added:** `node bin/install.mjs --uninstall`.
