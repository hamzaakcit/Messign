# Sprint 06 — mobile context and density pass

**Status:** selected Artifact Desk / Paper prototype; no final visual baseline approval. Sprint 07, production UI, merge, and deployment remain paused.

## Decision

The miniature journey strip repeated information on the 320–390 px email Home and Edit screens. Home already offers the journey as a separate work item, and Edit retains the two source signals with inspectable notes. The strip is now omitted at mobile widths. On Review, the journey remains available on demand; opening its disclosure shows the five steps as a vertical list instead of five compressed columns. Desktop composition is unchanged.

## Measured effect

Same-source Chromium comparisons at 320 and 390 px, English and Turkish, compared the current CSS with the repeated strip temporarily restored. Home saves 131 px at 320 and 119 px at 390; Edit saves 148 px at 320 and 137 px at 390. All 12 Home/Edit/Review states had no horizontal overflow. Open Review shows five ordered steps in 238 px width at 320 and 308 px at 390. The full 320 px Review is still long because the version comparison, execution blockers, and email artifact remain visible.

The audit script and raw measurements are `mobile-context-check.cjs` and `captures/mobile-context/metrics.json`. Representative full-page EN/TR captures are in the same directory. The existing 24 email-state capture, 28 cross-work flow, 18 reflow/accessibility-tree, and 12 automated axe samples also passed after the change.

## Candid assessment

This removes duplicate miniature information without hiding the route: the journey is independently reachable on Home, signals remain inspectable in Edit, and the exact unchanged route is disclosed in Review. The Home journey link still sits below the first 844 px viewport at 320 and 390; the primary email decision remains in the first screen. Review still has a tall stack of version, permissions, preview, and related work. The imagery is fictional, and no participant, native screen-reader, physical-device, or actual tenant workflow was tested. Those gates remain open.
