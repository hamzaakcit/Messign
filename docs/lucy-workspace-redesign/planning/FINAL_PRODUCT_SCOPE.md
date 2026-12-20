# Final product scope

**Sprint:** 00D
**Status:** Accepted as the Sprint 00D product scope planning baseline. Consolidated into MASTER_SPEC.md by Sprint 00E. Not yet founder-accepted in Sprint 00F.

## Positioning

Messign Engage is an AI-native Customer Engagement Workspace.

Lucy is the primary product experience. Lucy is the environment in which a user understands the business, creates and edits marketing work, manages customer engagement, runs approved campaigns, handles social operations, automates workflows, reads performance, and resumes unfinished work.

Lucy is one product identity. Existing services may remain separate behind that identity, as OD-022 selects Option C.

## What the product delivers

The final product includes all nine pillars in [PRODUCT_PILLAR_MAP.md](./PRODUCT_PILLAR_MAP.md) and every capability in [MASTER_CAPABILITY_REGISTRY.md](./MASTER_CAPABILITY_REGISTRY.md), except capabilities classified out of scope or preserve-only in [PRODUCT_SCOPE_BOUNDARIES.md](./PRODUCT_SCOPE_BOUNDARIES.md).

Approved vision items that are currently missing remain in scope: image editing, video editing, unified inbox, direct messages, comments, live SMS, website pop-ups, Facebook management, automated replies, revenue attribution, growth opportunities, billing, and predictive insights where data supports them.

## What must be preserved

- Tenant isolation and the engage API boundary.
- Consent, suppression, and unsubscribe.
- The engage send gate for customer messages.
- Existing customers, templates, segments, journeys, campaigns, website, and settings interfaces.
- Email Studio as an independent route until embedded reuse is verified.
- Platform marketing library, calendar, brand shop, and Unlayer until tenant replacements are verified.
- Saved reel library on `main`.
- Public website, unchanged by this project.
- Frozen Company-OS modules behind the product surface.

## How capabilities work together

A user starts in Lucy. Lucy retrieves tenant-safe context, asks only necessary questions, and creates a durable draft artifact. The user can edit that artifact in a professional editor or in the matching operational interface. Approval is a separate step. Scheduling is a separate step. External execution uses the connected account, permission, approval, consent, and send-mode controls. Results return to Insights and to the same project.

## Incremental delivery

Delivery follows [RELEASE_ARCHITECTURE.md](./RELEASE_ARCHITECTURE.md). Sequencing does not remove later capabilities from the final product.

## Decision classes

| Class | Source | Status |
|---|---|---|
| Founder-approved vision | OWNER_DECISIONS principles and capability groups | Approved |
| Delegated leadership decisions | OD-020 through OD-028 | Planning direction, awaiting master-spec acceptance |
| 00D scope documents | This planning package | Proposals for owner review |

## Not decided here

Final sidebar visuals, physical schemas, API contracts, and implementation. Sprint 00F has not started.
