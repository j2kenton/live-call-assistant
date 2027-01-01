# Set up the call launcher

Install Node.js 18 or later and sign in through your assistant’s CLI. Use Wispr Flow on Windows or follow the [Android phone setup](phone.md) for recorded calls in Termux. Run this command from your Live Call Assistant checkout.

```powershell
npm run call
```

Choose an assistant and a workflow. In Coaching, **Live coaching and reference lookup** gives you live nudges and cues from your materials. **Quiet review** gives you a debrief at the end.

The launcher includes guides for [Coding](../skills/call-coach/guides/coding.md), [Product architecture and system design](../skills/call-coach/guides/product-architecture.md), and [Behavioral](../skills/call-coach/guides/behavioral.md). They are ready to use on their own. Select a guide in setup to attach an optional local `.md` or `.txt` file or folder. For example, you can attach your prepared story bank to **Behavioral**. Enter `-` at that topic's reference prompt to clear the extra location.

Use **Add a coaching topic** to name your own topic and give it a reference location. Run `npm run setup` and choose Coaching whenever you want to add a topic or edit a saved location. When you run `npm run call` in a terminal, pick a built-in guide, a custom topic, or **General coaching**. The most recent selection saved in setup is offered by default.

For the general behavioral story lookup, choose **General coaching** and attach your story folder. Notes Q&A and coaching folders use the Markdown and text files at the top level of the folder. Setup can suggest a local `Stories` or `Notes` folder when it exists.

On Windows, start Wispr meeting transcription and wait for the first line. On Android, start the phone listener in native Termux if your assistant runs in Ubuntu. Run `npm run call` with your saved setup. The phone launcher can wait for the recorded call to start. Type `off` to finish. In live mode, press a character and Enter for help, or wait for suggestions as speech arrives.

| Task | Command |
| --- | --- |
| Check what's installed and what to do next (no setup needed) | `npm run doctor` |
| Change the saved setup | `npm run setup` |
| Check the setup and transcript source | `npm run call -- check` |
| Use Codex for one call | `npm run call -- --assistant codex` |
| Use live coaching and reference lookup for one mock | `npm run call -- --mode full` |
| Good-natured teasing for one call (Jokes workflow) | `npm run call -- --mode roast` |
| Start with a coaching topic | `npm run call -- --topic "Product architecture"` |

The assistant options are `claude`, `codex`, and `antigravity`. To start from any folder with a shorter command, run `npm install --global --install-links .` once in this checkout. Then start with `live-call` and change your settings with `live-call setup`. Rerun the install command to refresh your installed copy after an update.

Your choices and reference locations are stored under `launcher` in `~/.live-call-assistant/config.json`. Transcript excerpts and relevant reference excerpts are sent to the assistant you picked. Antigravity also stages temporary copies of general coaching stories and call notes for additional lookup. The [project’s privacy guidance](../README.md#privacy-safety-and-consent) applies to all three assistants.

## Practise explaining a bug

With **Coaching** selected as your workflow, run `npm run call -- --mode practice`. This opens a short coding drill in the terminal without an active call and keeps your saved mode for the next call. You can also run `/call-coach practice` in Claude Code with the updated skill installed.

Read the snippet and explain your diagnosis aloud or in the terminal. Give the headline in the first sentence, then trace one example. After your answer, the coach gives a fair review followed by a hypothetical objection a strict listener might raise. You can try the same explanation again or type `off` to finish.

## Swap seats

Run `npm run call -- --mode swap` to play the interviewer. Add `--topic Coding`, `--topic architecture` (or `"Product architecture"`), or `--topic Behavioral` to choose the round, or pick it when asked. You can also run `/call-coach swap` in Claude Code.

You get a fictional question to ask and a short list of what a strong answer covers. The AI candidate then makes a few common mistakes, such as coding before asking about edge cases or giving a result with no number. If your coaching profile lists past feedback, at least one of the mistakes comes from it. Interview as you normally would. Type `debrief` to see each planted mistake, whether you caught it, and how to avoid it in your own interviews. Type `off` to finish.

## Roast mode

With **Jokes** selected as your workflow, run `npm run call -- --mode roast` for lines that tease the people on the call, kindly. With another workflow saved, start it directly with `node bin/claude.mjs call-jokes roast` (or `codex.mjs`, `antigravity.mjs`). It's for one call at a time and isn't saved in setup. During a jokes session, type `roast` to switch it on and `jokes` to go back.

It's for friends and family, so it doesn't run with Coaching or Negotiation. See [what it will and won't joke about](../skills/call-jokes/SKILL.md#roast-mode).

## Warm-up

Call Coach sessions open with a one-line joke from [warm-ups.md](../skills/call-coach/warm-ups.md). Add your own lines there. To turn it off, set `"warmUp": false` in `~/.live-call-assistant/config.json`.

## After a coaching call

The debrief can suggest a small update worth keeping. For a personal practice cue, ask an editing session to update that topic’s private Markdown reference. Use `npm run call -- check --topic "Product architecture"` with the topic name to find the configured location. For new details about an existing behavioral example, update your private story bank so the next mock can use them. If a detail was unclear or conflicted with a prepared story, the debrief can name what to verify first. In full mode, when you’re asked for another example, Call Coach looks for a relevant story you haven’t already told on that call.

You can also propose a general coaching improvement or a new interview guide. Turn the idea into a separate, public-safe contribution with original wording and an invented example. [Coaching contribution guidance](../CONTRIBUTING.md)

For Claude Code slash commands, see the [Claude Code setup](../README.md#install). The [Codex](codex.md) and [Antigravity](antigravity.md) launchers also accept a skill and mode directly.
