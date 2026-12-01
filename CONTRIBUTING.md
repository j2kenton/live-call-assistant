# Contributing to Live Call Assistant

Coaching improvements are welcome. A mock or coaching call can uncover a useful cue, a missing example, or an interview style the bundled guides could cover. The debrief is a starting point for the idea. Write the contribution separately.

## Choose where the update belongs

| Takeaway | Where to keep it |
| --- | --- |
| A personal practice target, preference, or company-specific prep | The private Markdown reference for that coaching topic |
| A new fact or correction about an experience you use in interviews | Your private story bank |
| A common coaching situation with a useful cue | An existing [bundled guide](skills/call-coach/guides/) |
| A distinct practice format that needs its own cues or debrief | A named custom topic to try locally, then a proposed bundled guide if useful to others |

## Open a coaching pull request

1. Describe the practice situation, the cue that would help, and when the coach should use it. If it applies only to a certain format or mode, state that condition.
2. Write a short, fictional example from scratch. Keep transcripts, recaps, private feedback, real interview questions or stories, and private source links in your own workspace. Use original wording for the contribution.
3. For a new guide, first try it as a named topic with a local reference file. A bundled guide should explain what to listen for, when to give a cue, and how to debrief. Use the existing guides as examples of scope. [Launcher setup](docs/launcher.md)
4. Review the entire diff and the PR description for private details, including test fixtures and any attachments. If the change affects the launcher, run `npm test` and include the result in the PR.

A useful example can be as small as this. In a fictional coding mock, a candidate changes the handling of equal timestamps. The coach suggests rerunning the test that fixes which entry wins.
