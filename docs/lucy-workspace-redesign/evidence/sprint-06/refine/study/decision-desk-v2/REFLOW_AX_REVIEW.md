# Sprint 06 · Short viewport and accessibility-tree review · 2026-12-27

**Status:** Artifact Desk / Paper selected; final visual baseline not approved. This is isolated prototype evidence. Sprint 07, production UI, merge and deployment remain paused.

## Results

`accessibility-gate.cjs` exercised English and Turkish email and journey Home, Edit and Review at a 720 × 450 CSS viewport. All 12 states had no measured horizontal overflow. Journey Home's Resume action remained inside the 450 px first frame. The existing email and journey captures show the visual layout at this size; the selected artifact and Lucy detail continue below the first frame. This is a short responsive viewport, **not a native 200% browser zoom test**.

At 320 × 844, Chrome's accessibility tree exposed the journey editor's two named radio controls and a polite live status. The status text changed from unchanged 24 hours to unsaved 48 hours and back in both languages. The underlying active v1 remained 24 hours in the text. Six accessibility-tree states were checked. The full machine-readable [results](captures/accessibility-gate/results.json) accompany the script. Source blob for `accessibility-gate.cjs`: `3fb7554ee18ed210554112ed3159f0bc4f63a758`.

## Honest limits

In this headless Chromium build, sending Ctrl+Plus did not change `innerWidth`, device pixel ratio or visual viewport scale, so it did not perform browser zoom. Applying CSS `zoom: 200%` did not change responsive media-query evaluation and is not a valid substitute; those exploratory screenshots are not acceptance evidence. A real browser's native 200% and 400% zoom must still be checked. The accessibility tree proves semantic nodes and their current text, not that a human using VoiceOver, NVDA or another screen reader hears and understands them correctly. Physical device, keyboard hardware, cross-browser and first-time comprehension remain open.

## Visual decision

No further visual chrome was added in this pass. The neutral `NOT SELECTED` timing row and the Home–Edit–Review separation remain the candidate. The next acceptance evidence needs a real zoom and assistive-technology walkthrough, followed by an unprompted comprehension check using [the task protocol](COMPREHENSION_GATE.md). Automated results alone do not close Sprint 06.
