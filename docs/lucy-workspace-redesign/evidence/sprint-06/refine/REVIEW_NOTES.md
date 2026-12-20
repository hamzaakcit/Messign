# Sprint 06 visual refinement · review notes

## Decision status

**Artifact Desk craft candidate prepared; visual approval pending.** No owner choice among A, B, C, or the `dir=desk` candidate has been recorded. Sprint 07 and production implementation remain paused.

## Continuity source retained

`dir=a`, `dir=b`, and `dir=c` remain available. The pre-craft source from `ffa97374` is copied in `history/continuity-ffa97374/`. The craft candidate is `dir=desk`.

## Resolved in the candidate source

| Earlier review finding | Change |
| --- | --- |
| Copy change disappeared after image selection | The selected first line, headline, button, and photograph are carried as one URL-based prototype state through preview, save, and return to Lucy. |
| Review changed identity from EM-204 to CP-044 | Version 3 and version 4 now compare under EM-204. CP-044 stays an unrelated unfinished campaign link. |
| Author appeared able to approve | Author sees an explicit simulated reviewer switch; only reviewer perspective displays the prototype Approve action. Schedule and Send are disabled throughout. |
| Progress described approval before it happened | Each screen has its own saved, checking, approved, material edit, review, or reapproved trail. |
| Editing a saved draft could still display its saved status | Selecting or changing a block clears the saved flag; unfinished edits are labeled separately until the next Save. |
| Mobile selected-block controls were buried | A and C use a fixed, bounded edit tray. The craft candidate uses a shorter tray and scrolls the selected first line above it. |
| C mobile repeated the task heading and Lucy note below the preview | Current-source captures at 390 × 844 show one compact task line and one Lucy insight under the artifact. |
| Workspace identity was dominated by Lilyana green | Messign controls and navigation use restrained cobalt. Lilyana colors remain inside the fictional email artifact. |
| Some editor controls were decorative | Keep current line enters the editor; the button block now has an editable label. |
| A's mobile tray covered part of the selected first line | On `dir=desk` at 390 and 320, the selected first line sits above the tray in the inspected captures. |
| Review buried the audience expansion | The craft review opens with the audience expansion, then the other changed fields, then the EM-204 comparison. Approve stays after the comparison. |

## Capture conditions

Craft captures were rendered with headless Chrome from prototype source commit `73ba56da4a493149230f668045e78be67b4ecfb4` on `review/lucy-sprint06-continuity-20261220`. Viewports: 1440 × 900, 1280 × 800, 768 × 1024, 390 × 844, and 320 × 844. English and Turkish. Home, selected first line, and reviewer comparison. Full-page mobile review is included. Keyboard evidence is a simulated reduced viewport of 390 × 480 after focusing the first-line field, not a physical iOS or Android keyboard.

Evidence: `captures/craft/`.

## Inspected findings

- Desktop home now places Lucy's suggested line and Apply action beside the email, with less empty canvas around the 560 px artifact. Empty space remains to the right of the Lucy panel at 1440.
- With Lilyana imagery replaced by a placeholder (`plain=1`), the home screen still reads through Messign navigation, task identity, context, and Lucy's decision. The email itself becomes a gray stand-in.
- Mobile home keeps task, Resume, context, email, and Lucy insight in one scroll. 320 px Turkish wraps without horizontal overflow in the capture log.
- At 390 and 320, the selected first line remains visible above the tray. At 320, the email button can sit under the tray edge.
- Simulated keyboard view keeps the selected line and the focused field visible. The field picker is hidden while the field is focused. Physical-device keyboards were not tested.
- Review leads with the audience expansion. Approve and Decline appear only in the simulated reviewer view, after the comparison. Schedule and Send stay disabled, with reasons in text.
- Representative contrast pairs measured above 4.5:1. Tab order on desktop home reached Lucy, records, Resume, Start a task, context chips, and the suggested-line actions.
- 200% zoom keeps labels readable, but the first viewport crops the email and lower actions; the page must be scrolled. This is not a complete zoom reflow audit.
- Screen reader, reduced motion, real-device, and participant sessions were not run.

## Visual acceptance still required

Owner review of the craft candidate. A passing smoke test is not visual approval. No direction is selected.

## Product boundary

The prototype uses query parameters as a temporary demonstration of continuity. This is not the future persistence design. `role=reviewer` is an explanatory simulated view, not authorization. Nothing here writes tenant data, approves a real record, schedules, publishes, or sends. The production guards and the Sprint 00–14 roadmap remain in force.
