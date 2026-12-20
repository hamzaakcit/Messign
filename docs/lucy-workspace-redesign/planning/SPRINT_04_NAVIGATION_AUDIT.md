# Sprint 04 current navigation and route audit

**Date:** 2026-12-20
**Checkout:** `feat/email-studio-persist-send` @ `5b911167`
**Method:** Source inspection of `MarketingEntry.tsx`, `engageWorkspace.tsx`, `MarketingLayout.tsx`, plus the existing route inventory. This sprint did not re-browse the tenant UI. Runtime claims stay at the 00B.1 evidence level unless noted.

A label or route existing in source is not proof that the capability works.

## Discrepancy

The request title is “Lucy Workspace Information Architecture.” The approved roadmap and delivery contract title is “Information Architecture & Navigation.” The contract scope is IA, labels, and access paths, with route removal and a final visual sidebar excluded. This sprint follows the approved title and contract. The roadmap title is unchanged.

Sprint 03 was submitted for owner review. This request begins Sprint 04 and uses the Sprint 03 outputs. It does not add a separate sentence accepting Sprint 03.

## Tenant authenticated destinations

`MarketingEntry` mounts the engage hub for a tenant. Only `/marketing/email-studio` short-circuits to Email Studio. Other `/marketing/...` paths return the hub. Source: `client/src/engage/MarketingEntry.tsx`.

| Destination | How it is reached | Who sees the entry | Runtime evidence | Notes |
|---|---|---|---|---|
| `/marketing` Customers and other tabs | Engage hub tabs | All engage users: Customers, Journeys, Campaigns, Segments, Templates | E3 00B.1 | Landing is Customers, not Lucy Home. |
| Lucy Studio tab `lucy-messages` | Admin section | Admin only | E3 empty form; generate not submitted | Employee API turn returned 403. |
| Website tab | Admin section | Admin only | E3 empty installations | Push not exercised. |
| Settings tab | Admin section | Admin only | E3 settings screen | Nothing saved. |
| `/marketing/email-studio` | Direct route | Engage users | E3 empty studio and project list | Generation not invoked. |
| `/marketing/calendar`, `/builder`, `/shop`, `/offer/new` | Tenant URL | Tenant | E3 shows the hub | Platform screens are not tenant destinations. |
| `/u/:token` | Public unsubscribe | Public token | Earlier audit | Not a workspace destination. |
| `/login` | Auth | Public | E3 | |
| `/admin/*` | Admin routes | `role === admin` | Not re-verified for engage tenant APIs | Tenant tokens are refused outside auth, engage, and health. |
| Company-OS paths | Frozen for engage | Engage session redirected | E3 `/dashboard` redirects to `/marketing` | Code remains. Not tenant navigation. |

Deep links use `engageTab` and `engagePanel`. Refresh drops the open customer panel. E3.

## Platform marketing destinations

These exist in `MarketingLayout.tsx` for sessions that mount frozen modules. They are not the tenant information architecture.

| Path | Source behavior | Tenant result |
|---|---|---|
| `/marketing` | Offer hub or engage hub | Tenant hub |
| `/marketing/offer/new` | Lucy Studio page | Hub |
| `/marketing/email-studio` | Email Studio | Email Studio |
| `/marketing/calendar` | Calendar | Hub |
| `/marketing/builder` | Unlayer | Hub |
| `/marketing/shop` | Shop settings | Hub |
| Legacy paths such as `/marketing/lucy`, `/campaigns`, `/approvals`, `/creative-hub`, `/automation` | Redirect | Not current destinations |

## Access restrictions observed earlier

- Employee hub hides Lucy Studio, Website, Settings, and some create actions.
- The same employee still sees New journey, New segment, New template, and New campaign. API writes returned 403. E3.
- Tenant token cannot call marketing Lucy. E3.

## Not claimed

This audit does not claim that campaign send, journey activation, Instagram publish, live providers, library, calendar, inbox, or Brand Hub work for a tenant.
