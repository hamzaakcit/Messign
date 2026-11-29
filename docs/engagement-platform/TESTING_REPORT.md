# Engagement platform — testing report

Session 1 tests were run on 26 November 2026 from `server/` with Vitest 4.0.18. The integration database was a new local database, `engage_scratch`, on Postgres.app PostgreSQL 18.6. The connection was `postgresql://hamzaakcit@127.0.0.1:5432/engage_scratch`, passed only as `ENGAGE_TEST_ADMIN_URL` for these commands. `public.schema_migrations` in that database contains `141_engage_website_installations.sql`.

`messign_reimbursement` on the same Postgres.app instance has no `public.schema_migrations` table. The production Railway database was not migrated and was not queried. After the website integration tests, `engage_scratch` had zero `website_installations` rows whose origin contained `messign.com`. Those rows are synthetic test tenants created by the fixture, not a pilot.

`npx tsc --noEmit` in `server/` completed with no errors before the test runs below. The unit file was re-run after a redirect assertion was added; that re-run is the unit result recorded here.

## Commands and results

| Command | Result |
| --- | --- |
| `npx vitest run src/__tests__/engage/engageWebsite.unit.test.ts` | 10 passed (this is the run after the redirect assertion) |
| `npx vitest run src/__tests__/engage/engageCredentialsUnit.test.ts src/__tests__/services/corsOrigins.test.ts src/__tests__/middleware/tenantGuardWiring.test.ts` (the invocation also included the unit file, before the redirect assertion) | 29 + 5 + 2 passed for those three files |
| `ENGAGE_TEST_ADMIN_URL=…/engage_scratch npx vitest run src/__tests__/engage/engageWebsite.integration.test.ts` | 14 passed |
| same env, `engageIsolation.integration.test.ts` | 15 passed |
| same env, `engageIngest.integration.test.ts` | 29 passed |
| same env, `engageMessages.integration.test.ts` | 53 passed |
| same env, `engageGate.integration.test.ts` | 33 passed |

These were the implementation-time runs. The full-directory result is in the final validation section below. Client tests were not run. No browser UI was changed, so no browser pass was done.

## What the new tests cover

Unit tests, without a database:

- Canonical origins, and rejection of uppercase hosts, default ports, trailing slashes, userinfo, paths, queries, fragments, whitespace, IP hosts, `.local`, and localhost outside a development installation.
- Audience `test`, `live`, and `none`, including a closed verification timestamp.
- Split DNS TXT chunks, ambiguous records, and mismatches.
- Mixed public/private DNS answers, DNS rebinding, a blocked address on the second lookup, and a hard failure on one address family.
- `HTTP_PROXY` / `HTTPS_PROXY` do not redirect a pinned loopback fetch. A `302` is not followed.
- `msk_` is not an `mke_` API key, and the reverse.

Integration tests, on `engage_scratch`:

- Create, duplicate origin, member rejection, cross-tenant `404`, platform organization rejection, and bootstrap of an `engage` tenant.
- Production process rejects development installations and localhost. Development process rejects production installations. An unset `ENGAGE_WEBSITE_ENVIRONMENT` fails closed.
- Key create, rotate, and revoke. Unknown, revoked, and origin-mismatched keys share one `401` body and set no `Access-Control-Allow-Origin`. An `mke_` key is rejected the same way. An `msk_` key is rejected by `/api/engage/key/me`.
- Challenge issue, throttle, replacement, expiry, split-TXT DNS match, file mismatch, and a failed check that does not clear an open window. A pass leaves status `pending` and mode `test`.
- Activate does not change mode. A second activate is idempotent. Disable forces mode `test`. Concurrent activates stay `active` and `test`. Concurrent disable and live mode end as `disabled` and `test`. A second tenant cannot activate the same origin.
- Test audience requires an unrevoked enrollment. Live audience does not. Revoked enrollment returns `none`.
- A past `verification_expires_at` is denied even when the cache update throws and the status column still says `verified`.
- Twenty-five concurrent quota updates with a cap of 5 leave `resolve_count` at 5. A failed key does not increment that row.
- A resolve body over 4 KiB returns `413`.
- Logged resolve output does not contain the site key. Public JSON does not contain the organization id.
- `OPTIONS` allows a pending and an active origin, and does not allow a disabled origin or an unknown origin. `/api/health` still uses the global allowlist: a registered customer origin is not allowed there, and an allowlisted origin still is.

The isolation suite seeded the five new tables and checked forced RLS, tenant policies, and the two lookup policies.

## Final validation — full Engage suite

Command, from `server/`, after the validation fixes:

`ENGAGE_TEST_ADMIN_URL=postgresql://hamzaakcit@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/`

Vitest 4.0.18. Finished in 95 seconds with exit code 0.

| | Count |
| --- | --- |
| Passed | 1376 |
| Failed | 0 |
| Skipped | 0 |
| Test files | 78 files, 350 suites, all passed |

`npx tsc --noEmit` completed with no errors after the same fixes.

An earlier run of the same directory, before those fixes, reported 1375 tests: 1372 passed and 3 failed.

- Two failures were introduced by Session 1 and are fixed. `engage/routes.ts` imported the legacy pool, which the import lint forbids outside bootstrap. `engage/website/limits.ts` used `process.env[name]`, which that lint treats as a provider-credential read. Named `ENGAGE_WEBSITE_*` reads replaced it. The import lint then passed (10 tests).
- One failure was in `engageOps.integration.test.ts`, "passes on a good database, and catches a lost event…". That check reads every message and consent row in the shared scratch database. It failed while other files were writing those tables, then passed when run alone (14 tests) and passed again in the final full run. It is not a Session 1 schema failure.

The website integration file in the final suite includes the regression for a challenge replaced during an in-flight file check (15 tests in that file).

## Automated, live, and production

Automated and completed: the Engage suite above, on local `engage_scratch` only. Typecheck of `server/`. No client tests, because no client file changed.

Live operational tests still outstanding: DNS TXT and file verification against a real site, including `www.messign.com`; a browser preflight from that origin to the API; rate limits across more than one API replica.

Production deployment was not performed. Migration 141 was not applied to the production database. The local scratch database is the only place it has been applied.

## Session 2 — SDK loader

Run from the repository root on 26 November 2026, after the production SDK build:

`npm test --workspace=sdk`

`npm run type-check --workspace=sdk`

Vitest 4.0.18. 26 passed, 0 failed, 5 files. `tsc --noEmit -p sdk/tsconfig.json` completed with no errors. The tests load the minified files in `client/public/sdk/v1/`, not the TypeScript modules alone. The production build reported `loader.js` at 835 bytes (457 gzipped) and `messign.4b0b15954c.js` at 6,640 bytes (2,575 gzipped).

The artifact tests cover valid and invalid site keys, duplicate `init`, queue order, enrollment format and persistence, the resolve URL, `Content-Type`, `X-Site-Key`, `credentials: "omit"`, and the absence of `Origin`, `Authorization`, and `Cookie`. They cover audiences `test`, `live`, and `none`, and they cover 401, 403, 429, 503, network failure, timeout, malformed JSON, and a body that does not match the schema. They cover the 30-second success cache, a tampered expiry, a different origin, the 5-second 403 cache, a later success after that record expires, and blocked `localStorage`. They also assert one runtime script when the snippet is included twice, no request other than resolve, no customer DOM change, no cookie, no service-worker registration, and no notification-permission request. `ChatNotificationPrompt.tsx` still contains `Notification.requestPermission`, and the SDK bundle does not.

A local server that follows the Vercel rule — serve a real file first, then apply the rewrite — returned `application/javascript` for `/sdk/v1/loader.js` with `Cache-Control: public, max-age=300, must-revalidate`, and the same content type for `messign.4b0b15954c.js` with `Cache-Control: public, max-age=31536000, immutable`. A missing `/sdk/v1/does-not-exist.js` and a `.map` URL returned 404 and not the SPA HTML. `/login` still returned `text/html`. No `.map` file is written. `client/vercel.json` and the root `vercel.json` both exclude `/sdk/` from the SPA rewrite and set those cache headers. Neither header rule sets `Content-Type`.

`npm run build --workspace=client` is the command Vercel runs with Root Directory `client`. It completed, including `tsc -b` and Vite. `client/dist/sdk/v1/` contains only `loader.js` and `messign.4b0b15954c.js`. Those bytes match `client/public/sdk/v1/`. The runtime contains `https://server-production-7283.up.railway.app` and does not contain the development API origin. `client/dist/sdk/v1-dev` is absent. `npx vite preview` served the loader and the runtime as `text/javascript`, `/login` and `/signup` as `text/html`, and an existing `/assets/*.js` file as JavaScript. Vite preview does not read `vercel.json`, so it still returns `index.html` for a missing `/sdk/` path and does not apply the cache headers. Those two checks belong to Vercel, and the local routing server above covers them.

`curl -I https://www.messign.com/sdk/v1/loader.js` returned `content-type: text/html; charset=utf-8` and `content-disposition: inline; filename="index.html"`. Production was not deployed. The live deployment was built before these files existed, and its catch-all rewrite sends that miss to `index.html`.

No migration was applied in this session. No pilot installation was created. The Company OS chat notification files were not edited.
