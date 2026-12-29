# Sprint 06 · Working Folio artifact access pass

**Status:** Artifact Desk and Paper remain founder-selected. `craft=spread` remains an isolated composition study. This pass is not the final visual baseline, Sprint 07 authorization, a production UI change, or approval to merge PR #162.

## What changed

- The mobile selected-line excerpt and Lucy decision remain visible together. The full email now follows as a native, keyboard-operable disclosure labeled “Full email preview” / “Tam e-posta önizlemesi,” collapsed by default at 760 px and below. Opening it reveals the complete draft in place. Desktop retains the full email in the shared two-page folio. This removes the repeated selected line from the default mobile reading path without hiding the artifact permanently.
- Without the campaign photograph or wordmark, the desktop email title and selected line take the visual weight of the left page. The cobalt line selection remains aligned with Lucy's decision on the right. This is a typographic composition change, not another decorative image.
- The earlier Dossier remains available without `craft=spread`. The task, synthetic data, save boundary, blocked execution actions, and direct record inspection are unchanged.

## Evidence and behavior

Original EN/TR captures are in `captures/disclosure/`. They were rendered locally from this source, not reused from `captures/spread/`. The chosen review set covers Home at 1440, 390 and 320, the open full-email state at 390 and 320, and the photograph/wordmark-hidden 1440 screen. The raw `metrics.json` and `axe-results.json` record the broader run.

The capture script exercised 24 Home/Edit/Review states across EN/TR and 1440 × 900, 768 × 900, 390 × 844, and 320 × 844. At both mobile widths, the disclosure started closed; Enter opened it to show the selected line inside the complete email, and Enter closed it again. Desktop and tablet showed the complete email with the summary hidden. The selected excerpt, exact proposed sentence, and Review action remained inside the first mobile viewport. The 720 × 450 reflow equivalent kept the selected line visible. No horizontal overflow was measured.

Axe-core found no automated WCAG 2.0/2.1 A/AA violations in EN/TR Home, Edit, and Review at 1440 and 320. Native details/summary provides keyboard semantics, but an actual screen reader has not been used. Native browser 200% zoom, physical device keyboard/touch, cross-browser disclosure behavior, and participant comprehension remain open. The 720 × 450 view is a reflow approximation only.

## Critical visual assessment

The default mobile path is less repetitive: the customer sees the selected copy, Lucy's specific concern, and exact replacement before choosing to inspect the whole email. The open state is still a long page, but now by user choice. The photograph-hidden desktop page has a clearer artifact hierarchy and less empty paper, though its expression remains restrained. The product-specific character is carried by the selected content, attached evidence limits, record identity, and review boundaries; it still needs owner judgment and user comprehension evidence before it can be called a final Messign identity.

The synthetic Still Objects photograph and copy do not establish real tenant content, and the image has no publication clearance. The prototype uses session storage, not durable tenant data. Nothing here verifies AI generation, authorization, approval, scheduling, sending, or provider behavior.

**Recommendation:** Keep this as the current Working Folio comparison for owner critique. Do not promote it to the final visual baseline from automated checks alone. Sprint 07 remains paused.
