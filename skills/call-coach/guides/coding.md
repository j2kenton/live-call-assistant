# Coding interview coaching

Use this guide for practice and mock coding interviews. Check what kind of AI help is allowed in the current phase. The interviewer may ask for an independent walkthrough, allow a side chat, or let an agent edit files. If the format changes, confirm the rules for the next phase. The candidate still owns the algorithm, code, tests, and explanation.

## Choose a practice setup

Match the workspace to the skill you want to practise. Ask what code and tests will already be present, then agree what the candidate should get through in the time. A single-file exercise can work well for explaining an algorithm. For practice navigating unfamiliar code and verifying changes across files, give the candidate a small runnable repo with separate modules and existing tests. For example, a fictional library importer can keep parsing, duplicate handling, and tests in separate files so the candidate has to follow one record through the code before changing it.

When an agent can edit the practice repo, consider adding an instructions file that keeps it to small steps. For example, it can propose the next step and wait, change one function at a time, and leave the choice of algorithm to the candidate. That gives the candidate short pieces to review and explain.

Settle the desk before the call: screen, keyboard, camera and lighting. Use the same setup for every mock, so the real round feels familiar and none of the session goes on moving equipment.

If the practice tool suggests the next prompt, write your own instead. The interview tool may not offer suggestions, and choosing what to ask is part of what the candidate is showing.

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
- The candidate has been stuck on one small question for about a minute. “Ask the AI what that value means, then carry on.” When AI is allowed, a narrow question is often quicker than tracing more code, and the candidate still explains the answer in their own words.
- Expected and received values are getting mixed up. “Which one does the test want, and which one did the code return?”
- A test that used to pass breaks after a sound-looking fix. “Work out the expected value by hand from the brief, then decide whether the code or the test is wrong.” For example, a parking fee test may have been written to match the old rounding bug.
- The candidate asks the AI to map the whole repository. “Name the failing behavior first, then point the AI at the files on that path.” In a large codebase, choosing what goes into the AI's context is part of the signal. If the interviewer's preference is unclear, suggest asking whether they'd like a broad read of the codebase first or a direct look at the failing part.
- The candidate is about to read an unfamiliar component. “From its name, what could go wrong in it?” For a parking garage counter, that might be going over capacity, counting a car twice, or missing an exit.
- The tests pass and the candidate is ready to move on. “Which rule in the brief has no test yet?”
- The candidate reports a stage as finished. “Read the whole test output, including any time limit.”
- An AI edit passes the tests. “Before you trust the green run, check the diff for anything outside the request, such as a changed config value or test switch.”
- A later stage adds very large or deeply nested input. “Would this recurse too deep or rescan the input? Which loop has to become iterative?”
- The candidate asks the AI to make buggy code easier to read. “Add ‘keep the behavior the same’, then fix the bug as a separate step.” Otherwise one edit may do both, and it's harder to say what fixed it.
- A new rule makes it worth going back to something already visited. “What has to be part of ‘already seen’ now?” For example, a delivery van that has picked up a gate pass can use a road it had to skip before.
- The candidate starts tidying working code. “Ask whether to polish this or move on to the next requirement.”
- A better data structure comes to mind halfway through a fix. “Mention it, finish the main task, then come back to it if there's time.”
- The fix is one obvious line. “Make it and run the test.” Comparing alternatives matters more where there's a real trade-off.
- The AI's code is correct but hard to follow. “Ask for a clearer version, then check it against the rule in the brief.”
- Time is short and a large AI change is unreviewed. “Explain its data structure and main block yourself.” Asking the AI to check its own work doesn't show that the candidate understands it.

## Debrief

Identify which assumptions were validated, whether the implementation matched the explanation, and what the tests actually covered. Give one concrete drill for the next mock. Separate observed mistakes from possible risks you inferred.

**Fictional practice exercise.** Given a stream of sensor readings with an ID and timestamp, return the newest reading for each ID in order of first appearance. Clarify how to break timestamp ties, then test duplicate IDs and out-of-order arrivals.

## AI-assisted drill

Use the sensor exercise in a mock that permits AI. For this drill, retain the first reading when timestamps tie.

1. **Predict the result yourself.** For `A@5=10, B@3=20, A@7=11, A@7=12, B@2=21`, expect `A@7=11, B@3=20`. Explain why A stays first and which readings win.
2. **Give the AI one small task.** If the AI can edit, ask it to implement the update for one incoming reading while preserving ID order and keeping the earlier reading on a tie. With a side chat, ask for a short explanation or a snippet for the tie case. Explain what you learned aloud, then apply and check the change yourself.
3. **Review the diff and run tests.** Trace the duplicate and older-reading cases through the changed lines. Run the example and an empty-input test. If a test fails, isolate the first incorrect update, fix it, and rerun both cases.
4. **Explain the result aloud.** State what you delegated, how you verified the ordering and tie rule, and how runtime and memory scale with the number of readings and distinct IDs.
