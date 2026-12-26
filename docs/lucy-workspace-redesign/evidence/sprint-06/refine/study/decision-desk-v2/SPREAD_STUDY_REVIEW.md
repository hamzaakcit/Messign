# Sprint 06 · Working Folio composition study

**Status:** Artifact Desk and Paper remain founder-selected. This is a new, isolated `craft=spread` comparison of the Dossier working study. It is **not** the final visual baseline, Sprint 07 authorization, production UI, or approval to merge PR #162.

## Design question

Can the email itself and Lucy's decision read as one working object without making a photograph, a chat transcript, or a stack of cards the protagonist?

At desktop width, the task identity and Resume action form one short heading. The email sits on the left page of a shared paper surface, and Lucy's evidence, uncertainty, exact proposed sentence, and Review action sit on the right. Customer and journey records follow beneath the decision. The selected line, proposal, and primary action fit in the first 1440 × 900 view. At 768 px, the heading reflows into two compact columns. At 390 and 320 px, the existing selected-line focus remains ahead of the full email; evidence text gains a little size. DOM and visual order agree: task, selected artifact, full draft, supporting records.

The earlier Dossier remains available without `craft=spread`. The synthetic task, content, image, and interaction contract are identical, making this a composition comparison rather than a new feature or product claim.

## Behavioral correction

A direct `state=review` URL with no saved session draft previously rendered a false “draft v2 saved” comparison. The study now returns that request to Home. Review captures are generated only after Use suggested line → Save draft version. The comparison then shows the original v1 line against the saved v2 line. A proposed line stays editable and unsaved until Save. The simulated exit decision, source inspector, and blocked external actions remain in place.

## Evidence

Source blobs used for rendering: `app.js` `ea81177d1c4833b12a214843b0bab198ff9f05ac`; `style.css` `d044d5d661f8479f329583748f33ffae07d77c21`. The capture script and `metrics.json` are alongside selected originals in `captures/spread/`. Local Chromium 158 rendered EN/TR at 1440 × 900, 768 × 900, 390 × 844, 320 × 844, and 720 × 450 reflow equivalence.

| View | English | Türkçe |
| --- | --- | --- |
| Desktop Home | [EN](captures/spread/spread-en-home-desktop.png) | [TR](captures/spread/spread-tr-home-desktop.png) |
| Tablet Home, 768 | [EN](captures/spread/spread-en-home-tablet.png) | [TR](captures/spread/spread-tr-home-tablet.png) |
| Mobile Home, 390 | [EN](captures/spread/spread-en-home-mobile.png) | [TR](captures/spread/spread-tr-home-mobile.png) |
| Narrow Home, 320 | [EN](captures/spread/spread-en-home-narrow.png) | [TR](captures/spread/spread-tr-home-narrow.png) |
| Photograph and wordmark hidden | [EN](captures/spread/spread-en-plain-desktop.png) | [TR](captures/spread/spread-tr-plain-desktop.png) |
| Selected-line editor | [EN](captures/spread/spread-en-edit-desktop.png) | [TR](captures/spread/spread-tr-edit-desktop.png) |
| Mobile editor | [EN](captures/spread/spread-en-edit-mobile.png) | [TR](captures/spread/spread-tr-edit-mobile.png) |
| Saved v1 → v2 review | [EN](captures/spread/spread-en-review-desktop.png) | [TR](captures/spread/spread-tr-review-desktop.png) |
| Mobile review | [EN](captures/spread/spread-en-review-mobile.png) | [TR](captures/spread/spread-tr-review-mobile.png) |
| Saved Home, 320 | [EN](captures/spread/spread-en-saved-home-narrow.png) | [TR](captures/spread/spread-tr-saved-home-narrow.png) |
| 720 × 450 reflow | [EN](captures/spread/spread-en-home-720x450.png) | [TR](captures/spread/spread-tr-home-720x450.png) |

The local capture ran 24 main states and additional plain, saved, and short-viewport states. [Raw viewport measurements](captures/spread/metrics.json) accompany 22 selected original PNGs. No measured horizontal overflow. The selected line, exact proposed line, and Review action fit in all four 390/320 first views. The existing Dossier capture script also passed 36 states and its unsaved-exit/source-inspection checks. [Axe-core results](captures/spread/axe-results.json) report no automated WCAG 2.0/2.1 A/AA violations across EN/TR Home, Edit, and Review at 1440 and 320 after evidence-label contrast was corrected. That is not a screen-reader result.

## Critical visual judgment

The shared page makes the selected copy and Lucy's reasoning easier to compare at desktop width than the prior three-column Dossier. It feels more like working on an email with an attached decision than looking at independent dashboard cards. At 768 px the two halves are still narrow, though the selected copy and proposal remain readable. Mobile keeps the improved focused excerpt but repeats that line in the full email below. Photograph-hidden Home remains deliberately quiet; the study has not established a unique Messign identity without the brand mark. The task title and image are fictional, and the campaign image has not been cleared for publication.

The current test environment did not run native 200% browser zoom, a screen reader, physical touch/keyboard, cross-browser checks, or participant comprehension. The 720 × 450 frame is a reflow approximation only. The prototype uses session storage, not durable tenant data. It does not verify real AI generation, authorization, approval, scheduling, sending, or provider behavior.

**Recommendation:** Keep this as a stronger composition candidate for owner critique alongside the prior Dossier. Do not promote it to the final visual baseline on the strength of layout and automated checks alone. The next gate is owner visual critique of the complete EN/TR flow, followed by native zoom, assistive technology, physical-device, and comprehension evidence before final Sprint 06 acceptance.

## Working Folio artifact access pass · 2026-12-26

The earlier critique above describes the first spread source. [The new source-matched disclosure review](./DISCLOSURE_REVIEW.md) records the follow-up. On mobile, the complete email is an optional native disclosure after the visible selected line and Lucy decision; desktop keeps the full email visible. The photograph-hidden desktop page uses the title and selected line as the anchor. EN/TR original frames, raw metrics, and axe results are in [captures/disclosure/](./captures/disclosure/). This remains a comparison candidate, not a final visual baseline.

## Workbench and version-review follow-up · 2026-12-26

[Source-matched critical review](./WORKBENCH_REVIEW.md) and [EN/TR original frames](./captures/workbench/) cover a wider edit surface and comparison-first review. The previous study's visual critique remains history. This is still a Sprint 06 candidate, not a final baseline or Sprint 07 authorization.
