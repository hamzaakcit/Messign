# Sprint 06 visual refinement · review notes

## Decision status

**Artifact Desk composition candidate prepared; visual approval pending.** No owner choice among A, B, C, or `dir=desk` has been recorded. Sprint 07 and production implementation remain paused.

## Continuity source retained

`dir=a`, `dir=b`, and `dir=c` remain available. The pre-craft source remains at commit `ffa97374`. Earlier craft captures remain in `captures/craft/`. The rebuilt desktop composition is `dir=desk`.

## This pass

The 1440 home now uses one workspace: email and Lucy’s first-line decision share a filled surface. The idle right field from the previous craft home is gone. The in-product “craft candidate” label is removed. Review states the audience expansion once, then lists the other changed fields briefly. Photograph-hidden mode keeps Messign navigation, task identity, context, and Lucy’s decision; the email uses a labeled image well instead of a diagonal placeholder.

## Capture conditions

Composition captures were rendered with headless Chrome from prototype source commit `61f81ac9a4236e552e61d97f16a83644e8e2d299` on `review/lucy-sprint06-continuity-20261220`. Viewports: 1440 × 900, 1280 × 800, 768 × 1024, 390 × 844, and 320 × 844. English and Turkish. Home, selected first line, and reviewer comparison. Full-page mobile review is included. Image, headline, first line, and button selections were captured at 390 and 320. Keyboard evidence is a simulated reduced viewport after focusing the first-line field, not a physical iOS or Android keyboard. 200% zoom was tested by setting the CSS viewport to 720 × 450, the layout viewport of a 1440 × 900 window at 200% browser zoom.

Evidence: `captures/compose/`.

## Inspected findings

- At 1440, EN and TR home place the email and Lucy’s current/suggested first line in one workspace that fills the pane. The previous unused right field is gone.
- With `plain=1`, the workspace still reads through Messign navigation, cobalt actions, task identity, context chips, and Lucy’s decision. The email photograph becomes a labeled well. The artifact is quieter without Lilyana’s image.
- Review leads with the audience expansion. Other changed fields are one short line. Version 3 approval is stated separately. The repeated audience sentence and progress trail are gone from the review entry. Approve stays after the comparison. Schedule and Send stay disabled.
- At 390 and 320, image, headline, first line, and button selections keep the selected block above the tray in the measured captures. No horizontal overflow was measured.
- Simulated keyboard views keep the selected first line and focused field visible. At 390 the editing label stays in the tray. At 320 the editing label is clipped above the tray; the field label and focused value remain visible. Physical-device keyboards were not tested.
- At 768 the stacked home no longer overlaps unfinished work. The first 768 viewport shows the email and the start of Lucy’s note; Apply sits below the fold.
- 200% zoom reflows to the narrow layout. There is no horizontal overflow. Tab reaches records, Resume, context, Apply, Keep, and unfinished work, and those focused controls move into view. The first zoom viewport crops the email and Lucy’s decision.
- Mobile home still places Lucy’s decision below the email, so 390/320 first screens need a scroll to reach Apply.
- Screen reader, reduced motion, real-device, and participant sessions were not run.
- A passing smoke test is not visual approval.

## Visual acceptance still required

Owner review of the composition candidate against retained A/B/C history and the previous craft captures. No direction is selected.

## Product boundary

The prototype uses query parameters as a temporary demonstration of continuity. This is not the future persistence design. `role=reviewer` is an explanatory simulated view, not authorization. Nothing here writes tenant data, approves a real record, schedules, publishes, or sends. The production guards and the Sprint 00–14 roadmap remain in force.
