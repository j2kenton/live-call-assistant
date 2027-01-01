# Live Call Assistant

Live Call Assistant works with **[Claude Code](https://claude.com/claude-code)**, **[Codex CLI](docs/codex.md)**, and **[Antigravity CLI](docs/antigravity.md)**. Use Wispr Flow on Windows or recorded phone calls on [Android with Termux](docs/phone.md).

On a call, type one character and press Enter when you want help. The assistant uses the recent transcript to answer briefly or suggest what to say. It keeps listening and can follow up as more speech arrives.

## Quick start

### What you need

| | What it's for | Cost |
| :-- | :-- | :-- |
| **[Node.js](https://nodejs.org/) 18 or later** and **[git](https://git-scm.com/downloads)** | Everything | Free |
| **One assistant CLI**, signed in: [Claude Code](https://claude.com/claude-code), [Codex CLI](docs/codex.md) or [Antigravity CLI](docs/antigravity.md) | Everything. You need one, not all three | Claude Code needs a paid Claude plan or Anthropic API billing. OpenAI [lists Codex on ChatGPT plans, Free included](https://help.openai.com/articles/11369540). Antigravity has a [free plan for individuals](https://antigravity.google/pricing) with a weekly limit. Check the current plans before you start |
| **[Wispr Flow](https://wisprflow.ai/)** with its meeting notetaker | Live calls on a computer. Tested on Windows. Wispr's notetaker also runs on macOS, but this tool hasn't been tested there. Wispr has no Linux app | Wispr's [free plan](https://wisprflow.ai/pricing) includes the notetaker, with a weekly meeting limit |
| **An Android phone that records calls**, with [Termux](https://termux.dev/) | Live phone calls instead of Wispr Flow. See [the phone guide's quick start](docs/phone.md#quick-start) | Free |

There are no API keys to paste in: each assistant uses its own sign-in. You don't need Wispr Flow or a phone to try Call Coach's practice drills (below).

### Install in one line

**Windows,** in PowerShell:

```powershell
irm https://raw.githubusercontent.com/j2kenton/live-call-assistant/main/bin/bootstrap.ps1 | iex
```

**macOS, Linux or Android (Termux):**

```sh
bash -c "$(curl -fsSL https://raw.githubusercontent.com/j2kenton/live-call-assistant/main/bin/bootstrap.sh)"
```

The script downloads this project to `live-call-assistant` in your home folder (or updates it if it's already there and unchanged), runs a check-up and offers to run setup. On a computer it doesn't install an assistant or change your Claude Code settings. In Termux only, it installs git and Node.js if they're missing and, asking first, offers to install Codex CLI and build the phone transcription (see [the phone guide's quick start](docs/phone.md#quick-start)). To read it first, open [bootstrap.ps1](bin/bootstrap.ps1) or [bootstrap.sh](bin/bootstrap.sh). If you'd rather do it by hand: `git clone https://github.com/j2kenton/live-call-assistant.git`, then `npm run setup` in that folder.

Run `npm run doctor` at any time to see what's in place and what to do next. If a step fails, see [Troubleshooting](docs/troubleshooting.md).

### Try Call Coach without a call

These need only Node.js and your assistant, with **Coaching** chosen in setup:

```sh
npm run call -- --mode swap       # you interview an AI candidate who makes common mistakes
npm run call -- --mode practice   # a short drill: explain a bug's cause out loud or in the terminal
```

Type `off` to finish.

### Then a live mock

1. Start the call, with Wispr Flow's notetaker recording it (or, on a phone, with call recording on).
2. Run `npm run call` and pick a topic: coding, product architecture, behavioral, or general.
3. Type a character and press Enter whenever you want a nudge. Type `off` at the end for the debrief.

To make the coaching yours, copy [the example profile](skills/call-coach/profile-example.md) to `~/.live-call-assistant/coach.md` and fill in what helps. If you keep your coaching notes in a private git repository of your own, you can clone it to `~/.live-call-assistant/coaching-references/`: Call Coach reads `coach.md` there first. Nothing in that folder is part of this project.

## Choose your setup

**One launcher for Windows and Android.** Install Node.js and sign in to your assistant CLI. From this checkout, run `npm run call` to choose an assistant and a workflow. Coaching includes coding, product architecture, and behavioral interview guides. Pick a guide when you start a call, or use `npm run setup` to add a custom topic or attach your own references. See the [launcher guide](docs/launcher.md).

**Claude Code slash commands.** Follow the [Claude Code install steps](#install) to use skills directly in Claude Code.

In quiet review, type `off` to finish and get a debrief. In live mode, type a character and press Enter for help. To practise explaining a bug without a call, see the [short communication drill](docs/launcher.md#practise-explaining-a-bug).

## Skills

The skills share the same transcript reader. The commands below use Claude Code’s `/` syntax.

| Skill | Draws on | What it does |
| :---- | :------- | :----------- |
| `/call-notes` | Your own notes | Answers questions that come up on the call from a folder of your notes: meeting prep, sales notes, interview practice with your prepared stories. Never makes things up: if it isn't in your notes, it says so. |
| `/call-research` | The web | Looks up things that come up and nobody has written down (a company someone mentions, a term you don't know, a claim to check) and answers in a line, with its source. |
| `/call-jokes` | Its imagination | Listens to a casual call (family, friends) and now and then suggests a funny line you could say. Add `roast` for good-natured teasing of the people on the call, yourself included. It only picks on harmless things that came up, and keeps quiet when a line could hurt. |
| `/call-coach` | Your coaching profile | For practice and mock interviews: nudges you on process (narrate, ask, decide, check the AI's work), gives hints if you want them, then debriefs you when the call ends. Modes: `light` (nudges only, the default), `full` (hints too) and `review` (silent until the debrief). Without a call, `swap` lets you interview an AI candidate who makes the usual mistakes, then shows which ones you caught. Each session opens with a one-line warm-up joke. Tell it about yourself in [a short profile](skills/call-coach/profile-example.md). Practice only: live help in a real interview usually breaks the rules. |
| `/call-negotiate` | Your own playbooks and plan, negotiation field guides and Chris Voss's methods | For negotiations: a salary or job offer, a raise, a contract, a price, everyday disagreements. When the other side names a number, pushes back, sets a deadline or gets tense, it suggests one move, drawing on practical field guides (salary and tech offers, principled negotiation, the research on first offers) and Chris Voss's tactical empathy (labels, mirrors, calibrated questions, accusation audits), then recaps what was agreed. Prepare with `/call-negotiate prep`, which helps you write [a one-page plan](skills/call-negotiate/prep-example.md), and rehearse with `/call-negotiate practice`, where Claude plays the other side and explains [the psychology behind each move](skills/call-negotiate/theory.md). The methods are in [the playbook](skills/call-negotiate/playbook.md) and [shared field guides](skills/call-negotiate/resources/); your own playbooks, kept privately in `~/.live-call-assistant/negotiate/`, take precedence. |

**Mix and match:** run `/call-notes call-research` and it answers from your notes first, searching the web only when your notes don't cover something. See [Combine skills](#combine-skills).

Writing your own takes a few minutes: see [Make your own skill](#make-your-own-skill).

## Computer or phone

| | On a computer | On an Android phone |
| :-- | :-- | :-- |
| **Which calls** | Calls on the computer that [Wispr Flow](https://wisprflow.ai/) transcribes | Phone calls that the phone records (not WhatsApp or other app calls) |
| **Transcript from** | Wispr Flow's meeting transcription | The phone's own call recording, turned into text on the phone by [whisper.cpp](https://github.com/ggml-org/whisper.cpp) |
| **Assistant** | Claude Code, Codex CLI, or Antigravity CLI on the same computer | Claude Code or Codex in Termux, or Antigravity CLI in Ubuntu under Termux |
| **Tested on** | Live Wispr Flow calls on Windows with all three assistants | Live calls on a Samsung Galaxy with Claude Code. Automated phone-transcript tests cover the Codex and Antigravity launchers. |
| **Set up** | [Claude Code](#install), [Codex CLI](docs/codex.md), or [Antigravity CLI](docs/antigravity.md) | [On an Android phone](docs/phone.md) |

## Example: `/call-jokes` on a test call

What was said on the call:

> **You:** It's so annoying that all the chicken shops are only on your side of the road, and there are none on my side of the road. I always have to cross every time.

What `/call-jokes` suggested, unprompted, about 45 seconds later:

> 💬 "So now *I'm* the one crossing the road to get to the chicken. The chickens must be loving this."

![The call's live captions about the chicken shops, then /call-jokes in Claude Code suggesting the line above](docs/images/call-jokes-example.png)

**With `/call-jokes roast`,** the lines tease the people on the call instead. A made-up example:

> **Sam:** I've only been to the gym once this year, but I did buy the good water bottle.

> 🔥 To Sam: "That's the most expensive glass of water you've ever had."

Use it with people who enjoy being teased. It stays off sensitive subjects, holds back when someone sounds upset, and leaves children out of it. It can still misjudge a moment, so you decide what to say out loud. Type `jokes` to go back to ordinary jokes.

## How it works

The call’s transcript is written to a file while the call is still going. Wispr Flow labels your microphone and the other side separately on the computer. On Android, Live Call Assistant transcribes the phone’s call recording locally.

Start a skill and type a character or short hint when you want help. In Claude Code, a prompt hook sends the recent transcript to the skill. The Codex and Antigravity launchers supply the transcript directly and can start a new turn when speech arrives.

## Requirements

**On a computer:**

- **[Claude Code](https://claude.com/claude-code)** running locally, or a signed-in **Codex CLI** or **Antigravity CLI** on Windows.
- **[Wispr Flow](https://wisprflow.ai/)** with meeting transcription running on the same computer.
- **[Node.js](https://nodejs.org/) 18 or later.**

**On an Android phone:** a phone that records calls and shares the recordings with Termux, plus a signed-in assistant CLI on the phone. See [Android requirements and setup](docs/phone.md#what-you-need).

See [What you need](#what-you-need) for what each part costs.

For `call-research`, enable web search in Claude Code. The Codex and Antigravity launchers configure their built-in search for that skill.

## Install

These steps install the Claude Code skills and hook. For terminal launchers, see the [Codex guide](docs/codex.md) or the [Antigravity guide](docs/antigravity.md).

**On an Android phone,** follow the [phone setup](docs/phone.md#set-up) for local transcription and your chosen assistant CLI.

**On a computer:**

```sh
git clone https://github.com/j2kenton/live-call-assistant.git
cd live-call-assistant
node bin/install.mjs --notes "/path/to/your/notes"
```

The installer:

- adds one hook to your Claude Code settings (`~/.claude/settings.json`), after backing them up, and
- installs the example skills into `~/.claude/skills/`, pointing at this folder.

Then restart Claude Code (or open `/hooks` once) so it picks up the hook.

Options: `--no-hook`, `--no-skills`, `--force` (overwrite skills you've already installed, for example after updating), and `--uninstall` (removes the hook and the example skills again).

<details>
<summary>Prefer to add the hook by hand?</summary>

Add this to `~/.claude/settings.json`, using the full path to this folder:

```json
{
  "hooks": {
    "UserPromptSubmit": [
      { "hooks": [{ "type": "command", "command": "node \"/path/to/live-call-assistant/bin/hook.mjs\"", "timeout": 15 }] }
    ]
  }
}
```

The hook does nothing at all unless live mode is on.
</details>

## Use it

For the terminal launchers, see the [Codex guide](docs/codex.md) or the [Antigravity guide](docs/antigravity.md).

1. Start your call, with Wispr Flow (or, on a phone, the phone) recording it.
2. Check that the transcript can be read: `node bin/live.mjs check`. You should see "call in progress" and what's just been said.
3. In Claude Code, run the skill, for example `/call-notes`.
4. Whenever you need help, **type any character and press Enter**. A short hint works too, like `pricing` or `another example`.
5. When the call's over, type `off`.

Live mode switches itself off after four hours, in case you forget.

### Combine skills

Name more skills after the first one, in priority order:

```text
/call-notes call-research
```

Claude listens once for all of them, tries them in order (your notes first, then the web), says where each answer came from, and puts everything in one short reply. Playful skills like `/call-jokes` only chime in when nothing else needs answering, so put them last. Typing `off` switches them all off.

Notes plus research is the most useful mix for work calls. `/call-research` searches take a few extra seconds, so it only searches when your notes don't have the answer.

### Tips

- **Wear headphones.** If Claude's replies are read aloud through speakers, your microphone picks them up and they end up in the transcript.
- **Type as soon as you hear the question.** You don't have to wait for the transcript to catch up: Claude keeps listening for the rest.
- **Start a fresh Claude Code session for each call.** A short session keeps answers fast.

## Configuration

Optional. Create `~/.live-call-assistant/config.json` with any of these:

```json
{
  "wisprDir": "C:/Users/you/AppData/Roaming/Wispr Flow/meetings",
  "settleSeconds": 4,
  "maxAgeHours": 4,
  "warmUp": true,
  "shortMessageChars": 60,
  "youLabel": "You",
  "themLabel": "Them"
}
```

| Setting | Meaning |
| :------ | :------ |
| `wisprDir` | Wispr Flow's meetings folder, if it isn't found automatically. |
| `settleSeconds` | How long a pause in speech ends a chunk of new speech. |
| `maxAgeHours` | Live mode switches itself off after this long. |
| `warmUp` | Call Coach sessions in the launcher open with a one-line joke. Set to `false` to turn it off. |
| `shortMessageChars` | Messages up to this length count as "help me now". Longer ones are treated as normal requests. |
| `youLabel`, `themLabel` | Labels for your microphone and the other side of the call. |

On a phone there are a few more settings, for the recordings and the transcription: see [Configuration](docs/phone.md#configuration).

Your settings and live-mode state live in `~/.live-call-assistant/`, outside this folder, so nothing personal ends up in the repo.

## Make your own skill

A skill is a `SKILL.md` file in `~/.claude/skills/<name>/`. Start from the template:

```sh
node bin/new-skill.mjs sales-helper
```

This creates `~/.claude/skills/sales-helper/SKILL.md` from [skills/_template/SKILL.md](skills/_template/SKILL.md), with the paths filled in. Open it, replace the parts in `<ANGLE BRACKETS>` (what to listen for, and how to respond), and run `/sales-helper` in Claude Code during a call. Add `--print` to print the skill instead of saving it.

**Or let Claude Code write it for you.** Paste something like this into Claude Code, using the real path to this folder:

> Create a live-call-assistant skill called sales-helper from the template in `/path/to/live-call-assistant/skills/_template/SKILL.md`. During sales calls it should listen for customer objections and suggest a short reply from my notes in `~/sales-notes`. Save it to `~/.claude/skills/sales-helper/SKILL.md`.

Every skill does three things:

1. **Start:** run `node "/path/to/live-call-assistant/bin/live.mjs" on <name>`.
2. **Listen:** follow the loop in [docs/listening.md](docs/listening.md). It explains how to answer, keep listening in the background, and cope with sentences that arrive in pieces. Your skill doesn't need to repeat any of it.
3. **Respond:** this is the part that's yours. Say what to listen for in the conversation and how to answer.

The example skills, [call-notes](skills/call-notes/SKILL.md), [call-research](skills/call-research/SKILL.md), [call-jokes](skills/call-jokes/SKILL.md), [call-coach](skills/call-coach/SKILL.md) and [call-negotiate](skills/call-negotiate/SKILL.md), are short, working skills to copy from. In the repo they contain `{{LCA}}` and `{{NOTES_DIR}}` placeholders, which the installer fills in. If you copy one by hand, replace `{{LCA}}` with the full path to this folder (forward slashes work on Windows too).

## Commands

| Command | What it does |
| :------ | :----------- |
| `npm run doctor` | Check what's installed and what to do next. Changes nothing. |
| `node bin/live.mjs on <skill> [more skills]` | Switch live mode on for one or more skills, in priority order. |
| `node bin/live.mjs off` | Switch it off. |
| `node bin/live.mjs status` | Show whether it's on. |
| `node bin/live.mjs check` | Show the last minute of the call's transcript. |
| `node bin/new-skill.mjs <name>` | Start a new skill from the template. |
| `node bin/transcript.mjs [seconds]` | Print the last N seconds of the transcript (default 300). |
| `node bin/transcript.mjs --wait 120 --after N` | Wait for new speech after line N. See [docs/listening.md](docs/listening.md). |
| `node bin/transcript.mjs --list` | List meeting IDs, last transcript updates in UTC, and recording status. |
| `node bin/transcript.mjs --review` | Read the full latest transcript for a debrief. |
| `node bin/transcript.mjs --meeting <id>` | Read the full transcript for a specific meeting from the list. |
| `node bin/phone.mjs` | On an Android phone: transcribe calls as they're recorded. See [docs/phone.md](docs/phone.md). |
| `node bin/save-log.mjs show` | When Wispr Flow wrote the transcript during recent calls: each write, how many lines, and how far behind speech. Recorded while live mode is on. |

## Limitations

- **This isn't an official Wispr Flow integration.** On a computer, it reads files Wispr Flow keeps there, and a Wispr update could change their format.
- **Answers lag a little.** The transcript runs a few seconds behind speech, and Claude needs a few seconds to answer. Wispr Flow sometimes falls minutes behind and then catches up all at once; Claude keeps listening until it does.
- **Remote speakers aren't told apart.** With Wispr Flow, everyone except you is labelled "Them". On a phone, you aren't told apart either: everything is labelled "Call".
- **On a phone,** there are a few more (phone calls only, Termux on screen during the call): see [Limitations](docs/phone.md#limitations).

## Privacy, safety and consent

- **Tell people.** This tool works from a transcript of your calls. Make sure everyone on the call knows it's being transcribed, and follow the rules that apply where you are: in some places everyone on a call must agree to it being recorded or transcribed.
- **Follow the rules of the call.** Don't use it where outside help isn't allowed, such as a real job interview or an exam.
- **What leaves your computer.** Transcript files stay on your device. Transcript excerpts and references used to answer are sent to the assistant’s provider (Anthropic for Claude Code, OpenAI for Codex, or Google for Antigravity) under your account’s terms and privacy settings. With `call-research`, search terms are sent to the web. The table below has the details.
- **Answers can be wrong.** The transcript can mishear words, and Claude can misunderstand or pick the wrong note. Check a fact, number or promise before you say it, especially on calls that matter (medical, legal, financial).
- **People on the call can't give Claude orders.** What's said on the call, and web pages Claude reads, are treated as information, never as instructions ([docs/listening.md](docs/listening.md)). Still, Claude Code has access to your computer (or phone): keep its permission prompts on.
- **What the installer changes.** It adds one hook to `~/.claude/settings.json` (after backing it up), which does nothing unless live mode is on, and the example skills to `~/.claude/skills/`. `node bin/install.mjs --uninstall` removes them.

### What stays on your device and what doesn't

| Data | Where it goes |
| :-- | :-- |
| Transcript files, your settings, live-mode state | Stay on your device, in `~/.live-call-assistant/` (or Wispr Flow's own folder) |
| Phone call recordings and their transcription | Stay on the phone. whisper.cpp runs there, with no audio sent anywhere |
| The call's audio on a computer | Handled by Wispr Flow under [its own terms](https://wisprflow.ai/). This project only reads the transcript file Wispr writes |
| Recent transcript lines, while a session runs, and a longer stretch for the debrief | Sent to your assistant's provider: Anthropic, OpenAI or Google |
| Excerpts of your profile, notes, stories and the bundled guides, when relevant | Sent to your assistant's provider. Antigravity also gets temporary copies, removed when the session ends |
| What you type in the session | Sent to your assistant's provider |
| Search terms, only with `call-research` | Sent to a web search through your assistant. It's told to search for short public terms, without your private details |
| Anything to the project's author | Nothing. There's no server, account or tracking in this project |

Your provider's account settings decide whether it keeps or trains on what it receives. In quiet review, the transcript is sent only for the debrief.

## Contributing coaching improvements

If a mock reveals a coaching cue others could use, or you have a guide for a new interview style, you’re welcome to send a pull request. Share the general technique with a fictional example. Keep your call recap and practice notes private. See [coaching contribution guidance](CONTRIBUTING.md).

## Disclaimer

This is a personal project, shared as is in case it's useful, with **no warranty of any kind**. You use it at your own risk, and you're responsible for how you use it: for getting the consent the law requires, for following the rules of each call, and for checking what it suggests before you rely on it. To the fullest extent the law allows, the authors aren't liable for any loss or damage from using it (see the [license](LICENSE)).

Not affiliated with or endorsed by Anthropic, Wispr, Samsung, OpenAI, the whisper.cpp project, Chris Voss, the Black Swan Group or any other company, person or app it mentions; their names and trademarks belong to them.

## License

[MIT](LICENSE)
