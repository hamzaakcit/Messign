# Sprint 06 visual refinement · review notes

## Decision status

**Artifact Desk visual-authorship candidate prepared; visual approval pending.** No owner choice among A, B, C, or `dir=desk` has been recorded. Sprint 07 and production implementation remain paused.

## Continuity source retained

`dir=a`, `dir=b`, and `dir=c` remain available. The pre-craft source remains at commit `ffa97374`. Earlier craft, composition, and first-line captures remain in `captures/craft/`, `captures/compose/`, and `captures/anchor/`. The current candidate is `dir=desk`.

## This pass

The interaction model from the first-line candidate is kept. This pass reworks typography, paper surfaces, spacing, and selected-state treatment so the photograph-hidden, wordmark-hidden screen reads as a working desk. The email and Lucy’s decision share one surface. Lucy states what she can read in the draft and what she cannot know about the catalog. Mobile home keeps one compact insight. Review gives the audience expansion a distinct decision treatment and marks the other changed fields quietly.

## Capture conditions

Authorship captures were rendered with headless Chrome from prototype source commit `0edcfd1498fed140d342ede8707ac4161bf5c1f1` on `review/lucy-sprint06-continuity-20261220`. Viewports: 1440 × 900, 390 × 844, and 320 × 844. English and Turkish. Home, selected first line, and reviewer comparison. Photograph-hidden home and review at 1440, with close-ups. Full-page mobile home and review are included. Keyboard evidence is a simulated reduced viewport after focusing the first-line field, not a physical iOS or Android keyboard. 200% zoom was tested by setting the CSS viewport to 720 × 450.

Evidence commit: `cc6bc0414f3d801ed36e7632e27644c2ab1465df`. Evidence: `captures/authorship/`. Measurements: `captures/authorship/measurements.json`. Comparisons with the `6f90fe15` first-line captures: `captures/authorship/comparisons/`.

## Inspected findings

- At 1440, EN and TR home place the email and Lucy’s decision on one paper desk. The selected first line and Lucy’s note share a vertical rule. Unfinished work is a ledger under that desk.
- With `plain=1`, the Messign wordmark and campaign photograph are omitted. The screen still reads through record identity, context, the selected line, and Lucy’s evidence. That identity comes from the paper ground, one cobalt accent, inspectable context, and separate draft/review/approve/schedule/send states. It does not come from a logo or a marketing hero.
- Lucy no longer claims that the photograph proves the first line is wrong. She reports the words she can read and the catalog fact she cannot know. Apply and Keep remain available.
- At 390 and 320, the first viewport shows the compact insight, Apply, Keep, and the selected first line. The repeated Lucy comparison below the email is gone. The rest of the email remains in the natural scroll.
- Review leads with a material-change block for the audience expansion. Other changed fields use quiet labels. Approve stays after the comparison. Schedule and Send stay disabled and separate.
- Simulated keyboard views at 320 keep the selected line, field label, focused input, and actions visible. No fixed tray covers the artifact.
- Tab order on the English 1440 home reaches Lucy, records, Resume, context, Apply, Keep, and unfinished work. Focus rings are cobalt and visible.
- Sampled pairs met 4.5:1. Title on paper measured 14.97:1. Cobalt buttons measured 6.57:1. No horizontal overflow was measured on the sampled frames. Reduced-motion emulation disabled animation and transitions.
- 200% zoom reflows to the narrow layout. The first zoom viewport shows the compact insight, Apply, and Keep. The selected first line sits below the fold.
- Desktop editing still leaves unused field beside and below the tools. Photograph-hidden home still has paper margin under the shorter email. On the photographed 1440 review, Schedule and Send reasons sit below the fold.
- Screen reader, real-device, and participant sessions were not run. Headless Chrome measurements are not a substitute for those checks.
- A passing smoke test is not visual approval.

## Visual acceptance still required

Owner review of the visual-authorship candidate against the `6f90fe15` first-line captures and retained A/B/C history. No direction is selected.

## Product boundary

The prototype uses query parameters as a temporary demonstration of continuity. This is not the future persistence design. `role=reviewer` is an explanatory simulated view, not authorization. Nothing here writes tenant data, approves a real record, schedules, publishes, or sends. The production guards and the Sprint 00–14 roadmap remain in force.
