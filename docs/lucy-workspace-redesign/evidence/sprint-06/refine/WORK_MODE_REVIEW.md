# Sprint 06 · Paper source review · 2026-12-21

## Status and provenance

- Artifact Desk remains the selected direction; Paper remains the selected treatment. Neither is a final visual baseline approval.
- PR #162 is an isolated prototype. The captured source is `c6be524ef7966f02c0e76444a4d4370505460be7`. The 21 selected original PNGs and the raw measurements are in `captures/work-mode-c6be/`. The complete 25-view CI artifact is on [run 50702574534](https://github.com/hamzaakcit/Messign/actions/runs/50702574534) for its seven-day retention period.
- The capture used Playwright Chromium on Ubuntu 24.04, reduced motion, local `file:` prototype assets, and waited for `document.fonts.ready` or six seconds. Content is synthetic. There was no authenticated tenant or provider call.
- The short-viewport studies use 720 × 450 CSS pixels at DPR 2 as a **layout equivalent**, not native browser 200% zoom. The keyboard frame is a 320 × 480 viewport with a focused field, not an operating-system keyboard.

## What changed after the earlier source-only follow-up

- The mobile prototype disclaimer takes one line. The full disclaimer remains on desktop. This is review chrome, not the intended product header.
- EN/TR bouquet preview keeps the unchanged button text on one line at mobile widths. The exact replacement first line remains visible before any action. The secondary review action follows the preview.
- A short viewport opens the selected editing state with the selected current line at the top of the view, followed by the proposed line and Use/Keep actions. The script no longer automatically moves a review away from the selection toward the tools or fights manual scrolling on `visualViewport.scroll`.
- Desktop editing gives the photographed email more room and uses the same working surface beneath it. It still leaves substantial quiet space beneath the tools.
- The two decision paths, material edit review, permissions, version distinction, and direct record routes remain prototype behavior. The work did not alter production application code.

## Measured first-frame evidence

| Frame | Selected current line | Lucy question | Bouquet review action | Horizontal overflow |
| --- | ---: | ---: | ---: | --- |
| EN 390 × 844 | 442–506 px | 604–622 px | 807–843 px | None |
| TR 390 × 844 | 432–497 px | 595–612 px | 797–833 px | None |
| EN 320 × 844 | 428–492 px | 586–621 px | 804–840 px | None |
| TR 320 × 844 | 428–492 px | 586–621 px | 804–840 px | None |

The current email button, exact bouquet sentence, and review action also fit in those four frames. The *collection* outcome is lower in the natural scroll (its review action starts after 1020 px). At 720 × 450, home still places Lucy's question below the first viewport. Opening bouquet review focuses the selected line at 16–73 px and shows the exact proposed sentence and Use/Keep actions in that short viewport. Users can scroll back to the email context. The simulated 320 × 480 focused field shows the selected line at 83–160 px, the field at 308–367 px, and actions at 377–437 px.

The interaction walkthrough confirmed that Review does not apply a change, Use leaves an unsaved draft, and Save clears the unsaved state. `node prototype-smoke.cjs` passed locally. The visual proof job, marketing smoke, production build, and client/server type checks passed on the captured source. The full unit-test job failed one client test: `localizedRoutes.test.tsx` expected `noindex` on an unknown English route and received `undefined` (1 failed, 1,221 passed). Server tests passed 2,875 with 10 skipped; SDK tests passed 117. This PR did not change public-site application or test code. Whether the client failure is a baseline defect or transient remains unverified.

## Design critique and open gate

The paper desk now connects the artifact and Lucy's exact decision more clearly. The selected line, evidence limit, two possible copy outcomes, and separate Save action are understandable. The 320 and 390 first screens are nevertheless very dense, with the bouquet review action at the lower edge. The photograph-hidden view is still quiet and has limited brand character. The desktop editor still has unused area below the right-side tools. The zoom-equivalent home requires scrolling to reach Lucy; a true browser 200% zoom pass has not been performed. Screen-reader, physical-keyboard, physical-device, and independent participant checks remain open.

**Recommendation:** keep Sprint 06 open. Review these exact renders as an improvement to Paper, without recording a final visual baseline or starting Sprint 07. Decide whether the first-screen density and photograph-free identity meet the owner's quality bar before further design work.

Security checks fail on the two inherited expired `xlsx` reviews `GHSA-4r6h-8v6p-xvw6` and `GHSA-5pgg-2g8v-p4x9`, both with `reviewBy` 2026-12-19 on the PR base. This prototype did not change the audit policy. The separate draft PR #163 remains unmerged.

## Captured frames in `captures/work-mode-c6be/`

- EN/TR home: 1440 × 900, 390 × 844, 320 × 844; EN/TR full mobile pages.
- EN/TR photograph/wordmark-hidden mobile home.
- EN/TR bouquet review and collection review at 390 × 844.
- EN/TR desktop editing at 1440 × 900.
- EN/TR 720 × 450 home and selected review (DPR 2 layout equivalent).
- TR 320 × 480 focused-field simulation.
- `measurements.json` holds raw viewport and element bounds; the capture script is `capture-paper.cjs`.
