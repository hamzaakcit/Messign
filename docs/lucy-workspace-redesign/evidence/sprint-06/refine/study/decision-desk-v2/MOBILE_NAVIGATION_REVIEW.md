# Sprint 06 — direct mobile work navigation

**Status:** isolated Artifact Desk / Paper prototype, awaiting final owner visual baseline approval. Sprint 07, production UI, merge and deployment remain paused.

## Change

Email, Journey, and Customers now stay in the same header row on all three work surfaces. At 760 px and below the labels shorten, in English and Turkish, while the desktop labels retain their full work names. At 320 px the navigation type is 12 px, the active destination has cobalt text and underline, and the header keeps its 61 px height. The customer record no longer requires scrolling to its contextual source link on a phone. The Email and Journey primary actions remain the main first-screen decisions; the header links are secondary navigation.

This pass changes only the local prototype. The linked customer record remains a synthetic read-only reconstruction, not a live tenant route. Existing contextual links and unsaved-edit navigation safeguards remain.

## Evidence

`mobile-nav-check.cjs` inspected EN/TR Email, Journey, and Customer at 320, 390, 768, and 1440 px: 24 layouts, no horizontal overflow, no header collisions, exactly one current page, and all three links visible. At 320 px, Tab from the brand moved through all three work links in visual order. The primary action bottom was 267 px on Email, 273 px on EN Journey, and 295 px on TR Journey within an 844 px viewport. `workspace-flow.cjs` traversed the Customer header link at 320 px and returned through 32 cross-work states.

Regression: 28 unsaved-navigation paths, 24 Email captures, 32 Journey captures, 16 Customer layouts and returns, 18 reflow/accessibility-tree checks, and eight keyboard/state/accessibility-tree journeys passed. The existing axe samples in the record and work-area scripts passed. First-viewport EN/TR screenshots and raw measurements are under `captures/mobile-navigation/`.

## Visual assessment and remaining limits

The 320 px first screen now shows all three destinations without shifting the selected email line or the Journey decision below the fold. The row is dense, but 12 px labels read more clearly than the initial 10 px pass. On Customer, the direct record and consent are visible without a Lucy detour. This is a navigation continuity improvement, not a final visual-quality claim. The selected Paper language still requires owner review; synthetic content does not prove real tenant tasks. Native screen reader, physical keyboard/device, browser zoom and independent comprehension checks remain open.
