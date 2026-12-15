# Demo video script

A two to three minute screen recording that shows a newcomer what Call Coach does and how to get started. Everything on screen is made up: no real profile, notes, names or calls.

## Before you record

- Record from a demo user account, or crop the terminal so your user name and home folder don't show.
- Point Live Call Assistant at an empty demo folder, so your own settings, coaching profile and stories stay out of the picture:
  - PowerShell: `$env:LCA_DATA_DIR = "$HOME\lca-demo"`
  - macOS or Linux: `export LCA_DATA_DIR="$HOME/lca-demo"`
- Close mail, chat and notifications. Use a large terminal font.
- For the live part, ask a friend to read the interviewer's lines below on a short call, with Wispr Flow's notetaker recording it. Tell them it's being transcribed.
- Delete `lca-demo` when you're done.

## Scene 1: install (about 30 seconds)

**Show:** paste the one-line install from the README and press Enter. Let the check-up print.

**Say:** "One line downloads it and checks what you have. You need Node.js and one assistant you're already signed in to: Claude Code, Codex or Antigravity. No API keys."

**Show:** answer Y to "Run setup now?". Pick your assistant, then press Enter through the defaults: Coaching, live coaching, general coaching, no stories folder.

## Scene 2: swap seats, no call needed (about 60 seconds)

**Show:** `npm run call -- --mode swap --topic Coding`

**Say:** "Before a mock, I sit in the interviewer's chair. The AI is a candidate who makes the usual mistakes, and I try to catch them."

**Show:** the interviewer card appears. Ask its question, then two short follow-ups, for example:

- "What would you do with an empty list?"
- "Why did you pick that structure? What happens with a million lines?"

**Show:** type `debrief`. Pause on the list of planted mistakes, which ones you caught, and how to avoid them.

**Say:** "Spotting a mistake from this side makes it easier to avoid it from the other."

## Scene 3: a live mock (about 60 seconds)

**Show:** the call running with Wispr Flow's notetaker recording it, and `npm run call` in a terminal beside it. Choose **Coding**.

Interviewer lines for your friend (fictional):

1. "Thanks for joining. Today's problem: a small town library called Northwind Library logs every loan as an event with a book ID and an action. Report every book that was checked out but never returned."
2. Wait for the candidate to start talking about code, then: "You're welcome to use the AI assistant for this part."
3. After a minute: "How would this behave with ten million loans?"

As the candidate, start coding talk straight away without asking about edge cases. Then type `.` and press Enter.

**Show:** the one-line nudge, for example a suggestion to ask first what happens when the same book is checked out twice. Ask that question out loud.

**Show:** after the complexity question, type `off`. Scroll slowly through the debrief.

**Say:** "Nudges are one line, about the process, never about how I said something. The details wait for the debrief."

## Scene 4: what goes where (about 20 seconds)

**Show:** the README table "What stays on your device and what doesn't".

**Say:** "Transcripts and settings stay on your computer. Excerpts go to the assistant you already use, under your own account. Use it for practice and mock interviews, not real ones, and tell people on the call that it's being transcribed."

## Optional scene: on an Android phone (about 40 seconds)

Record the phone's screen with its built-in screen recorder. Use the same made-up interviewer lines as scene 3, and call a friend's phone (not a work or real interview line). Tell them the call is recorded and transcribed.

**Before you record:** stop any phone listener that's already running. In Termux, run `export LCA_DATA_DIR="$HOME/lca-demo"` so your own settings and profile stay out of the picture, then `bash bin/setup-phone.sh` and `npm run setup` in that same shell. The build is reused, so this is quick. Hide notifications, and keep the recordings folder, with its contact names, off screen.

**Show:** `npm run doctor` in Termux, with the recordings folder, whisper.cpp and the model all marked ok.

**Say:** "On an Android phone, the phone records the call and whisper.cpp turns it into text on the phone. No audio leaves it."

**Show:** `npm run call`, choose **Coding**, start the call with recording on, and keep Termux on screen. After the first interviewer line, type `.` and press Enter to show a nudge. Hang up and scroll through the debrief.

Delete `lca-demo` in Termux when you're done (`rm -r ~/lca-demo`).

## End card

"Live Call Assistant, free and open source: github.com/j2kenton/live-call-assistant"
