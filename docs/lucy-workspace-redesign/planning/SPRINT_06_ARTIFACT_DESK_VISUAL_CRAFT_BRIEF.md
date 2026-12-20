# Sprint 06 · Artifact Desk visual craft pass

**Status:** Design and implementation brief for the isolated prototype. No visual direction is selected. Sprint 07 and production application work remain paused.

**Source baseline:** `review/lucy-sprint06-continuity-20261220` at `4e8a37a595d88ee850897c4c8f2913fdb7fad288`. Recheck the branch head before editing. Preserve A, B, and C as review history. Develop one focused evolution of A for comparison; this is a candidate, not founder selection.

## Why this pass exists

The owner-supplied continuity captures are from `9c691e91`, not the current branch. They cover A and C in EN/TR at 1440 × 900 and 390 × 844, including first screen, selected block, review, and full mobile review. The screenshot ZIP was inspected on 2026-12-20. Later commits removed C's repeated mobile title/insight (`d207d21e`) and corrected saved-versus-unsaved labels (`4e8a37a`), but those changes have **no new visual capture**. Do not file the older duplicate as a current visual defect or claim it is visually fixed.

A gives the clearest returning-user task, draft state, Lucy advice, resume action, and direct Customers/Journeys/Campaigns access. C gets the mobile artifact onto the first screen and exposes the selected first line above its edit tray. A's mobile selected-block capture covers part of the chosen line with the tray. Both directions still derive much of their premium feeling from Lilyana's campaign photograph; remove the photograph mentally and the workspace looks like a basic prototype. C's desktop artifact sits in an oversized empty field. The mobile review places Approve after both previews, which is appropriate; its main decision is buried in paragraphs and two long email renders.

## Candidate experience

Build a refined **Artifact Desk** candidate. Use A's task and navigation structure. Carry over C's strongest behavior: immediate artifact visibility on mobile and an edit mode that keeps the selected block visible. Do not paste C's whole conversation pane into A. Keep Lucy's reason and proposed line attached to the email under discussion.

The candidate should be recognizable as Messign when Lilyana's artwork and wordmark are hidden. Visual richness must come from the work itself: the email, its selected block, Lucy's specific decision, work status, and version comparison. Use restrained Messign cobalt as a functional accent and keep Lilyana's green inside the fictional email. Build a coherent rhythm of type, spacing, surfaces, borders, focus, and button states. Avoid generic chat bubbles, card stacking, large blank beige stages, excessive gradients, ornamental motion, and a marketing-page hero.

### Home · first screen

At 1440 × 900, show the unfinished EM-204 work, draft/version, four inspectable context values, primary Resume action, email preview, Lucy's precise mismatch and suggested replacement, plus direct record access and the other unfinished work. Create a deliberate relationship between preview and Lucy note; the suggested action belongs immediately beside its reason rather than at the bottom of a tall panel. Reduce blank canvas around the 560 px email without shrinking the readable artifact. Make secondary navigation quiet but unmistakably reachable.

At 390 × 844, keep the task identity, Resume, context, email, and a compact Lucy insight in a natural scroll. Preserve the no-duplicate correction already in C's source. Treat 320 px Turkish as a first-class composition rather than a scaled desktop crop. Do not obscure the first-line content for the sake of a fixed call to action.

### Editing · selected block

Selection must stay visually connected to the precise field being edited. A's first-line selection is partly hidden beneath the fixed tray at 390 × 844; fix the actual geometry. Prefer a focused edit state with a compact task header, inspectable context, and enough visible artifact above the tray. The tray must have a clear field title, editable value, image choice when relevant, Preview and Save, and a route back to Lucy. Its inner content can scroll, but selecting or typing must not put the active text behind the tray or on-screen keyboard. Check both iOS-like and Android-like virtual-keyboard behavior where possible; if unavailable, disclose that limit. Preserve combined copy + image edits, URL-based prototype continuity, and the distinction between unsaved changes and a saved version. Query-string state is only simulated prototype persistence.

### Review · decision first

The first review statement should name the material risk: **audience expands from returning customers to all customers**. Beneath it, compactly list the other changed fields (photograph, headline, first line, button, footer) and state that v3's approval does not cover v4. Keep prior and current email previews inspectable and labeled with the same EM-204 identity. Side-by-side comparison is appropriate on desktop; stacked mobile previews are acceptable if the key change is visible before them and the user can locate the differences without rereading both entire emails. Approval remains below the comparison. Approve and Decline belong only to the simulated reviewer perspective; Schedule and Send remain disabled with readable reasons. Opening review, approving a draft, scheduling, and sending must never share a visual state or wording.

## Deliverables in the isolated gallery

1. Editable source for the new candidate, preserving the old A/B/C comparison and source history. If the existing `dir=a` is evolved, preserve a copy of its prior source or a reproducible branch/commit comparison.
2. Fresh browser renders from the **new final commit**, not from `9c691e91`: EN/TR at 1440 × 900, 1280 × 800, 768 × 1024, 390 × 844, and 320 px width for Home, selected first line, and review. Include full-page mobile review and one browser view with the text field focused/keyboard raised where possible.
3. Close-ups of the visual grammar without Lilyana imagery: navigation, Lucy decision, context, controls, selected block, and review status. Explain why this reads as Messign.
4. Side-by-side comparisons against the supplied 9c A and C captures, with a candid critique of what improved and what remains weak. Specify exact commit SHA and capture conditions.
5. Update `REVIEW_NOTES.md`, `PROGRESS.md`, and `VISUAL_REVIEW_LOG.md` with evidence links and **no owner selection**. Do not mark Sprint 07 started.

## Acceptance checks before presenting to the owner

- In both languages, the first screen communicates the unfinished task, the artifact, Lucy's contribution, and the next action without relying on Lilyana's image alone.
- The selected first line stays visible above the mobile tray at 390 px and 320 px; active input remains usable with a virtual keyboard. No horizontal overflow or hidden primary control.
- EN/TR labels are complete and readable at the specified viewports and 200% zoom. Focus order, visible focus, semantic labels, and keyboard navigation are verified. Text contrast is at least 4.5:1 in representative pairs. Record any untested physical-device or screen-reader condition.
- Review exposes the audience expansion before the previews and keeps Approve after comparison. Role, status, and disabled execution reasons are understandable without color.
- Existing A/C source smoke flow still passes: copy + image continuity, editable button, saved/unsaved state, same-record version trail, author/reviewer separation, direct record access, escaped input. A passing smoke test is not visual approval.
- No production route, schema, provider, public website, tenant record, paid generation, send, publish, or deployment is changed. Use fictional Lilyana data. Do not create a fake claim that this is a live Lucy capability.

This pass is ready for a new **owner visual review** after the actual renders are inspected. Founder selection remains an explicit later decision.
