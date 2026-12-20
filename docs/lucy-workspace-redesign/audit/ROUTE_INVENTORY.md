# Route inventory

**Sprint:** 00B
**Evidence:** E1. Routes were read from current source. Runtime reachability depends on surface, organization product, and role, and was not fully browser-verified at the time of this writing. See [UX_AUDIT.md](./UX_AUDIT.md).

## How routing works

1. `client/src/App.tsx` declares public, auth, admin, and redirect routes, then a `/*` authenticated catch-all.
2. `AppShell.getViewFromPath` maps the path to a view (`client/src/components/layout/AppShell.tsx`).
3. `MainContent` renders that view (`client/src/components/layout/MainContent.tsx`).
4. `/marketing` is handed to `MarketingEntry`, which mounts either `MarketingLayout` or `EngageHub`.
5. Engage management screens are tabs and query panels on `/marketing`, not separate paths (`client/src/engage/engageWorkspace.tsx`).

## Measured router counts

| Measurement | Count | Method |
|---|---|---|
| `<Route` tags in `client/src/App.tsx` | 59 | Source count |
| `path=` attributes in `App.tsx` | 55 | Source count |
| Unprefixed public `SiteShell` routes in `App.tsx` | 14 | Lines 174–188 |
| Published locales | 7 | `client/src/site/i18n/locales.ts` |
| Child routes per locale | 9 | `publicPageRoutes()` |
| Locale child routes | 63 | 7 × 9 |
| Locale parent routes | 7 | One `/{segment}` per published locale |
| `<Route` tags in `MarketingLayout.tsx` | 32 | Includes wrappers and redirects |
| Marketing path attributes | 29 | Source count |
| Engage-specific URL patterns | 3 | `/marketing`, `/marketing/email-studio`, `/u/:token` |
| Engage sections that are tabs, not routes | 8 | customers, journeys, campaigns, segments, templates, lucy-messages, website, settings |
| Admin child routes under `/admin` | 29 | `App.tsx` lines 203–231, including index |

These counts are not additive into one “page” total, because locale routes repeat the same pages and many marketing paths are redirects.

## Public routes

Unprefixed: `/`, `/engage`, `/infrastructure`, `/solutions/:slug`, `/developers`, `/company`, `/contact`, `/not-found`, plus not-found traps for `/solutions`, `/engage/*`, `/developers/*`, `/company/*`, `/contact/*`, `/infrastructure/*`.

Each published locale repeats the public page set under `/{segment}`.

Public utility routes outside the site shell: `/login`, `/signup`, `/u/:token`, `/force-password-change`.

`/signup` is informational. Self-serve organization signup was not found as a provisioning flow in this pass.

## Authenticated marketing routes

Defined in `client/src/pages/marketing/MarketingLayout.tsx`.

| Path | Behavior | Who can reach the screen |
|---|---|---|
| `/marketing` | Offer hub, or engage hub for tenants | Authenticated; content depends on `MarketingEntry` |
| `/marketing/offer/new` | `LucyStudioPage` | Platform Lucy layout only |
| `/marketing/email-studio` | AI Email Studio | Platform and tenants (`MarketingEntry` short-circuit) |
| `/marketing/calendar` | Content calendar | Platform Lucy layout only |
| `/marketing/builder` | Unlayer builder | Platform Lucy layout only |
| `/marketing/shop` | Shop settings | Platform Lucy layout only |

Legacy marketing paths redirect to `/marketing`, `/marketing/shop`, or `/marketing/builder`. They remain routable as redirects. Their old screens are not the current destination.

When `mountsFrozenModules()` is false, `MarketingLayout` is not mounted. A tenant URL such as `/marketing/calendar` does not render the calendar. `MarketingEntry` returns the engage hub for non-studio marketing paths.

## Engage tabs on `/marketing`

From `SECTIONS` and `ADMIN_SECTIONS` in `engageWorkspace.tsx`:

- All engage users: Customers, Journeys, Campaigns, Segments, Templates
- Tenant admins: Lucy Studio (`lucy-messages`), Website, Settings
- Platform Lucy page adds the Offers tab when engage is available

Deep links use query parameters `engageTab` and `engagePanel`.

## Company-OS path-driven views

These render only when the session surface mounts frozen modules. An engage session is redirected to `/marketing`.

`/dashboard`, `/executive`, `/reports`, `/dora`, `/dora/briefing`, `/dora/automations`, `/dora/automations/log`, `/dora/game`, `/chat`, `/knowledge-hub` and nested knowledge paths, `/achievements`, `/team`, `/projects`, `/projects/:id`, `/settings`, `/finance` and finance subpaths, `/crm` and CRM subpaths, `/recruitment` and subpaths, `/support` and subpaths, `/assets` and subpaths, `/contracts` and subpaths, `/culture`, `/okr`, `/reimbursements` and subpaths.

Exact nested knowledge, finance, CRM, recruitment, support, assets, contracts, and reimbursement paths are resolved inside each layout, not as top-level `App.tsx` routes.

## Admin routes

`/admin/*` requires authentication and `role === 'admin'`. Paths include dashboard, security, employees, departments, roles, XP, analytics, settings, reimbursements, invoices, audit, import, projects, knowledge administration, and AI settings. Full list: `client/src/App.tsx` lines 201–232.

`/admin` is allowed on the engage client surface (`ENGAGE_PATH_PREFIXES`). Whether an engage tenant admin can use Company-OS admin APIs is a server question: tenant tokens are refused outside `/api/auth`, `/api/engage`, and `/api/health`.

## Redirects and unreachable definitions

| Path | Target |
|---|---|
| `/approvals` | `/admin/reimbursements` (no auth wrapper on the redirect itself) |
| `/notifications`, `/time` | `/dashboard` |
| `/bounties` | `/projects` |
| `/marketing/lucy` and many legacy marketing paths | `/marketing` |
| `App.tsx` final `path="*"` | `/dashboard`, likely unreachable after `/*` |

## Hidden, experimental, and flag-gated

| Item | Status |
|---|---|
| `DoraRail` | Component exists. No production route mounts it. Tests mock it. |
| `VITE_DORA_V2` | Swaps Dora chat implementation. Default in `client/.env.example` is `false`. |
| `ENGAGE_REELS_ENABLED` | Server reel routes refuse unless the value is `true`. |
| Creative Hub and Marketing Automation client flags | Documented in `client/.env.example` as having no effect until code reads them. Routes `/marketing/creative-hub` and `/marketing/automation` redirect to `/marketing`. |
| Company-OS modules | Hidden and redirected for engage sessions. Code remains. |

## Navigation entry points

Platform sidebar groups are defined in `LeftSidebar`. Engage sessions keep Marketing and Settings, plus Admin when the user is an admin (`client/src/lib/productSurface.ts`).

Lucy hub primary action is **Ask Lucy**, which navigates to `/marketing/offer/new` (`LucyMarketingPage.tsx`). More links: Calendar, Builder, Shop settings.
