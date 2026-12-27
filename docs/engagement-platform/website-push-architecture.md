# Website Push Notifications — Phase 7 architecture proposal

Written before any Phase 7 code, per the spec's own instruction ("do not start implementation until the
architecture is understood"). This is a proposal for review, not a decision record — it becomes an ADR once
approved. No code, migration, or dependency in this document has been written yet.

## 0. Prerequisite verification

Checked against the actual repository (`git log`, `gh pr list`), not prior reports:

| PR | Phase | State |
|---|---|---|
| #95 | Website consent preferences, Phases 1-5 (public consent banner) | merged → `main`, 2026-11-29 |
| #96 | Website events, Phase 6a (ingestion) | merged → `main`, 2026-11-29 |
| #97 | Website events, Phase 6b (SDK) | merged → `main`, 2026-11-29 |
| #98 | Website events, Phase 6c (rollup + stats API) | merged → `main`, 2026-11-29 |
| #99 | Website events, Phase 6d (dashboard UI) | merged → `main`, 2026-11-30 |

All prerequisites are satisfied. Phase 7 may proceed to implementation once this proposal is reviewed.

## 1. Mission and explicit non-goals

Build browser Web Push for website visitors: subscribe, manage subscriptions, build and send campaigns,
target eligible audiences, report on results. No native app. This phase does **not** build Customer Journeys
integration, behavioral segmentation beyond simple visitor/event rules, Website Pop-ups, AI campaign
optimization, or omnichannel orchestration — those stay as named future integration points, not scope here.

## 2. The one decision that shapes everything else

**Website push is a visitor-scoped channel. The existing campaign/messaging stack is profile-scoped.** This
is the central finding of the audit below, and it means Phase 7 cannot be a thin layer on top of
`engage/messaging/` and `engage/campaigns/campaigns.ts` — it needs its own, smaller, parallel system that
borrows their *patterns*, not their tables. The same distinction Phase 6a already drew for events
(`engage.website_events` is not a `profile_id` row in `engage.events`, because an anonymous website visitor
is not a CRM profile) applies again here, one layer up: a push subscription belongs to a website visitor, not
a profile, so a push send cannot be a `engage.messages` row either.

Concretely:

- `server/src/engage/messaging/messages.ts`: `CreateMessageInput.profileId: string` is a hard requirement.
  There is no anonymous-recipient path through the messages ledger.
- `server/src/engage/campaigns/campaigns.ts`: a one-off campaign (WP-38) is literally a one-step journey over
  `buildSegmentQuery`/`countSegmentOn` (`engage/segments/compile.ts`), which compiles **profile** attribute
  and order-history rules into SQL against `engage.profiles` and imported order data. `CampaignChannel =
  'email' | 'whatsapp'` is hard-coded. None of this has a visitor-id axis.
- `server/src/engage/messaging/adapter.ts`'s `ChannelAdapter.send()` takes `to: string` documented as "an
  email address or an E.164 phone number" and `content` shaped for templated email/SMS/WhatsApp bodies. A
  push "address" is a `(endpoint, p256dh, auth)` triple plus a notification payload (title/body/icon/url/
  actions) — a different enough shape that forcing it through this interface would corrupt the interface's
  own documented contract for its three existing adapters, not extend it cleanly.

So the recommendation is: **a new, self-contained subsystem** under `server/src/engage/website/push/`,
designed to *look like* the messaging core (adapter-style boundary around the vendor protocol, a ledger table
with the same status-machine shape, idempotency keys, normalized transient/permanent error classification,
a claim-lease dispatch loop) so it reads as "the same kind of thing, for a different identity," not a
bespoke one-off. Section 4 below gives the concrete shape.

## 3. Current-state audit

### SDK (`sdk/src/`)

Zero push or service-worker infrastructure exists today. `runtime.ts` is a pure main-thread command queue
(`init`, `enroll`, `visitor`, `consent`, `consentBanner`, `track`, `page`) over `fetch`; there is no
`navigator.serviceWorker` reference anywhere in it, confirmed by grep and by `visitor.test.ts`'s own guard
(`expect(runtime).not.toContain('serviceWorker')`) and `loader.test.ts`'s stub-and-assert pattern, which
already fakes `navigator.serviceWorker.register` and `window.Notification.requestPermission` to prove the
*loader* (the tiny embed snippet) never calls either on its own — a pattern Phase 7's own loader-safety test
should extend, not invent. (One unrelated false lead: `loader.test.ts` also reads
`client/src/components/chat/ChatNotificationPrompt.tsx` — Company-OS's internal team-chat desktop-notification
prompt, nothing to do with the public website product. Don't confuse the two.)

Every existing command follows one shape worth keeping for the new ones: parse-and-validate the payload with
a `parse*Command` function in `schema.ts` (reject on any unknown field, exact enum membership, no silent
coercion), gate on consent via the same `fetchPolicy`/`readConsentSlot`/`alignConsent` trio, queue through the
existing lock/turn machinery (`withVisitorLock`/`withConsentLock`), and degrade silently rather than throw
when consent or storage isn't available.

### Visitor identity and consent (Phases 1-4, `server/src/engage/website/`)

Anonymous, pseudonymous, issued as an `mvi_`-prefixed token (`visitors.ts`, `tokens.ts`), bound to one
`(organization_id, installation_id)` pair, revocable, with its own recovery/retention lifecycle
(`visitorRetention.ts`). Consent is four categories (`essential`, `analytics`, `personalization`,
`website_marketing`) with one load-bearing rule that Phase 7 depends on directly: **essential gates whether
anything about this browser can be remembered at all**, and every other category's "is this granted" check
(`categoryGranted` in `consent.ts`) requires both the category itself *and* essential to currently be
`granted` — a category's row in the ledger is a historical entry, not a live cache that essential's
withdrawal retroactively clears. Push eligibility is exactly `categoryGranted(..., 'website_marketing')`:
no new consent category is needed.

### Events (Phase 6, `server/src/engage/website/events.ts`, `eventsRollup.ts`, `eventsStats.ts`)

`engage.website_events`, partitioned by `occurred_at`, one row per event, with a daily rollup
(`engage.website_event_daily_stats`) read by the Phase 6d dashboard. This table already has everything a
push audience rule like "visitors who viewed page X" or "visitors who did not perform event Y in the last N
days" needs to query against — it's the natural source for Phase 7's audience engine (section 6), not a new
behavioral-event table.

### Messaging core (`server/src/engage/messaging/`, `server/src/engage/campaigns/`)

Mature and worth borrowing the *shape* of (see section 2): `ChannelAdapter` (provider-neutral send/
parseWebhook/normalizeError contract, a registry keyed by provider name), `messages.ts` (idempotent ledger,
one `CreateMessageInput` per intended send, a status machine `queued → sending → sent → delivered/failed/
bounced/blocked`), `gate.ts` (the send gate — consent, suppression, quiet hours, caps, sandbox allow-list,
kill switch, all evaluated again at send time, never only at audience-build time — Phase 7's "revalidate
eligibility at send time" requirement is this project's own established principle, not a new one), and
`dispatch.ts`, which does **not** enqueue one job per message in pg-boss; it uses a DB-level atomic
claim-and-lease (`engage.claim_message`, a `SECURITY DEFINER` function, same family as `website_events_rollup_
work`/`visitor_retention_work`) scanned by a periodic job. That claim-lease-plus-periodic-scan pattern, not
"one pg-boss job per notification," is the one to copy for push delivery too — it already handles concurrent
workers, crash recovery (a stale claim is taken over), and backoff (`backoffBaseSeconds`, doubling, capped)
for exactly this kind of high-volume, retryable fan-out.

### Queue technology — a direct correction to the spec

The spec asks for "queue-based delivery using existing BullMQ infrastructure." **BullMQ is not available to
engage code and using it would break CI on this project's own adversarial tests.** `server/src/__tests__/
engage/engageImportLint.test.ts` (ADR-002) enforces an explicit allowlist of what `engage/` source may import
from outside itself; `services/jobQueue` (the pg-boss wrapper) is on that allowlist, nothing BullMQ-shaped is.
BullMQ exists in this codebase only for legacy Company-OS schedulers (`server/src/queue/workers/
doraSchedulerWorker.ts`, the finance Dora jobs) — a completely separate system, pre-dating and architecturally
walled off from engage. Every engage background job this whole track has used (`eventsRollup`'s hourly job,
`visitorRetention`, `opsCheck`) goes through `services/jobQueue.ts` (pg-boss), registered with
`registerJobHandler`/`scheduleJob`. Phase 7's delivery worker does the same: a pg-boss cron job that runs
the claim-lease scan above, not a BullMQ queue.

### Encryption (`server/src/engage/crypto.ts`)

Envelope encryption off `ENGAGE_MASTER_KEY`/`ENGAGE_MASTER_KEY_ID` already has **two** bindings, not one:
`encryptSecrets`/`decryptSecrets` for tenant channel credentials (ADR-006), and — directly relevant here —
`encryptVisitorRecovery`/`decryptVisitorRecovery`, a binding already scoped to a visitor. A push subscription's
`p256dh` key and `auth` secret (and, conservatively, the endpoint URL itself — see section 7) should get a
third binding of the same shape, `(organization_id, installation_id, visitor_id, subscription_id)`, not a new
encryption scheme.

### Dashboard UI (`client/src/engage/`)

The Website tab is already structured as: pick an installation, then pick an area (`Visitors` /
`Consent policies` / `Analytics`, `WebsiteView.tsx`). Phase 7's campaign builder and reporting UI are a
natural fourth and fifth area in the same tab, using the same per-installation selection pattern, the shared
`ui.tsx` kit, and — since Phase 6d already proved this out — `framer-motion` and `recharts`, both already
client dependencies, for anything chart- or motion-heavy in the campaign reporting view.

### Adversarial test suites that will need updating (same as every phase so far)

`engageIsolation.integration.test.ts` (new `SECURITY DEFINER` functions, new routes, a per-table seeder for
every new table), `engageImportLint.test.ts` (nothing new to allow, if the above is followed — this is itself
a reason to follow it), and a new drift-guard test if any constant has to be declared independently in both
`sdk/` and `server/` (the existing `engageWebsiteCategoriesSync.test.ts` is the template).

## 4. Proposed data model (additive only; nothing applied beyond local `engage_scratch` without approval)

- **`engage.website_push_subscriptions`** — one browser/device subscription. `(organization_id,
  installation_id, visitor_id)`, `endpoint_hash` (unique index; the raw endpoint is encrypted, never indexed
  in the clear — see section 7), encrypted `endpoint`/`p256dh`/`auth` via the new crypto binding,
  `browser_hint` (coarse user-agent family, for the compatibility states in section 9 — never the raw UA
  string), `status` (`active` / `expired` / `invalid` / `revoked`), `created_at`, `last_delivered_at`,
  `last_failed_at`, `revoked_at`, `expires_at` (nullable; not every push service reports one). No consent
  snapshot column — eligibility is always computed live from the consent ledger (section 5), never cached
  here, for the same reason `website_consent_state` is a ledger and not a cache.
- **`engage.website_push_campaigns`** — `(organization_id, installation_id)`, `name`, `title`, `body`,
  `icon_url`, `image_url`, `destination_url`, `actions` (jsonb, bounded), `audience_rule` (jsonb — section 6),
  `status` (`draft` / `scheduled` / `sending` / `paused` / `completed` / `canceled`), `scheduled_at`,
  `timezone`, `idempotency_key`, `created_by`, timestamps.
- **`engage.website_push_sends`** — the per-recipient ledger, one row per `(campaign_id, subscription_id)`:
  `status` (`queued` / `accepted` / `failed` / `clicked`), `attempt_count`, `next_attempt_at`,
  `provider_status_code`, `error_code`, `clicked_at`. Shaped like `engage.messages`/`message_events`
  on purpose — same status-machine discipline, different identity column.
- **Analytics: reuse Phase 6, don't rebuild it.** When a send is accepted by the push service, and when the
  service worker reports a click, emit a normal `engage.website_events` row (`name: 'push_delivered'` /
  `'push_clicked'`, `category: 'website_marketing'`) alongside the operational `website_push_sends` row. This
  gets campaign-level delivery/click metrics into the existing Phase 6d dashboard and rollup for free, and —
  more importantly — lets a push click sit in the same event stream as page views and purchases, so "did a
  push click lead to a purchase" is a query over one table, not a join across two separately-built analytics
  systems. `website_push_sends` stays the operational/audit ledger (who got what, retry state); the events
  table stays the analytics surface, exactly like it already splits for every other event type.

## 5. Consent and browser-permission enforcement

Two independent gates, enforced at three points, never conflated:

1. **Messign consent** (`categoryGranted(..., 'website_marketing')`, which already implies essential)
   decides whether Messign may attempt to create a subscription or send to one at all.
2. **Browser notification permission** (`Notification.permission === 'granted'`) decides whether the browser
   will accept a subscription request at all. It is a browser-security primitive with no relationship to
   Messign's own consent ledger — the spec's "never treat one as the other" requirement is enforced simply by
   never reading one to infer the other.
3. Both are checked **at subscribe time** (client-side permission, server-side consent) and **re-checked at
   send time** (server-side: consent current, subscription status `active`), per-send, in the claim-lease
   dispatch loop itself — not only when a campaign's audience snapshot is built. This mirrors the send gate's
   own "re-evaluate at send time" discipline exactly (section 3).

**Withdrawal and retention (the spec's open design question, resolved by precedent):** the existing
`website_consent_state`/`website_visitors` withdrawal pattern is already "mark, never delete" — a withdrawal
sets `storage_withdrawn_at`/`revoked_at` and stops future reads/sends, but the row stays for audit
(`docs/compliance/tr-messaging-obligations.md` and the existing visitor-recovery design both depend on this).
Push subscriptions follow the same rule: `website_marketing` withdrawal or an explicit unsubscribe sets
`revoked_at` on the subscription (stopping all future sends immediately — enforced at send time, not by a
cleanup job) and the row is retained, not deleted, matching the project's existing audit posture. **This
document does not resolve how long** a revoked subscription or a completed campaign's send ledger should be
kept before erasure — that's an open question for section 10, and for WP-35 (Erasure + export) once it's
scheduled. No GDPR/KVKK/ePrivacy compliance claim is made by this design; it only follows the pattern already
established for consent and visitor data.

## 6. Audience targeting

Per section 2, this is **not** `segments/compile.ts` (a profile/order-history SQL compiler with no
visitor-id or event-table awareness). A small, purpose-built rule shape, compiled directly against
`engage.website_visitors` and `engage.website_events`:

```
{ "all": true }
| { "new_visitors": { "sinceDays": 7 } }
| { "returning_visitors": true }
| { "viewed_page": { "pattern": "/collections/*", "withinDays": 30 } }
| { "performed_event": { "name": "add_to_cart", "withinDays": 14 } }
| { "did_not_perform_event": { "name": "purchase", "withinDays": 14 } }
| { "and": [ ...rules ] } | { "or": [ ...rules ] }
```

Every rule resolves to a set of eligible `visitor_id`s; the campaign send step then joins that set against
`website_push_subscriptions` with `status = 'active'` and re-checks consent per subscription, exactly as
section 5 requires. This is new code, but it's small (one compiler, a handful of rule types, no new audience
UI paradigm — the Website section's existing filter/select components already look like this), not a second
general-purpose segmentation engine competing with the real one.

## 7. Delivery infrastructure

- **Protocol library:** `web-push` (web-push-libs/web-push) — the long-established Node.js Web Push/VAPID
  library; it ships a CLI for VAPID key generation and handles payload encryption to the Web Push standard.
  (Newer TypeScript/ESM-only alternatives exist — `web-push-neo`, `@pushforge/builder` — but have far smaller
  adoption; `web-push` is the safer default for a production system.) [web-push on GitHub](https://github.com/web-push-libs/web-push)
- **VAPID keys: one pair per installation**, generated at installation-activation time (mirroring how site
  keys already work per-installation) and stored encrypted the same way as channel credentials (ADR-006) —
  not one platform-wide identity shared across every tenant, which would tie every tenant's push sending
  reputation together at a single VAPID `mailto:` subject.
- **Delivery worker:** a pg-boss scheduled job (section 3) running a claim-lease loop over
  `website_push_sends` rows in `queued` status, same shape as `dispatch.ts`: claim with a lease, call
  `web-push`'s send, classify the result (`AdapterError`-style transient/permanent), update status, emit the
  `push_delivered` event on acceptance (section 4). A push service's `410 Gone` / `404` response marks the
  subscription `invalid` immediately (it will never work again — that is the protocol's own signal, not a
  guess); `429`/`5xx` is transient and retried with the same doubling backoff `dispatch.ts` already uses.
- **What "delivered" means:** the server only ever learns that the push *service* accepted the request
  (`201`/`200` from the push endpoint). Whether the browser/OS actually displayed it is never knowable
  server-side — this is a Web Push protocol limit, not a Messign gap, and the dashboard (section 4, "Accepted
  by push service" vs "Clicked") must say so rather than imply a stronger guarantee.
- **Idempotency and duplicate-send protection:** one `(campaign_id, subscription_id)` row, inserted once when
  the audience is built, claimed at most once by the lease — the same discipline `claim_message` already
  gives the email/WhatsApp path.

## 8. Notification interaction (service worker)

`pushsubscriptionchange` and `notificationclick` handlers in a new service-worker script. Click handling:
`clients.matchAll()` to focus an existing tab on the same origin if one is open and navigable to the
destination, otherwise `clients.openWindow()`; the destination URL is validated server-side at campaign-save
time (must be `https://` and same-origin as the installation, or an explicit allow-listed cross-origin
target — never arbitrary) so the service worker never has to sanitize it at click time. The click beacon
carries only the visitor's existing `mvi_` token (never a push subscription id or endpoint) in the same
header convention `track` already uses, so there is nothing new to leak in a URL. No payload field is ever
`eval`'d or injected as HTML/script — the service worker only ever reads `title`/`body`/`icon`/`url` as
plain strings into `registration.showNotification()`. Since ADR-045 a button may carry a page of its own, checked the same
way on the server; the worker opens it only when it is on the site's own origin.

## 9. Browser compatibility (researched, not assumed)

- **Chrome, Edge, Firefox (desktop and Android):** full standard Push API + Notifications API support; no
  special handling beyond the usual permission-prompt UX requirement (never on page load — only after an
  explicit user action, per the spec).
- **Safari on macOS:** supports the standard Push API (Safari 16+); treat like the other desktop browsers.
- **Safari on iOS/iPadOS: push only works for a web app added to the Home Screen (iOS 16.4+). Regular
  mobile Safari browsing cannot receive push at all — this is a hard platform rule, not a configuration gap.**
  The SDK must detect this (standalone-display-mode check) and show a distinct "add this site to your Home
  Screen first" state rather than a normal permission prompt or a silent failure on iOS Safari. [Apple
  Developer: Sending web push notifications in web apps and browsers](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers.md),
  [Apple Developer Forums: PWA push notifications on iOS](https://developer.apple.com/forums/thread/732594)
- This document does **not** promise identical rendering (icon, image, action buttons) across browsers —
  the campaign builder's preview (section 11) should show at least Chrome's and iOS's distinct rendering, not
  one generic mock.

## 10. Security and privacy review (initial pass; a dedicated review happens again before 7f ships)

- **Tenant isolation:** `withEngageTenant`/RLS as everywhere else; no exception for push tables.
- **Subscription secrets as sensitive data:** endpoint, `p256dh`, and `auth` are never returned by any
  dashboard API and never logged — the existing `redact.ts` convention and the credential-API precedent
  (secrets write-only, never read back) apply unchanged.
- **SSRF:** the endpoint URL is attacker-influenced input that the server will later make an HTTP request to
  (via `web-push`). Validate it against an allowlist of known push-service hostname patterns
  (`fcm.googleapis.com`, `updates.push.services.mozilla.com`, `*.push.apple.com`, and Edge's/other browsers'
  equivalents) at subscribe time, and reject anything else outright rather than attempting a generic
  URL-safety check.
- **Origin/site-key validation, rate limits and quotas:** reuse the exact machinery Phase 6a already built
  for `/events` (`isWebsitePublicPath`, `handleWebsitePreflight`, `limits.ts`, `quota.ts`) for the new
  subscribe/unsubscribe/status endpoints — no new auth pattern needed.
- **Open for this review, not resolved here:** exact retention window for revoked subscriptions and
  completed-campaign send ledgers (ties to WP-35 Erasure + export once scheduled); whether campaign creation
  needs an approval step like journeys do (WP-15) or ships as direct-create-and-schedule like the one-off
  campaign (WP-38) — recommend mirroring WP-38 (readiness check + idempotency, no separate approval queue),
  since a push campaign is closer in spirit to "send this now/soon" than to a long-lived journey definition.

## 11. Operational monitoring

Extend the existing ops-check job (WP-29, `engage/ops/`) with push-specific signals — delivery failure rate
per organization, queue depth/age in `website_push_sends`, VAPID key near-rotation — rather than building a
second alerting system. Same alert channel, same on-call conventions already in place.

## 12. Testing strategy

Same discipline as every phase so far: real-Postgres integration tests via `tenancyFixture.ts` for the
backend (subscribe/unsubscribe, consent and permission combinations, cross-tenant isolation, SSRF-rejected
endpoints, rate limits, dispatch claim-lease correctness, duplicate-send prevention); SDK tests against the
actual built bundle via jsdom, stubbing `navigator.serviceWorker` and `window.Notification` the same way
`loader.test.ts` already does (permission granted/denied/revoked, unsupported browser, duplicate
subscription, unsubscribe, consent withdrawal, storage failure); a new per-table seeder in `helpers/
seeders.ts` for every new table, and the isolation/import-lint suites extended as each new route/function/
table lands — not bolted on at the end.

## 13. Proposed session split

Mirroring how Phase 6 broke into 6a-6d (ingestion → SDK → backend → dashboard), suggested session-sized
slices — order is a judgment call, not a dependency chain except where noted:

| Session | Scope | Depends on |
|---|---|---|
| 7a | Subscription data model + backend API (subscribe/unsubscribe/status), consent+permission enforcement, SSRF/endpoint validation, quotas | this doc approved |
| 7b | SDK commands + service worker + browser-compatibility detection (incl. iOS Home-Screen state) | 7a (needs the API) |
| 7c | Delivery infrastructure: VAPID key management, `web-push` integration, claim-lease dispatch job, retry/backoff, `push_delivered`/`push_clicked` events | 7a |
| 7d | Campaign + audience backend: campaign CRUD, scheduling, the visitor/event audience compiler, send-time revalidation | 7a, 7c |
| 7e | Campaign builder + reporting dashboard UI | 7d (for data), reuses 6d's chart/KPI patterns directly |
| 7f | End-to-end testing pass, dedicated security review, browser-compatibility documentation for onboarding | all of the above |

## 14. Decisions (2026-11-30)

1. **VAPID key scope: per installation.** Generated at installation-activation time, stored encrypted like
   other credentials.
2. **No approval step for campaign creation.** Mirrors the one-off campaign (WP-38): a readiness check plus
   idempotency, direct create-and-schedule.
3. **Service-worker hosting (the tenant hosts one extra static file at their own origin's root) is accepted**
   as a required onboarding step — it's a Web Push platform constraint, not a design choice, and will be
   documented clearly in onboarding.
4. **Push delivery/click events feed into `engage.website_events`**, not a separate push-only analytics
   table — section 4's design stands as written.

## 14a. 7b additions (2026-11-30)

- **VAPID lazy generation landed in 7a** (`server/src/engage/website/pushVapid.ts`), one pair per
  installation, reusing the existing channel-credential envelope with the installation id standing in for an
  account id — no new crypto needed there either.
- **The service-worker path is fixed at `/messign-push-sw.js`**, the tenant's own origin root. The SDK's
  `pushSubscribe` command always registers that exact path; there is no per-installation configuration for
  it, to keep the one new onboarding step (copy one file, at one fixed name) as small as it can be. **Since PX-14 (2026-12-27) it is
  registered for `/messign-push/`, not for the whole site,** so that a shop's own service worker keeps its place: ADR-053.
- **7b's service worker scope was deliberately cut at `install`/`activate`/`push`/`notificationclick`.**
  `pushsubscriptionchange` (proactive renewal when the browser invalidates a subscription behind the scenes)
  and click-analytics (`push_clicked` into `website_events`) both need the service worker to carry
  credentials (site key, visitor token, current consent) it has no clean way to reach yet — IndexedDB
  caching written by the main thread is the obvious answer, but building it now would be speculative since
  there is no real send pipeline yet to test it against. Deferred to 7c/7d, where it can be built and tested
  against actual sent notifications rather than guessed at. This is not a correctness gap for 7b: 7c's own
  planned delivery loop already treats a `410`/`404` from the push service as the authoritative "this
  subscription is dead" signal, so a missed proactive renewal degrades to "the next send attempt cleans it
  up," not silent data corruption. **Since PX-08 (2026-12-26) renewal is built:** ADR-048.
- **The subscribe/unsubscribe/status commands are awaitable** (`Messign('pushSubscribe', { onResult })`),
  the first commands in this SDK with a result a host page can react to — a plain fire-and-forget queue
  entry isn't enough for a "Subscribe to notifications" button that needs to show its own success/denied/
  unsupported state. The callback is a live function reference carried through the in-memory command queue,
  not a new transport.

## 14b. 7c additions (2026-11-30)

> **Since ADR-047 (2026-12-26)** the dispatcher works differently from what sections 14b, 14f and the reviews below say:
> `takeHandful` and `recordResults` (`pushHandful.ts`) replace `claimDueSends` and `processSend`, `engage.due_push_lanes`
> replaces `website_push_dispatch_work`, and a send that a crashed server had handed over is closed, not sent again.

- **Delivery landed:** `server/src/engage/website/pushDispatch.ts`, a pg-boss job (every minute —
  `services/jobQueue.ts`'s `ENGAGE_WEBSITE_PUSH_DISPATCH`) that claims due rows from the new
  `engage.website_push_sends` table and sends them via `web-push`, using the `engage.website_push_dispatch_work`
  work-list function (same shape as `website_events_rollup_work`) rather than messaging's own
  `claim_message` — push dispatch is a per-organization scan with ordinary `FOR UPDATE SKIP LOCKED` claims
  inside each tenant's own RLS context, not a cross-tenant gate-decision claim, since push has no send-gate
  concept (quiet hours, budget caps, frequency caps) to check against.
- **A real design gap in 7a, fixed here, not worked around:** revalidating consent at send time needs the
  subscribing clientConsentId, which 7a's subscribe endpoint received but never stored. Added
  `client_consent_id` to `engage.website_push_subscriptions` (migration 151) and had `/push/subscribe`
  store it on every (re)subscribe, so dispatch always rereads live state — the subscription's current
  `status` and its `client_consent_id`'s current `categoryGranted(..., 'website_marketing')` — never a
  snapshot taken when the send was queued, per the spec's own "revalidate at send time" requirement.
- **Migration 151** also adds `engage.website_push_campaigns` (full schema per §4, but no CRUD API — that's
  7d) so `website_push_sends` has something real to reference; 7c's own tests insert campaign/send rows
  directly, same as every phase in this track has tested the layer below before the layer above exists.
- **Error classification, from the Web Push protocol's own signals:** a `404`/`410` means the subscription
  will never work again — invalidated immediately, no retry. `429` and `5xx` are transient, retried with
  doubling backoff (honoring a `Retry-After` header when the push service sent one). Anything else, and
  anything that isn't even a `WebPushError` (a bug, a network blip), is treated as a transient retry too —
  dispatch never lets an unexpected exception from the actual send escape uncaught.
- **A real correctness bug caught before it shipped, not after:** processing several claimed sends for one
  organization inside a single transaction meant one throwing send would roll back every other send already
  finished in that same tick — including one whose push the external service had *already accepted*,
  which would have sent it again on retry. Fixed by giving each send its own savepoint; a failure rolls back
  only that send's own writes, leaving it claimed for the lease-expiry recovery path (the same recovery
  `dispatch.ts` already relies on for a crashed worker) instead of undoing a sibling's real, already-sent
  outcome.
- **`push_delivered` lands in `engage.website_events`** on acceptance (§4's decision), dedup-keyed through
  `website_event_keys` the same way every other events writer is, keyed by the send's own id so a replayed
  dispatch tick can never double-record it.
- **`push_clicked` is not in this phase**, on purpose, even though the session-split table named it here. A
  clean design exists — a per-send HMAC token embedded in the notification payload (so the service worker
  never needs the site key, which the server doesn't retain in plaintext to give it anyway), verified by a
  new endpoint — but it needs its own CORS exception (no registered-origin check is possible for a call with
  no site key) and its own test coverage. Rushing a new public, token-only auth surface in alongside the
  delivery engine was the wrong trade — it is a clean, fast follow-up once there is a real campaign to click
  through.

## 14c. 7d additions (2026-11-30)

- **Campaign CRUD landed, not a second segmentation engine.** `server/src/engage/website/pushAudience.ts`
  compiles the §6 rule language (`all`, `new_visitors`, `returning_visitors`, `viewed_page`,
  `performed_event`, `did_not_perform_event`, `and`/`or`) directly against `engage.website_visitors` and
  `engage.website_events`, the same way `segments/compile.ts` compiles its own condition tree against
  `engage.profiles` — same discipline (every value a bound parameter, never string-interpolated), different
  base relation, because a push audience has no connection to the profile/order-history data segments are
  built from (§2's decision, reconfirmed here rather than revisited). `server/src/engage/website/
  pushCampaigns.ts`: `POST/GET /push-campaigns`, `GET .../:id`, `POST .../:id/cancel` — direct
  create-and-schedule with no approval step, mirroring the one-off campaign (WP-38): a readiness check
  (published policy still lists `website_marketing`; a VAPID pair exists) and one idempotency key.
- **Audience resolution is one `INSERT ... SELECT`**, not a visitor list materialized in the API process:
  the compiled rule becomes a `WHERE` clause joined straight to each matching visitor's active subscription,
  writing `engage.website_push_sends` rows directly. `ON CONFLICT (campaign_id, subscription_id) DO NOTHING`
  costs nothing and was never meant to fire today — campaigns aren't re-queued — but keeps the statement
  honest about what actually makes a row unique.
- **A real nested-transaction smell found and fixed before it mattered:** the campaign readiness check needs
  to call the same VAPID-ensure logic `/push/config` already uses, but the exported `getOrCreateVapidPublicKey`
  opens its own `withEngageTenant` transaction — calling it from inside the campaign's own transaction would
  have silently run VAPID creation in a second, unrelated transaction that could commit even if campaign
  creation itself then failed. Split it into `ensureVapidKeysOn(client, ...)` (composes with a caller's own
  transaction) and a thin `getOrCreateVapidPublicKey` wrapper for everyone else — the same `...On(client, ...)`
  naming convention `campaigns.ts` already uses for exactly this reason (`createJourneyOn`,
  `countSegmentOn`), not a one-off fix.
- **No consent pre-filter when the audience is built**, on purpose: dispatch (7c) already revalidates
  consent and subscription status live, per-send, at the authoritative moment. Skipping a second check here
  means a since-withdrawn subscriber's send gets queued and then correctly refused at send time rather than
  silently dropped at queue time — a known, documented inefficiency, not a correctness gap.
- **Pause is not built, only cancel** — a queued send turning into a paused one and back needs its own small
  state machine nothing here needed yet; cancel (stop everything still queued, leave history alone) covers
  the common case cleanly.
- **A real test-isolation bug found while writing these tests, not shipped:** a few of the new tests asserted
  on `runPushDispatch()`'s aggregate stats (`accepted`/`failed` counts). Those are correct only when nothing
  else in the same Postgres database has due work at that instant — true for one file run alone, false once
  this file runs alongside `engageWebsitePushDispatch.integration.test.ts` in the same process, where each
  file's queued-but-undispatched leftovers get legitimately swept into the other's dispatch tick. Two
  pre-existing assertions in the 7c test file had the same latent fragility and are fixed here too. Every
  dispatch-related test now asserts its own row's status (and, where it matters, a mock's own call count),
  never the shared aggregate.
- **Tests:** 6 unit tests for `parseAudienceRule`/`compileAudienceRule` (every rule shape accepted, invalid
  shapes and a depth/node-count cap rejected, parameters never inlined, LIKE-special characters escaped
  before `*` becomes a wildcard, `and`/`or` composition). 13 new integration tests
  (`engageWebsitePushCampaigns.integration.test.ts`): the default `{all: true}` audience, each rule type
  filtering real seeded visitors/events correctly, an `and` composition, a cross-origin `destinationUrl`
  refused, a campaign refused when the published policy no longer lists `website_marketing`, idempotent
  creation, list/detail with live send counts and tenant isolation, cancel leaving an already-accepted send
  alone, and a full create-then-dispatch round trip. All of 7a-7d's test files pass together in one run
  (71 tests). Full server suite: 2659/2666 — the one failure is the already-diagnosed `engageOps`
  restore-check timeout, unrelated to anything this phase changed. Server typecheck clean.
- **Not done:** `push_clicked` (§14b, still deferred), 7e (the campaign builder + reporting dashboard UI),
  pause/resume, and campaign scheduling in a tenant's own local time (`scheduledAt` is accepted as an
  absolute timestamp; `timezone` was stored for display only; since ADR-046 it is the zone of the hour when a campaign goes out on each visitor's own clock).

## 14d. 7e additions (2026-11-30)

- **"Push" is a fifth Website sub-area** (`client/src/engage/WebsitePush.tsx`), alongside Visitors, Consent
  policies and Analytics — not folded into the general "Campaigns" tab (the existing WP-38 email/WhatsApp
  one-off campaign UI), for the same reason the backend isn't: a push audience has no connection to that
  tab's profile/segment data model (§2). Mounted the same way Analytics (6d) is — inline, per installation,
  no slide-over panel — rather than the `NewCampaignPanel`-style panel the email/WhatsApp Campaigns tab uses,
  since every other Website sub-area is already inline and a new panel kind would mean touching
  `engageWorkspace.tsx`'s panel union for a feature that doesn't need page-level real estate.
- **The audience rule editor is one level of and/or over a flat condition list, not a rule-tree builder.**
  Every documented rule shape (§6) is reachable — "new visitors", "returning visitors", "viewed a page",
  "performed an event", "did not perform an event", combined with a single all/any selector — without asking
  an admin to construct nested logic in a first dashboard. Zero conditions (or "All eligible subscribers")
  omits `audienceRule` from the request entirely, letting the server's own documented default
  (`{ all: true }`) apply rather than the client re-asserting it.
- **A notification preview is real (client-side), a test-send is not.** The spec's §6 "test-send capability"
  needs a backend endpoint that sends to one specific subscription outside the campaign/audience pipeline, and
  a workable answer to "whose subscription" (an admin isn't a subscriber of the tenant's own site) — real
  product and API design questions, not a UI gap. The preview (title/body/icon/image rendered as a generic
  notification card) ships now since it needed nothing new from the backend; test-send stays a named,
  deliberate gap, not a silent omission.
- **Reporting is a send-count snapshot, not a chart**, on purpose: a campaign's `sendCounts` is one point in
  time, not a time series, so forcing it into a recharts line/bar (6d's own tool) would manufacture an axis
  that isn't there. An animated horizontal breakdown (queued/sending/accepted/failed/clicked, each its real
  share of the total) reuses 6d's visual language — entrance and bar-fill animation, the same theme tokens —
  without reusing a chart type the data doesn't actually have.
- **Cancel, not pause/resume**, matching the backend (7d): the confirm-then-act two-step mirrors the existing
  `RevokeControl`/campaign-cancel patterns elsewhere in this codebase, not a new interaction model.
- **A real test-authoring bug caught while writing these tests, not shipped:** the first two detail/cancel
  tests clicked the campaign row's outer `data-testid` container with `fireEvent.click`, which never reaches
  a nested `<button>`'s own handler — DOM click events bubble up, not down. Both now target the actual
  button via `within(row).getByRole('button')`, the only fix; the component itself was correct the whole
  time.
- **Tests:** 9 new RTL tests (`WebsitePush.test.tsx`) against the real component tree with a faked API: the
  installation-picker prompt, empty and populated list states, creating a campaign with the default audience
  (confirming `audienceRule`/`scheduledAt` are omitted, not sent as `null` or `{all:true}`), building a
  custom audience rule from the condition editor and asserting the exact posted shape, client-side validation
  blocking submission before any network call, a known server error code mapped to a friendly message,
  expanding a campaign to see its send breakdown, and the cancel confirm flow. Full client suite: 882/882.
  Client, server, sdk typecheck clean.
- **Not verified live in a running browser this session** — the same local dev-login/session friction
  documented for Phase 6d recurred (no server running, and re-provisioning a throwaway tenant was a long
  detour there for limited benefit). Confidence instead comes from the RTL suite driving the real component
  tree against the real API response shapes, the same standard 6d was held to.
- **Not done:** `push_clicked` reporting (there is nothing to report yet — still deferred from 7c/7d), a
  live test-send, pause/resume, and 7f (end-to-end testing across the whole 7a-7e stack, a dedicated security
  review, and browser-compatibility documentation for onboarding).

## 14e. 7f additions (2026-11-30)

7f's own three-part mandate (end-to-end testing, a dedicated security review, browser-compatibility
documentation), taken in order.

**End-to-end testing.** A new file, `server/src/__tests__/engage/engageWebsitePushE2E.integration.test.ts`,
closes a seam none of 7a-7e's own tests cross: every existing push test either hand-crafts a subscribe
request shaped like the SDK's own and sends it to a real server (`engageWebsitePush/PushCampaigns.
integration.test.ts`), or runs the SDK's actual bundled `pushSubscribe` command against a fully faked `fetch`
handler (`sdk/src/push.test.ts`) — never both halves at once. This file builds the real `sdk/src/runtime.ts`
with esbuild (the same options `client/scripts/build-sdk.mjs` uses, with `__MESSIGN_API_ORIGIN__` pointed at
the test's own ephemeral server instead of a baked-in origin — there's no other way to target a port that
only exists once the test server has started), runs it inside jsdom, and lets it issue its own real HTTP
requests against the real engage router and real Postgres. The chain it proves, in one test: the real SDK
bundle subscribes → the real server validates consent, visitor and the SSRF allowlist, encrypts and stores
the subscription → a real campaign (admin HTTP) queues a send against it → the real dispatch job (with only
the outbound `web-push` network call swapped out, the same substitution every phase's own tests already make)
delivers it → a `push_delivered` row lands in `engage.website_events`. A second test proves the same real
bundle correctly reports `consent_required` against a real server when marketing consent was withheld,
without creating a subscription row. Along the way, two bugs in the test harness itself, not the product,
had to be fixed before the chain would run at all — recorded here because they're the kind of integration
gap that doesn't show up testing either half alone: (1) jsdom's `AbortController`/`AbortSignal` live in
jsdom's own JS realm, and Node's real `fetch` rejects a signal that isn't `instanceof` *its own*
`AbortSignal` class, so the harness has to strip the (otherwise harmless, since the request to a local server
finishes well inside any timeout) signal before forwarding to the real network call; (2) a real browser
attaches an `Origin` header to a cross-origin `fetch` automatically, which neither jsdom's bypassed networking
stack nor Node's `fetch` does on its own, so the harness attaches it by hand.

**The one real gap this still cannot close, named rather than quietly worked around:** a genuine browser's
Push API. jsdom has no `ServiceWorkerRegistration` or `PushManager`, so `navigator.serviceWorker.register`
and `registration.pushManager.subscribe` are stubbed in the new test exactly as `sdk/src/push.test.ts`
already stubs them — and for the same reason this track's own testing strategy (§12) chose that over a
real-browser harness: a genuine `PushManager.subscribe()` call reaches live push-service infrastructure
(FCM, Mozilla's service, Apple's), which a CI run must not depend on or contact. **The manual walkthrough
that covers this gap** (not scripted, and not expected to be, for the reason above): on a real tenant
installation with the service worker file actually hosted, open the site in real Chrome (or Safari, on
macOS or an iOS 16.4+ device added to the Home Screen — see the browser-support doc below), click a real
subscribe control, grant the browser permission prompt, confirm `pushStatus` reports `subscribed`, send a
real campaign from the dashboard, and confirm the notification actually displays and that `website_events`
records `push_delivered`. This has not been run in this session (no live tenant installation exists yet to
run it against — `docs/compliance/tr-messaging-obligations.md` and this track's own "dev stage, no live
tenants" status both apply); it is the one item in this track's "done" that still rests on a human doing it
once a pilot installation exists, not on an automated test, and it should be run as part of WP-34 (the
business-start dry run) or the first real pilot onboarding, whichever comes first.

**Security review.** A dedicated pass over the five surfaces the spec named, written up as §16 below.
**No real vulnerability was found.** Every one of the five areas matched what this architecture doc already
claimed, verified against the actual code rather than assumed from the prose — see §16 for the evidence per
area, including the one deliberately-not-fixed, non-exploitable deviation from this doc's own §3 proposal
(the subscription secrets' AAD binds `(organization, installation, visitor)`, not the four-tuple §3 proposed
including the subscription id — safe, because no legitimate or externally-reachable code path ever makes two
subscriptions of the same visitor's ciphertexts interchangeable; recorded as a documentation correction, not
a code change, since tightening it would touch an already-shipped crypto surface for no real gain in this
threat model).

**Browser-compatibility documentation.** `docs/engagement-platform/website-push-browser-support.md`, written
for a Kitapyurdu/Lilyana engineer, not an internal audience. It is checked line-by-line against
`sdk/src/pushSupport.ts`'s actual `detectPushSupport()` logic rather than written from general Web Push
knowledge, and names a real, previously-undocumented limitation found while doing that cross-check:
`detectPushSupport()` has no way to read the iOS version, so it reports `needs_home_screen_install` for
Safari on *any* pre-16.4 iPhone exactly as it does for a 16.4+ one — even though, on the older OS, adding the
site to the Home Screen will not actually enable push, because the capability isn't there yet. This is a
real gap in the detector's precision on an edge case (old iOS, not yet installed), not a security issue and
not something this phase's scope extends to fixing (7f is tests, review and docs — see §14 decision log and
CLAUDE.md's own scope discipline); it is written up honestly in the new doc instead of being smoothed over.

**Tests:** 2 new integration tests (above) plus a one-file ambient `jsdom` type shim
(`server/src/__tests__/engage/jsdom.d.ts`) the server package needs because it has no "DOM" TypeScript lib
(unlike `sdk/`, which has its own fuller one) — scoped to that one test file, not a lib change for the whole
server compilation. All of 7a-7f's test files pass together (75 tests: the 73 from 7a-7e plus these 2).
Server, client and sdk typecheck clean. No code outside `docs/` and the two new test files changed in this
phase — the security review found nothing to fix.

## 14f. 7.1 additions (2026-12-01)

Production-readiness follow-up: closed the three gaps §15 named below plus a delivery-metrics audit,
requested as "Phase 7.1" once Phase 7 itself was already merged. Inspected the existing implementation first
(this section cites what changed and why; §16's companions are the new tests).

**1. Click tracking, built** — the design §14b deferred. A per-send HMAC token
(`server/src/engage/website/pushClickToken.ts`) is embedded in the push payload as `clickToken` alongside an
absolute `clickEndpoint` URL (from `ENGAGE_WEBSITE_PUBLIC_API_ORIGIN`; unset degrades to "deliverable, not
clickable-tracked", never a failed send). `sendId` and `organizationId` travel in the clear — neither is a
secret — with an HMAC (domain-separated from every other use of the master key by a fixed suffix) proving the
token was legitimately issued and binding it to exactly one send. The new public endpoint
(`server/src/engage/website/pushClick.ts`, `POST /push/click`) verifies that signature *before* any database
access, then does a compare-and-swap (`website_push_sends.status`: `accepted` → `clicked`), which is what
makes a duplicate click (the browser can fire `notificationclick` more than once for one notification) a safe,
idempotent no-op rather than a double count — the same CAS idea migration 151 already shipped as unused
schema. `clicked_action` (migration 152) records which action button, if any, validated against the
campaign's own `actions` list so a stale or tampered id is dropped, never rejecting the click itself. A
`push_clicked` website event is recorded the same way `push_delivered` already is (§14b), for the general
Analytics tab. The service worker (`sdk/src/push-worker.ts`) reports the click and opens the destination as
two independent operations — a reporting failure (offline, blocked, rejected) never delays or blocks the
destination opening, which is the one thing the visitor is actually waiting on.

*The click endpoint's CORS is a wildcard* (`Access-Control-Allow-Origin: *`), the one deliberate exception to
every other website path in `publicCors.ts`, which reflects a *registered* origin. The service worker that
calls it has no site key and no session (same reason pushDispatch.ts's 7c note gave for deferring this), so
there is no origin to look up. This is safe specifically because the token is the entire authentication, and
even a verified token can only ever do one bounded thing — flip one already-existing send from `accepted` to
`clicked`, once, for a campaign that was already legitimately sent. There is nothing to read back (the
response is `{ok: boolean}`, nothing else) and nothing an arbitrary third-party page gains by calling this
cross-origin that a subscriber's own browser couldn't already do. See §16 item 6 for the full review.

**2. Test notifications, built** — `server/src/engage/website/pushTestSend.ts`, a new
`POST /push-test-send` admin route. Deliberately not a 7c/7d send: it never writes a
`website_push_sends` row (so it can never appear in a real campaign's `sendCounts` or click metrics) and goes
out through `sendOne`/`pushDispatchDeps.sendWebPush` directly — the exact same network call and error
classification pushDispatch.ts uses, reused rather than re-implemented, with no retry queue of its own (a
transient failure is reported once, not requeued). Only ever targets a `subscriptionId` already on file for
the calling installation (`GET /push-test-candidates` lists recent active subscriptions — id, browser hint,
timestamps, never the endpoint or keys — for the admin to pick "their own" from); there is no field anywhere
in this flow for a raw endpoint, so the SSRF allowlist checked once at subscribe time covers every subscription
this can ever reach. The notification title is always prefixed `[Test] ` (fixed, never the admin's own text)
so a test is visually distinguishable from a real campaign on the receiving device. Rate-limited per
installation (`ENGAGE_WEBSITE_PUSH_TEST_SEND_PER_INSTALL_MIN`, default 10/minute) since this is an
admin-authenticated action, not a public one — the cap bounds accidental/abusive repetition, not a real
subscriber's own clicks.

**3. Pause/resume, built** — `pausePushCampaign`/`resumePushCampaign`,
`server/src/engage/website/pushCampaigns.ts`. The `paused` status already existed in migration 150's own CHECK
constraint with nothing ever setting it; pausing only ever flips the campaign row (`scheduled`/`sending` →
`paused`, refused otherwise — not a silent no-op, so a double-click can't mask an unexpected state) and
resuming flips it back to `scheduled`. No send-row state machine of its own: `claimDueSends`
(`pushDispatch.ts`) now excludes a `paused` campaign's rows entirely (`FOR UPDATE OF s`, so locking a send row
being claimed never contends with an admin's plain `UPDATE` on the campaign row, and vice versa), which is
also what protects a stale `sending` lease from a crashed worker — it simply is not reclaimed while its
campaign is paused, and *is* reclaimed, by the same existing lease-expiry logic, the moment it's resumed. Since
`processSend` already revalidates consent and subscription status fresh on every claim regardless of how long
a send sat paused, resuming needed no revalidation logic of its own to satisfy that requirement — it already
existed. Cancel now also accepts a `paused` campaign (a tenant may decide to stop rather than resume one they
paused). Every transition (`created`, `paused`, `resumed`, `canceled`) is recorded via `logInfo` — this
codebase's own existing convention for an admin-action audit trail (no other website admin action, before this
phase, had a dedicated audit-log table either); a dedicated hash-chained audit log is WP-31's job, not
duplicated here.

*A real bug, found and fixed while testing worker-restart safety:* `website_push_dispatch_work` (migration
151) only ever looked at `queued` rows, so an organization whose *only* due work was a stale `sending` lease
was never even discovered — `runPushDispatch()` iterates exactly the organizations that function returns.
Migration 153 redefines it to also match a stale `sending` lease, the same window `claimDueSends` already
uses. This was a pre-existing gap from 7c, surfaced only once a test specifically tried to resume a
worker-restart scenario with no other queued work in the same organization.

**4. Delivery-metric accuracy, audited.** `push_delivered` already meant, and was already documented
(`website-push-browser-support.md`, written in 7f) to mean, "the push service accepted it" — not confirmed
displayed on a device. The gap was that the *event name* itself still said "delivered" with nothing to flag
the distinction where an admin would actually read it: the general Analytics tab labels events by their raw
name. **Decision: keep the event name as-is** (renaming `website_events` rows that may already have
downstream consumers would be exactly the breaking schema change this phase was told not to make) and fix the
label where it's displayed instead — `WebsiteAnalytics.tsx`'s new `EVENT_LABEL` map renders `push_delivered`
as "Push: accepted by service" and the new `push_clicked` as "Push: clicked", a presentation-only,
backward-compatible correction. The per-campaign dashboard (`WebsitePush.tsx`) already distinguished
`queued`/`sending`/`accepted`/`failed`/`clicked` by their own names, never the word "delivered", so nothing
there needed to change. New click metrics (`PushCampaignView.clicks` in `pushCampaigns.ts`) make the
distinction explicit: `totalClicks`, `uniqueClickedSends` (always equal to `totalClicks` today, since a send
can only be clicked once — both are still reported so nothing has to change the day that stops being true),
`clickThroughRate` (denominator: `accepted + clicked`, i.e. sends the push service actually took — not every
send queued, since a `queued` or `failed` send was never delivered to a device and could not have been
clicked), and `byAction`.

**5. Browser/service-worker validation.** `sdk/src/push-worker.test.ts` is new: it bundles push-worker.ts the
same way `build-sdk.mjs` produces the real `push-sw.js` artifact, then runs that exact bundle in a bare `vm`
context with a minimal `self` (jsdom, used everywhere else in this package, is a Window — a service worker is
not one, so jsdom cannot host it at all). Covers: the push handler storing `clickEndpoint`/`clickToken` in
notification data; a click reporting to the endpoint with the token (and the clicked action id, when there is
one) while independently opening the destination; the destination still opening when the report fails
(offline, blocked, rejected); never reporting when the payload carried no endpoint; never navigating
cross-origin; and focusing an already-open tab instead of opening a new one. This is the same honest
limitation §14e already named for the subscribe flow, extended to clicks: a real browser's actual Push API and
a real click are still not exercised by anything automated, and still need the first live pilot installation
to verify for real — see the new `website-push-pilot-checklist.md` for exactly what that walkthrough covers.

## 14g. Send switches (2026-12-22)

Corrects §14b on one point: push does obey the send gate's two switches. With `SEND_MODE` off or the tenant's
sending off nothing leaves; in `sandbox` campaigns are held and only the test send works. Rules and reasons:
ADR-004, "Web push under the gate's switches". Quiet hours and frequency caps are still not applied to push.

## 15. Still open — not blocking delivery

- **Retention window** for revoked subscriptions and completed campaigns' send ledgers: ties to WP-35
  (Erasure + export) once that's scheduled. Nothing is deleted automatically yet, matching the project's
  existing "mark, never auto-delete" posture.
- **A real browser's Web Push API, end to end** (§14e/§14f): verified by a manual walkthrough once a live
  installation exists, not by an automated test, and deliberately so. Not run yet; no live tenant
  installation exists to run it against — see `website-push-pilot-checklist.md`.
- **The iOS-version blind spot in `detectPushSupport()`** (§14e, written up in the browser-support doc):
  a pre-16.4 iPhone in Safari gets the same `needs_home_screen_install` result as a 16.4+ one, even though
  installing won't help on the older OS. Pop-ups no longer have this gap: since PX-08 they read Safari's
  version (`homeScreenAppWorks`). A shop's own button still gets the plain result.
- **Click tracking's rendering fidelity**: the server records that a click happened and, when the click came
  from an action button, which one — it cannot know whether the browser actually rendered that action button
  at all (Safari drops some fields; `website-push-browser-support.md`'s "what this SDK does not promise"). A
  `clicked_action` of `null` on a campaign that has actions can mean either "clicked the body" or "that
  browser never showed the buttons" — not distinguishable from the data alone.

7a-7.1 are done. By the spec's own definition of done, Phase 7 (7a-7f) was the last *planned* phase of this
track; 7.1 closed the production-readiness gaps that were explicitly left open rather than starting Phase 8.
What's left is the three items above (none blocking) and the manual real-browser walkthrough, best run against
the first real pilot installation rather than synthetically.

## 16. Security review (7f, 2026-11-30)

The dedicated review §10 promised before 7f ships, over the five surfaces the spec named. Each finding cites
the actual code checked, not a restatement of what §10 already claimed.

**1. SSRF allowlist on push endpoints** (`isAllowedPushEndpoint`/`ALLOWED_PUSH_HOSTS`,
`server/src/engage/website/push.ts`). The check is: protocol must be exactly `https:`, length is bounded
(2000 chars), and the hostname must match one of four anchored patterns (`(^|\.)googleapis\.com$`, Mozilla's
exact push host, `(^|\.)push\.apple\.com$`, `(^|\.)notify\.windows\.com$`). Verified by construction that
`(^|\.)X$` rejects both a prefix attack (`evilgoogleapis.com` — no dot or string-start immediately before
`googleapis.com`) and a suffix attack (`googleapis.com.evil.com` — the string doesn't end in `googleapis.com`
at all), accepts legitimate subdomains (`fcm.googleapis.com`), and that `new URL()` parsing means userinfo
tricks (`https://x:y@evil.com`) resolve `hostname` to the real host, not the decoy. Confirmed against the
real server with a live test (`engageWebsitePush.integration.test.ts`'s "refuses a push endpoint that is not
a known push service"). **Verdict: correct as implemented, matches §10's claim.**

**2. Envelope encryption of subscription secrets** (`encryptPushSubscription`/`decryptPushSubscription`,
`server/src/engage/crypto.ts`). AES-256-GCM, sealed directly under the current master key (no per-record
data key — a deliberate, documented simplification vs. the two-layer scheme channel credentials use), with
additional authenticated data binding `(organization_id, installation_id, visitor_id)`: a ciphertext moved to
another visitor's row, or another installation's, fails to decrypt (`CredentialDecryptError` →
`PushSubscriptionInvalidError`), proven by `dispatch.ts`'s own behavior on a corrupt/mismatched blob
(`subscription_corrupt`, invalidates). **One real deviation from this doc's own §3 proposal, checked and
found non-exploitable, not fixed:** §3 proposed binding a fourth element, the subscription id itself; the
shipped code binds only the three-tuple above. The gap this opens: if two subscriptions belonging to the
*same* visitor had their `secret_ciphertext`/`key_id` columns swapped by someone with raw row-level database
write access, both would still decrypt (since the AAD only depends on the row's own `visitor_id`, identical
for both), silently sending to the wrong device. No code path reachable from any API, including a compromised
tenant admin token, can cause that swap — only direct, write-level database access could, and that access
already defeats RLS and every other tenant-isolation control in this schema, making this a non-exploitable,
pre-existing design simplification rather than a vulnerability worth a crypto-surface change for. Recorded
here as the correction to §3's prose, not applied as a code change (CLAUDE.md: no scope creep for a
non-exploitable finding). Secrets are never returned by any dashboard API and never logged, consistent with
every other credential surface in this codebase. **Verdict: safe as implemented; one documentation
correction, no code change.**

**3. Tenant isolation on every push table and route.** All four push tables
(`website_push_subscriptions`, `website_push_campaigns`, `website_push_sends`, `website_push_vapid_keys`)
have registered seeders in `helpers/seeders.ts` and are therefore automatically covered by
`engageIsolation.integration.test.ts`'s generic per-table cross-tenant suite (RLS + FORCE RLS, tenant-bound
policies, cross-tenant read/update/delete/move, all green). The one new `SECURITY DEFINER` function this
phase's predecessors added, `website_push_dispatch_work` (migration 151), is in that test's explicit
allowlist and returns ids only (`TABLE(organization_id uuid)`), the same shape as every other work-list
function. Every push admin route (`/website/installations/:id/push-campaigns` and its children, in
`websiteRoutes.ts`) starts with `requireEngageUser, requireEngageAdmin` — the same two guards every other
route in `websiteAdminRouter` uses — and is therefore caught automatically by the isolation suite's
route-auth-walk (it checks that the *first* handler on every route, including nested routers, is a
recognized auth guard). The four public push endpoints (`/push/{config,subscribe,unsubscribe,status}`) are
explicitly named in that same walk's accepted-exceptions list, consistent with how every other
site-key-authenticated public endpoint in this track is treated. **Verdict: no gap; confirmed by the
existing adversarial suite, not just read.**

**4. Consent re-check at dispatch time** (`processSend`, `server/src/engage/website/pushDispatch.ts`). Per
send, before any network call: the subscription's live `status` must be `active`, and
`categoryGranted(..., 'website_marketing')` is re-evaluated against the *current* published policy and the
*current* consent ledger — never a snapshot taken when the campaign queued the send. A visitor who
subscribes, is queued into a campaign, and then withdraws `website_marketing` consent before the dispatch
job's next tick gets `consent_required`/`subscription_not_active`, not a send — proven directly by
`engageWebsitePushDispatch.integration.test.ts`'s "never calls the push service, and fails the send, once
consent has been withdrawn" and "...once the subscription is no longer active". **Verdict: correct as
implemented, matches §5's and §10's claims.**

**5. Injection surface in the audience-rule compiler** (`compileAudienceRule`,
`server/src/engage/website/pushAudience.ts`). Read in full, not assumed: every rule value — event names,
glob patterns, day windows — travels through a `bind()` closure that pushes it onto a `params` array and
returns a `$N` placeholder; the only literal text ever written into the SQL string is this module's own
fixed clause skeleton. The one piece of "builder" logic, `globToLike()`, escapes `\`, `%` and `_` in the
admin's own pattern *before* turning `*` into `%`, so only the wildcard the admin actually typed can behave
as one, and the LIKE clause is always qualified `ESCAPE '\\'`. `parseAudienceRule`'s own depth (6) and node
(50) caps mean no input can make the compiled statement unreasonably large, and an event name failing
`EVENT_NAME_RE` (`^[a-z][a-z0-9_]{0,63}$`) is rejected before it ever reaches `compileAudienceRule` at all.
**Verdict: no injection surface; the module lives up to its own file-header claim.**

**Overall: no real vulnerability found in this review.** The one finding worth recording (item 2's binding
granularity) is a verified-safe deviation from this doc's own proposal, corrected here as documentation,
not as code — consistent with CLAUDE.md's "no scope creep" and this review's own job, which was to verify
the five named claims against the real code, not to introduce unrelated hardening.

## 17. Security review (7.1, 2026-12-01)

The new surfaces added for production readiness: click attribution, test sends, and campaign pause/resume.

**1. Click-token forgery and cross-tenant attribution.** `pushClickToken.ts`'s `verifyClickToken` checks shape
(four dot-separated fields, each format-validated) and an HMAC-SHA256 signature over `sendId.organizationId.
keyId` before anything else runs — a request with no valid signature never reaches a database query at all.
Proven directly: `pushClickToken.test.ts` (pure unit tests — a forged signature, a swapped `sendId`, a
swapped `organizationId`, an unknown/rotated-out key, every malformed shape) and
`engageWebsitePush71.integration.test.ts`'s "rejects a forged token" and "a token issued for one organization
cannot click a send attributed to another" (splices one tenant's `sendId` onto another tenant's valid
`organizationId`/`keyId`/signature — the signature no longer matches either tenant's token and is refused;
both tenants' sends are confirmed untouched). **Verdict: not forgeable; cross-tenant attribution is not
possible.**

**2. The click endpoint's wildcard CORS**, the one deliberate exception among every public website path
(§14f explains why no registered-origin check is possible here at all). Re-examined as a risk, not just a
design note: the only action a verified token permits is a single compare-and-swap on one already-existing
send row it names, from `accepted` to `clicked`, once — a second attempt against the same token is the
already-tested idempotent no-op, not a new effect. There is no read in the response (`{ok: boolean}` only),
no way to enumerate valid tokens (they are HMAC-signed, not sequential or guessable), and the IP rate limit
(`allowPushClickIp`) bounds raw request volume regardless of token validity. A malicious page that obtained a
token some other way (it would already need to be a real subscriber who received a real push to have one)
gains nothing beyond what that subscriber's own browser clicking the real notification would have done.
**Verdict: an accepted, bounded risk — not a vulnerability requiring a narrower origin check that the data
available at this endpoint cannot support.**

**3. Test sends can't be aimed at an arbitrary endpoint or another tenant's subscription.**
`pushTestSend.ts` takes only a `subscriptionId`, never raw push-subscription data — looked up scoped to
`(organizationId, installationId)` inside `withEngageTenant`, so RLS alone already makes a cross-tenant id
404, and a same-tenant-but-wrong-installation id *also* 404s (the lookup is scoped to the installation in the
URL, not just the organization) — proven by "refuses a test send to a subscription from another
installation". Consent (`categoryGranted`) and subscription `status` are checked exactly as they are for a
real send, proven by "refuses a test send once marketing consent is withdrawn". It never writes a
`website_push_sends` row and never records a `push_delivered`/`push_clicked` event, proven by "sends once,
directly, outside the dispatch queue" asserting both counts are zero after a successful test send. **Verdict:
correctly scoped; cannot reach another tenant's data or another tenant's subscription, and does not leak
into production analytics.**

**4. Pause/resume concurrency and worker-restart safety.** `claimDueSends`'s `FOR UPDATE OF s` locks only the
send rows it claims, never the joined campaign row, so a dispatch tick claiming a campaign's sends and an
admin's plain `UPDATE ... SET status = 'paused'` on that same campaign row never block each other — whichever
commits first simply determines whether that tick's claim query still sees the campaign as pausable. Pause
and resume are themselves simple guarded `UPDATE ... WHERE status = 'scheduled'/'paused'` statements: a second
concurrent pause attempt finds zero matching rows and is refused (`409 not_pausable`), never a corrupted
double-transition — proven by "refuses to pause what is not pausable, and to resume what is not paused".
Worker-restart safety specifically: "a stale sending-lease is not reclaimed while its campaign is paused"
proves a crashed worker's abandoned claim stays untouched during a pause and is correctly recovered once
resumed — this test is also what surfaced the `website_push_dispatch_work` gap migration 153 fixes (§14f).
**Verdict: no race found; the one real gap this testing surfaced was in discovery, not in locking, and is
fixed.**

**5. Tenant isolation still holds with the new tables/columns/routes.** No new table — `clicked_action` is a
column on the already-isolated `website_push_sends`, and no new `SECURITY DEFINER` function exists beyond
`website_push_dispatch_work` (migration 153 only changes its body, not its allowlisted shape:
`TABLE(organization_id uuid)`, ids only, unchanged). The two new admin routes (`push-campaigns/:id/pause`,
`/resume`, `push-test-send`, `push-test-candidates`) all start with `requireEngageUser, requireEngageAdmin`,
the same two guards every other `websiteAdminRouter` route uses, and are therefore caught automatically by
`engageIsolation.integration.test.ts`'s route-auth-walk; the new public `/push/click` route is explicitly
named in that same walk's accepted-exceptions list (it authenticates by its HMAC token, not a site key or
session — item 1 above is that authentication's own review). **Verdict: no gap; the existing generic
adversarial suite extends to cover every new route and column without needing its own copy of those checks.**

**Overall: no real vulnerability found.** Item 2 (the click endpoint's wildcard CORS) is a deliberate,
bounded, written-down risk acceptance, not a finding to fix — the same kind of judgment call §16 item 2 made
about binding granularity, surfaced here again on a different surface rather than papered over with a check
the available data cannot actually support.
