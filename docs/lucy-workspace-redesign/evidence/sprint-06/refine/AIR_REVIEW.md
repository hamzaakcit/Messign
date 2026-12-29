# Sprint 06 · Artifact Desk / Paper mobile refinement · 2026-12-21

## Status

Artifact Desk and Paper remain selected. The more open mobile treatment is the current isolated `dir=desk` prototype at source `13c366cd72948dff5dc48662231b3ab30c8250f1`. Earlier Folio is available at `craft=folio`, and pre-Folio Paper at `craft=classic`. No final visual baseline approval, Sprint 07 authorization, production UI change, merge, or deployment is implied.

## What changed

On mobile, the three direct record destinations use a quiet text rail rather than three framed buttons. Start a task remains secondary and is visibly underlined. The photograph has slightly more height than the prior Folio, and Lucy's short line states the observed conflict in plain language. The exact proposed bouquet sentence and unchanged button remain visible before Review. The full desktop artifact, Lucy decision, editor, and reviewer comparison keep the prior Folio composition.

A first mobile attempt gave too much space between Lucy's evidence and the offer options; it was rejected after rendering. The final pass removes that gap and adjusts the photograph height so the review action is not cut at the 844 px edge.

## Fresh rendered evidence

The `captures/air-default/` directory contains source-matched EN/TR first screens at 390 × 844 and 320 × 844, photograph/wordmark-hidden 390 × 844, earlier Folio comparisons from the same source, and raw viewport measurements. Playwright Chromium used reduced motion and awaited fonts. The interaction run verifies that Review does not apply, Use is unsaved, and Save clears unsaved in this synthetic prototype.

| First screen | Selected line | Lucy question | Bouquet review action | Horizontal overflow |
| --- | ---: | ---: | ---: | --- |
| EN 390 × 844 | 456–520 px | 624–642 px | 806–842 px | none |
| TR 390 × 844 | 446–511 px | 615–632 px | 797–833 px | none |
| EN 320 × 844 | 442–506 px | 606–641 px | 803–839 px | none |
| TR 320 × 844 | 442–506 px | 606–641 px | 803–839 px | none |

At 720 × 450 CSS pixels, the current line ends at 464 px and Lucy's question starts at 568 px. This is a short-viewport reflow study at DPR 2, not native 200% browser zoom.

## Candid assessment

The mobile first screen is calmer in control styling and retains a more legible piece of the campaign photograph. It still contains a task, direct records, context, an email excerpt, Lucy's question, and a proposed change in 844 px; the result is compact and text-heavy. The collection alternative requires scrolling. Photograph-hidden Paper has a coherent hierarchy but remains restrained as a brand signature. Do not claim the final visual bar is met solely because the first action fits.

The preview uses fictional Lilyana data and simulated interaction. It does not prove tenant persistence, real approval enforcement, sending, provider integration, or catalog access. Native zoom, screen reader, physical keyboard/device, and independent participant comprehension remain untested.

Local prototype smoke passed. CI visual proof, Marketing smoke, production build, and CodeQL passed on the source; the full Type-check & test job was still running when this review was prepared. Security checks continue to fail on the inherited expired `xlsx` accepted-risk reviews. The temporary visual proof workflow was restored to the base version after preserving the source-matched captures.
