# Backlog

**Convention:** Work packages (WP) are session-sized and ordered. Status: `todo` · `in-progress` · `done` · `blocked(reason)` · `dropped`. Update this file at the end of every session. Week mapping: `90-day-roadmap.md`. Content studio packages (CS) are a parallel track: `content-studio-90-day.md`. The marketing counter (MC) is a parallel evening track: `marketing-counter-120-day.md`. Website pop-ups (8A–8L) are a parallel track: `phase8-popups-plan.md`. Default the next session to the Engage WP table unless the founder picks an MC row.

## Ready / committed (90 days)

| WP | Title | Pri | Week | Status | Acceptance (short) |
|---|---|---|---|---|---|
| WP-01 | Safety & CI baseline: fix server `tsc`; CI runs unit tests (Node 22); `SEND_MODE` guard on legacy adapters; publisher cron default OFF; remove `x-user-id` dev auth; rewrite `db:verify-rls` to test via a non-bypass role | P0 | W1 | done | CI red on failing test; unset `SEND_MODE` → mock everywhere; `tsc` clean |
| WP-02 | Repo cleanup + `PRODUCT_SURFACE` flag + CLAUDE.md refresh + README product line (`dal/time` kept pending D-10 review) | P0 | W1 | done | Removed list per ADR-001; frozen routes 404 under `engage` |
| WP-03 | Migration baseline (`000_baseline`), single runner, delete duplicate migration dir, no new runtime DDL | P0 | W1 | done | Fresh DB = live schema (diff empty) |
| WP-04 | `engage` schema; dedicated `messign_engage` role + separate engage pool (ADR-002 amendment); org `product`; api_keys; tenant_settings; tenant_readiness; `requireEngageUser`; `requireApiKey`; admin org provisioning; BYPASSRLS boot check | P0 | W2 | done | Two orgs provisioned; no fallback org on engage routes |
| WP-05 | Tenant-isolation adversarial harness (CI Postgres as `messign_app`, schema guard, import lint) | P0 | W2 | done | target-state §A tests 1–4, 7, 8 green |
| WP-06 | Credential store (ADR-006) | P0 | W2 | done | Write-only, fail-closed, rotation, redaction tests |
| WP-07 | Profiles, identifiers, consents (+state), suppressions | P0 | W3 | done | One active email/phone per profile enforced in the DB |
| WP-08 | Ingestion API v1 (upsert, identify/update, track, trigger stub), dedup, partitions, transactional enqueue | P0 | W3 | done | Duplicate event → one row; OpenAPI published |
| WP-09 | CSV import (profiles, consents with evidence, orders) + synthetic tenant generator (bookstore, florist) feeding the importer | P0 | W3 | done | 100k round-trip; generator emits only test phone ranges/`example.*` emails |
| WP-10 | Messaging core: adapter interface, messages ledger, idempotency, mock adapter, DLR simulator | P0 | W4 | done | Duplicate/out-of-order DLRs handled |
| WP-11 | Send gate full rules + `send_decisions` + rate cards/budget caps + sandbox recipient allowlist + kill switch | P0 | W4 | done | Adversarial consent/suppression/budget/allowlist suite green |
| WP-12 | Email adapter (provider-neutral; sandbox ESP now, tenant ESP at business start) + signed webhooks + bounce/complaint suppression | P0 | W5 | done (real SES sandbox send delivered and reported, 2026-11-08) | Forged webhook rejected; delivery to verified test inbox |
| WP-13 | Unsubscribe token + one-click List-Unsubscribe + preference page | P0 | W5 | done (opt-out blocks the next send; not yet seen by a real mailbox provider) | Opt-out effective before next send |
| WP-14 | Template rendering from Unlayer HTML with safe variables + preview | P0 | W5 | done (API and service; editor UI with WP-20) | Missing variable → deny |
| WP-15 | Journey definitions, versions, approval/activation | P0 | W6 | done (definitions and lifecycle; nothing runs until WP-16) | Unapproved version cannot activate |
| WP-16 | Executor: event/API triggers (idempotency key), delay, wait-until/timeout, exit conditions | P0 | W6 | done (ADR-012) | Retry → no duplicate step effect |
| WP-17 | Branch, re-entry, holdout, message-step integration | P0 | W6 | done (plus the dispatcher; ADR-012 §8) | Holdout 10% ±2% over 10k |
| WP-18 | Cart-abandonment template + event simulator + 10k load | P0 | W7 | done (ADR-012 §9) | Zero duplicate messages; correct exits |
| WP-19 | Engage UI shell + profile list/detail with audit trail | P0 | W7 | done (Playwright E2E: playwright.engage.config.ts, in CI since 2026-12-24) | Message traceable to gate decision + consent |
| WP-36 | Rule-based segments (attributes + order history) + scheduled segment trigger (win-back / new-release on imported data) | P0 | W7 | done (API only; UI with WP-20; ADR-013) | Segment counts match SQL; scheduled run enrolls once per profile per run |
| WP-20 | Journey builder UI (form-based) | P0 | W8 | done (sections and panels on the Lucy page; Playwright: create and activate in the UI) | Create + activate fully in UI |
| WP-21 | Analytics: funnel, delivery, conversions vs holdout with CI | P0 | W8 | done (journey results; ADR-014) | Reconciles with ledger SQL |
| WP-37 | One Lucy page for Company-OS and engage: platform org may use engage (product `all`, migration 126, `npm run engage:platform`), `/marketing` chosen by organization, engage tabs, tiles and panels on the Lucy page | P0 | W8 | done (ADR-016; runbook one-lucy-page.md) | A Messign admin sees Lucy and engage on one page; a tenant never sees Lucy |
| WP-38 | One-off campaign: send a template to a segment now (a one-step journey plus a record; consent-only audience, readiness check, idempotent, resumable) and the tenant guard that closes Company-OS routes to tenants | P0 | W8 | done (ADR-017, ADR-018; runbook send-a-campaign.md) | A tenant admin sends one email to a segment from the Lucy page; a tenant token reaches no Company-OS route |
| WP-22 | Settings UI: channel accounts, readiness, quiet hours, caps, send_enabled | P0 | W8 | done (Settings tab for tenant admins; send_enabled refused without readiness, server-enforced; PR stacked on #39) | send_enabled blocked without readiness |
| WP-23 | AI gateway metering for all callers + per-tenant cap | P0 | W9 | done | Telemetry row per call (chat, stream, embedding, image, direct-fetch tool path, failures); per-tenant monthly cap refuses before any provider call (real-Postgres test) |
| WP-24 | AI copy drafting for message steps → gatekeepers → approval queue (no PII) | P1 | W9 | done (ADR-019; API only, no UI yet) | PII-in-prompt test green |
| WP-25 | Date-attribute trigger + florist occasion template (synthetic data) | P1 | W9 | done (ADR-021; API and operator script, no journey form yet) | Fires once per occurrence |
| WP-26 | İYS client from public docs + mock İYS server (pull consents, push opt-outs, SLA monitor); live at business start | P1 | W10 | done against the mock (ADR-022; API and job, no Settings screen; live verification is the first onboarding step) | Revocation honoured before next send (against mock) |
| WP-27 | WhatsApp Cloud API adapter (own Meta dev app + test number) | P1 | W10 | done against the mock (ADR-023; no journey step or Settings screen; live verification with a Meta test number is the first onboarding step) | Marketing template blocked without WhatsApp consent |
| WP-28 | Alaris-based SMS adapter from real docs; domestic-route capability (confirmed available) | cond. | W11 | blocked(E4 docs) | Every mapping cites the docs |
| WP-29 | Ops: provider health, alerts, error tracking, restore test | P0 | W11 | done (ADR-024; runbook ops-monitoring.md; the restore drill ran on a local PostgreSQL, not yet on Railway's backups; the alert webhook and heartbeat URLs are set by the operator) | Drill fires alerts |
| WP-40 | WhatsApp in the platform (plan: `wp-40-whatsapp-plan.md`, ADR-025): 40a templates registered and mirrored from Meta, gate rules, account pacing · 40b journeys, campaigns, segments, consent capture · 40c Settings, ops alerts, live check | P0 | W11 | in-progress (40a, 40b, 40c merged; live check done for listing, sending, delivery reports and a website campaign; template-approval webhook and header/link-button sends still to verify) | A tenant runs a WhatsApp journey and a WhatsApp campaign from the Lucy page; a paused, mismatched or marketing-as-transactional template never reaches Meta |
| WP-30 | Sandbox E2E across test ladder (+ step 4 if eligible) | P0 | W11 | done (`engageSandboxE2E` in CI, `npm run engage:e2e`; report `docs/quality/e2e-report-wp30.md`; step 4 not eligible for SMS, email and WhatsApp were checked live earlier; nothing real sent) | E2E report |
| WP-31 | Security hardening (seed routes, rate limits, engage audit hash chain, deps, CSP, secrets scan) | P0 | W12 | done (PR #137, merged 2026-12-05; follow-ups tracked as WP-31a–e) | Checklist closed/accepted |
| WP-31a | Zod v3→v4 migration (resolves `GHSA-mrhx-c7xc-m3w5`, the last accepted advisory) | P1 | — | done (2026-12-28): zod 4.6.7 in server and client, `@hookform/resolvers` 5; `audit-accepted.json` is empty; section 7 of `docs/quality/wp-31-dependency-remediation.md` | `tsc` clean + full regression green on v4; advisory removed from accepted list |
| WP-31b | xlsx → ExcelJS migration for `extractXlsx()` in `pdfTextExtractor.ts` (resolves `GHSA-4r6h-8v6p-xvw6`, `GHSA-5pgg-2g8v-p4x9`, no upstream npm fix exists; accepted-risk `reviewBy: 2026-12-19`, the nearest expiry of any WP-31 exception) | P0 | — | done (PR #160, commit `f8e37b35`; checked 2026-12-25: `exceljs` in use, `xlsx` gone from the packages, both advisories gone from `audit-accepted.json`, test `pdfTextExtractorXlsx`) | Equivalent text-extraction output on representative `.xlsx` fixtures; advisories removed from accepted list |
| WP-31c | Puppeteer 24→26 upgrade (sheds `basic-ftp`/`extract-zip`; resolves their advisories plus `sharp`'s 3 high advisories via the shared `image-size` chain where applicable; accepted-risk `reviewBy: 2027-01-04`) + visual regression check of generated PDFs (invoice, knowledge-base export, finance report) to confirm the `'networkidle0' as 'load'` type-cast introduced in PR #137 doesn't reflect an actual behavior change in the upgraded/target version | P1 | — | done (2026-12-28): puppeteer 26.3.0, sharp 0.35.6; PDFs compared by machine before and after, a look by a person is the owner's step | Puppeteer on target version, `tsc` clean, and a human visually diffs one PDF of each of the 3 generators pre/post-upgrade |
| WP-31d | `ws` (client-side) and `react-router` advisory investigation — not yet scoped in PR #137's dependency report; needs its own reachability/upgrade-path review | P2 | — | done (2026-12-28): react-router 7.18.8, ws 8.23.4; both advisories removed. Same pass also cleared adm-zip and image-size | Investigated and either remediated or moved to a dated accepted-risk entry |
| WP-31e | Test infrastructure: the full server regression suite intermittently fails 1-5 unrelated integration tests under parallel vitest workers against the single shared scratch Postgres database (`wp31_scratch`) — reproduced 3 separate times in the WP-31 session, always a different test, always passing in isolation and on a clean re-run. Likely resource contention / shared-DB-state races, not product defects, but it erodes trust in CI signal | P1 | — | done (2026-12-27, PR #226, #228, #229): five causes proven and fixed, see weekly progress; full suite green twice in a row on fresh databases, and in the GitHub checks of PR #229. Another test that fails now and then gets its own entry here | Full suite green twice in a row under normal parallelism, with no re-run needed; root cause documented (e.g. per-worker schema/connection isolation) |
| WP-31f | Refuse a too deeply nested journey or segment condition before zod reads it (found by WP-31a: a 310 KB body costs 423 MB of memory, a 1 MB body more; also look at pop-up component trees) | P1 | — | done (2026-12-29): checked before zod reads, in `engage/nestedInput.ts`; pop-ups had the same fault; section 8 of `docs/quality/wp-31-dependency-remediation.md` | A 1 MB body of nested conditions is refused with one message and no measurable memory; the messages of valid-depth definitions do not change |
| WP-32 | Performance baseline (1M events, 50k enrollments) | P1 | W12 | done (2026-12-26, `docs/quality/performance-baseline-wp32.md`; needs migration 176; the website limits for a large shop are an owner step) | Numbers recorded |
| WP-35 | Erasure + export (data-subject requests) | P0 | W12 | done (2026-12-24, ADR-034; needs migration 170) | Erasure keeps pseudonymised ledger + suppression hash |
| WP-39 | Email domain authentication check: look up SPF, DKIM and DMARC for the domain of the email account's From address (DNS, read-only), show the result in Settings, and set the `email_domain_authenticated` readiness item from the result instead of by hand. Re-check on demand and before live mode | P1 | W11 | done (ADR-020; Settings card; a pass expires after 30 days in live mode; hourly scheduled re-check, migration 132) | A domain with SPF, DKIM and DMARC records marks the item satisfied; a domain missing any of them does not, and the live gate denies. The lookup never sends mail and never logs more than the domain name |
| WP-33 | Onboarding kit (CSV templates, readiness checklist, DPA/DNS/başlık list, demo script) + runbook + kill-switch drill. The checklist includes: sender name set in Settings, and the email account's From name equal to it (the send gate denies a mismatch, `sender_identity_mismatch`) | P0 | W13 | done (kit in `docs/onboarding/` (`onboarding-checklist.md` is compared with `REQUIRED_READINESS` by `engageOnboardingChecklist`; CSV templates run through the real parsers; the checklist walked through the Settings API to a sending tenant); `docs/runbooks/pilot-runbook.md`; `npm run engage:kill-switch-drill` with a scratch-database result in `docs/quality/kill-switch-drill-wp33.md`. **Open for Hamza:** the drill on the real environment (Railway timing, runbook 6) was not run here, so pilot gate 6 is evidenced for the mechanism only) | Checklist maps 1:1 to `tenant_readiness`; a tenant with matching sender and From names sends, one with differing names is denied |
| WP-34 | Business-start dry run: onboard a fresh synthetic tenant from zero using only the kit | P0 | W13 | done locally (2026-12-25, `docs/quality/business-start-dry-run-wp34.md`; the kill switch on Railway, a real domain and a real email account are owner steps) | ≤ 1 working day; gates 4–8 evidenced |
| WP-41 | API keys for a shop: an operator script to create, list and revoke them (before, only by hand over HTTP, as platform admin; found by WP-34) | P1 | — | done (2026-12-26, `npm run engage:api-key`; no Settings screen) | The kit's part 9 needs no hand-made HTTP call |
| WP-42 | Sending pace: more than 200 messages a minute, and a fair share for each shop (found by WP-34) | P1 | — | done (2026-12-26, ADR-044, `docs/quality/sending-pace-wp42.md`; needs migration 173, and `max_per_second` on each real account) | 100,000 messages leave well inside 24 hours; one shop's campaign does not delay another shop's cart reminder |
| WP-43 | From pop-up sign-up to email permission, with evidence (found by WP-34; legal answer first **[LC]**; belongs with PX-11) | P2 | — | done with PX-11 (ADR-050); legal answer D-19 still open | A sign-up can be mailed, or the screen says plainly why not |
| WP-44 | Campaign start in the background: the audience is read once, a break in the middle finishes by itself, no cut at 100,000 customers (found by WP-32) | P2 | — | done (2026-12-29, ADR-055, `docs/quality/campaign-start-wp44.md`; migration 182 applied on the hosted database 2026-12-29) | A campaign to 150,000 customers starts in under a second for the person who presses the button, and reaches all of them |
| WP-45 | Journey tick: several customers at once, and a fair share for each shop, as the dispatcher has (ADR-044; found by WP-32) | P1 | — | done (2026-12-27, ADR-052, `docs/quality/journey-tick-wp45.md`; needs migration 181) | A campaign to 83,000 customers does not delay another shop's cart reminder, and is through the tick in well under an hour with the database 1 ms away |
| WP-46 | Tables that only grow: remove handled `trigger_outbox` rows, daily summaries for pop-up results and order totals, how long website events are kept (found by WP-32) | P2 | — | done (2026-12-29, ADR-056, `docs/quality/tables-that-grow-wp46.md`; needs migration 183 before the merge; daily order totals measured and left out) | Size and screen times stay level after a year of a large shop's events |
| WP-47 | Website request limits per shop, counted across server processes (found by WP-32) | P2 | — | done (2026-12-30, ADR-058; no migration; a large shop's numbers are an owner step) | A large shop has its own numbers; a second server process does not double them |

## Lucy workspace track (parallel, started 2026-12-31)

The approved new design of the whole product, moved in piece by piece behind a switch. All pieces, their order and the rules: `lucy-workspace-plan.md` (ADR-062). Store connections: `store-connections-plan.md`.

| WP | Title | Pri | Status | Acceptance (short) |
|---|---|---|---|---|
| LW-01 | Only an admin creates and publishes emails in the AI Email Studio | P0 | done (hamzaakcit/Messign#272) | A member is refused by the server; a test fails when any engage route that changes something has no admin check |
| LW-02 | The frame: six places, phone bar, the switch | P0 | done (ADR-062, hamzaakcit/Messign#273) | Off for everybody; every old section has a place and an address; no sideways scrolling at 320, 390, 1024 and 1440 |
| LW-03 | Upload a customer list | P0 | done (ADR-063, hamzaakcit/Messign#274) | A file is checked before anything is written; a person without a permission date gets no email |
| LW-04 | People and one person | P0 | done (ADR-063, hamzaakcit/Messign#275) | The numbers are the list; every message that did not go out has its reason in plain words; a stop is for good, whatever a later file says |
| LW-05 | Groups in one sentence | P0 | done (ADR-064, hamzaakcit/Messign#278) | The number on a card is the number of people in the list behind it; nothing that was sent to a group is lost when it is changed or removed |
| LW-06 | State and connections in one sentence; stop all emails | P0 | done (ADR-065, hamzaakcit/Messign#279) | The sentence is what the gate would do; emails wait while a record is gone; everybody in the shop can read it, only an admin can stop or start |
| LW-07 | Rules: monthly limit, quiet at night, how often | P0 | done (ADR-066, hamzaakcit/Messign#281) | Each rule is one line that an admin opens and changes; a new shop is quiet from 21:00 to 09:00; an email that waited is not sent to somebody who ordered meanwhile |
| LW-08 | Where answers go, and the company under every email | P0 | done (ADR-067, hamzaakcit/Messign#284) | Every email says who it is from and how to reach them, whoever made it; a live campaign email without that is refused; the log does not keep the values |
| LW-09 | What changed and who did it; an email when something breaks or the limit is at 80% | P0 | done (ADR-068, migration 186, hamzaakcit/Messign#286) | Every code of the log has words; nobody hears about something only an operator can repair; no email is promised while none can leave |
| LW-10 | Adding somebody, their role, and removing them | P0 | done (ADR-069, migration 187, hamzaakcit/Messign#288) | A link works once and only in its time; a shop always keeps an admin; a removed person is signed out at once; nobody gets into another shop or Messign's own workspace |
| LW-10b | "I forgot my password": a link by email, for everybody in a shop | P1 | todo, needs the staff mail (`ENGAGE_STAFF_MAIL_*`) | The same answer whether an address is known or not; the link works once; every other session ends |
| LW-11 | One list of everything the shop makes: what waits, what runs, what is finished | P0 | done (ADR-070, no migration, not merged yet) | Everything is in exactly one part; nothing that reaches nobody says "on"; no result is claimed before three days or without a comparison; only what nobody has got can be deleted |
| LW-12 … LW-22 | See the plan | P0–P1 | todo (LW-12 next) | One at a time, in the order of the plan. With the migration of LW-14: the moment a pop-up went live, so that the list can say since when |
| SC-01 … SC-08 | Store connections: IdeaSoft, T-Soft, ikas, Shopify, Ticimax, WooCommerce | P0 | todo | After LW-14, before LW-21. A person without a dated permission gets no email. The store's customer number takes over a person who came from a list or a pop-up (ADR-063) |

## Website pop-ups track (parallel — Phase 8, do not displace the Engage table)

Detail: `phase8-popups-plan.md`. WP-31/34/35 (security hardening, erasure/export, business-start dry run) remain open P0 items on the main Engage table — Phase 8 proceeds in parallel per Hamza's 2026-12-01 decision, not in place of them. Full 8A–8L enterprise scope approved (no narrow-slice detour); AI generation (8K) deferred to the end; architecture (own schema, Craft.js editor shell, Shadow-DOM SDK renderer) confirmed.

| WP | Title | Pri | Status | Acceptance (short) |
|---|---|---|---|---|
| 8A | Architecture audit, build-vs-integrate decisions, 8A–8L roadmap | P0 | done | Roadmap approved by Hamza; no app code |
| 8B | Migrations, campaign model, lifecycle API | P0 | done (ADR-027; migration 154; `popupSchema.ts`/`popupCampaigns.ts`; 43 new tests) | Additive migrations; lifecycle API matches §3.5 |
| 8C | SDK rendering engine (Shadow DOM runtime, public endpoints) | P0 | done (ADR-028; lazy-loaded chunk, +3.7%/+4.3% bundle cost when unused; 62 new tests) | Renders from schema only; unknown node types dropped |
| 8D.1 | Craft.js integration, editor architecture, schema adapters | P0 | done (ADR-029; cross-workspace adapter; found + fixed an SDK-parser URL-validation gap) | Real Craft.js engine round-trips a document losslessly; zero Craft.js/React in the public SDK |
| 8D.2-8D.8 | Visual drag-and-drop editor shell, properties, layers, responsive/multi-step editing, autosave, shared-renderer preview, polish (Craft.js shell) | P0 | done (PR #175, #180) | Component palette matches §4 list; no raw HTML/script path |
| 8D.9 | "Add website" and Setup screen: address, domain proof, site code, on/off | P0 | done (no migration; the admin API existed, no screen called it) | A tenant admin can go from no website to a pop-up on their page without the API |
| 8D.10 | Domain proof renews itself, with an attention item when it cannot | P0 | done (ADR-032; migration 167) | A verified website stays verified past 30 days while the record or file is in place; the admin is told a week before it lapses |
| 8D.11 | Test mode enforced, Test/Live step in Setup, pushes held while a website is off | P0 | done (migration 168) | In test mode only an enrolled browser sees a pop-up; turning a website off holds pushes already queued |
| 8E | Responsive templates + asset integration | P1 | done (20 templates, drawn at phone and computer size 2026-12-24) | Templates editable, responsive |
| 8F | Behavioral trigger engine | P0 | done (the screen to set it came 2026-12-24; consent question 2 in the 8L review) | Triggers fire per §7; consent-gated |
| 8G | Audience targeting + frequency capping + arbitration | P0 | done (limits are kept in the browser; the screen to set them came 2026-12-24) | Extends `pushAudience.ts`; deterministic arbitration |
| 8H | Lead capture + profile integration | P0 | done (answers no longer lost: migration 169) | No silent profile overwrite; channel consent stays separate |
| 8I | A/B testing | P1 | done (migration 166; `website_popup_campaign_variants`; stable per-visitor assignment; manual winner selection only) | Stable variant assignment; no automatic winner selection |
| 8J | Analytics + conversion attribution | P0 | done (`popupStats.ts`: uniqueImpressions, 30/90-day time-series, trigger-type/audience-kind rollup, basic cross-campaign lead "assists" — no attributed-revenue number, `popup_convert` for the conversion rate; revenue waits for a reliable purchase event) | Every metric has a written denominator |
| 8K | AI campaign creation | P1 | done (ADR-033; "Write with AI" in Pop-ups; tried on messign.com 2026-12-25) | Drafts only; schema-validated output |
| 8L | Security hardening, browser testing, performance, docs | P0 | in-progress (review and fixes done 2026-12-24, `docs/quality/popup-push-security-review.md`; its four owner decisions are open) | Dedicated security review closed |
| 8M | Push opt-in from a pop-up button; Messign on messign.com | P0 | done (2026-12-25, ADR-035; live after the owner steps in `SDK.md` "Push notifications") | A visitor subscribes from a pop-up and gets a real push, without programming |
| 8N | Pop-up faults found while setting up messign.com: AI draft, preview on site, lost text, canvas colours, button spacing | P0 | done (2026-12-25) | A pop-up can be written with AI, edited and previewed on the site without a workaround |
| 8O | AI chooses the look of a pop-up; colours for buttons and the whole pop-up in the editor | P1 | done (2026-12-25, ADR-037; tried on messign.com with the real model) | A described style gives a matching, readable draft that a person can change |
| 8P | Pop-ups missing for up to five minutes after a site update | P0 | done (2026-12-25, ADR-028 point 7) | A browser with the previous Messign files still shows pop-ups after a deploy |

### Pop-ups and push, second round (PX)

Detail: `popup-push-journey-roadmap.md`. Next: the device steps of PX-14, by a person (the rest of PX-10 waits for product data, PX-12 for a shop's order events).

| WP | Title | Pri | Status | Acceptance (short) |
|---|---|---|---|---|
| PX-01 | AI pop-ups that look designed | P0 | done (2026-12-25, ADR-039; tried with the real model on messign.com) | Layouts, pictures, fonts and sizes; readable on phone and computer |
| PX-02 | Push: seen, not just accepted; help when a test is not visible | P0 | done (2026-12-25, ADR-040; migration 171 before the merge) | A push hidden by the computer is explained on the screen |
| PX-03 | Brand look per website | P1 | done (2026-12-25, ADR-041; migration 172 before the merge) | A new pop-up carries the brand without being asked |
| PX-04 | AI: three versions, then changes in words | P1 | done (2026-12-26, ADR-042; AI-made pictures wait for the budget decision) | From description to a pop-up they like, without the properties panel |
| PX-05 | Templates you can see, redrawn, TR and EN | P1 | done (ADR-043) | Every card shows what the visitor will see |
| PX-06 | Push composer: AI, picture picker, previews, drafts | P1 | done (ADR-045) | Nobody types an image address or an action id |
| PX-07 | Quiet hours, weekly limit per person, time zone | P1 | done (ADR-046; migration 174 before the merge) | A campaign cannot pass the limit |
| PX-07b | Push campaigns: pace and a fair share between shops | P1 | done (ADR-047; migration 175 before the merge) | A big audience is finished without expired sends |
| PX-08 | Opt-in figures, iPhone steps, subscription renewal | P1 | done (ADR-048; migration 177 before the merge) | The screen shows where people drop out |
| PX-09 | Push as a journey step; welcome push | P1 | done (ADR-049; migration 178 before the merge; only in journeys that start with a subscription) | A new subscriber gets the welcome push by itself |
| PX-10 | Cart, back-in-stock and price-drop push | P2 | partly done: the cart reminder (ADR-059; migration 184 before the merge; needs a site that reports carts and orders; D-19 (g) before a real shop). Back in stock and price drop wait for product data | An order cancels the reminder |
| PX-11 | A pop-up answer starts a journey; one code per person | P2 | done (ADR-050; migration 179 before the merge; legal check D-19 before a real shop) | Subscribe, get the code, get a reminder |
| PX-12 | One line from pop-up to order | P2 | todo (needs order events) | Each number can be traced to its events |
| PX-13 | A/B test for push | P2 | done (ADR-051; migration 180 before the merge) | No winner is named on chance |
| PX-14 | Real-device checks | P1 | partly done (ADR-053; `docs/quality/device-list.md`): Chrome and Firefox on a Mac seen; a real iPhone gets and opens a notification; it subscribes at the first press since ADR-054 (seen 2026-12-29); Safari on a Mac, iPad, Android and Windows need a person with the device | Every supported browser has a date and a device |

## Public Experiment Center

Design, scope and acceptance are in [the Experiment Center roadmap](../public-site/experiment-center-roadmap.md). Each package is scoped to a session.

| WP | Scope | Status |
|---|---|---|
| EC-01 | Homepage replay and Lucy campaign example | Implemented, browser review pending |
| EC-02 | Scenario navigation, segments and message-channel choices | Implemented, browser review pending |
| EC-03 | Lucy conversation and editable message drafts | Implemented in the administrator's Engage Studio, browser review pending |
| EC-04 | Image, short video and multi-scene video production | todo |

## Content studio track (parallel — do not displace the Engage table)

Detail: `content-studio-90-day.md`. Draft 2026-11-12. CS-D2 and CS-D3 approved 2026-11-12. CS-01 through CS-15 are done. Engage **WP-01** is done. Next Engage session defaults to **WP-02**.

| WP | Title | Pri | Status | Acceptance (short) |
|---|---|---|---|---|
| CS-01 | Offer parent (`content_type=offer`) and child status via `parent_content_id` | P0 | done | Org A cannot read org B’s offer; children list empty |
| CS-02 | One Instagram studio used by pipeline slide-over and command center | P0 | done | Regen + carousel slides on the shared component |
| CS-03 | Lucy IG modal creates offer + IG child and opens the studio | P0 | done | Mocked agent yields a child whose parent is the offer |
| CS-04 | Persist `instagram_format`; first image uses 1:1 or 9:16 | P0 | done | `story` → 9:16, `feed` → 1:1 |
| CS-05 | E-commerce prompt pack (5 book, 5 flower) | P0 | done | Fake discount absent from product truth fails the gate |
| CS-06 | Email child from the offer (Unlayer), opt-out required to approve | P0 | done | Product drop has two children; IG needs no unsubscribe line |
| CS-07 | Recipes: product drop, occasion, cart (no IG). Replace atomization stub | P0 | done | Cart creates zero Instagram rows |
| CS-08 | Approval queue deep-links per child (flip if CS-D2 rejected) | P0 | done | Approving email leaves Instagram in draft |
| CS-09 | Carousel per-slide regen (max 5) and apply caption variant | P1 | done | Regen slide 2 does not replace slide 1 |
| CS-10 | `journey_template_ref` on the email child; no send | P0 | done | PII in the draft prompt fails; no provider call |
| CS-11 | Reel cover + storyboard (blocked if CS-D3 rejected) | P0 | done | Parser returns cover prompt plus 3 shots |
| CS-12 | Schedule IG; test publish respects `SEND_MODE` | P0 | done | Unset send mode does not call Graph |
| CS-13 | Second-tenant brand checklist (Messign + florist) | P1 | done | Florist fixture has no Messign product name |
| CS-14 | Dogfood script + one mocked Playwright path | P1 | done | Top 5 annoyances written for CS-15 |
| CS-15 | Buffer: only the CS-14 list | P0 | done | No new channel |

## Content production track (parallel — offer sheet and Fal stills)

Detail: `content-production-roadmap.md`. Draft 2026-11-13. CP-01 through CP-11 are done. The create form now aims the still: materials lead the scene, and the product name is the title. The next Engage session is **WP-02**.

| WP | Title | Pri | Status | Acceptance (short) |
|---|---|---|---|---|
| CP-01 | Offer sheet parser in `user_brief` | P0 | done | Round-trip; sentence-only brief; phone in audience fails |
| CP-02 | Merchant truth rows (price and place labels, org-scoped picker data) | P0 | done | Org isolation; florist has no Dora |
| CP-03 | Gates before copy and Fal | P0 | done | Missing truth row and invented discount never call the model |
| CP-04 | Scene prompt from the sheet, not the raw brief | P0 | done | Scene names product and place and has no price |
| CP-11 | Fal Pro and Ultra request bodies; store returned prompt and seed | P0 | done | Pro body has no guidance, steps, or negative prompt |
| CP-05 | Feed package checks the prompt Fal returned | P0 | done | Missing place fails the still |
| CP-06 | Carousel roles and per-slide claims | P1 | done | Regen slide 2 leaves slide 1 |
| CP-07 | Story frames and reel shot list; cover still only | P0 | done | Two shots do not save; no video |
| CP-08 | Email from sheet fields | P0 | done | Price comes from the field; cart creates no Instagram row |
| CP-09 | Studio sheet beside the draft | P0 | done | Empty product does not start the pipeline |
| CP-10 | Bookstore feed and florist occasion, including Ultra strength tries | P0 | done | Stored Fal prompt has product and place, not the price |

## Marketing counter (parallel evenings — shop window)

Detail: `marketing-counter-120-day.md`. Started 2026-11-14. MC-01 through MC-06 are done. MC-13 and MC-14 were done by UX-01 (2026-11-24). MC-07…11 and MC-15 moved to the UX track (`docs/ux/ux-roadmap.md`). The counter track is complete as of 2026-11-25 (MC-12, MC-16, MC-17 and MC-18 done).

| WP | Title | Pri | Status | Acceptance (short) |
|---|---|---|---|---|
| MC-01 | Home is the offer list; Lucy is a closed drawer | P0 | done | `/marketing` shows offers, not the chat |
| MC-02 | New offer is five steps; the create modal is no longer the way in | P0 | done | A product drop with no product does not start |
| MC-03 | Content detail is that offer; score and token leave it | P0 | done | Detail shows the still and the caption |
| MC-04 | Shop-window theme on the home and the offer | P0 | done | No glow, paper planes, or zeroed MQLs on the home |
| MC-05 | Empty, error, and tenant-switch states | P0 | done | Kitapyurdu never shows Dora |
| MC-06 | Picture step keeps look, frame, reference, regenerate | P0 | done | Scene line matches the Fal sentence |
| MC-07 | Journey email readable on the offer | P0 | done (UX-06) | Subject, price, and unsubscribe without Unlayer |
| MC-08 | Looks good marks review and does not schedule or post | P0 | done (UX-06) | Disabled until still and caption exist |
| MC-09 | Pipeline becomes the offer list | P1 | done (UX-04) | `/marketing/content` redirects there |
| MC-10 | Calendar schedules a ready offer and warns about live send | P0 | done (UX-07) | A draft cannot be dropped on a day |
| MC-11 | Shop settings replace the Brands button | P1 | done (UX-05) | Truth and brand in one place |
| MC-12 | A campaign is a name on a set of offers | P1 | done 2026-11-25 | No campaign button on the home; a name typed on an offer is the campaign |
| MC-13 | Intel, funnel, and leads leave the marketing nav | P1 | done (UX-01: removed, not kept under More) | More shows Intel only |
| MC-14 | Sandbox, command center, creative hub, automation leave the nav | P1 | done (UX-01) | Old links still redirect |
| MC-15 | Shop-window theme on Offers, Calendar, and Shop settings | P1 | moved → UX-03 | Three rooms feel like one product |
| MC-16 | Dogfood one bookstore offer and one florist offer | P0 | done 2026-11-25, with one blocker (MC-18) | Both finish as drafts, Lucy stays closed |
| MC-17 | Cut list from the dogfood | P0 | done 2026-11-25 | Unused tabs written down, not deleted (`docs/ux/dogfood-mc16-cut-list.md`) |
| MC-18 | Write a caption for an offer's post (found by the dogfood) | P0 | done 2026-11-25 | A product drop reaches Looks good without opening Lucy |

## Marketing UX track (parallel evenings — replaces MC-07…11, 15)

Detail: `docs/ux/ux-roadmap.md` (principles `docs/ux/design-principles.md`, ADR-026, `docs/ux/target-ia.md`). Takes no Engage session.

| WP | Title | Pri | Status | Acceptance (short) |
|---|---|---|---|---|
| UX-A | Reconnaissance: inventory, control audit, duplication map, copy audit | P0 | done | Four docs in `docs/ux/` |
| UX-01 | Delete and hide: frozen screens, unreachable files, Mock/No-op controls | P0 | done (PR #68) | 0 Mock/No-op on kept screens |
| UX-01b | Lucy composer email-only; engage tab contrast; Phase 2 docs | P1 | done | No frozen-channel templates |
| UX-02 | Help pattern: InfoTip, HelpDrawer, `helpContent.ts` registry, copy moves | P0 | done | No paragraph visible by default; tips ≤ 120 chars |
| UX-03 | Tokens and theme: ban bare `text-app`/`bg-app` in marketing + engage | P0 | done | Class-ban test green; AA on real backgrounds |
| UX-06 | Offer detail: one primary, `⋯` menu, email readable without Unlayer | P0 | done | One filled button; subject/price/unsubscribe shown |
| UX-07 | Calendar takes ready offers; live-publish warning | P0 | done | A draft can't be dropped on a day |
| UX-04 | One offer list (Pipeline = status view) | P1 | done | Old URLs redirect with filter |
| UX-05 | Shop settings page replaces the Brands FAB | P1 | done | No floating button |
| UX-08 | Leftover duplicates (IG preset, journey-email button, editor wrapper, unused channel forms) | P1 | done | Duplication groups 3, 7, 9 closed |
| UX-09 | Playwright smoke: every primary action on kept screens | P0 | done | Runs in CI |

## Post-90-day backlog (speculative until a real customer asks — principle 1)

| Item | Trigger to promote |
|---|---|
| **Business start: Kitapyurdu onboarding** (B1–B7 in roadmap) → internal-staff pilot → 100–500 consented customers | Business officially starts |
| Real-time cart abandonment for a live tenant | Tenant agrees to send events via API (B8) |
| SMS live on Kitapyurdu's account | Başlık + İYS + Alaris docs + domestic route confirmed |
| WhatsApp utility flows (order/shipping) | Tenant WABA verified and tenant asks |
| E-commerce platform connector (Ticimax/ikas/IdeaSoft/Shopify/custom) | D-06 answers + second tenant on the same platform |
| JS snippet + anonymous profiles + merge | Measured share of anonymous carts justifies it |
| Visual journey canvas | Tenant feedback that forms block adoption |
| A/B tests on copy (multi-candidate generation, Content Studio A1) | Volume high enough for significance |
| Reel video bytes (keyframes, then image-to-video, then Reels upload) | CS-11 used on real offers and a tenant asks |
| Türkiye-hosted deployment | D-04 outcome / buyer requirement |
| Managed messaging (resale), margin on cost ledger | Product-vision Q6 triggers met |
| Billing (Paddle or local) | Messign entity exists + first paid contract |
| Legacy RLS retrofit / Company-OS cleanup or extraction | Company OS gets a buyer, or frozen code blocks engage |
| Remove dead columns (`dora_score`, `dora_next_action`, `tokens_used`) | When touching CRM/finance |
