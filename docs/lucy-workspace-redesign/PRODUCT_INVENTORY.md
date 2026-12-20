# Product inventory

**Status:** Sprint 00B inventory, updated by 00B.1 tenant verification and by the Sprint 00C capability registry. Detail lives in the audit documents. The 00C registry does not replace those findings.

## Current authenticated product

The authenticated product is one Vite SPA. What a signed-in user sees depends on `VITE_PRODUCT_SURFACE`, the organization product (`workspace`, `engage`, or `all`), and role.

| Audience | Primary home | Source | 00B.1 runtime |
|---|---|---|---|
| Platform / Company-OS user | `/dashboard`, with Marketing at `/marketing` | `client/src/components/layout/AppShell.tsx` | Verified in 00B. Not re-captured in 00B.1. |
| Platform org with engage enabled | `/marketing` Lucy page plus engage tabs | `client/src/engage/MarketingEntry.tsx`, ADR-016 | Not re-captured in 00B.1. |
| Engage tenant | `/marketing` engage hub | `MarketingEntry.tsx`, ADR-017 | Verified on an isolated local tenant. Admin and employee. |

## Tenant product, verified

Engage tenants land on a customer hub. Admin tabs add Lucy Studio, Website, and Settings. Email Studio is a separate route. Calendar, offer library, social, pop-ups, and Company-OS Lucy are not on this surface.

See [audit/TENANT_EXPERIENCE_AUDIT.md](./audit/TENANT_EXPERIENCE_AUDIT.md).

## Capability groups versus current product

Status for CREATE, ENGAGE, MANAGE, AUTOMATE, and UNDERSTAND is in [audit/FEATURE_MATRIX.md](./audit/FEATURE_MATRIX.md) and [audit/PRODUCT_CAPABILITY_GAPS.md](./audit/PRODUCT_CAPABILITY_GAPS.md).

## Indexes

- Routes: [audit/ROUTE_INVENTORY.md](./audit/ROUTE_INVENTORY.md)
- Components: [audit/COMPONENT_INVENTORY.md](./audit/COMPONENT_INVENTORY.md)
- APIs: [audit/API_INVENTORY.md](./audit/API_INVENTORY.md)
- Integrations: [audit/INTEGRATION_AUDIT.md](./audit/INTEGRATION_AUDIT.md)
- Platform narrative: [audit/EXISTING_PLATFORM_AUDIT.md](./audit/EXISTING_PLATFORM_AUDIT.md)
- Lucy backends: [audit/LUCY_BACKEND_COMPARISON.md](./audit/LUCY_BACKEND_COMPARISON.md)
- Baseline: [audit/BASELINE_BRANCH_ASSESSMENT.md](./audit/BASELINE_BRANCH_ASSESSMENT.md)

## Sprint 00C capability registry

The original 00C registry recorded 85 capabilities. Those historical 00C counts were 15 verified, 19 implemented-unverified, 30 partial, 13 missing, and 8 proposed. Sprint 00D added six capabilities. The current registry is [planning/MASTER_CAPABILITY_REGISTRY.md](./planning/MASTER_CAPABILITY_REGISTRY.md).

Existing audit findings remain in force. A capability marked verified is verified only for the behavior named in the registry. Provider sends, publishes, and paid generation remain unverified.

## Sprint 00D scope

OD-021 accepts the original 85-capability registry as planning input. Sprint 00D added six omitted capabilities. The registry now lists 91 capabilities. Status counts: 15 verified, 19 implemented-unverified, 33 partial, 16 missing, 8 proposed.

Proposed final scope is [planning/FINAL_PRODUCT_SCOPE.md](./planning/FINAL_PRODUCT_SCOPE.md). It is not the accepted master specification.

## Sprint 00E specification

Sprint 00D is accepted as the product scope planning baseline. The authoritative specification is [MASTER_SPEC.md](./MASTER_SPEC.md). Current counts remain 91 capabilities: 15 verified, 19 implemented-unverified, 33 partial, 16 missing, 8 proposed.

## Pending

Sprint 06 Creative Directions & Visual Prototypes is in visual refinement and ready for owner visual review. No direction is selected. Sprint 07 has not started. Capability statuses above are unchanged.
