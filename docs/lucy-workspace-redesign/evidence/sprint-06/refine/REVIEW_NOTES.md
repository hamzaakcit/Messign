# Sprint 06 visual refinement · review notes

## Decision status

**Artifact Desk is the founder-selected direction. Final visual baseline approval remains open.** A, B, and C remain comparison history. Sprint 07 and production implementation remain paused.

## Continuity source retained

`dir=a`, `dir=b`, and `dir=c` remain available. The pre-craft source remains at commit `ffa97374`. Earlier craft, composition, first-line, and visual-authorship captures remain in `captures/craft/`, `captures/compose/`, `captures/anchor/`, and `captures/authorship/`. The selected direction is `dir=desk`.

## This pass

The selected Artifact Desk direction was refined as a working desk. Typography, proportions, surfaces, selection, and focus were treated as one system. Desktop editing now keeps the selected line, Lucy’s evidence, and the edit tools on the same desk. Review places the Schedule and Send reasons beside the disabled controls. Mobile home still keeps one compact insight, the selected line, and natural scroll.

## Capture conditions

Refinement captures were rendered with headless Chrome from prototype source commit `ec4c4fe44bf69aaaedfd82de20b5ba22201e8100` on `review/lucy-sprint06-continuity-20261220`. Viewports: 1440 × 900, 390 × 844, and 320 × 844. English and Turkish. Home, selected first line, and reviewer comparison. Photograph-hidden home and review at 1440, with close-ups. Full-page mobile home and review are included. Keyboard evidence is a simulated reduced viewport after focusing the first-line field, not a physical iOS or Android keyboard. 200% zoom was tested by setting the CSS viewport to 720 × 450.

Evidence commit: `99fdd3b96bec68544ee7a269766cec394336bbe8`. Evidence: `captures/refine/`. Measurements: `captures/refine/measurements.json`. Comparisons with the `cc6bc041` authorship captures: `captures/refine/comparisons/`.

## Inspected findings

- At 1440, EN and TR home use a cooler desk ground, a ruled index rail, mono record identity, and a warm email sheet. The selected first line uses a cobalt bar and wash. Lucy’s note stays on the same ruled surface.
- With `plain=1`, the Messign wordmark and campaign photograph are omitted. The screen still reads through record identity, inspectable context, the selected line, Lucy’s evidence limits, and separate draft/review/approve/schedule/send states.
- Desktop editing places Lucy above the first-line tools. After Apply, Lucy describes the current bouquet wording and still says the catalog is not in the draft. The field, actions, and block picker sit in one row group rather than a stretched empty panel.
- At 390 and 320, the first viewport shows the compact insight, Apply, Keep, and the selected first line. The repeated Lucy comparison below the email remains absent.
- Review leads with the audience expansion. Schedule and Send stay disabled, with concise reasons beside those controls in English and Turkish. Approve remains a separate action.
- Simulated keyboard views at 320 keep the selected line, field label, focused input, and actions visible.
- Sampled pairs met 4.5:1 against the desk ground. Title measured 13.87:1. Muted kickers measured 5.78:1. Cobalt buttons measured 6.57:1. No horizontal overflow was measured on the sampled frames.
- 200% zoom shows Apply and Keep. The selected first line starts at 476 px in a 450 px viewport, so it remains below the fold.
- Photograph-hidden home still leaves paper below the unfinished ledger. Desktop editing still leaves paper below the composed desk. The photograph-hidden screen is more specific than the authorship pass, but it is still a quiet operational desk rather than a fully settled Messign identity.
- Screen reader, real-device, and participant sessions were not run. Headless Chrome measurements are not a substitute for those checks.
- A passing smoke test is not visual approval.

## Visual acceptance still required

Owner review of this selected-direction refinement against the `cc6bc041` authorship captures. Final visual baseline approval remains open.

## Product boundary

The prototype uses query parameters as a temporary demonstration of continuity. This is not the future persistence design. `role=reviewer` is an explanatory simulated view, not authorization. Nothing here writes tenant data, approves a real record, schedules, publishes, or sends. The production guards and the Sprint 00–14 roadmap remain in force.
