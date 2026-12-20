# Tenant experience audit

**Sprint:** 00B.1
**Evidence:** E3 browser and API inspection of an isolated local engage tenant. E1 where a screen was not opened.
**Not used:** production accounts, production customer data, authentication bypass, `engage:platform`, or the broken `db:seed`.

## Environment and accounts

| Item | Value |
|---|---|
| Database | Loopback throwaway `messign_tenant_audit` |
| Fixture | `server/src/scripts/engageE2eSeed.ts`, the established engage browser-test seed |
| Extra local user | One employee on the same throwaway tenant, for permission comparison |
| API / client | `127.0.0.1:3201` / `127.0.0.1:3200` |
| Surface | engage |
| Browse-time send mode | `SEND_MODE=off` |
| Admin role | `admin` on `/api/engage/me`, product `engage` |
| Employee role | `employee` on `/api/engage/me`. Login payload role was `member`. |
| Organization selection | None. Each account belongs to one organization. |

The seed migrates the throwaway database, provisions an engage tenant, and runs the cart simulation through the mock provider in sandbox so customers, journeys, messages, gate decisions, and consent rows exist. That fixture step is the established local test path. It is not a live customer send. Visual browsing then ran with `SEND_MODE=off`. No campaign send, push send, publish, or paid generation was started from the UI.

The existing workspace audit stack on ports 3000/3001 and database `messign_audit` was left in place. The tenant stack is separate.

Screenshots: [../evidence/sprint-00b-1/](../evidence/sprint-00b-1/).

## Login and landing

| Check | Result | Evidence |
|---|---|---|
| Login page | Loads. Clean form captured at 1440 and 390. | `tenant-login-clean-1440.png`, `tenant-login-clean-390.png` |
| Dev auto-login | On this tenant stack it tries the Company-OS demo account, fails, and can show a development credential hint. The hint screenshots were discarded. | Browser observation, E3. Source: `client/src/App.tsx`, `LoginPage.tsx` |
| Post-login landing | Admin and employee both land on `/marketing`. | E3 |
| `/dashboard` | Redirects to `/marketing`. | `tenant-admin-route-dashboard-1440.png` |
| Organization picker | Not present. | E3 |
| Onboarding overlay | Did not appear for these fixture accounts. | E3 |
| Toast overlap | No toast appeared during this tenant capture. | E3 |

## Navigation

Engage tenant navigation is small: Marketing, Settings, and for admin also Admin. Mobile bottom bar is Search and Menu.

The work itself is a tab strip on `/marketing`:

- Everyone: Customers, Journeys, Campaigns, Segments, Templates
- Admin only: Lucy Studio, Website, Settings

This is simpler than the Company-OS shell audited in 00B, and it is still a set of operational tabs rather than a Lucy workspace. Lucy is one admin tab named Lucy Studio. It is not the landing page.

At 390 and 320 the tab strip wraps onto multiple rows. The customer table scrolls inside its card and clips later columns.

## Area-by-area findings

| Area | Tenant result | Evidence level | Notes |
|---|---|---|---|
| Customers | Operational list of 30 synthetic profiles. Search and customer slide-over work. | E3 | Detail shows messages, send-gate allow, journey steps, consent history. Refresh drops the open panel. |
| Segments | Empty state “No segments yet.” | E3 | Fixture created no segments. |
| Journeys | One active cart-abandonment journey. Detail panel shows version and results. | E3 | Stop / new version were not clicked. |
| Campaigns | Empty state. New campaign panel opens. | E3 | Send was not clicked. |
| Templates | Two cart-reminder templates. No copy drafts waiting. | E3 | |
| Email Studio | `/marketing/email-studio` loads an empty studio for admin and employee. | E3 | Generate was not clicked. Projects API returned an empty list for both roles. |
| Content library | Not on the tenant surface. `/marketing/shop` still shows the Customers hub. | E3 | Company-OS offer library is not mounted for tenants. |
| Calendar | Not on the tenant surface. `/marketing/calendar` shows the Customers hub with a Calendar breadcrumb. | E3 | |
| Social | Not present on the tenant hub. | E3 | No Instagram management tab. |
| Website installations | Admin Website tab loads. No installations, no visitors. | E3 | API installations count 0. |
| Push | Website tab includes a Push sub-tab. No installation, so no push send UI was exercised. | E3 | Test push was not sent. |
| Pop-ups | No tenant pop-up builder. `/marketing/builder` shows the Customers hub. | E3 | |
| Integrations | Channel account exists in settings API (mock email). No separate integrations page. | E3 API, settings screen | Secrets were not opened or saved. |
| Settings | Admin Settings tab shows organization sending on, server `SEND_MODE` off, sender name unset, readiness form. | E3 | Nothing saved. Sidebar `/settings` is a separate Appearance placeholder. |
| Lucy | Admin Lucy Studio tab is a campaign-message brief form. Employee does not see the tab. | E3 | Prepare drafts was not submitted, so no model call. |
| Company-OS Lucy Studio | `/marketing/offer/new` shows the Customers hub. | E3 | Tenant API call to `/api/marketing/lucy-studio/turn` returned 403. |

## Permission-restricted experience

Employee hub hides Lucy Studio, Website, Settings, Add customer, and quick actions. The right rail says only a tenant admin can create or change journeys, segments, and templates.

The same employee still sees New journey, New segment, New template, and New campaign, and those buttons open the editors. That UI mismatch is verified. Submitting those forms was not done in the browser.

Runtime API checks with the employee token, empty or invalid bodies, no successful write:

| Request | Status |
|---|---|
| `POST /api/engage/journeys` | 403 Admin role required |
| `POST /api/engage/campaigns` | 403 |
| `POST /api/engage/segments` | 403 |
| `POST /api/engage/templates` | 403 |
| `POST /api/engage/lucy-messages/turn` | 403 |
| `GET /api/engage/website/installations` | 403 |
| `GET /api/engage/settings` | 403 |
| `GET /api/engage/profiles` | 200 |
| `GET /api/engage/email-studio/projects` | 200 |
| `POST /api/engage/email-studio/projects/generate` with a too-short prompt | 400 validation, not 403 |

Email Studio generate is therefore reachable by a tenant employee at the authorization gate. A real generation was not started. Template publish from Email Studio is also `requireEngageUser` only in source; that write was not invoked.

`/admin` redirects the employee to `/marketing`.

## Lucy discoverability

For a tenant admin, Lucy is a tab after Templates, plus no Ask Lucy control on the landing customers table. For a tenant employee, Lucy is absent. The login artwork still shows Dora and Lucy, which does not match the tenant landing page.

## Content recovery

Opening a customer does not put the panel in the URL. Reload returns to the default Customers list. Lucy Studio drafts are described on the page as kept only on that tab. Email Studio has no projects in this fixture, so project recovery was not observed.

## What remains unverified

- Platform organization with product `all` (Company-OS Lucy plus engage tabs) was not re-captured in 00B.1.
- Saved reel library on `main` was not opened, because the checkout was not switched.
- Paid Lucy draft generation, Email Studio generation, campaign send, and push send were not run.
- Website installation, consent-policy publish, and WhatsApp setup were empty or unused in this fixture.
- Accessibility was observed only from screenshots and labels, not with a full assistive-technology pass.
- A populated tenant with campaigns, segments, website installations, and social connections was not available.

## UX issues specific to the tenant product

1. Landing page is a customer table, while the approved product direction is a Lucy workspace.
2. Unknown marketing URLs keep the typed path and a misleading breadcrumb, and render the hub.
3. Employee create buttons contradict the admin-only rail text.
4. Organization sending can read as on while the server send mode is off.
5. Customer tables clip on small screens.
6. Dev login failure can expose a development credential hint. The hint is omitted from this package.
7. Customer and journey panels do not survive refresh.
