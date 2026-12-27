# Sprint 06 — Artifact Desk state-system review

**Status:** selected Artifact Desk / Paper direction; final visual baseline open. This is an isolated prototype study, not tenant runtime, a permission implementation, or Sprint 07.

## Purpose and scope

The email and journey studies previously demonstrated work in progress and review. The visual evidence standard also calls for empty, loading, error, completed, and permission-restricted states where relevant. This study applies the same paper, ink, cobalt, record identity, and Lucy source-note language to both work types, in English and Turkish. Open `states.html?lang=en&work=email&state=empty`; `lang=tr`, `work=journey`, and `state=loading|error|completed|restricted` select the other specimens. The two navigation links switch work type while preserving language and state. The example link opens the existing prototype workflow, not an instance of the specimen state.

| State | What the surface must communicate | Deliberate boundary |
| --- | --- | --- |
| Empty | There is no saved draft; brand, audience, channel, or journey signal are not assumed. | No fake draft, generated content, or creation promise. |
| Loading | The saved object and linked records are unresolved. | No suggestion or decision preview before source context arrives. This is a static specimen, not an async timing test. |
| Error | A record cannot be opened; an unavailable preview does not replace the last saved version. | No invented recovery success, edit, save, or external action. |
| Completed local work | Version 2 is saved and can be reviewed; it is neither sent nor active. | “Completed” means draft-save completion, not campaign execution. |
| Restricted | The proposed change is visible beside the prior version. Approval and send or activation are separate disabled controls, each with an adjacent reason. | No client-only gating claim; real role, consent, send-mode, audit, and execution checks remain engineering work. |

Email compares a returning-customer audience with all customers. Journey compares the second wait of active v1 at 24 hours with saved draft v2 at 48 hours. These are synthetic fixtures inherited from the existing two-work study. A recommendation cannot execute. The study makes no provider call and has no tenant data.

## Visual and interaction assessment

The first render was rejected locally: large vacant paper, generic status text, and one combined “Approve / activate” button weakened the Artifact Desk direction and collapsed two permissions. The revised artifact now has context fields for empty and error, a withheld-content skeleton for loading, an actual before/after comparison for saved and restricted, and two separately reasoned blocked actions. On 320 px, the restricted decision and both reasons remain readable by scrolling. The source and visual order agree. The state label repeats in the record header and footer as document identity, but the mobile specimen remains text-dense. This is useful system evidence, not an approved final composition.

The 1440 px restricted specimen still has a quiet, mostly empty Lucy side, and the empty state is inherently sparse. The experience needs representative tenant data, independent comprehension, and real interaction before this can be a final visual baseline. Do not extrapolate the specimen to a production loading protocol or error recovery implementation.

## Checks

- 2 work types × 5 states × 2 locales × 5 viewports (1440×900, 1280×800, 768×1024, 390×844, 320×844): **100** layout measurements, no horizontal overflow, both work links visible, and exactly two disabled controls only in restricted states. Raw results: `captures/states/results.json`.
- **60** screenshot captures at 1440, 390, and 320, with full-page 320 images. The source-matched 20 desktop state images and four mobile critical states accompany this review; the capture script reproduces the full local set. They are synthetic browser renders, not a physical-device test.
- **40** axe-core WCAG 2 A/AA and 2.1 A/AA scans across 1440 and 320: zero reported violations after the Lucy source-note contrast was corrected. Raw results: `captures/states/axe-results.json`. This does not substitute for screen-reader testing.
- No production UI, schema, API, backend permissions, or public website changes. No approval, scheduling, sending, or activation executed.

## Gate and next work

Sprint 06 remains open. Review the state surfaces alongside the full email and journey workflows, then obtain a final visual decision on the entire selected direction. Real tenant content, screen reader, physical-device keyboard, and independent comprehension remain open. Sprint 07 needs explicit owner authorization after that decision. PR #162 remains a review vehicle; do not merge it as a production change.
