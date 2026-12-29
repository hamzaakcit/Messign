# Sprint 06 · Paper treatment correction and integration brief

**Decision:** Founder selected Paper within the Artifact Desk direction on 2026-12-21. Ink remains comparison evidence.
**Status:** Scoped Sprint 06 work authorized. Final visual baseline is not approved. Sprint 07, production UI, merge, and deploy remain paused.
**Starting evidence:** Static study source `8b324c1b275a98d19beebe3b25e3df0dd44e29c5`; Paper/Ink captures in [../evidence/sprint-06/refine/study/captures/](../evidence/sprint-06/refine/study/captures/). Interactive `dir=desk` remains at the prior baseline and must not be described as having this treatment yet.

## Product correction

The current draft says “winter selection” while its button says “Shop the bouquet.” Lucy can read these two fields but cannot infer what the merchant’s catalog contains. Ask one concise question about the intended offer and offer two distinct, truthful paths:

| Answer | First line | Button | Additional context |
|---|---|---|---|
| One bouquet | Preview “Returning customers can shop the winter bouquet through Sunday.” | Keep “Shop the bouquet.” | User reviews the change before it enters the editable unsaved draft. |
| Winter collection | Keep “Returning customers can explore the winter selection through Sunday.” | Preview “Explore the winter collection.” | The single-bouquet photograph may also need review; label that uncertainty instead of inventing collection imagery or catalog access. |

“Keep current” dismisses a suggestion; it is not the winter-collection answer. The two answers must lead to visibly different draft changes. No branch saves, approves, schedules, publishes, or sends automatically. The first line and CTA remain editable; Save version is explicit. If later changes affect an approved version, the existing review reset contract remains in force.

## Visual correction

- Show one full current email artifact. Replace the two repeated full-photo emails with compact field-level comparisons for the two answers. Each comparison must identify exactly what changes, and an expandable full preview may be offered if useful. Do not repeat the same image three times merely to fill space.
- Attach Lucy’s question and possible outcomes to the selected first line and CTA through proximity and a consistent functional cobalt selection treatment. On desktop, the note must visually belong to the selected content; on mobile, the question and exact proposed wording must be readable before a change.
- Paper remains the chosen reading surface. Retain the calm artifact-first character, direct access to Customers/Journeys/Campaigns, one primary home action (Resume draft), inspectable brand/audience/channel/permission, and the distinct draft/review/approve/schedule/send states. Use visual depth from content and state, not new gradients or decorative cards.
- English and Turkish need editorial review. Suggested Turkish question: “Bu kampanya tek buket için mi, kış koleksiyonu için mi?” Suggested collection CTA: “Kış koleksiyonunu keşfet.” Preserve natural grammar and unambiguous controls in both languages.
- Keep Ink source and captures as comparison history. Do not overwrite A/B/C or earlier Artifact Desk evidence.

## Execution and evidence

1. Correct the Paper static study and capture EN/TR 1440 × 900 and 390 × 844 home, photograph-hidden/wordmark-hidden, and the two distinct branch outcomes. Record a candid comparison with the current study.
2. Integrate the corrected Paper treatment and decision behavior into the isolated interactive `dir=desk` prototype only. Preserve the existing editing, version, reviewer, and direct-record flows. The prototype must label synthetic data and simulated interactions.
3. Capture the final commit’s EN/TR home, editing, unsaved, saved, review, 320 px, 200% zoom, and focused-field/keyboard states. Check focus order, visible focus, labels, contrast, overflow, reduced motion, and branch-state continuity. Record physical-device and screen-reader gaps explicitly if unavailable.
4. Update [../PROGRESS.md](../PROGRESS.md) and [../VISUAL_REVIEW_LOG.md](../VISUAL_REVIEW_LOG.md) with source/evidence SHAs, tests, remaining weaknesses, and a direct owner review package. Passing smoke tests do not constitute visual approval.

**Acceptance for owner review:** A person can understand the task, Lucy’s uncertainty, both possible decisions, the exact changed fields, the unsaved state, and the next action without reading three identical emails or trusting an unseen change. Final visual baseline approval remains the owner’s explicit decision after the integrated evidence is inspected.
