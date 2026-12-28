# Sprint 06 · Scenario accuracy and source boundary

28 December 2026 · Artifact Desk / Paper · Isolated prototype

## Finding

The selected journey candidate previously labeled an active journey's first email as a draft, omitted its one-hour first wait and purchase exit, and linked a separate fictional email draft without saying it was separate. That made the sequence visually readable but the product relationship ambiguous.

The audit in `audit/TENANT_EXPERIENCE_AUDIT.md` observed one active cart-abandonment journey, two reminder templates, 30 synthetic profiles and immature results in a throwaway tenant. `server/src/scripts/engageE2eSeed.ts` shows the approved and activated test journey and sandbox simulation. `server/src/engage/journeys/cartAbandonment.ts` defines the route: `cart_updated → wait 1h → email reminder 1 → wait 24h → email reminder 2 → exit`; an `order_completed` event exits early. These are fixture facts, not production customer data or an observed provider send.

## Prototype corrections

- The route now names the cart update, first one-hour wait, first reminder, second wait, second reminder, and purchase exit. It keeps the hypothetical 48-hour v2 separate from active v1 at 24 hours.
- Email Home's compact active reference shows all five stages and does not highlight the active first email as though it were the separate draft being edited.
- The related EM-204 link says **separate email draft**. The record source panel is labeled **scenario sources**, not a claim that tenant Lucy can already inspect those records.
- The source inspector names the cart update and full sequence. The fictional Still Objects campaign and JY-014/EM-204 identifiers remain clearly marked as prototype content.

## Verification

Fresh EN/TR Home, Edit and Review screenshots were captured at desktop and narrow sizes. Twenty-four email, 32 journey, 28 cross-work, 60 route-comparison and eight keyboard/AX walkthroughs passed. The 12 email and 12 journey automated axe samples reported no WCAG A/AA violations. The 320 × 844 first-screen decision action remains visible in both languages. This verifies the prototype layout and local interactions only.

Representative sanitized tenant creative content was not available. No Lucy conversation persistence, provider execution, role enforcement, campaign send or journey activation was tested. The synthetic v2 timing and the separate Still Objects email are design fixtures. Human first-time comprehension, screen-reader and physical-device checks remain open. Sprint 06 final visual approval and Sprint 07 authorization remain open; production UI, merge and deployment remain paused.
