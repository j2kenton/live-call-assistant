# Coding interview coaching

Use this guide for practice and mock coding interviews. Check what kind of AI help is allowed in the current phase. The interviewer may ask for an independent walkthrough, allow a side chat, or let an agent edit files. If the format changes, confirm the rules for the next phase. The candidate still owns the algorithm, code, tests, and explanation.

## Work through the problem

1. **Establish the contract.** Restate the task and trace a small example. Clarify input limits, output order, duplicates, and invalid input when they affect the solution. State any assumption you need to proceed.
2. **Choose an approach.** Explain a straightforward baseline, then pick the approach the constraints call for. Name the invariant in plain language and give the time and space costs before committing to a data structure.
3. **Implement in small steps.** Keep the candidate's reasoning audible. If tools are allowed, give the tool a focused task with explicit constraints. Read the diff, check it against the contract, and explain any change before relying on it.
4. **Test and adapt.** Before editing existing code, run the tests or a small example and note any failures already present. During the change, run a focused check that could catch the bug or distinguish the new behavior. Afterward, rerun the affected cases, including an edge case that could break the invariant. When a follow-up changes the contract, say which assumption changed and check the earlier cases again.

## Live cues

Use a short cue when the candidate can act on it. In light mode, prompt the next reasoning step. In full mode, offer one specific hint and let the candidate work through it. Save delivery feedback for the debrief.

- The candidate starts coding while duplicate behavior is unclear. “Ask how to handle two entries with the same key.”
- A proposed loop repeatedly scans a growing collection. “How much work does that scan add across the whole input?”
- An AI edit changes ordering. “Trace one input through the new code and check whether it still preserves the promised order.”
- The candidate adds an edge case. “Show that your new test fails first, then run it with the cases that already passed.”
- A test fails. “Find the first point where expected and actual state diverge.”

## Debrief

Identify which assumptions were validated, whether the implementation matched the explanation, and what the tests actually covered. Give one concrete drill for the next mock. Separate observed mistakes from possible risks you inferred.

**Fictional practice exercise.** Given a stream of sensor readings with an ID and timestamp, return the newest reading for each ID in order of first appearance. Clarify how to break timestamp ties, then test duplicate IDs and out-of-order arrivals.

## AI-assisted drill

Use the sensor exercise in a mock that permits AI. For this drill, retain the first reading when timestamps tie.

1. **Predict the result yourself.** For `A@5=10, B@3=20, A@7=11, A@7=12, B@2=21`, expect `A@7=11, B@3=20`. Explain why A stays first and which readings win.
2. **Give the AI one small task.** If the AI can edit, ask it to implement the update for one incoming reading while preserving ID order and keeping the earlier reading on a tie. With a side chat, ask for a short explanation or a snippet for the tie case. Explain what you learned aloud, then apply and check the change yourself.
3. **Review the diff and run tests.** Trace the duplicate and older-reading cases through the changed lines. Run the example and an empty-input test. If a test fails, isolate the first incorrect update, fix it, and rerun both cases.
4. **Explain the result aloud.** State what you delegated, how you verified the ordering and tie rule, and how runtime and memory scale with the number of readings and distinct IDs.
