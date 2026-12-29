# Sprint 06 visual refinement · review notes

## Decision status

**Artifact Desk is the founder-selected direction. Final visual baseline approval remains open.** A, B, and C remain comparison history. Sprint 07 and production implementation remain paused.

## Continuity source retained

`dir=a`, `dir=b`, and `dir=c` remain available. The pre-craft source remains at commit `ffa97374`. Earlier craft, composition, first-line, visual-authorship, and selected-direction refinement captures remain in `captures/craft/`, `captures/compose/`, `captures/anchor/`, `captures/authorship/`, and `captures/refine/`. The selected direction is `dir=desk`.

## This pass

Two final-baseline blockers were addressed on the selected Artifact Desk direction.

Resume draft is the only primary home action. Mobile and 200% zoom show the exact proposed sentence before any copy change. Review suggestion opens the selected first line and the proposal in the editor. Using the suggestion places the line in the editable field and leaves the draft unsaved until Save version.

The desk home was recomposed as one system: a serif task title, a lifted email sheet, Lucy’s note aligned to the selected line, and unfinished records as slips under the artifact. Photograph-hidden mode still omits the photograph and the Messign wordmark. Desktop editing still keeps Lucy above the first-line tools. Review still places Schedule and Send reasons beside the disabled controls.

## Capture conditions

Baseline captures were rendered with headless Chrome from prototype source commit `0a9181aa86d37e5724c5d92f4cecc318635ee964` on `review/lucy-sprint06-continuity-20261220`. Viewports: 1440 × 900, 390 × 844, and 320 × 844. English and Turkish. Home, selected first line, and reviewer comparison. Photograph-hidden home and review at 1440, with close-ups. Full-page mobile home and review are included. Keyboard evidence is a simulated reduced viewport after focusing the first-line field, not a physical iOS or Android keyboard. 200% zoom was tested by setting the CSS viewport to 720 × 450. The mobile walkthrough records the proposed sentence, the review state, the used unsaved line, and the saved version.

Evidence: `captures/baseline/`. Measurements: `captures/baseline/measurements.json`. Comparisons with the `99fdd3b9` refinement captures: `captures/baseline/comparisons/`.

## Inspected findings

- At 1440, EN and TR home keep Resume draft as the only primary action. Lucy’s note sits beside the selected first line. Unfinished records sit as slips under the email.
- With `plain=1`, the Messign wordmark and campaign photograph are omitted. The screen still reads through the serif title, composed image well, selected line, aligned note, and unfinished slips.
- Desktop editing places Lucy above the first-line tools. After the suggestion is used, the line remains editable and unsaved until Save version.
- At 390 and 320, the first viewport shows the proposed sentence, Review suggestion, and the selected first line.
- The mobile walkthrough shows the proposed sentence before use and the resulting unsaved, then saved, state.
- Review leads with the audience expansion. Schedule and Send stay disabled, with concise reasons beside those controls in English and Turkish.
- Simulated keyboard views at 320 keep the selected line, field label, focused input, and actions visible.
- Sampled pairs met 4.5:1 against the desk ground. Title measured 13.87:1. Muted kickers measured 5.78:1. Cobalt buttons measured 6.57:1. No horizontal overflow was measured on the sampled frames.
- 200% zoom shows the proposed sentence and Review suggestion. The selected first line starts at 573 px in a 450 px viewport, so it remains below the fold.
- Photograph-hidden home no longer leaves a wide empty ledger under the desk, but the screen is still a quiet operational desk. Desktop editing still leaves paper below the composed desk.
- Screen reader, real-device, and participant sessions were not run. Headless Chrome measurements are not a substitute for those checks.
- A passing smoke test is not visual approval.

## Visual acceptance still required

The unseen-copy blocker is fixed. The final visual bar is not met. Owner review of this pass against the `99fdd3b9` refinement captures remains required. Final visual baseline approval remains open.

## Later visual study

A separate static study sits in `study/`. The first Paper/Ink captures remain in `study/captures/`. The founder selected Paper. The corrected Paper study is in `study/captures/paper-correction/`. See `study/CORRECTION_NOTES.md`.

## Paper correction and integration

The corrected Paper treatment is now in isolated `dir=desk`. One bouquet changes the first line and keeps “Shop the bouquet.” Winter collection keeps the first line and changes the button to “Explore the winter collection.” Reviewing an answer does not change the draft. Using the proposed wording leaves the draft unsaved until Save version. Keep current draft dismisses the suggestion. The desk makes no catalog-access claim.

Integrated captures are in `captures/paper/` from source commit `36ece5ad`. The later artifact-first mobile source `8617cef4` is rendered in `captures/paper-mobile/` and rechecked in `captures/paper-8617-recheck/`. Source `64d248e0` aligns home source order with the mobile visual order and keeps the EN 320 bouquet sentence inside the first viewport. Recaptured boards from that source are in `captures/paper-recheck/`. Passing smoke tests are not visual approval. Final visual baseline approval remains open.

## Product boundary

The prototype uses query parameters as a temporary demonstration of continuity. This is not the future persistence design. `role=reviewer` is an explanatory simulated view, not authorization. Nothing here writes tenant data, approves a real record, schedules, publishes, or sends. The production guards and the Sprint 00–14 roadmap remain in force.
