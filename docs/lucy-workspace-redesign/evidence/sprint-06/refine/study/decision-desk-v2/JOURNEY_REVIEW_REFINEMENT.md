# Sprint 06 · Journey review density and decision order

**Status:** Artifact Desk / Paper stays selected. This is an isolated refinement of the synthetic journey work study. It is not final visual baseline approval, production UI, Sprint 07 authorization, or approval to merge PR #162.

## What changed

The first 320 px review placed the complete journey map between the 24 → 48 hour version comparison and the blocked approval/activation controls. The map is valuable context but repeated the selected wait already shown in the comparison and made the decision page unnecessarily long.

Review now presents the active and saved values, unchanged fields, and distinct reasons beside disabled Approve and Activate controls in that order. The complete map follows in a native `<details>` disclosure, collapsed by default at 760 px and below and visible by default on wider screens. The summary is localized. Enter opens and closes the map without changing the saved draft or active v1. Source notes remain below. Home and edit retain the same artifact grammar and behavior.

## Source and evidence

Source Git blobs: `journey.js` `99d924c0696bf9d8b3193f08875630e25a36f6b4`, `journey.css` `41e231ce53362f1dadb1cdcf37ae5de69b47aaba`, `capture-journey.cjs` `7bb25cf041615c912aa7838224f2d6b09ffb5e9d`. The selected original EN/TR captures, raw measurements and axe output are in `captures/journey-review/`, rendered from this source. The prior `captures/journey/` files remain comparison history.

| View | English | Türkçe |
| --- | --- | --- |
| Desktop review · 1440 × 900 | [EN](captures/journey-review/journey-en-review-desktop.png) | [TR](captures/journey-review/journey-tr-review-desktop.png) |
| Narrow review · 320 × 844 | [EN](captures/journey-review/journey-en-review-narrow.png) | [TR](captures/journey-review/journey-tr-review-narrow.png) |
| Narrow review with map open | [EN](captures/journey-review/journey-en-review-map-open-narrow.png) | [TR](captures/journey-review/journey-tr-review-map-open-narrow.png) |
| Short reflow equivalent · 720 × 450 | [EN](captures/journey-review/journey-en-review-720x450.png) | [TR](captures/journey-review/journey-tr-review-720x450.png) |

The capture exercised 32 EN/TR Home/Edit/Review and saved-return states at 1440, 768, 390 and 320, plus 720 × 450 reflow equivalents. It asserted that review has a closed map at mobile widths, an open map on desktop, separate blocked reasons, the comparison and controls ahead of the optional map, no horizontal overflow, and Enter to open and close the map. The keyboard timing choice, unsaved exit, direct URL guards and email cross-links still passed. Twelve EN/TR automated WCAG A/AA states returned no axe violations. This is not native browser zoom, screen-reader, physical-device, cross-browser or participant evidence.

## Critical judgment

The 320 px default review is clearer: the user sees what changed and why execution is unavailable before optional journey detail. The full map is still one keyboard action away. The disabled controls are deliberately visible with their reasons; the prototype cannot perform approval or activation. The mobile page remains longer than a single viewport, and this is appropriate for a consequential version comparison. The English/Turkish copy and the 24/48-hour fixture remain synthetic. The design is more compact, but the distinctiveness of the Paper grammar and comprehension of the approval boundary still need independent review.

**Decision:** Retain as a stronger Sprint 06 working study, with final visual acceptance open. Do not infer live journey behavior from the prototype.
