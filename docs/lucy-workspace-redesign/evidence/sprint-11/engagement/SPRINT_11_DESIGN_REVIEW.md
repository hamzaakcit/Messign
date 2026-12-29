# Sprint 11 visual and interaction review

**Candidate:** Artifact Desk / Paper operational layer, EN/TR, 2026-12-29. The campaign, journey and social records use one fictional Still Objects project. Final owner visual approval remains open.

## What the first screens explain

Campaign compares the returning-customer scope with a proposed all-customer audience before the user saves. Lucy explicitly says consent and the offer rule are unverified. The email artifact sits beside that decision on desktop. Journey shows Cart signal → Wait → Consent check → Email draft; the WhatsApp branch is labeled proposed and inactive. Social shows a small editorial week and a caption draft beside a post preview. Inbox gives a future-state explanation without fictional customer messages. A compact channel-readiness strip lists the six channels and their current limitations.

## Interaction evidence

The initial campaign change cannot be submitted until saved. Preparer cannot approve; Reviewer can approve a clean submitted local version. Save after a material audience or copy edit returns approval to draft. Schedule and Send remain disabled with reasons beside each control even after local approval. Journey activation and Social publishing remain disabled. Unsaved navigation offers Save, Discard or Stay and prevents background interaction. Campaign, Journey and Social have independent local versions. Refresh restores the active view and local records.

`CHROMIUM_PATH=/tmp/chromium node qa.cjs` passed 40 layouts (five views × two locales × 1440/768/390/320), 20 sampled axe-core WCAG 2 A/AA and 2.1 AA runs without violations, and two EN/TR permission, review, dirty-work and refresh flows. The QA initially captured modal overlays instead of Journey/Social/Inbox when the unsaved campaign blocked navigation; the capture path was corrected to discard the change and assert the active destination before accepting evidence. Raw measurements are in `captures/results.json`.

## Candid design critique

The campaign decision and artifact are legible together on desktop. Mobile keeps the decision before the email preview, so a user can understand the audience risk without waiting for the image. However, Save and review controls are below the first mobile viewport, and the campaign page is long. The narrow five-destination navigation is compact but needs physical touch review. At 320 px the typography and status tags need scrutiny with real tenant names and long localized text. The same fictional photograph appears in campaign and social preview; real tenant material may alter balance. The simulated local approval is carefully labeled but must not be mistaken for a verified permission system. The fixed calendar dates are a visual fixture, not a scheduler.

No native screen reader, actual browser 200% zoom, physical device, independent comprehension study, current tenant session, cross-device persistence, provider call or external execution was performed. Sampled axe checks do not establish full accessibility.

**Recommendation:** use the composition as a Sprint 11 design candidate for owner critique. Before visual baseline approval, review mobile decision/action distance and channel readiness density. Before production, the technical prerequisites in `SPRINT_11_OPERATIONAL_ARCHITECTURE.md` are mandatory. Sprint 12 has not started.
