# Sprint 06 Paper correction study · owner review

## Decision status

**Artifact Desk remains the selected direction. Paper remains the selected treatment. Final visual baseline approval remains open.** This correction is a static study. It is not yet the interactive prototype, not production UI, and not final approval. Ink remains comparison evidence. Sprint 07 stays paused.

## What changed from the first Paper study

The first study (`8b324c1b`, captures in `captures/`) asked whether “selection” meant one bouquet or the winter collection, then showed two more full emails. The collection preview kept “Shop the bouquet.” The photograph appeared three times. The Turkish question was awkward.

This correction keeps one full current email. Lucy asks one question about the intended offer. Each answer names the exact field that changes:

| Answer | First line | Button |
| --- | --- | --- |
| One bouquet | Changes to “Returning customers can shop the winter bouquet through Sunday.” | Stays “Shop the bouquet.” |
| Winter collection | Stays “Returning customers can explore the winter selection through Sunday.” | Changes to “Explore the winter collection.” |

The collection answer also labels the photograph uncertainty: the image shows one bouquet, and whether it still fits a winter collection needs review. The study does not invent collection imagery and does not claim catalog access.

“Keep current draft” dismisses the suggestion. It is not the winter-collection answer.

Reviewing an answer does not change the draft. Using the proposed wording leaves the draft unsaved until Save version. Back to Lucy remains available.

English and Turkish use the founder’s suggested question and collection button: “Bu kampanya tek buket için mi, kış koleksiyonu için mi?” and “Kış koleksiyonunu keşfet.”

## Capture conditions

Boards were rendered with headless Chrome from corrected study source commit `36ece5adabe72b63797a2168ad441bc3d3714d0e`. Viewports: 1440 × 900 and 390 × 844. English and Turkish. Home, photograph-hidden and wordmark-hidden home, and both branch outcomes. Supporting unsaved, saved, and review frames are included for Paper. Earlier Paper/Ink captures in `captures/` are unchanged.

Evidence: `captures/paper-correction/`. Measurements: `captures/paper-correction/measurements.json`.

## Candid comparison with the first study

The correction is clearer as a product decision. A person can see one current draft, the selected first line and button, and two different field changes. The collection path now settles the bouquet-specific button. The first screen no longer asks the reader to compare three copies of the same photograph.

The correction is also denser. The home decision now carries two field-level answers, two review actions, and a dismiss action. On English 390 home, the collection review button sits at the bottom of the first viewport. The current email is below that decision. That is readable, and it is less calm than the first Paper home.

On desktop, Lucy’s question sits beside the current draft. The selected first line and button use the same cobalt treatment. The note is not vertically locked to those two fields, because locking it left a hole above the question and pushed the collection action below the first viewport.

Photograph-hidden Paper still reads through the decision and the selected fields. It remains a quiet light desk.

These boards are static. They do not prove keyboard order, screen-reader names, 200% zoom, or a physical device.

## Remaining weaknesses

- English 390 home shows the collection wording, and the collection review button is only partly in the first viewport.
- Desktop home attaches the decision to the draft by proximity and selection, not by aligning the note to the selected line.
- Desktop editing still leaves paper below the composed desk.
- The study does not yet prove the interactive save, review, or keyboard path.

## Next step

The corrected treatment is now integrated into isolated `dir=desk`. Interactive evidence is in `../../captures/paper/`. Final visual baseline approval remains the owner’s decision after that evidence is inspected.
