# Existing platform audit

**Sprint:** 00B
**Source of truth for detail:** the other audit documents. This file is the platform narrative.

## What the authenticated product is

Messign currently ships one SPA with two products behind a surface flag.

1. A Company-OS workspace: dashboard, Dora, chat, projects, finance, CRM, knowledge, and related modules.
2. An engagement product: customer profiles, consent, journeys, campaigns, templates, website push, email, and WhatsApp, hosted on `/marketing`.

Lucy, as a user-facing name, currently means the marketing offer hub and the “Create with Lucy” studio. It is not yet the authenticated homepage. For the platform user audited here, the authenticated homepage is `/dashboard`.

## Who sees what

| Session | `/marketing` | Other modules |
|---|---|---|
| Platform user, organization product `workspace` | Lucy offer hub and marketing routes | Company-OS navigation |
| Platform organization after `engage:platform` | Lucy hub plus engage tabs | Company-OS plus engage |
| Engage tenant | Engage hub | Marketing, settings, admin only |

This audit’s local runtime used a workspace organization. `/api/engage/me` returned 403, and engage tabs did not appear. That matches `requireEngageUser`, which refuses product `workspace`.

## Inventory pointers

- Routes: [ROUTE_INVENTORY.md](./ROUTE_INVENTORY.md)
- Components: [COMPONENT_INVENTORY.md](./COMPONENT_INVENTORY.md)
- APIs: [API_INVENTORY.md](./API_INVENTORY.md)
- Features: [FEATURE_MATRIX.md](./FEATURE_MATRIX.md)

## Measured counts

| Item | Count |
|---|---|
| `App.tsx` `<Route` tags | 59 |
| Locale child routes | 63 |
| Marketing `<Route` tags | 32 |
| Server `router.*` registrations | 647 |
| Marketing handlers | 130 |
| Engage handlers | 132 |
| Migration files | 51 |
| Live local `public` tables | 234 |
| Live local `engage` tables | 66 |
| Client test files / tests | 157 / 1222 passed |
| Marketing TSX files | 50 |
| Engage client TSX files | 27 |

Live table counts come from the loopback database after migrations. They include tables created at runtime by server boot, so they can exceed the migration `CREATE TABLE` count.

## Active, hidden, and missing

Active for the audited platform user: dashboard, Lucy hub, Lucy Studio, calendar, builder, Email Studio page, shop settings, settings, Company-OS modules.

Hidden or redirected: legacy marketing paths, creative hub, automation, leads, approvals pipeline aliases.

Present in code but not mounted: `DoraRail`.

Missing as product capabilities: unified inbox, comment management, image editor, video editor, live SMS adapter, billing, e-commerce connectors, revenue attribution.

## Dependencies that later redesign must keep

Send gate, tenant guard, credential store, journey approval, campaign admin checks, unsubscribe, and content persistence. See [DEPENDENCY_MAP.md](./DEPENDENCY_MAP.md).
