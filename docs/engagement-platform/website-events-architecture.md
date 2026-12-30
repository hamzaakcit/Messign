# Website Events & Analytics — architecture (Phase 6, pre-implementation)

Written before any Phase 6 code, per the Phase 6 spec's own gate ("do not start implementation until the architecture ... has been established"). PR #95 (Phases 1-5: website installations, visitors, consent, the public banner) is merged into `main`; this document assumes that code as given and does not re-derive it.

No code changes accompany this document. It ends with a proposed sub-phase breakdown for review.

## 1. What already exists (audit)

- **Installations, site keys, CORS, rate limits** (`server/src/engage/website/{installations,siteKeys,authenticate,publicCors,limits}.ts`, migration 141): an `msk_` site key plus `Origin` header resolves to an active, verified, same-environment installation. Public paths (`resolve`, `visitors`, `consent`, `consent/policy`) answer their own CORS preflight (`isWebsitePublicPath`/`handleWebsitePreflight`) and never set `Access-Control-Allow-Credentials`. Per-IP and per-installation minute limits, plus a daily quota bucket per installation (`engage.website_quota_buckets`). **That table already has an unused `event_count` column** — the schema was built anticipating this phase.
- **Anonymous visitors** (migration 142-143, 147): `engage.website_visitors`, keyed by `id uuid`, hashed `mvi_` token, `installation_id`, `environment`. No `profile_id` — a website visitor is not a CRM profile. Essential-only; issuance requires a current essential grant and (if a policy is published) a consent receipt.
- **Consent** (migration 144-146, `server/src/engage/website/{consent,consentAdmin}.ts`, `sdk/src/banner.ts`): four categories (`essential`, `analytics`, `personalization`, `website_marketing`), one ledger (`engage.website_consent_events`/`_state`), a `client_consent_id` independent of any visitor. The `analytics` category is fully built end to end — admin can publish it, the SDK banner collects a decision for it, the record is queryable — but **nothing anywhere currently reads it**. Phase 6 is its first real consumer.
- **Server-to-server event ingestion** (WP-08, `engage.events`/`engage.event_keys`, migration 114): monthly-**partitioned by `occurred_at`**, immutable, deduplicated via a separate keys table on `(organization_id, client_event_id)`, a transactional trigger outbox for journeys. It requires `profile_id` to reference an **existing, live** `engage.profiles` row (`findLiveProfileId`), auth'd via tenant `mke_` API keys. This is a private, authenticated, server-side path for a tenant's own backend — not reachable by a browser, and structurally wrong for an anonymous visitor (there is no profile to attach to, and extending `profile_id` to allow null would weaken a constraint the journey/segmentation system already depends on). **Conclusion: website events need their own table, not a `profile_id NOT NULL` row in `engage.events`.** This matches the Phase 6 spec's own instruction not to touch `engage.events`'s semantics.
- **Journey/messaging analytics** (WP-21, `server/src/engage/analytics/journeyAnalytics.ts`): conversion/holdout analytics computed live from `enrollments`/`messages`/`engage.events`. Nothing about on-site browsing behavior exists today; this is a separate concern from Phase 6.
- **Background jobs**: pg-boss, one handler per concern (`registerEngagePartitionJob`, `registerEngageVisitorRetentionJob`, etc.), each its own file under `server/src/engage/`, registered in `server/src/index.ts`. `ensureUpcomingEventPartitions` already creates the next two days of `engage.events` partitions hourly, bounded by `ensure_event_partition`'s own 2-day window (migration 114).
- **Admin UI** (`client/src/engage/WebsiteView.tsx`): one `WebsiteSection` component, per-installation cards, a visitors tab and a consent tab reached by `onOpen`/section routing. A events/analytics view is a natural third tab on the same installation.

## 2. Event lifecycle

```
Messign('page')                 → a page_view with { url, referrer, title } filled in by the SDK
Messign('track', { name, properties }) → one named event, validated client-side against the same shape the server enforces

           ↓ (same consent read the banner already uses — no second consent system)

category = classify(name)       → 'analytics' | 'personalization' | 'website_marketing' (never 'essential')
grant    = current decision for `category`, for the active policy version

           grant !== 'granted'  → dropped client-side, nothing sent, nothing logged beyond the existing debug() line
           grant === 'granted'  → queued, sent with the visitor token (if one exists) or no visitor id at all

           ↓ POST /api/engage/website/v1/events  (site key + Origin, same gate as resolve/consent)

server re-checks the SAME category's consent server-side (never trusts the client's say-so)
           ↓
dedup on (installation_id, client_event_id) → INSERT into engage.website_events, partitioned by occurred_at
           ↓
daily quota bucket (website_quota_buckets.event_count) incremented atomically
           ↓ (async, hourly job, not in the request path)
daily rollup job aggregates yesterday's (and today's, idempotently) partition into
engage.website_event_daily_stats, keyed by (installation_id, day, event_name)
           ↓
admin dashboard reads only the rollup table, never raw events, for any date range view
```

Events never carry a `profile_id` and are never merged into `engage.profiles`/`engage.events`. If a later phase wants to connect a website visitor to a known customer (the identity-merge problem flagged in the backlog's post-90-day list), that is a new, separate, unscoped decision — not something this phase's data model should pre-empt by smuggling a profile reference in now.

## 3. SDK-to-API flow

Two new commands, following the `visitor`/`consentBanner` convention exactly (explicit, ignored before `init`, no automatic firing from `init`/`enroll`/the loader):

- `Messign('track', { name, properties? })` — one custom or standard-taxonomy event.
- `Messign('page', { properties? })` — sugar for `Messign('track', { name: 'page_view', properties: { url: location.href, referrer: document.referrer, title: document.title, ...properties } })`. No automatic firing on history changes or SPA route changes in this phase — that is exactly the "automatic click/form/page tracking without a separately designed opt-in" the spec tells us not to add yet.

Both commands:
1. Validate `name` against `^[a-z][a-z0-9_]{0,63}$` (same regex `engage.events` already uses) and `properties` against a size- and depth-bounded JSON object (reuse the same shape-checking style as `parseConsentPolicy`/`parseConsentCommand` in `sdk/src/schema.ts` — reject, never coerce).
2. Classify the event into a consent category (table below) and read the **current, already-fetched** consent record the same way `banner.ts` does (`readConsentSlot` + `alignConsent` to the live policy version) — no new policy fetch, no new storage key.
3. If that category is not `'granted'` at the current policy version: drop silently (matches "A browser-side consent check is not sufficient authorization" — this is a courtesy to avoid a network call that the server will refuse anyway, not the authorization itself).
4. If granted: queue the event (an in-memory array, flushed on a short timer or `visibilitychange`/`pagehide`, capped — see §5) and POST with the site key, the visitor token if one is stored (omitted otherwise), and a client-generated idempotency id.

No command returns a promise the host page can chain analytics logic on top of (consistent with `consent`/`visitor` today); `messign_debug` logging is the only observability surface, as now.

## 4. Consent authorization (the critical requirement)

Standard taxonomy → default category. A tenant can override per-event-name via a `properties.__category` escape hatch for advanced use (e.g. a promo-banner click they consider `website_marketing`); absent that, the default applies:

| Event | Default category |
|---|---|
| `page_view`, `page_exit`, `click`, `search`, `product_view` | `analytics` |
| `form_submit`, `add_to_cart`, `remove_from_cart`, `checkout_started`, `purchase` | `analytics` |
| custom event names | `analytics` unless tagged otherwise |

Every standard event defaults to `analytics` ("measures how this website is used" is exactly what this phase does); `personalization` and `website_marketing` exist as escape hatches for a tenant's own custom events, not because any standard event implies them. This keeps the mapping simple and matches the existing category copy exactly — no new claims are invented about what a category means.

Server-side enforcement (never trust the client):
- The `/events` handler re-derives the category from the submitted event (same classify function, imported once, used by both the SDK bundle and the server — **not duplicated logic**, literally the same small pure function compiled into both, same as `CONSENT_CATEGORIES` already is today in both `sdk/src/cache.ts` and `server/src/engage/website/consent.ts` independently; Phase 6 should instead share one source of truth — see §9, this is worth fixing for both old and new code while touching this area).
- It reads the current consent state for the submitted `clientConsentId` (not the visitor id — consent is tracked by `client_consent_id`, exactly as Phases 1-5 already do) at the **current published policy version** only. A stale `policyVersion` in the request, or no decision at all, or `denied`/`withdrawn`, is a `403 consent_required` — not a 400, not a silent 200. No event row is written.
- Withdrawal takes effect immediately: withdrawing essential already clears `storage_withdrawn_at` and the local token (existing code); the events endpoint additionally checks that the visitor (if a token was sent) is not `storage_withdrawn_at IS NOT NULL` before accepting a non-essential-category event tied to that visitor, so a withdrawn visitor's in-flight queued events (sent before the page reloaded) are rejected, not silently accepted.
- A policy version change is handled exactly as Phase 5 already handles it for the banner: an old-version decision counts as unset for the new version. No event is accepted on the strength of a stale version's grant.

## 5. Ingestion endpoint

`POST /api/engage/website/v1/events` (plural — a batch of up to N events in one call, since page activity naturally produces several in a burst), added to `isWebsitePublicPath` alongside `resolve`/`visitors`/`consent`, with the exact same CORS/credentials/no-cookies posture.

Per-request validation, in order (fail fast, cheapest checks first — matches `consent.ts`'s existing `openSite` shape):
1. Site key + Origin → active, verified, same-environment installation (existing `authenticateSiteKey`/`installationGate`, unchanged).
2. Per-IP and per-installation rate limit (new limiter functions alongside `allowConsentReadIp`/`allowConsentWriteIp` in `limits.ts`, same shape).
3. Daily quota: atomic increment of `website_quota_buckets.event_count` against a configurable per-installation cap (same pattern as `consumeResolveQuota`); over cap → `429`, no partial batch accepted.
4. Payload shape: batch size capped (e.g. 20 events/request), each event's `name`/`properties` validated, total request body capped at a small JSON limit (the resolve path's 4 KiB is too small for a batch; events gets its own, still bounded, limit — e.g. 16 KiB).
5. Per-event consent check (§4) — a batch can be partially accepted; each event's own category is checked independently, and the response reports which indices were accepted vs. rejected (`consent_required`) so the SDK can drop the rejected ones from its queue without resending forever, without being a public oracle of "what's my current consent" (the response never echoes anything the caller doesn't already know from its own request).
6. Dedup: `(installation_id, client_event_id)` unique, same two-table pattern as `engage.events`/`engage.event_keys` — a retried request with the same idempotency id for an already-accepted event is a no-op `200`, not a duplicate row.

Synchronous, not queued: the insert is a single cheap transaction (partition already exists, ahead of time, same as `engage.events`); there is no fan-out, no trigger outbox, no journey to kick off. A queue would add latency and failure modes for no benefit the spec can point to — matches "do not add Redis or queue complexity unless it provides a measurable benefit."

Error codes mirror the existing website API style exactly: `{ error, code }`, generic messages, no internal detail, no tenant/org id ever in a public response (already true everywhere else in this API; events inherits it by reusing the same `codeReply`/`send` helpers from `consent.ts`/`resolve.ts`).

## 6. Data model

```sql
-- engage.website_events: one row per accepted event. Partitioned by occurred_at, same monthly scheme as
-- engage.events (migration 114), via a new engage.ensure_website_event_partition(ts) — same shape, same
-- accepted window (now() - 400 days .. now() + 2 days), same SECURITY DEFINER / fixed-shape guard against
-- a bad client creating arbitrary tables.
CREATE TABLE engage.website_events (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  installation_id uuid NOT NULL,
  visitor_id uuid,                         -- nullable: an event can fire before Messign('visitor') ever runs
  client_consent_id uuid NOT NULL,          -- the consent subject that authorized this event (never null)
  client_event_id text NOT NULL CHECK (char_length(client_event_id) BETWEEN 1 AND 200),
  name text NOT NULL CHECK (name ~ '^[a-z][a-z0-9_]{0,63}$'),
  category text NOT NULL CHECK (category IN ('analytics', 'personalization', 'website_marketing')),
  policy_version integer NOT NULL CHECK (policy_version > 0),
  properties jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(properties) = 'object'),
  occurred_at timestamptz NOT NULL,          -- client-reported event time
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, id, occurred_at),
  FOREIGN KEY (installation_id, organization_id)
    REFERENCES engage.website_installations (id, organization_id) ON DELETE CASCADE
  -- visitor_id is NOT a foreign key to website_visitors: a visitor row can be deleted by retention (30 days
  -- after revoke/withdrawal, migration 147) while its historical events are kept for the tenant's own
  -- retention window. An orphaned visitor_id is expected, not an integrity failure.
) PARTITION BY RANGE (occurred_at);

CREATE TABLE engage.website_event_keys (     -- dedup, same two-table shape as engage.event_keys
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  installation_id uuid NOT NULL,
  client_event_id text NOT NULL CHECK (char_length(client_event_id) BETWEEN 1 AND 200),
  event_id uuid NOT NULL,
  occurred_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (installation_id, client_event_id)
);

-- One row per (installation, day, event name): the only thing the dashboard ever reads.
CREATE TABLE engage.website_event_daily_stats (
  organization_id uuid NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  installation_id uuid NOT NULL,
  day date NOT NULL,                         -- UTC day, same convention as website_quota_buckets
  event_name text NOT NULL,
  event_count integer NOT NULL DEFAULT 0,
  unique_visitors integer NOT NULL DEFAULT 0, -- approximate: distinct non-null visitor_id that day
  PRIMARY KEY (installation_id, day, event_name),
  FOREIGN KEY (installation_id, organization_id)
    REFERENCES engage.website_installations (id, organization_id) ON DELETE CASCADE
);
```

RLS: `ENABLE`/`FORCE` + the same `tenant_isolation` policy as every other engage table, on all three tables. `website_events` and `website_event_keys` are insert/select only for `messign_engage` (immutable, matching `engage.events`'s own "insert and read, never update or delete"); `website_event_daily_stats` is written only by the rollup job (running as a scheduler connection, same privilege boundary as `visitor_retention_work`/`ensure_event_partition`) and read by the admin API.

Retention: a tenant-configurable raw-event retention window (default e.g. 90 days), enforced by extending the existing hourly retention job pattern (`visitorRetention.ts`'s shape) to drop whole old partitions of `website_events` once they age past the window — dropping a partition is cheap and avoids a slow row-by-row delete, the same reasoning the partition scheme exists for in `engage.events`. `website_event_daily_stats` rows (small, aggregate, no raw behavioral detail) can be kept longer or indefinitely; that is a product decision, not an architectural one, and is listed as an open question below.

## 7. Analytics aggregation

A hypertable-free, dependency-free rollup: an hourly pg-boss job (same `registerEngagePartitionJob` shape) that, for each installation with new events since its last run, re-aggregates **today's** UTC day (idempotent — `INSERT ... ON CONFLICT (installation_id, day, event_name) DO UPDATE`) from `website_events` into `website_event_daily_stats`, and finalizes **yesterday's** day once, after it's fully closed. No materialized views (simpler to reason about locking and idempotency than `REFRESH MATERIALIZED VIEW`, and the write volume here — one row per installation/day/event-name — is small enough that a plain table with a scheduled job is the right amount of machinery, not hourly granularity, not a time-series extension).

Double-counting is avoided the same way dedup already works: the rollup reads only rows that passed the `website_event_keys` uniqueness check (i.e., only what's actually in `website_events`), so a retried/duplicate client submission never reaches the rollup at all.

Time zone: the dashboard's "day" is UTC, exactly as `website_quota_buckets.day` already is. A later per-tenant-timezone view is a dashboard-layer concern (bucket boundaries would need re-deriving from raw events for the requested zone, which the raw partitions still support) — not re-litigated here.

## 8. Security and abuse prevention

All of §5's validation, plus:
- No fingerprinting: no canvas/font/device-probing is added by `Messign('track')`/`Messign('page')`. A tenant can put arbitrary properties on their own custom event, but the SDK does not invent any identifying signal itself (same restraint as `visitor`'s `mbt_`/`mvi_` ids, which are server-issued, not derived from the browser).
- Properties are never used to store secrets: no size-unbounded strings (cap each property value's length), and a documented denylist is not attempted (impossible to enforce reliably) — instead, the same "do not log" discipline `engage/log.ts`'s `redact()` already applies is extended to `properties` in every log line this feature adds, and `properties` is never echoed back in any response.
- The batch endpoint cannot be used to enumerate site keys or probe installation state beyond what `resolve` already reveals (same 401/403 codes, same rate limiting on repeated bad site keys via `noteKeyFailure`).
- Quota (§5.3) is the abuse backstop for a compromised or misbehaving page, independent of consent.

## 9. Testing strategy

Same real-Postgres, non-bypass-role convention as every other engage suite (`ENGAGE_TEST_ADMIN_URL`, `setupTenancyFixture`). At minimum:

- **Database**: tenant isolation (org A cannot see org B's events or stats, adversarial-suite style), immutability (the engage role cannot UPDATE/DELETE `website_events`), partition creation at the accepted-window boundary (mirrors `engagePartitions.integration.test.ts`), dedup (a repeated `client_event_id` is a no-op).
- **Consent gate**: the four cases the spec calls out explicitly — granted (accepted), denied (`403`), unset (`403`), withdrawn (`403`, including a visitor withdrawn *after* the event was queued client-side but before the request lands) — plus a stale `policyVersion` behaving exactly like the banner's own stale-policy handling.
- **Ingestion**: rate limit, quota exhaustion, oversized batch/payload, invalid event name, a batch with a mix of accepted/rejected events.
- **SDK**: `track`/`page` never fire before `init`; dropped-not-queued when the category is denied; the queue survives a `pagehide` flush; the same hostile-markup/XSS discipline `banner.test.ts` already established extends to `properties` round-tripping through the DOM anywhere the dashboard ever renders a raw property value.
- **Rollup job**: idempotent re-run produces the same stats; a late-arriving event (received after the day was "finalized") either requires the finalize step to also be idempotent and safe to extend, or is explicitly documented as excluded (needs a decision — see open questions).
- **Dashboard**: empty state (zero events) vs. unavailable-data state are visually and semantically distinct, per the spec's own requirement; no invented numbers when the rollup has no row for a selected range.

## 10. Dashboard (shape only — detailed in its own sub-phase)

A third tab on `WebsiteSection` per installation, reading only `website_event_daily_stats` (never raw events): unique visitors, total events, top event names, a time-series chart over the selected range, with the existing admin UI's loading/empty/error state conventions (`SkeletonRows`, `ErrorLine`) reused rather than rebuilt. Date range selection and period-over-period comparison are two independent, cheaply-added features once the rollup table exists; neither requires new raw-event infrastructure.

## 11. Open questions (yours, not mine to assume)

1. **Default raw-event retention window.** I'd suggest 90 days (long enough for a monthly dashboard comparison, short enough to bound storage) as the default, configurable per installation later if ever asked for — but this is a product/compliance call, not an engineering one.
2. **`website_event_daily_stats` retention.** Keep indefinitely (it's small and aggregate), or retire it on the same clock as the raw data? I'd default to indefinite unless you want symmetry with the raw window.
3. **Batch size / payload caps** (§5, point 4): the numbers above (20 events/request, 16 KiB) are reasonable starting defaults, not measured against real traffic — fine to adjust once Kitapyurdu/Lilyana's actual page weight is known.
4. **The duplicated `classify()`/category-constant logic** noted in §4: Phases 1-5 already have this same duplication (`CONSENT_CATEGORIES` defined independently in `sdk/src/cache.ts` and `server/src/engage/website/consent.ts`) and it hasn't caused a bug, but Phase 6 adds a THIRD independent copy (the event-to-category map) unless addressed. Worth fixing properly (e.g. a tiny shared package, or accept the duplication as the project's established pattern) — flagging rather than deciding unilaterally since it touches already-shipped code.

## 12. Proposed sub-phases (session-sized, mirrors how Phases 1-5 were split)

- **6a — Ingestion**: migrations for the three new tables + partition function, the `/events` endpoint, consent gating, quota, rate limits, dedup. No SDK yet (tested directly against the HTTP API, same as Phases 1-2 were). This is the load-bearing piece everything else depends on.
- **6b — SDK**: `Messign('track')` / `Messign('page')`, the client-side queue/flush, the shared classify() fix from §11.4 if you want it done here rather than deferred.
- **6c — Rollup + dashboard**: the hourly aggregation job, the new admin tab, date range/comparison.

Recommend starting with 6a next session. Nothing beyond this document has been implemented.
