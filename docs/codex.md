# Use Live Call Assistant with Codex

For saved preferences and reference folders, use the [shared launcher](launcher.md). These commands let you start a specific skill directly.

On Windows, start Wispr Flow meeting transcription and wait for some speech. On Android, set up [Codex in Termux](phone.md#codex-cli-in-native-termux). Open the Live Call Assistant checkout with Node.js 18 or later and a signed-in Codex CLI. Start a dedicated terminal session using one or more skills.

```powershell
node bin/codex.mjs call-coach
node bin/codex.mjs call-negotiate call-research
node bin/codex.mjs call-jokes
node bin/codex.mjs call-jokes roast
```

Type one character and press Enter for help now, or type a short hint. The terminal also displays suggestions as new speech appears. Type `off` to finish. Coaching and negotiation produce a recap when you finish or the transcript source marks the call ended. Use Ctrl+C to close immediately.

- `call-coach` defaults to `light`. Add `full` for hints or `review` for a quiet call with a debrief at the end. Change modes by typing `light`, `full`, or `review` during the session.
- `call-negotiate` also supports `review`, `prep`, and `practice`. Prep and practice open an interactive conversation without reading Wispr. The prep draft is displayed in the terminal so you can copy it into your private negotiation folder.
- `call-jokes` also supports `roast`, good-natured teasing for calls with friends and family. Type `roast` or `jokes` during the call to switch. It can't be combined with `call-coach` or `call-negotiate`.
- Combine live skills by listing them in priority order. Jokes come after the other skills. A jokes-only session waits about 45 seconds between automatic suggestions.

The launcher uses the installed `codex app-server` and your existing Codex sign-in. There is no setup step beyond the CLI sign-in. If the Codex executable is installed outside `PATH`, set `LCA_CODEX_BIN` to its full path. The launcher keeps its call state in the terminal process and uses a separate, temporary Codex session for each run.

The launcher reads Wispr meetings or local phone transcripts according to your setup. It also uses the profile in `~/.live-call-assistant/coaching-references/coach.md` when present, with `~/.live-call-assistant/coach.md` as a fallback, and the optional `~/.live-call-assistant/negotiate/` folder, plus the public guides in this checkout. Transcript excerpts and any reference text Codex reads are sent to OpenAI to generate the answer. `call-research` uses web search for public facts. The launcher opens files read-only and can use up to the last 60,000 characters of rendered transcript for a long-call recap. See the [project's privacy and consent guidance](../README.md#privacy-safety-and-consent).
