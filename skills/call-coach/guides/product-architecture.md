# Product architecture and system design coaching

Use this guide for practice and mock design interviews. Confirm the scope, time available, and permitted tools. A frontend-focused round can center on client state and API contracts. A full-stack round can also trace the server-side path and explain what happens under load or failure.

## Build the design

1. **Frame the product.** Name the primary user and the few actions that matter most. State the main tension and draw a boundary around the work. Use a measurable target when it informs a decision, such as how soon a change should appear to a user.
2. **Explain the contract and state.** Identify the entities the user flows depend on. Describe the request, response, and user-visible errors for the operation that carries the most risk. Say where authoritative state lives and how the client handles stale information or a retry.
3. **Trace one request end to end.** Draw the smallest design that explains the chosen flow. Use a volume estimate when it changes the design, and explain which read or write needs stronger guarantees.
4. **Go deeper on the defining risk.** Describe the scenario, what the user should see, the mechanism that delivers it, and the cost of that choice. Walk through one failure and its recovery. Follow the interviewer’s priorities and save time for the most important trade-off.

## Optional mock schedules

Use these checkpoints as elapsed minutes. Start with the schedule that fits your mock and adjust when the interviewer asks for a deeper explanation.

| Phase | 45-minute mock | 60-minute mock |
| --- | --- | --- |
| Clarify scope, user flows, and the main trade-off | 0–7 | 0–10 |
| Sketch the data model and explain the critical API | 7–19 | 10–25 |
| Draw the design and trace the critical request | 19–25 | 25–33 |
| Probe the biggest risk and walk through recovery | 25–40 | 33–53 |
| Summarize the trade-off and leave time for follow-ups | 40–45 | 53–60 |

Use the longer mock to trace a second failure or explain recovery in more detail. If framing runs long, state the remaining assumptions briefly and move to the critical request.

## Live cues

Use one cue at a decision point. In light mode, prompt the next reasoning step. In full mode, offer a relevant mechanism or comparison if the candidate is stuck. Save resolved or retrospective points for the debrief.

- The candidate lists components before picking a flow. “Pick one user action and trace it from the screen to the source of truth.”
- The requirements name something people can read. “What action creates or updates the data they’ll see?” For a ferry status board, trace an operator’s delay update as well as a rider reading the latest status.
- The candidate says reads and writes need the same consistency. “Which screen can show an older view? Which action must reject a conflict?”
- A retry is described as harmless. “What happens if the first request succeeds and its response gets lost?”
- The candidate starts several explanations at once. “Finish the current decision and give one reason. Then tell us what you’ll cover next.”
- Time is getting tight. “Name the biggest remaining risk and go one level deeper on it.”

## Debrief

Check whether the requirements, API, state, and data flow tell the same story. Identify the trade-off the candidate defended best and one failure path worth practicing next. If AI drafted the model, API, or diagram, pick one decision and ask the candidate to explain why they would keep or change it using a requirement they stated.

**Fictional practice exercise.** A neighborhood tool library lets members browse and reserve the last available copy of a tool. Explore what the browse screen can show when its data is stale and what the reservation request must guarantee when two members try at once.
