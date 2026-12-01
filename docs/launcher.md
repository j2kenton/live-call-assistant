# Set up the call launcher

On Windows, install Node.js 18 or later, Wispr Flow, and at least one assistant CLI. Sign in through the assistant’s own CLI first. Run this command from your Live Call Assistant checkout.

```powershell
npm run call
```

Choose an assistant and a workflow. In Coaching, **Live coaching and reference lookup** gives you live nudges and cues from your materials. **Quiet review** gives you a debrief at the end.

The launcher includes guides for [Coding](../skills/call-coach/guides/coding.md), [Product architecture and system design](../skills/call-coach/guides/product-architecture.md), and [Behavioral](../skills/call-coach/guides/behavioral.md). They are ready to use on their own. Select a guide in setup to attach an optional local `.md` or `.txt` file or folder. For example, you can attach your prepared story bank to **Behavioral**. Enter `-` at that topic's reference prompt to clear the extra location.

Use **Add a coaching topic** to name your own topic and give it a reference location. Run `npm run setup` and choose Coaching whenever you want to add a topic or edit a saved location. When you run `npm run call` in a terminal, pick a built-in guide, a custom topic, or **General coaching**. The most recent selection saved in setup is offered by default.

For the general behavioral story lookup, choose **General coaching** and attach your story folder. Notes Q&A and coaching folders use the Markdown and text files at the top level of the folder. Setup can suggest a local `Stories` or `Notes` folder when it exists.

Start Wispr meeting transcription and wait for the first line. Run `npm run call` again to start with your saved setup. The launcher displays the assistant, workflow, mode, and number of reference files before listening. Type `off` to finish. In live mode, press a character and Enter for help, or wait for suggestions as speech arrives.

| Task | Command |
| --- | --- |
| Change the saved setup | `npm run setup` |
| Check the setup and Wispr | `npm run call -- check` |
| Use Codex for one call | `npm run call -- --assistant codex` |
| Use live coaching and reference lookup for one mock | `npm run call -- --mode full` |
| Start with a coaching topic | `npm run call -- --topic "Product architecture"` |

The assistant options are `claude`, `codex`, and `antigravity`. To start from any folder with a shorter command, run `npm install --global --install-links .` once in this checkout. Then start with `live-call` and change your settings with `live-call setup`. Rerun the install command to refresh your installed copy after an update.

Your choices and reference locations are stored under `launcher` in `~/.live-call-assistant/config.json`. Transcript excerpts and relevant reference excerpts are sent to the assistant you picked. Antigravity also stages temporary copies of general coaching stories and call notes for additional lookup. The [project’s privacy guidance](../README.md#privacy-safety-and-consent) applies to all three assistants.

## After a coaching call

The debrief can suggest a small update worth keeping. For a personal practice cue, ask an editing session to update that topic’s private Markdown reference. Use `npm run call -- check --topic "Product architecture"` with the topic name to find the configured location. For new details about an existing behavioral example, update your private story bank so the next mock can use them.

You can also propose a general coaching improvement or a new interview guide. Turn the idea into a separate, public-safe contribution with original wording and an invented example. [Coaching contribution guidance](../CONTRIBUTING.md)

For native Claude Code slash commands or Android calls, use the existing [Claude Code setup](../README.md#install). The [Codex](codex.md) and [Antigravity](antigravity.md) launchers also continue to accept a skill and mode directly.
