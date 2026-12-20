# Sprint 06 visual refinement · review notes

## Decision status

**Candidate source prepared; visual approval pending.** No owner choice between A and C has been recorded. B remains a comparison. Sprint 07 and production implementation remain paused.

## Resolved in the candidate source

| Earlier review finding | Change |
| --- | --- |
| Copy change disappeared after image selection | The selected first line, headline, button, and photograph are carried as one URL-based prototype state through preview, save, and return to Lucy. |
| Review changed identity from EM-204 to CP-044 | Version 3 and version 4 now compare under EM-204. CP-044 stays an unrelated unfinished campaign link. |
| Author appeared able to approve | Author sees an explicit simulated reviewer switch; only reviewer perspective displays the prototype Approve action. Schedule and Send are disabled throughout. |
| Progress described approval before it happened | Each screen has its own saved, checking, approved, material edit, review, or reapproved trail. |
| Editing a saved draft could still display its saved status | Selecting or changing a block clears the saved flag; unfinished edits are labeled separately until the next Save. |
| Mobile selected-block controls were buried | A and C use a fixed, bounded edit tray with field label and primary controls near its top. |
| C mobile repeated the task heading and Lucy note below the preview | The preview keeps a compact Lucy note; the duplicate visible heading and first turn are removed from the lower conversation panel on mobile. The heading remains available to assistive technology. |
| Workspace identity was dominated by Lilyana green | Messign controls and navigation use restrained cobalt. Lilyana colors remain inside the fictional email artifact. |
| Some editor controls were decorative | Keep current line enters the editor; the button block now has an editable label. |

## Visual acceptance still required

Review A and C in English and Turkish at 1440 × 900 and 390 × 844, plus 320 px width. Check first-screen hierarchy, selected-block tray visibility, text input and virtual keyboard, review comparison readability, scroll behavior, focus order, and contrast. Verify repeated visits and back navigation on a real browser. The existing refinements to B's first screen have not received new visual treatment.

The cloud browser could not access this workspace's local server due to a browser URL policy and connection refusal. No new screenshots, motion captures, or visual measurements were obtained. Do not treat the source smoke checks as visual approval.

## Product boundary

The prototype uses query parameters as a temporary demonstration of continuity. This is not the future persistence design. `role=reviewer` is an explanatory simulated view, not authorization. Nothing here writes tenant data, approves a real record, schedules, publishes, or sends. The production guards and the Sprint 00–14 roadmap remain in force.
