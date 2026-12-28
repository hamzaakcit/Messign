# Sprint 06 — direct customer record

**Status:** selected Artifact Desk / Paper prototype. Final visual baseline remains open. No production route, API, schema, permission, send, or deployment changed.

## Why

The Journey work's “Inspect sample customer” link previously opened the Email work and then a source inspector. That made the customer record dependent on an unrelated draft. A professional needs to inspect a record directly, without starting or leaving a conversation.

## Result

`customer.html` is a separate, read-only EN/TR prototype surface. Desktop work navigation links to it from Email and Journey. The Journey source link and Email source footer link also open it; these remain available on mobile when the compact header shows only the current area. Back returns to the work area that opened the record, while both work areas remain linked at the bottom.

The record reconstructs only the 00B.1 throwaway-tenant evidence: cart update, granted email consent, two sandbox sends with allowed gate decisions, and a completed journey enrollment. The active journey configuration is distinct from this customer's completed enrollment. The fixture seed contains no buyers. A conditional order event would exit early, but no purchase is attributed to this customer. The view explicitly says that stock and 24/48-hour performance cannot be inferred. `JY-014`, the display title, and the Paper composition remain fictional design identifiers, not tenant IDs.

Source screenshots: `evidence/sprint-00b-1/tenant-admin-customer-detail-1440.png` and `tenant-admin-journey-detail-1440.png`. Source definitions: `server/src/scripts/engageE2eSeed.ts` and `server/src/engage/journeys/cartAbandonment.ts`.

## Verification

Sixteen direct-record layouts and keyboard returns passed in EN/TR at 1440, 768, 390, and 320 px. Four axe samples (desktop/320, both languages) found no automated WCAG A/AA violations. The email/journey flow checks passed 32 cross-work states; the unsaved-navigation test passed 28 paths, including links to the customer record. Existing 24 email and 32 journey captures, 24 automated axe samples, and 18 reflow/AX checks passed. Representative screenshots and raw results: `captures/customer-record/`.

## Open

This is a synthetic read-only reconstruction, not a live tenant record or Lucy data integration. It does not establish persistence, role enforcement, provider delivery, or first-time comprehension. On mobile the direct record link is in contextual source content rather than the first header row. Physical-device and native screen-reader review remain open. Final owner visual approval and Sprint 07 authorization are still pending; PR merge and deployment remain paused.
