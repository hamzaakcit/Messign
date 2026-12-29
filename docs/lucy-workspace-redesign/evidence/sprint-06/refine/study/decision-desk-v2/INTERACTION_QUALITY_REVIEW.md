# Sprint 06 interaction quality pass · internal review

**2026-12-25 · Source `045afcaec05120267f18be023366a2bcb0deaa2a` · Artifact Desk + Paper remain selected. Final visual baseline: OPEN.**

[Source-matched headless capture](https://github.com/hamzaakcit/Messign/actions/runs/51827746910) passed. It covers the existing EN/TR home, editor, review, photograph-hidden and source-inspector states, plus unsaved exit at 1440, 390 and 320, and 720 × 450 reflow-equivalent home/edit states. Representative originals are in [captures/quality/](./captures/quality/). The full CI artifact is temporary and the repository is private.

## Interaction finding and correction

Before this pass, changing the selected line and choosing Back to Lucy silently discarded the unsaved edit. The isolated prototype now presents an explicit choice: Continue editing or Discard edit and return to Lucy. Escape closes the dialog and returns focus to Back. The dialog traps Tab within its two actions and makes the underlying page inert while open. Discard returns to the last saved draft, or the original when no version was saved. Save activates only when the field differs from the persisted line. An unchanged field cannot produce a new simulated version.

The visual dialog uses the same paper, ink and cobalt decision language. It names the consequence clearly in English and Turkish. The workflow still uses local session storage and does not prove durable production persistence.

## Narrow layout and keyboard check

At 720 × 450, previously the two-column layout put the selected line beyond the first view. The responsive breakpoint now makes it a single-column selected-artifact surface. Both languages show Resume, the email heading and the current selected line within the 450 px frame. The proposed line follows by scrolling. The editor field is keyboard reachable; no horizontal overflow was measured. This is a **viewport-equivalence check**, not native browser 200% zoom.

The capture also checked that unsaved exit opens, initial focus moves into the dialog, Tab stays inside, Escape restores focus, Discard does not leak the unsaved line onto home, source panels close with Escape and restore focus, and Approve/Schedule/Send remain disabled in simulated review. JavaScript syntax checks passed locally.

## Visual assessment and remaining limits

The mobile first view is clearer than the prior Dossier revision, and the exit decision protects a real user expectation. At 320 px, evidence text and status labels are still small; the full email repeats the selected-line detail lower in the scroll. The generated Still Objects image is fictional and needs rights/provenance review. The source sheet is a synthetic reconstruction, not a live tenant record. Real persistence, role authorization, approval, schedule and send gates remain unverified.

Native zoom, physical keyboard and touch, screen reader, cross-browser rendering, participant comprehension and independent editorial review remain open. CI on this PR has separate repository-wide security/CodeQL issues tracked in [PRIVATE_REPO_REVIEW.md](../decision-desk/PRIVATE_REPO_REVIEW.md); the capture result is not a claim that all PR checks are green.

**Recommendation:** Retain this as a stronger Sprint 06 working candidate. Do not approve a final visual baseline or start Sprint 07 based on headless checks alone. The next review should examine this complete EN/TR flow on a physical device and with a screen reader, then make an owner visual decision. Production UI, merge and deployment remain paused.
