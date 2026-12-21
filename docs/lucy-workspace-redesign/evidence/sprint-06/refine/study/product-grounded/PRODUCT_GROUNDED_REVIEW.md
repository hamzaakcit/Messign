# Product-grounded composition review · Sprint 06

**Date:** 2026-12-21  
**Status:** Internal study reviewed; **none of Ledger, Stage, or Folio passes the final visual baseline**. Artifact Desk and Paper remain the selected direction and treatment. No new founder decision is inferred. Sprint 07 remains blocked.

## Source and evidence

Source commit: `88be573640639daa72ef0635c01db17548e9e94b`. GitHub Actions run [50866474024](https://github.com/hamzaakcit/Messign/actions/runs/50866474024) succeeded and generated 67 EN/TR screenshots and metrics; the representative original PNGs below are preserved in this directory. The capture script is `capture.cjs`, and the study is `study.html` with `study.css`. The CI artifact expires; these committed PNGs are durable evidence.

| Study | Home | What the first screen shows | Decision |
| --- | --- | --- | --- |
| Ledger | [EN desktop](./captures/ledger-en-home-desktop.png) | Email and Lucy in separate tall columns; Lucy panel extends below the viewport | Reject: the decision feels detached from the selected sentence |
| Stage | [EN desktop](./captures/stage-en-home-desktop.png) | Larger email artifact, but Lucy's decision starts below the 900 px first screen | Reject: the reason to use Lucy arrives too late |
| Folio | [EN desktop](./captures/folio-en-home-desktop.png) · [TR desktop](./captures/folio-tr-home-desktop.png) | Email and Lucy share a paper field with the selected sentence | Closest composition, but **reject as final baseline**: a static campaign display still dominates the workspace |

Folio detail: [EN 320](./captures/folio-en-home-narrow.png) · [TR 320](./captures/folio-tr-home-narrow.png) · [photograph and wordmark hidden](./captures/folio-en-plain-desktop.png) · [editor](./captures/folio-en-edit-desktop.png) · [review](./captures/folio-en-review-desktop.png).

## Product truth preserved in the study

The tenant audit establishes an Email Studio empty state, consent and sandbox message records, and an active cart journey version. The email, Still Objects brand, campaign copy, Lucy thread, and journey version 2 are **synthetic**. Lucy says a scarcity phrase has no attached inventory source and explicitly declines a conversion prediction. The current line remains until the user uses the proposal; use does not save. A new version must be saved and reviewed. The active journey version stays untouched. Schedule and Send remain blocked with reasons. No provider, generation, persistence, approval enforcement, or real tenant action was exercised.

## Measured and visual limits

- Playwright Chromium captured 1440 × 900, 390 × 844, and 320 × 844 in both languages for home, edit, and review. It asserted no horizontal overflow and exercised Use → Save → Review without allowing approval. The run passed. These are emulated viewports.
- In Folio EN at 320, the proposed line fits at roughly y=732–803, but the proposal action is at or below the 844 px fold. In Turkish it fits at y=719–790, with the action also crowded. The first screen feels compressed.
- The photograph-hidden Folio reveals a large vacant email surface. The identity does not stand on its own without a campaign image. Desktop editing and review are orderly but still resemble a static presentation rather than a high-craft working tool.
- The illustration is original CSS, not a sanitized product artifact or a finished creative asset. It does not meet the intended visual richness.
- Native 200% browser zoom, screen reader, physical device/keyboard, and participant comprehension were not tested. No claim of accessibility or real product readiness follows from CI.

## Decision and next creative pass

Do **not** integrate any of these three treatments into the main Artifact Desk prototype and do not ask the founder to approve Folio as the final baseline. Retain them as negative and comparative evidence. The next pass should start from a *real task transition*: return to unfinished work → inspect a tenant record and its evidence → make one bounded Lucy decision → edit the artifact in place → save a new version → inspect the review diff. The first screen must make that progression legible through the artifact and its state, with a distinct Messign visual language that survives photograph removal. Produce a truly different composition and visual asset system, then review EN/TR desktop and mobile, no-photo, editor, review, and zoom before presenting it for owner selection.

The selected Artifact Desk / Paper direction stays in force. This internal rejection is not a change to the 91-capability scope, Sprint 00–14 roadmap, or founder decisions. Production UI, data, routes, PR merge, and deployment are untouched.
