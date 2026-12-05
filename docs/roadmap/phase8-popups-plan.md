# Phase 8 plan: Website pop-ups & visual campaign builder (8A)

**Status:** 8A done 2026-12-01. 8B done 2026-12-01: migrations + lifecycle API + component schema (ADR-027). 8C done 2026-12-01: rendering runtime, 9 campaign formats, public fetch endpoint, Shadow DOM isolation, lazy-loaded SDK chunk (ADR-028). **8D.1 done 2026-12-01**: Craft.js integration, bidirectional schema adapter, real-engine proof (ADR-029) — 8D.2 (editor shell/canvas) next. **Author:** Claude. **Builds on:** Phase 7.1 (website push, PR #111, merge `1cfc5e49`), the website engage substrate (installations, visitors, consent, events, audience, push campaigns), the Unlayer-based email Visual Architect (VA2) pipeline. **Branch:** `feat/engage-website-popups-8a` (carries all of Phase 8, not renamed per subphase).

## 1. Scope-filter check (master-prompt §3.1) — read this before the rest

Three backlog items are still `todo` and marked **P0** and sit closer to business-start readiness than a new product surface: **WP-31** (security hardening — seed routes, rate limits, audit hash chain, deps, CSP, secrets scan), **WP-35** (erasure/export — KVKK data-subject requests), **WP-34** (business-start dry run). Neither Kitapyurdu nor Lilyana has asked for on-site pop-ups; `decisions-pending.md` records no such request. Phase 8 as specified (8A–8L, competing with Insider/Klaviyo/OptinMonster/Wisepops) is a multi-week, enterprise-scope build on top of that queue.

I'm proceeding with 8A because it was explicitly instructed and it's read-only/planning — cheap regardless. I'm not starting 8B (code) until this tension is resolved; see §7 Q1.

## 2. Current-state audit (read this session, not recalled)

### 2.1 Website engage substrate — reusable as-is, no new primitives needed
- **Installations/site keys** (`141_engage_website_installations.sql`): `engage.website_installations` (origin, environment test/live, status, verification_status), `engage.site_keys` (hash-only), `website_quota_buckets`.
- **Visitors** (`142_...`): `engage.website_visitors` — no profile link, hash-only token, no identity created automatically.
- **Consent** (`144_...`, `server/src/engage/website/consent.ts`): categories are exactly `essential | analytics | personalization | website_marketing`. `categoryGranted()` is checked **live** at every gated action, no background sweep — withdrawal takes effect on the next check, not retroactively.
- **Events/audience**: `engage.website_events` (partitioned). `server/src/engage/website/pushAudience.ts` already has a real, generalizable `AudienceRule` DSL (`all`, `new_visitors`, `returning_visitors`, `viewed_page`, `performed_event`/`did_not_perform_event` with `withinDays`, `and`/`or`, depth caps) compiling to parameterized SQL. **This is the audience engine for Phase 8 too** — extend the union, don't build a second one.
- **Push campaigns** (`151_...`): `website_push_campaigns` (status `draft|scheduled|sending|paused|completed|canceled`, `audience_rule jsonb`, `idempotency_key`) / `website_push_sends` (claim-lease dispatch). Good template for a pop-up campaign's *lifecycle enum and audience storage shape* — **not** for the send ledger, because pop-ups are impression/render-driven from the SDK, not server-dispatched per recipient. Expect a new `website_popup_campaigns` table and impression/interaction recorded as `website_events` rows (or a sibling table), not a copy of `website_push_sends`.
- **SDK/build**: `sdk/src/runtime.ts`, esbuild IIFE → content-hashed `messign.<hash>.js` + stable `loader.js`, served from `client/public/sdk/v1/`. Public paths are individually constant-listed and CORS-reflected in `publicCors.ts` — adding pop-up config/impression/click endpoints is one more constant each, same pattern as the push-click endpoint added in 7.1.
- **RLS/grants**: `withEngageTenant()` + column-level GRANT/append-only-by-omission remains the standard through migration 153. No change needed.

### 2.2 Email visual editor (Unlayer / VA2) — the pattern to mirror, not the code to reuse directly
- `UnlayerEditor.tsx` wraps `react-email-editor` (Unlayer's hosted iframe editor). `UnlayerDisplayMode` already lists `'popup'` as a vendor option, but **nothing in the codebase uses it** — it would be new integration work, not a flag flip.
- **Why not Unlayer for pop-ups:** Unlayer's `exportHtml()` returns raw HTML and is not sanitized — its own blocks can carry custom HTML/script. That's an acceptable trust model for an *internal marketer authoring an email*, and a direct violation of Phase 8 §4's "no arbitrary executable JavaScript in campaign content," because a pop-up's output is injected into a stranger's browser on a stranger's website, unauthenticated. Using Unlayer here would need us to strip/re-validate its export server-side before anything reaches the public SDK — real work, against a vendor format we don't control, for a display mode (`popup`) that's a minor, under-documented corner of an email-first product. Not worth it.
- **What *is* worth reusing:** the **DesignManifest (VA2) pattern** — a typed, versioned `ManifestSection[]` schema (`client/src/pages/marketing/lib/types/manifestTypes.ts`) assembled by a registry of pure builder functions (`blockBuilders/registry.ts`) into a target design, with shared **design tokens** (`designTokens.ts`) and a validation pass (`validateManifest`) that normalizes and warns rather than throws. This is exactly "structured, versioned schema instead of arbitrary HTML," just scoped to email today. Phase 8's pop-up schema should be a sibling of this pattern (its own `PopupComponentNode` tree + component registry), not an extension of the email one — the component sets are different enough (countdown timer, coupon code, consent checkbox, multi-step) that forcing them into `SectionType` would corrupt both.
- **AI generation contract worth reusing:** generators call an injected `callLLM({ model: 'creative', systemPrompt, userMessage, maxTokens })` (provider-agnostic alias, resolved centrally) rather than a hardcoded client. Output parsing today is mostly ad hoc (fenced ```json, manual parse); only one or two generators use `zod`. **Phase 8 should add real schema validation from day one** rather than copy the ad-hoc parsing.
- **"Draft until reviewed" precedent:** the email flow already requires an explicit "Apply HTML & design" click (`UnlayerEditor.tsx`'s `handleApply`) before an AI-assembled manifest is persisted. Same gate, reused, satisfies §15's "AI-generated campaigns must remain drafts until explicitly reviewed and published."
- **Design system to match:** `designTokens.ts` (spacing/theme/typography/brand-color) plus generic `client/src/components/ui/*` (Tailwind `app-*`/`primary-*` classes). No separate system to reconcile.

## 3. Architecture proposal

### 3.1 Campaign content schema
A new versioned JSON schema — `PopupDesignDocument { version, root: PopupNode }`, `PopupNode { type, props, children? }` — with `type` restricted to an explicit allow-list matching §4's component list (heading, text, image, button, input/email/phone field, checkbox, divider, spacer, container, columns, countdown, coupon, form, close button, consent checkbox). No `html`/`script`/`href:javascript:` props anywhere in the type. Validated with `zod` on every write (editor save, AI output, publish). This schema is the campaign's single source of truth; HTML is a render target, never the stored form — satisfies §4's "do not permit arbitrary executable JavaScript" and §18's additive-migration requirement (the schema lives in a `jsonb` column, versioned, migrated by writing a new `version` + a migrator function, never by mutating stored documents in place).

### 3.2 Visual editor (admin dashboard only — trusted, authenticated context)
**Recommendation: build on Craft.js** (open-source, MIT, React) as the editor *shell* — it supplies drag/drop, nesting, the layer tree, selection and undo/redo as generic primitives over components **we author**, and serializes to **its own node tree**, which we map straight onto `PopupNode`. This is different from Unlayer (closed schema, HTML export, no control over safety) and from GrapesJS (string-HTML-centric, harder to keep inside an allow-list) and from hand-rolling drag/drop ourselves (real but unnecessary cost for a solo-founder pace). Every "component" Craft.js can place is one of our own React components with our own prop schema — there is no path from the editor to arbitrary HTML/JS, because we never give it one.
Reuses `designTokens.ts` for typography/color/spacing controls, so a pop-up and an email look like the same product.

### 3.3 SDK rendering engine (the part that touches a stranger's website)
A **from-scratch, minimal interpreter** in `sdk/src/popup-runtime.ts`, *not* Craft.js and *not* Unlayer at runtime — it walks the stored `PopupNode` tree and creates real DOM nodes from the same allow-list the editor enforces; an unrecognized `type` is dropped, never rendered as raw markup. **Shadow DOM** (open mode) for style/DOM isolation from the host page — already-decided technical call, not escalated: browser support is effectively universal now, it's the standard approach Insider/OptinMonster-class tools use, and it directly satisfies §6's "avoid conflicts with customer website CSS/JS" without us hand-rolling CSS namespacing. Countdown timers and form-submit handling are small, fixed, Messign-authored runtime code (not per-campaign generated code) parameterized by schema props — same "we write the behavior, the schema only carries data" boundary as everywhere else in this stack.
New public, CORS-listed endpoints in `publicCors.ts` following the existing push pattern: fetch-eligible-campaigns, record-impression, record-interaction (click/dismiss/convert), submit-lead.

### 3.4 Audience targeting
Extend `pushAudience.ts`'s `AudienceRule` union (device category, exact-URL/referrer/UTM matching, conversion history, segment membership) instead of a parallel engine, per the fork's finding that it's already a clean, reusable DSL.

### 3.5 Campaign lifecycle, scheduling, frequency capping
New `website_popup_campaigns` (status enum mirroring push's `draft|scheduled|active|paused|completed|canceled|archived` per §12), `audience_rule jsonb`, `trigger jsonb`, `frequency_caps jsonb`, `design_document jsonb` (the schema from §3.1), `priority`, versioning for "published version stable until explicitly updated" (§12). Frequency state (impressions-per-session/day/visitor, cooldowns, suppression-after-dismiss/convert) is enforced **server-side** at the fetch-eligible-campaigns call, keyed on the existing hash-only visitor token — never trust the browser alone, same posture as consent.

### 3.6 Consent mapping
Per §10: campaign **display eligibility** is a separate authorization from **behavioral targeting** (needs `personalization` or `analytics` depending on the trigger) from **analytics collection** (`analytics`) from **lead-capture/marketing** (`website_marketing`, and — critically — this does **not** imply email/SMS/WhatsApp consent; §11 is explicit and ADR-009's channel-specific-consent posture already established this for push). A campaign's manifest declares which categories it needs per capability; the SDK checks each independently, same `categoryGranted()` call already live-checked everywhere else.

### 3.7 Lead capture
Form submission is server-validated (zod), rate-limited per installation (reuse the `limits.ts` pattern from 7.1), and writes to the existing profile/identifier system **only** with explicit `website_marketing` consent recorded at submission time — never silently overwriting an existing profile's data (§11), matching the existing "no silent overwrite" contract elsewhere in engage.

### 3.8 A/B testing
Variant assignment stable per visitor (hash the visitor token + campaign id → bucket), stored once, not re-rolled. Conversion goal = a named `website_events` entry. Manual winner selection only in 8I; automatic winner selection is explicitly **out of scope** until a real statistical design exists (§13 permits this deferral).

### 3.9 Analytics & attribution
Every metric gets a written definition and denominator before any dashboard ships it (same discipline as the 7.1 CTR fix). Impressions vs. unique impressions vs. clicks are different event rows, deduplicated the same way `website_push_sends`/`push_clicked` dedupe today (`website_event_keys`-style). Attributed revenue is **not** built until a reliable purchase event exists for a real tenant — nothing invented (§14's explicit instruction).

### 3.10 AI campaign creation
Reuses the `callLLM({model:'creative', ...})` contract and ADR-009's boundary (no PII in the prompt, metered, capped, drafts only, human must publish). Output is validated against the `PopupDesignDocument` zod schema before it's ever shown in the editor — if it fails validation, it's a visible error, not a best-effort guess. See §7 Q4 on timing.

### 3.11 Dashboard
New tabs under the existing Website section on the Lucy page (ADR-016 — one page, no separate shell), matching §16's navigation. No new route surface; `tenantGuard` (ADR-017) already closes everything not under `/api/engage` to tenants, so new admin routes inherit that for free as long as they're mounted the same way as the push routes.

## 4. Database migrations anticipated for 8B (not written yet)
`website_popup_campaigns`, `website_popup_variants` (A/B), a popup-specific lead/interaction record (or new `website_events` names: `popup_impression`, `popup_click`, `popup_dismiss`, `popup_lead_submitted`, `popup_converted`), frequency-cap state (likely derived from events rather than a separate counter table, to avoid a second source of truth — needs a read-performance check in 8B). All additive, via `server/src/migrations/NNN_*.sql`, column-level grants following the established append-only pattern. No production migration will run from this branch.

## 5. Security risks already identified (full review is 8L, but these shape the design now)
- **XSS via campaign content** — closed by construction (§3.1/§3.3: schema allow-list, no HTML/script type, interpreter drops unknown types) rather than by sanitizing HTML after the fact.
- **CSS/JS collision with the host site** — Shadow DOM (§3.3).
- **Cross-tenant campaign/installation authorization** — same `withEngageTenant` + installation-ownership check already proven in 7.1's click-token design; new public endpoints need the same forged-token test class.
- **Form spam/abuse** — rate limiting + validation (§3.7); CAPTCHA explicitly out of scope unless a pilot tenant hits real abuse.
- **Consent bypass via a campaign that looks "just visual"** — closed by §3.6's per-capability check; no campaign renders without its display-eligibility check passing first.
- **AI-generated content escaping review** — closed by §3.1's schema validation + §3.10's draft gate.

## 6. Subphase roadmap (as specified, 8A done pending §7 answers)

| Subphase | Scope | Rough size | Depends on |
|---|---|---|---|
| 8A | This document | done (pending decisions) | — |
| 8B | Migrations, campaign model, lifecycle API | 2–3 sessions | 8A decisions |
| 8C | SDK rendering engine (Shadow DOM runtime, public endpoints) | 3–4 sessions | 8B |
| 8D | Visual editor (Craft.js shell + component palette) | 4–6 sessions | 8B |
| 8E | Templates + asset integration | 2–3 sessions | 8D |
| 8F | Trigger engine | 2 sessions | 8C |
| 8G | Audience extension + frequency capping + arbitration | 2 sessions | 8B, existing `pushAudience.ts` |
| 8H | Lead capture + profile integration | 2 sessions | 8B, 8C |
| 8I | A/B testing | 2 sessions | 8B, 8G |
| 8J | Analytics + attribution | 2–3 sessions | 8C, 8G |
| 8K | AI campaign creation | 2–3 sessions | 8D (schema stable) |
| 8L | Security hardening, browser testing, perf, docs | 2–3 sessions | all above |

Total: roughly **25–35 sessions** at this team's pace (master-prompt §2.1: ~3/week) — **8–12 weeks** of calendar time if run back-to-back with nothing else, on top of the still-open WP-31/34/35.

## 7. Decisions — answered by Hamza, 2026-12-01

| Q | Decision |
|---|---|
| Q1: sequence Phase 8 now vs. close WP-31/34/35 first | **Proceed with Phase 8 now.** WP-31/34/35 remain open P0 backlog items, not displaced, just not next. |
| Q2: full 8A–8L scope vs. a narrow validated slice first | **Full 8A–8L scope as specified.** Build toward the complete platform; no slice-and-validate detour. |
| Q3: Craft.js-shell + from-scratch schema + Shadow-DOM SDK renderer, vs. Unlayer/GrapesJS/Puck alternatives | **Confirmed as proposed** in §3.1–3.3. |
| Q4: AI generation (8K) timing vs. the core engine (8B–8J) | **Deferred to the end**, once the schema it targets is stable. |

## 8. Recommended next step (updated after 8D.1)
8A, 8B, 8C and 8D.1 are done. See ADR-027 (data model), ADR-028 (rendering runtime) and ADR-029 (Craft.js integration) for the decisions actually made. **8D.2 next session:** the editor shell, canvas and component library (the three-panel layout, toolbar, layers panel) built on top of `craftSchema.ts`/`craftComponents.tsx` — no property panels yet (8D.3), no autosave wiring yet (8D.6), no shared-renderer preview yet (8D.7, per ADR-029 §6's iframe plan).

### 8D.1 delivered (2026-12-01)
- Installed `@craftjs/core@0.2.12` in `client/` only (pinned exactly), after verifying React-version compatibility, license, real adoption and maintenance status, and dependency footprint (ADR-029). Fixed a real, pre-existing `lodash` CVE the dependency graph shares with `recharts` via a root `package.json` override — confirmed resolved, confirmed the remaining `npm audit` findings are unrelated pre-existing debt (WP-31's territory).
- `client/src/engage/popupEditor/craftSchema.ts`: the bidirectional `PopupNode <-> Craft.js` adapter — imports the SDK's own schema types directly via a proven cross-workspace relative import (no third schema copy). Stable ids, deterministic conversion, forward-compatible unknown-type handling, verified against the real Craft.js engine (not just the adapter's own functions) in `popupEditorCraftIntegration.test.tsx`.
- `client/src/engage/popupEditor/craftComponents.tsx`: real, mountable Craft.js components for all 18 schema types the audit found (14 leaves + container/columns/form/step — the prose "16"/"17" figures used loosely in earlier sessions undercounted it; see the completion report) plus an `Unsupported` placeholder, confirmed zero Craft.js/React bytes in either public SDK bundle file.
- **Found and fixed a real gap, not just documented one:** the SDK's `parsePopupDesignDocument` accepted a `javascript:` URL the server's zod schema correctly rejects — caught by the new client-side schema-parity tests within the first hour of writing them. Not exploitable in the shipped 8C runtime (render-time re-validation already closed it independently), but a real inconsistency. Fixed in `sdk/src/popupSchema.ts` (now exports `isSafeHttpUrl`/`isSafeImageSrc`, checked type-agnostically on every node); added `sdk/src/popupSchema.test.ts`, which the SDK's own parser never had before this session.
- Tests: 15 adapter/round-trip (client), 3 real-Craft.js-engine integration (client), 12 new SDK parser unit tests, all passing; full SDK suite (125), client cross-workspace typecheck, and server typecheck all clean with no regressions.
- **Not done (explicitly 8D.2+):** no editor shell UI, no property panels, no layers panel, no drag-and-drop polish, no autosave, no responsive/multi-step editing UI, no shared-renderer preview. Nothing in this session is reachable from the actual dashboard yet — it is library code and tests only, by design, so the data model is provably sound before any screen is built on top of it.

### 8C delivered (2026-12-01)
- `sdk/src/popupSchema.ts`, `popupRender.ts`, `popupPlacement.ts`, `popup.ts`, `popup-entry.ts`: the rendering runtime, all 17 component types (16 plus `step`, a documented 8C schema extension for multi_step — also added server-side in `popupSchema.ts` along with a `previous_step` button action), all 9 campaign formats, Shadow DOM isolation, focus trap/Escape/focus-restoration for modal formats, reduced-motion support, countdown/cleanup lifecycle.
- `server/src/engage/website/popupPublic.ts`: the one new public endpoint, `GET /popup-campaigns` (site-key + origin authenticated, rate-limited, `audienceRule` never included in the response, drafts/paused/archived/out-of-window campaigns never returned). Impressions/clicks/dismissals/opens/step-transitions reuse the existing generic events pipeline — no new analytics system, per requirement §9.
- Bundle size (measured, not estimated): bundling the renderer directly into the main runtime cost +15.7KB raw / +4.5KB gzip (+26%/+29%) on every page load. Moved to a lazy-loaded second chunk (`client/scripts/build-sdk.mjs` now builds `messign-popups.<hash>.js` first and compiles its hash into the main runtime): net cost to a tenant who never calls `Messign('popups')` is +2.3KB raw / +0.7KB gzip (+3.7%/+4.3%); the popup chunk itself (14.3KB raw / 5.0KB gzip) is fetched only on that call. See ADR-028.
- Tests: 18 schema (server, +2 for the multi_step extension), 15 campaign validators, 12 + 9 real-Postgres/HTTP integration (lifecycle + public fetch, cross-tenant isolation, draft/paused/archived/scheduled-window exclusion, audienceRule never leaked, rate limiting), 8 SDK tests against the real built runtime + popup chunk in JSDOM (Shadow DOM mount, consent-gated impression reporting, dismiss, Escape + focus restoration, no-duplicate-mount, unknown-format graceful skip, multi_step navigation). One real local browser check (Chromium, via the Browser pane): a centered_modal campaign with every component type rendered correctly inside Shadow DOM on a host page with a deliberately hostile global CSS reset, with live countdown, Escape-to-dismiss, and consent-gated impression/dismiss events confirmed end to end.
- **Not verified this session:** a live mobile-viewport render (the available browser tooling's viewport emulation did not take effect for this preview-server-backed tab — `window.innerWidth` stayed at the desktop value after three attempts); the mobile media query itself is present and well-formed in the shipped CSS, but an actual phone-width render was not observed. Per-format screenshots beyond centered_modal were not captured (the other 8 formats are covered by the JSDOM test suite, including a non-modal `top_announcement_bar` and `multi_step`, but not a live screenshot). Both are reasonable additions to the 8L browser-testing pass or a quick follow-up, not blockers for 8D.

### 8B delivered (2026-12-01)
- Migration `154_engage_website_popup_campaigns.sql`: `website_popup_campaigns` + `website_popup_campaign_versions`, RLS, two immutability triggers (version content after publish; archived status), column-level grants.
- `server/src/engage/website/popupSchema.ts`: the versioned component schema (zod, closed allow-list, §3.1/§3.3's security properties by construction) and `emptyPopupDesignDocument`/`validatePopupDesign`.
- `server/src/engage/website/popupCampaigns.ts`: create/list/get/listVersions/saveDraft/publish/rollback/schedule/activate/pause/unschedule/archive, `isPopupCampaignEffectivelyActive` for 8C, trigger/frequency-cap validators (deliberately minimal — see ADR-027 §8).
- Admin routes under `/website/installations/:id/popup-campaigns*` in `websiteRoutes.ts`, same `requireEngageUser, requireEngageAdmin` pattern as push.
- Tests: `popupSchema.test.ts` (16), `popupCampaignValidators.test.ts` (15), `engageWebsitePopupCampaigns.integration.test.ts` (12, real Postgres + HTTP — lifecycle, DB-level immutability, tenant isolation). Seeders added to `helpers/seeders.ts` for the generic adversarial suite.
- **Known environment caveat, not a code issue:** the shared local scratch Postgres this session tested against currently has `engage.consents` and several other legacy-ish engage tables holding an overbroad `messign_engage=arwd` grant (confirmed via `\dp`, confirmed *not* from this branch or its migration — it traces to `claude/wp-31-totp-2fa`, an unmerged branch from a different concurrent session on this machine; same root cause documented in the Phase 7.1 session). This made ~12 unrelated pre-existing test files fail locally (all "immutability" assertions that depend on those grants being narrow) and `engage.audit_log`/`audit_append` (also from that branch) appear in the generic isolation suite's "every function/table is accounted for" checks. Nothing in migration 154 or the popup code touches any of those tables or functions. Scoped verification (the 4 new/changed files above, plus the generic isolation suite filtered to this branch's own two new tables) is green and repeatable. Per the Phase 7.1 precedent, CI's isolated ephemeral Postgres remains the authoritative signal for the full suite.
