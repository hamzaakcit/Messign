# Sprint 06 · Artifact Desk / Paper Folio review · 2026-12-21

## Decision status

Artifact Desk and Paper are selected directions. This Folio pass is the default **isolated prototype** at `?dir=desk`; `?dir=desk&craft=classic` preserves the prior Paper treatment for comparison. The founder has **not** approved the final visual baseline. Sprint 07, production UI, merge, and deployment remain paused.

## Visual reasoning

The first line and Lucy's note now share an `01` annotation. The email stays the primary artifact; the annotation and cobalt selected-line treatment identify the evidence Lucy can actually see. Lucy poses one unresolved choice, shows the exact bouquet and collection outcomes before a change, and does not claim catalog knowledge. The pale paper and lifted sheet create one working surface. On desktop, the unfinished records sit directly below the email, while Lucy's decision occupies the adjacent column. Photograph-hidden and wordmark-hidden views keep the same record identity, line selection, annotation, and decision hierarchy.

The editor uses the same annotation on the selected content and Lucy note. Its field and actions are grouped beside the artifact. The reviewer screen still leads with the audience expansion, shows the approved and changed versions side by side, and explains disabled Schedule and Send next to those controls. Approve remains separate from either execution action.

## What remains imperfect

- At 320 and 390 px the first home screen is dense. The bouquet proposal and its review action fit at the lower edge, while the collection alternative needs scrolling. The content is readable but the first frame has little breathing room.
- The photograph-hidden desk is more coherent than prior Paper, but its brand character is still restrained. The task and annotation language carries it; this is not a claim of a settled Messign identity.
- Desktop editing still has open paper beneath the right-side tools. Filling that area with decorative controls would add noise, so it remains a deliberate open question for owner review.
- The short 720 × 450 CSS-pixel viewport (DPR 2) requires scrolling to see Lucy's question. This is a reflow study, not native browser 200% zoom.
- The prototype uses synthetic content and simulated behavior. It does not prove persistence, tenant permissions, sending, publishing, actual provider calls, or catalog access. Screen reader, physical device and keyboard, native zoom, and participant validation remain open.

## Evidence and checks

Captures and raw bounds are in `captures/folio-default/` from source `16f5e097e7c4c89c95ddc156dd74572854d79ffb`. Playwright Chromium on CI rendered EN/TR desktop and mobile, photograph-hidden, editor, and review states with reduced motion and awaited fonts. The automated interaction walkthrough tests Review → Use (unsaved) → Save. `prototype-smoke.cjs` checks default Folio and the previous Paper comparison view.

| First frame | Current selected line | Lucy's question | Bouquet review action | Overflow |
| --- | ---: | ---: | ---: | --- |
| EN 390 × 844 | 442–506 px | 604–622 px | 807–843 px | none |
| TR 390 × 844 | 432–497 px | 595–612 px | 797–833 px | none |
| EN 320 × 844 | 428–492 px | 586–621 px | 804–840 px | none |
| TR 320 × 844 | 428–492 px | 586–621 px | 804–840 px | none |

The CI visual proof, Marketing smoke, production build, and CodeQL passed for the captured source. The full Type-check & test job was still running when this review was prepared; local prototype smoke passed. The 720 × 450 equivalent places the selected line at 399–447 px and Lucy's question at 545–562 px, below the first short viewport.

The capture job was temporary and was removed from the final PR after the original images were committed. The full [CI artifact](https://github.com/hamzaakcit/Messign/actions/runs/50800909154) expires; the 14 Folio PNGs and raw measurements remain with this review.

The inherited production audit gate still fails because two `xlsx` risk reviews expired on 2026-12-19. PR #163 is separate and unmerged. This visual PR does not alter audit policy.
