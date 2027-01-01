# Use Live Call Assistant with Antigravity CLI

For saved preferences and reference folders, use the [shared launcher](launcher.md). These commands let you start a specific skill directly.

On Windows, start Wispr Flow meeting transcription and wait for speech. On Android, follow the [Antigravity setup for Ubuntu under Termux](phone.md#antigravity-cli-in-ubuntu-under-termux). Install Node.js 18 or later and a recent [Antigravity CLI](https://antigravity.google/docs/cli/headless/). Sign in once by running `agy` in a terminal. Then, from the Live Call Assistant checkout, run one of these commands.

```powershell
node bin/antigravity.mjs call-coach full
node bin/antigravity.mjs call-negotiate call-research
node bin/antigravity.mjs call-jokes
node bin/antigravity.mjs call-jokes roast
```

Wait for `Listening`. Type one character and press Enter for help, or type a short hint. New speech can also trigger a reply automatically. Type `off` to stop and get a coaching debrief or negotiation recap. Ctrl+C closes the session immediately.

- `call-coach` defaults to `light`. Type `light`, `full`, or `review` during the call to change the mode. Review mode stays quiet until the debrief.
- `call-negotiate` also supports `review`, `prep`, and `practice`. Prep and practice open a conversation without reading Wispr. Copy any draft you want to keep into your private negotiation folder.
- `call-jokes` also supports `roast`, good-natured teasing for calls with friends and family. Type `roast` or `jokes` during the call to switch. It can't be combined with `call-coach` or `call-negotiate`.
- Combine live skills by listing them in priority order. Jokes come after the other skills. `call-research` uses Antigravity’s built-in web search and cites sources.

The launcher uses your existing `agy` sign-in and displays replies in its terminal. If `agy` is outside `PATH`, set `LCA_AGY_BIN` to the executable path. It stages the selected skill’s reference files in a temporary workspace for the call and removes that workspace on exit. References include the profile in `~/.live-call-assistant/coaching-references/coach.md` when present, with `~/.live-call-assistant/coach.md` as a fallback, and Markdown files in `~/.live-call-assistant/negotiate/` when available.

Transcript excerpts and references used to generate replies are sent to Google. Antigravity can retain the conversation in its own history. See the [project’s privacy and consent guidance](../README.md#privacy-safety-and-consent).
