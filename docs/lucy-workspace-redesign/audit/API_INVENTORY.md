# API inventory

**Sprint:** 00B
**Evidence:** E1. Handler counts are source counts of route registrations, not a runtime OpenAPI crawl.

## Measured counts

| Measurement | Count | Method |
|---|---|---|
| `router.get/post/put/patch/delete` registrations under `server/src` | 647 | ripgrep count |
| Marketing handlers under `server/src/routes/marketing` and `server/src/modules/marketing` | 130 | ripgrep count |
| Engage handler registrations in engage route files | 132 | ripgrep count of `.get/.post/.put/.patch/.delete` in `*Routes.ts`, `routes.ts`, and website routes |

The 647 figure includes Company-OS modules. Engage named routers are included in the 132 figure and are not all expressed as `router.` calls, so the two engage numbers are reported separately from the 647.

## Mounts

Global order in `server/src/index.ts`: health, rate limits, `optionalJwt`, `tenantGuard`, then routers and `initializeModules()`.

| Prefix | Auth | Notes |
|---|---|---|
| `/api/auth` | Public login/refresh; JWT on session routes | Tenant-allowed |
| `/api/health` | None | Tenant-allowed |
| `/api/engage` | Engage user, API key, site key, or webhook signature | Tenant-allowed |
| `/api/marketing` | `requireJwt` + `reimbursementAuth` | Closed to engage tenants by `tenantGuard` |
| `/api/v2/ai` | `requireAuth` | Dora v2 |
| `/api/dora/*` | Auth | Company-OS Dora |
| Module namespaces `/api/{namespace}` | Per module | Frozen modules unmounted when `PRODUCT_SURFACE=engage` |

## Engage mounts

From `server/src/engage/routes.ts`:

`/channel-accounts`, `/profiles`, `/v1`, `/imports`, `/webhooks`, `/unsubscribe`, `/templates`, `/journeys`, `/campaigns`, `/copy-drafts`, `/lucy-messages`, `/segments`, `/settings`, `/website/v1`, `/website`, `/whatsapp`, `/reel-videos`, `/email-studio`, plus `/me`, `/key/me`, and platform admin organization provisioning.

Authorization pattern:

- Read operations generally use `requireEngageUser`.
- Campaign create and resume use `requireEngageAdmin` (`campaignRoutes.ts`).
- Lucy message turn and revise use `requireEngageUser` and `requireEngageAdmin` (`lucyMessageRoutes.ts`).
- Email Studio uses `requireEngageUser` (`emailStudioRoutes.ts`).
- Ingestion uses `requireApiKey` and scopes `ingest` and `journeys:trigger`.

## Marketing mounts

From `server/src/modules/marketing/routes/index.ts`:

`/campaigns`, `/content`, `/lucy-studio`, `/leads`, `/emails`, `/pages`, `/popups`, `/documents`, `/brand-profile`, `/dashboard`, `/approvals`, `/calendar`, `/templates`, `/overlay-assets`, `/batch`, `/performance`, `/brand-profiles`, `/automations`, `/instagram`, `/compliance`, `/competitors`.

Lucy Studio endpoints:

- `POST /api/marketing/lucy-studio/turn`
- `POST /api/marketing/lucy-studio/draft`

Both sit behind the marketing module auth, including `reimbursementAuth`.

## Webhooks and public engage endpoints

| Endpoint | Credential |
|---|---|
| `GET/POST /api/engage/webhooks/:accountId` | Provider signature |
| `/api/engage/website/v1/*` | Site key |
| `/api/engage/unsubscribe` and client `/u/:token` | Signed unsubscribe token |
| `POST /api/marketing/performance/webhook` | User JWT in the marketing router; no provider signature verification found |

## Send-capable APIs

Engage dispatch is the customer send path for email and WhatsApp, behind `evaluateGate` and `SEND_MODE`. SMS has gate rules and a mock adapter, and no live SMS provider adapter is registered in `registerBuiltInAdapters()`.

Website push dispatch rechecks consent and does not read `SEND_MODE` (`server/src/engage/website/pushDispatch.ts`).

Legacy marketing publisher adapters can call Instagram, X, LinkedIn, and email providers only when `SEND_MODE=live` and the publisher cron is enabled.

This audit did not invoke any send endpoint.
