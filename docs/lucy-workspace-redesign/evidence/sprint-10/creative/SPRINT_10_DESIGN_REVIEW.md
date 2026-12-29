# Sprint 10 visual and interaction review

**Candidate:** Artifact Desk / Paper, one campaign with four distinct creative artifacts. English and Turkish, 2026-12-29. No final owner visual acceptance recorded.

## What works

The email preview and its exact first line are paired with an editable text field and Lucy's source limit. Saving creates a new browser-local version. Restoring V1 changes the unsaved working copy and requires another Save to become V4. Social caption has its own version sequence. Switching with unsaved text opens Save, Discard or Stay; the background is inert and focus stays in the dialog. Returning to Lucy preserves the selected artifact context. The Image stage labels crop as a composition study; Reel labels its shot package as static and the absent timeline. A mobile jump reaches the selected-content tools without requiring the user to scroll the full photo first.

## Candid visual assessment

The paper ground, lifted artifact, cobalt focus and restrained green control surface form a coherent continuation from the selected design. The four artifact tabs and stage identity make the work legible. Desktop uses the available width well for preview beside relevant controls. The mobile stage remains long: the photo or cover sits above controls and requires scrolling, although a direct edit jump helps. At 320 px, artifact status text is compact and may be less readable for longer real tenant names. The same fictional photo across Email, Image, Reel and Social gives continuity here but is weak evidence of real campaign variety. The Image crop is a visual study, not a meaningful edit. A full timeline, image edit tools, and publication review need separate design/implementation proof. This is a strong architectural composition candidate, not final product quality acceptance.

## Verification

`CHROMIUM_PATH=/tmp/chromium node qa.cjs`: 32 EN/TR layouts at 1440, 768, 390 and 320 px; no measured horizontal overflow; 16 sampled axe-core WCAG 2 A/AA and 2.1 AA runs with no violations; two language flows for unsaved guards, dialog focus loop, independent artifact versions, blank validation, crop honesty, Reel non-execution, refresh recovery, Lucy return, and mobile editor jump. Captures and `results.json` are the raw evidence. Axe samples do not establish full accessibility.

## Open evidence

No native screen reader, physical phone/keyboard, real 200% browser zoom, participant comprehension, tenant content, live Email Studio, Unlayer embed, paid generation, video rendering or social publish was tested. This prototype is local and synthetic. Sprint 10 remains at owner visual review; Sprint 11 and production integration are separate gates.
