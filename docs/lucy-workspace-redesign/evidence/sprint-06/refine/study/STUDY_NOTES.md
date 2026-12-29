# Sprint 06 Artifact Desk visual study · owner review

## Decision status

**Artifact Desk remains the selected direction. Final visual baseline approval remains open.** This study does not integrate either treatment into the interactive prototype. Sprint 07 stays paused. Production UI is unchanged.

## What the boards hold constant

Both treatments keep the same task, artifact, navigation, and review states.

- Record EM-204, winter email draft, version 2, Lilyana, returning customers, email, draft only.
- Direct Customers, Journeys, and Campaigns access.
- Resume draft is the only primary home action.
- Lucy’s uncertainty is a compact decision beside the selected content: one bouquet, or the winter collection.
- The current first line stays visible: “Returning customers can explore the winter selection through Sunday.”
- The bouquet possibility is shown in full before any change: “Returning customers can shop the winter bouquet through Sunday.”
- Both possible draft previews sit under the current draft.
- Lucy does not claim catalog access. The draft does not say which meaning is intended, and Lucy will not guess.
- Review bouquet wording does not change or save the draft.
- Use bouquet wording leaves the line editable and unsaved until Save version.
- Back to Lucy remains available from the editor.
- Review leads with the audience expansion. Approve is the primary reviewer action. Schedule and Send stay disabled with reasons.

## The two treatments

These are visual treatments inside Artifact Desk. They share layout, content, and actions.

**Paper.** Public-site paper `#f3f5f8`, band `#e7edf5`, ink `#101828`, one cobalt accent `#1a56db`. Noto Serif carries the task title and Lucy’s decision. Inter carries navigation, labels, controls, and the draft line. The email is a white sheet with a hairline. No gradient, no lifted shadow, no extra cards.

**Ink.** Public-site navy `#0c1733`, navy rules, on-navy text, and the same cobalt primary. Inter is the only workspace face. Record IDs stay in mono. The email is the single light artifact on the navy desk. No gradient and no extra cards.

## Capture conditions

Boards were rendered with headless Chrome from study source commit `8b324c1b275a98d19beebe3b25e3df0dd44e29c5`. Viewports: 1440 × 900 and 390 × 844. English and Turkish. Home for both treatments, including photograph-hidden and wordmark-hidden frames. Full-page home captures show unfinished work below the first desktop viewport. Editor, unsaved, saved, and review frames are included for the recommended Paper treatment. `plain=1` omits the Lilyana photograph, the Lilyana wordmark, and the Messign wordmark.

Evidence: `captures/`. Comparisons: `captures/comparisons/`. Measurements: `captures/measurements.json`.

## Assessment against public brand discipline

Public-site discipline is paper, navy, one accent, measured text pairs, no gradients, and state never carried by color alone.

Paper follows that discipline directly. The workspace ground is the public paper. Navy is used only for the study banner. Cobalt marks the primary action and the selected line. The selected line also carries the words “First line.”

Ink uses the public navy tokens and keeps the email as the light artifact. That is still brand-disciplined material. It is a darker operational desk, not a marketing layout. The risk is that a full navy workspace reads closer to the current dark tenant UI than to the public reading ground.

Neither treatment uses a gradient or a decorative card stack. Visual richness comes from the email, the selected line, the bouquet-or-collection decision, and the two draft previews. The same winter photograph still appears three times on the photo home. That repetition is useful as draft comparison, and it also means the photograph still carries a large share of the first-screen richness.

## Assessment against the authenticated design charter

The charter asks for a premium, calm, compact workspace. It rejects chatbot templates, dashboard-first layouts, excessive card nesting, gradients, and decorative noise. Richness should come from meaningful work.

Both treatments keep Lucy attached to the selected draft rather than in a chat pane. Resume draft stays the one primary home action. The decision is short. The two previews are the work, not ornament.

Paper is calmer for long reading and Turkish wrapping. The serif title and decision give the desk a task voice without turning the workspace into a marketing page.

Ink is more compact in type and makes the email the brightest object. That helps when the photograph is hidden. The secondary navy buttons are heavier, and the desk feels more like an operations console than a reading desk.

Photograph-hidden Paper still reads through the decision, the selected line, and the two draft texts. It remains a quiet light desk. Photograph-hidden Ink is more immediately an email on a dark desk, because the light sheets separate from the navy ground.

## Candid comparison

Paper and Ink are substantially different in type and material, and they are the same product.

Paper is the stronger fit for the public brand discipline and the authenticated charter. It keeps the workspace on paper, reserves serif for the task and the decision, and leaves Inter for the work. The first screen shows the unfinished draft, the selected line, Lucy’s unresolved question, the exact bouquet wording, and both possible drafts.

Ink is the stronger figure-ground study. The email holds the screen even without the photograph. It is not the better default for this workspace: the navy field, heavier secondary buttons, and Inter-only titles move the desk toward the current dark tenant chrome.

Shared weaknesses remain:

- On the 1440 photo home, unfinished work sits below the first viewport. The full-page captures show JN-118 and CP-044.
- The winter photograph still repeats across the current draft and both previews.
- Photograph-hidden Paper is clearer than a blank well, and it is still quiet.
- These boards are static. They do not prove keyboard order, screen-reader names, 200% zoom, or a physical keyboard.
- Sampled text pairs met 4.5:1. Paper labels measured 4.97:1 on paper. Ink labels measured 8.06:1 on navy. Cobalt primary buttons measured 6.18:1.

## Recommendation

**Recommend Paper for owner review.** Do not integrate it into the interactive prototype until that review.

Paper is the treatment to carry forward if the owner accepts this study. Ink should remain comparison evidence. Neither treatment is a final visual baseline.

## Product boundary

The study uses fictional Lilyana content. It does not write tenant data, approve a real record, schedule, publish, or send. Query parameters only select a static board. The interactive prototype is unchanged.
