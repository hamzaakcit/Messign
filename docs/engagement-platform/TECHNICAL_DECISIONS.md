# Engagement platform — technical decisions

Session 1 follows the approved installation design. The notes below are the choices the codebase forced, and the controls that implement the design.

## Tenant and credential boundary

The tenant on an admin route comes from the session (`requireEngageUser` and `requireEngageAdmin`). The tenant on public resolve comes from the `site_keys` row found by hash. The browser never sends `organization_id`, and resolve never returns it.

`msk_` is a publishable installation credential. `looksLikeApiKey` still accepts only `mke_`, so a site key cannot pass the secret ingestion middleware. `mke_` cannot pass the site-key check. `mbt_` is a test-browser enrollment id, not a login. `msv_` is a verification challenge.

Hashes are SHA-256 hex. Comparison uses `timingSafeEqual` on the digests. Logs go through `engage/log.ts`. Value redaction covers `msk_`, `mbt_`, and `msv_` as well as `mke_`. Field names `siteKey`, `browserId`, and `token` are redacted if they are logged.

## Database

Migration `141` is the next file after `140_marketing_content_brand_logo.sql`. The runner sorts filenames lexicographically. The migration inserts no rows.

Child rows use a composite foreign key `(installation_id, organization_id)` so a tenant cannot attach a row to another tenant's installation id. `site_keys` has `UNIQUE (id, organization_id)` so `replaces_id` can use the same composite key.

One active installation per `(origin, environment)` is a partial unique index. Two tenants may both have a pending row for the same origin. Activation that loses the race returns `409 origin_active_elsewhere`.

`CHECK (mode <> 'live' OR (status = 'active' AND verification_status = 'verified'))` rejects a live disabled row. Disable sets `status` and `mode` in one `UPDATE`.

Decisions use `verification_expires_at`, not the cached `verification_status`. A failed cache update still denies the request.

The isolation suite's policy check now also accepts `lookup_site_key_hash` on `site_keys` and `lookup_origin` on `website_installations`. No new `SECURITY DEFINER` function was added. Lookups set transaction-local `current_setting` values, the same pattern as `engage.lookup_key_hash`.

## CORS

`mountHttpCors` in `server/src/config/httpCors.ts` skips the existing global CORS middleware for `/api/engage/website/v1/resolve` only. Socket.IO CORS is unchanged. The skip is `app.use(fn)` with no `/api/` mount, so it does not sit between `optionalJwt` and `tenantGuard`.

`OPTIONS` has no site key. It reflects `Origin` only when a non-disabled installation for this process environment has that exact origin. The response sets `Access-Control-Allow-Origin` to that origin, `Vary: Origin`, methods `POST`, headers `Content-Type, X-Site-Key`, and `Access-Control-Max-Age: 600`. It does not set `Access-Control-Allow-Credentials`. An unknown origin, a disabled installation, a database error, or an unset environment gets `204` with no allow-origin header. An over-limit preflight gets `429` with no allow-origin header.

A matched site key may set the allow-origin header before a later `403`. An unknown key, a revoked key, and an origin mismatch share `401 { "error": "Invalid site key" }` and set no allow-origin header.

Helmet's `Cross-Origin-Resource-Policy: same-origin` would hide a cross-origin resolve body from the browser. Resolve and its preflight set `Cross-Origin-Resource-Policy: cross-origin` on that path only.

## Verification fetch

The file URL is always `<stored origin>/.well-known/messign-site.txt`. The client does not supply a URL. The client uses `http.request` / `https.request` with a custom `lookup` that returns only the pinned address, so `HTTP_PROXY` and `HTTPS_PROXY` are not consulted and redirects are not followed. TLS keeps `rejectUnauthorized` and `servername`.

Addresses are classified with `node:net` `BlockList`: loopback, private, link-local, CGNAT, documentation, multicast, reserved, and metadata ranges, including IPv4-mapped IPv6. Any blocked address in a lookup rejects it. A second lookup that drops the pin or introduces a blocked address is `rebinding`. A hard failure on either family is `lookup_failed` even if the other family returned addresses.

Loopback is pinned to `127.0.0.1` only when the process environment is `development` and the origin is `http://localhost` or `http://127.0.0.1`.

DNS reads `_messign-site.<exact host>` only. TXT chunks are joined. Exactly one record may start with `messign-site-verify=`. This does not read or write MX, SPF, DKIM, or DMARC.

## Quotas and limits

Daily resolve quota is one transaction: insert a zero row `ON CONFLICT DO NOTHING`, then `UPDATE ... SET resolve_count = resolve_count + 1 WHERE resolve_count < limit RETURNING`. Failed authentication does not consume it. The in-process IP and per-installation minute counters are per replica, the same limitation as the existing ingestion limiter. An explicit positive environment override is the cap. When unset, production uses the documented default and any other `NODE_ENV` multiplies that default by 10.

The resolve JSON parser limit is 4 KiB. Other routes stay at 1 MiB. Webhook raw-body handling is unchanged.

## What Session 1 did not change

Email, SMS, WhatsApp, journeys, campaigns, and the Company OS notification prompt were not modified. The public resolve path does not read or write profiles.

## Session 2 — SDK delivery

The SDK is built with esbuild from `client/scripts/build-sdk.mjs`, which the client `npm run build` runs before `tsc` and Vite. Vercel’s project root is `client`, so the live settings are the client build command `npm run build`, the Vite output `client/dist`, and [`client/vercel.json`](../../client/vercel.json). The root [`vercel.json`](../../vercel.json) is not applied while the project root stays `client`. It carries the same rewrite and SDK headers so the two files do not diverge.

Vite copies real files from `client/public/sdk/v1/` into `client/dist/sdk/v1/`. Vercel checks the output directory before rewrites, so an existing `loader.js` is served as JavaScript. The SPA rewrite is `/((?!sdk/).*)` → `/index.html`. Paths under `/sdk/` are outside that rewrite. A missing SDK file is a platform 404. `/login`, `/signup`, `/marketing`, and every other Workspace route still fall through to `index.html`. The header rules set cache lifetime and do not force `Content-Type`, so a response that is still HTML cannot be labeled as JavaScript.

The live `text/html` response on `https://www.messign.com/sdk/v1/loader.js` is the current production deployment. That deployment was built before these files existed, and its rewrite sent the miss to `index.html`. The files are not on the domain until a deployment that contains this build is approved.

`/sdk/v1/loader.js` is cached for five minutes (`public, max-age=300, must-revalidate`). The hashed runtime and the hashed pop-up chunk are cached for one year and marked immutable. `messign-popups.js` is the newest chunk under a fixed name, never kept without asking; a runtime loads it when a deploy has removed its own (ADR-028). Source maps are not generated. The customer snippet does not change when the runtime hash changes.

The production build compiles in `https://server-production-7283.up.railway.app`. `SDK_ENV=development` compiles in `http://127.0.0.1:3001` and writes `client/public/sdk/v1-dev/` instead. A production build deletes that development directory so it is not published. A page cannot pass an API origin. The browser sets `Origin` itself. The resolve request uses `credentials: "omit"` and does not send cookies or an `Authorization` header.

The recommended snippet is an external script with `data-site-key`. The loader reads that attribute through `document.currentScript` while the classic script is executing, so the customer does not need `script-src 'unsafe-inline'`. `script-src` must allow `https://www.messign.com`, and `connect-src` must allow the API origin.

`window.Messign` remains a queue for two commands only. If a function is already there, the loader does not replace it. It pushes `init` from the attribute, then the runtime drains the queue in order. That is how `Messign('enroll', { browserId })` can be issued before the runtime loads, or from the console after it loads, without putting an inline script in the page. Any other command is ignored. It is not stored as a feature. A second `init` does not fetch again and a second copy of the loader does not insert another runtime.

The site key must match `^msk_[A-Za-z0-9_-]{8}_[A-Za-z0-9_-]{32,}$` before any request. The browser id must match `^mbt_[A-Za-z0-9_-]{43}$`. That is `mbt_` plus the 43-character base64url form of 32 random bytes, which is what `generateBrowserId` returns. The SDK does not generate an id. The full site key is not written to the console or to a storage key. Storage is namespaced by origin, the site-key prefix, and major version `v1`.

A successful resolve is cached for at most 30 seconds. A cached record is used only when its expiry is still inside that window and the body passes the same schema check as a live response. A 401 is not cached. A 403 is cached for 5 seconds, under the same origin and prefix. A record with an expiry further out than its allowed lifetime is ignored. The cached audience is not an authorization decision. A stored test-browser id skips the cache, and storing a new id deletes the cached resolve, so the next resolve asks the server. Blocked or missing `localStorage` does not stop that request.

Retries are limited to three attempts. The wait is 200 ms and then 400 ms, or the `Retry-After` value when it is present, capped at 5 seconds. Network errors, timeouts (8 seconds), 429, and 503 are retried. 401, 403, a malformed body, and an unexpected schema are not. The only fields kept from a success are `installationId`, `environment`, `mode`, and `audience`. An organization id in the JSON is ignored.
