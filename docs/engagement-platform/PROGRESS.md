# Engagement platform — progress

Session 1 is the website-installation foundation. It is implemented on the server. Nothing in this session sends a message, renders a campaign, or registers a browser worker.

## Done in this session

- Migration `141_engage_website_installations.sql` creates five tables: `website_installations`, `site_keys`, `installation_test_enrollments`, `website_verification_checks`, and `website_quota_buckets`. Each has `organization_id`, forced row-level security, and a tenant policy. Two extra `SELECT` policies exist: site-key hash lookup, and origin lookup for CORS preflight. Verification evidence is append-only for the `messign_engage` role.
- Tenant-admin installation create, list, get, activate, disable, and mode change.
- Platform-admin bootstrap: `POST /api/engage/admin/organizations/:orgId/website-installations`, only when `organizations.product` is `engage` and `engage.tenant_settings` exists.
- Site keys (`msk_`): create, rotate (revokes every unrevoked key, then inserts one), revoke. Stored as SHA-256. Plaintext is returned once.
- Verification challenges (`msv_`): 24-hour expiry, a new challenge replaces the hash, checks are throttled, DNS TXT and pinned file fetch. A pass opens a 30-day window and does not activate or change mode.
- Test-browser enrollments (`mbt_`): server-generated, hashed, revocable, scope fixed to `test`.
- Public `POST /api/engage/website/v1/resolve` and its `OPTIONS` preflight. The global credentialed CORS middleware does not run on this path.
- Atomic daily resolve quota, plus in-process per-IP and per-installation minute limits.
- Environment variable `ENGAGE_WEBSITE_ENVIRONMENT`. Unset fails closed. A process only creates and resolves installations of its own environment.

Applied on the local scratch database `engage_scratch` only. See `TESTING_REPORT.md`.

## Not done

These were out of scope and were not started:

- Browser SDK. Session 2 later added the loader only. See below.
- Service worker
- Push subscriptions, delivery, or VAPID
- Pop-up campaigns or rendering
- Campaign sender or journey changes
- Event ingestion (`event_count` exists and stays at 0)
- A production pilot organization or installation
- Changes to Company OS chat notifications

No customer origin was registered. `www.messign.com` is not referenced by the migration or the engine.

## Final validation (26 November 2026)

The full Engage suite under `server/src/__tests__/engage/` completed successfully after two small fixes found by that suite. Result: 1376 passed, 0 failed, 0 skipped. `npx tsc --noEmit` completed with no errors. Details are in `TESTING_REPORT.md`.

Fixes made during validation, with regression coverage:

- A verification pass now requires the challenge hash that was checked to still be the current, unexpired hash. A replacement issued while DNS or the file fetch is in flight does not open a window.
- The platform installation route no longer imports the legacy database pool. That lookup lives in `engage/bootstrap/provisionOrganization.ts`, which is the allowed place.
- Website rate limits read named environment variables. They no longer use `process.env[name]`, which the Engage import lint treats as a provider-credential read.

Production has not been deployed and migration 141 has not been applied there. No live DNS, file, or browser check against `www.messign.com` was run.

## Session 2 — website SDK loader

The SDK is a separate package, `sdk/`. It does not ship inside the React bundle. The client build writes two static files and Vite copies them into `client/dist`:

- `client/public/sdk/v1/loader.js` — 835 bytes, 457 bytes gzipped. Stable URL.
- `client/public/sdk/v1/messign.4b0b15954c.js` — 6,640 bytes, 2,575 bytes gzipped. The hash changes when the runtime changes.

The loader reads `data-site-key` from its own script tag and loads the hashed runtime. The runtime calls the existing `POST /api/engage/website/v1/resolve` and then stops. A successful response is remembered in memory. `audience: "none"` is a successful stop. No second request is made.

Installation is documented in `SDK.md`.

## Still not done

These were not started:

- Visitor identity, profile creation, or profile association
- Consent
- Event ingestion
- Push, notification permission, or a service worker
- Pop-ups, campaign retrieval, personalization, or analytics
- New API endpoints or database migrations
- A production pilot installation
- A production deploy of the SDK

`curl -I https://www.messign.com/sdk/v1/loader.js` on 26 November 2026 returned `content-type: text/html` and `content-disposition: inline; filename="index.html"`. The live deployment does not contain `client/dist/sdk/v1/loader.js`, and its catch-all rewrite sends that miss to `index.html`. `client/vercel.json` now excludes `/sdk/` from the SPA rewrite, so a deployment of this build serves the real file as JavaScript and returns 404 when an SDK path is missing. That deployment has not been made.
