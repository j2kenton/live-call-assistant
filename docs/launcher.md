# Set up the call launcher

On Windows, install Node.js 18 or later, Wispr Flow, and at least one assistant CLI. Sign in through the assistant’s own CLI first. Run this command from your Live Call Assistant checkout.

```powershell
npm run call
```

Choose an assistant and a workflow. In coaching, choose **Live coaching and story lookup** and attach your story folder to get a prepared example when the coach asks a behavioral question. **Quiet review** gives you a debrief at the end. Notes Q&A reads the `.md` and `.txt` files at the top level of your chosen folder. When you start setup from a project that has a `Stories` or `Notes` folder, the wizard can suggest that folder.

Start Wispr meeting transcription and wait for the first line. Run `npm run call` again to start with your saved setup. The launcher displays the assistant, workflow, mode, and number of reference files before listening. Type `off` to finish. In live mode, press a character and Enter for help, or wait for suggestions as speech arrives.

| Task | Command |
| --- | --- |
| Change the saved setup | `npm run setup` |
| Check the setup and Wispr | `npm run call -- check` |
| Use Codex for one call | `npm run call -- --assistant codex` |
| Use live coaching and story lookup for one mock | `npm run call -- --mode full` |

The assistant options are `claude`, `codex`, and `antigravity`. To start from any folder with a shorter command, run `npm install --global --install-links .` once in this checkout. Then start with `live-call` and change your settings with `live-call setup`. Rerun the install command to refresh your installed copy after an update.

Your choices and reference folder path are stored under `launcher` in `~/.live-call-assistant/config.json`. Transcript excerpts and any relevant references used for a reply are sent to the assistant you picked. Antigravity stages temporary copies locally and supplies the filenames to its session so it can look up additional details. The [project’s privacy guidance](../README.md#privacy-safety-and-consent) applies to all three assistants.

For native Claude Code slash commands or Android calls, use the existing [Claude Code setup](../README.md#install). The [Codex](codex.md) and [Antigravity](antigravity.md) launchers also continue to accept a skill and mode directly.
