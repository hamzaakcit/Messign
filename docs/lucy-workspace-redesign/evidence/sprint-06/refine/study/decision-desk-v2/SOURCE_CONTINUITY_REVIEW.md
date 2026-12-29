# Sprint 06 — source truth and unsaved work

**Status:** Artifact Desk / Paper; isolated prototype. Final visual baseline not approved. Sprint 07, production UI, merge, and deployment remain paused.

## Source comparison

The 00B.1 throwaway-tenant screenshots show an active cart journey, two sandbox message records for the inspected customer, email consent, and results too immature for a comparison. The journey definition in `server/src/engage/journeys/cartAbandonment.ts` ends normally after reminder 2; `order_completed` ends an enrollment early. The seed in `server/src/scripts/engageE2eSeed.ts` explicitly runs abandoned carts with no buyers. The prototype's earlier “Purchase → exit” footer could imply the inspected customer bought or that purchase was the only completion path.

Home, Edit, and Review maps now distinguish **after second reminder → end** from **if purchased → exit early**. The source inspector uses the same conditional language. The repeated status in the map footer was removed; version state remains in its header, editor, and review comparison. The synthetic Still Objects email and hypothetical 48-hour draft remain separate from the audited active journey. These source screenshots are existing audit evidence: `evidence/sprint-00b-1/tenant-admin-journey-detail-1440.png` and `tenant-admin-customer-detail-1440.png`.

## Unsaved navigation

Previously, Back to Lucy warned about an unsaved email line or journey timing choice, but work navigation and the brand link discarded it silently. Both editors now intercept in-prototype links while dirty, show the same discard decision, return focus to the initiating link on Stay/Escape, and navigate to that link's destination only after Discard. The destination-aware wording no longer says “return to Lucy” when the user chose another work area. Source inspection inside the editor remains available without leaving.

`navigation-guard.cjs` passed 24 EN/TR desktop/320 px paths across both editors, including brand, work navigation, and customer-source link. The existing 24 email states, 32 journey states, 28 cross-work states, 18 reflow/AX checks, and 24 automated axe samples passed. Representative captures and raw results are in `captures/source-continuity/`.

## Limits

This guards local prototype links, not browser refresh, close, or history navigation. Saved work still uses session storage, not durable Lucy persistence. The audit tenant is a synthetic fixture; no representative customer creative, provider send, purchase, or human first-time comprehension was verified. Native screen reader and physical-device checks remain open.
