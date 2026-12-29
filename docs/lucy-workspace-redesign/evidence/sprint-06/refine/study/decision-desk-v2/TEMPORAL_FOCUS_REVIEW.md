# Sprint 06 · Temporal focus study · 2026-12-26

**Status:** Artifact Desk / Paper remains selected; the final visual baseline is open. This changes only the isolated synthetic journey prototype, not a tenant journey or production UI. Sprint 07, merge and deployment remain paused.

## Design decision

The journey map's selected wait had unused vertical space and the possible 48-hour choice lived only in Lucy's note. At desktop widths above 1000 px, the same selected step now shows `24 hours` as its current value and `POSSIBLE DRAFT WAIT · 48 hours` as a subordinate possibility. The Turkish labels are localized. This is a possibility, not a selected or saved change. It does not claim that 48 hours performs better. Lucy's uncertainty and the explicit editor remain beside it.

On smaller widths, the subordinate marker is hidden and Lucy's existing sentence carries the 48-hour alternative. The 320 px opening frame retains the task, selected current wait and question. Once a simulated v2 is saved, the Home map shows 48 hours without proposing 48 again. The editor continues to require the user to choose and save; active v1 remains at 24 hours.

## Evidence

| View | Before | After |
| --- | --- | --- |
| EN desktop 1440 × 900 | [before](captures/temporal/before-en-desktop.png) | [after](captures/temporal/after-en-desktop.png) |
| TR desktop 1440 × 900 | [before](captures/temporal/before-tr-desktop.png) | [after](captures/temporal/after-tr-desktop.png) |

[EN 320 × 844](captures/temporal/after-en-narrow.png) · [TR 320 × 844](captures/temporal/after-tr-narrow.png) · [measured bounds](captures/temporal/metrics.json) · [axe results](captures/temporal/axe-results.json)

The capture walkthrough passed 32 EN/TR states at 1440, 768, 390 and 320, including 24 → 48 → 24 → 48, save, review, direct URL guards and cross-work return. It additionally asserts that the possible option appears on unsaved desktop Home and does not persist as a redundant proposal on saved Home. The 12 automated axe samples reported no WCAG A/AA violations. These do not establish screen-reader or actual user comprehension.

Source blobs: `journey.js` `2460d393e31a559a63d5af9b0d048be20a5c3499`, `journey.css` `e5de812a2f165d004940e2fecdf17ba22f3bb2f6`, `capture-journey.cjs` `d91bb9a8e84ded46b941070234b9d5f2549b86ed`. Before frames are from the previous quality pass; after frames are from these source files.

## Critical assessment

The added comparison makes the selected step behave more like an inspectable decision, and puts useful information into previously empty map space. It also raises a possible misunderstanding: a blue 48-hour value inside the selected block might be read as already chosen despite the `POSSIBLE DRAFT WAIT` label. This needs an independent comprehension check. The desktop route still resembles a polished diagram more than a verified product surface; no production journey canvas, tenant-safe save, permissions, or activation was exercised. Native 200% zoom, physical device, screen reader, and participant research remain open. **This pass is not final visual approval.**
