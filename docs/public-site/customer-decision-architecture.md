# Customer decision architecture for the Messign public website

**Session:** Session 2, customer decision architecture (strategy only)
**Date:** 2026-11-30
**Status:** Source of truth for Sessions 3 to 33 until a verified production check or an owner, legal, or production decision changes it.
**Input:** `docs/public-site/product-truth-matrix.md` (Session 1). Its maturity labels and evidence paths are used here unchanged.
**Changed in this session:** this file only. No application code, styles, routes, configuration, dependencies, tests, public copy, environment files, or deployment settings were changed.

**Correction (Session 5, send-decision timing and outcomes).** Verified in `server/src/engage/messaging/messages.ts`, `messaging/dispatch.ts`, `messaging/gate.ts` and `journeys/engine.ts`:
- The send checks run in `dispatchMessage`, after the message row exists. Consent, suppression, quiet hours and the budget cap are not checked when a message is created. Template variables are filled in at creation, and a failed fill is recorded for the gate to deny.
- A missing marketing consent is a **deny** (decision `deny`, code `no_consent`, message event `blocked`). It is not a hold.
- A **hold** (sending switched off, or the tenant's sending disabled) returns before any row is read or written, so it records no decision.
- A **defer** (quiet hours, or the WhatsApp recipient limit) is recorded with a retry time.

- An allowed decision carries the code `allowed` and no reasons (`recordDecision` is called with `reasons = []`). Reasons exist for `deny` and `defer`. So public copy does not say that every decision has a reason.
- A message is sent only after an `allow` decision (`engage.claim_message`, migration 117, refuses a send without one). That is the verified invariant the copy now states.

The public copy has been corrected to match, including the homepage subhead and description, which no longer say that each marketing message is allowed, blocked or made to wait. Where sections 5 to 9 below say "held" for a consent denial, "checked before a message is created", or "every message" for a reason, read them as corrected here. They are kept as the design record, not rewritten.

Evidence tags: **[F]** fact from repository or live site · **[C]** conclusion drawn here · **[A]** assumption · **[D]** owner, legal, or production decision still open (see Section 12).

---

## 1. Executive recommendation

**Sell the workflow, not the channel list.** A visitor should understand within ten seconds that Messign Engage lets their team build customer journeys, has a person approve them before they run, checks every marketing send against consent, and shows why each message was sent or held. The public site should make that workflow tangible through a product tour built from simulated screens, and it should never ask the visitor to trust a capability that has not been verified.

**Recommended public narrative (Engage):** *"Customer messages, approved before they run."* The subhead names the three verified controls: approval, consent, and the send decision with its reason. Section 6 gives the full hierarchy.

**Recommended conversion variant at launch: Variant A, a public sales email route.** It needs only an owner-supplied address and a short privacy line at the point of contact. It collects nothing on the site. Variant B (a lead form) waits until a privacy notice and a handling process exist.

**Structural changes that follow from the evidence:**

- Remove every customer-facing status word ("Not built", "Partly available", "Future channel") from navigation and page bodies. Section 5 says which channels leave public navigation entirely.
- Replace the "Get Started" self-serve implication. Accounts are administrator-created, and the label must say so or offer the real next step.
- Keep the wholesale line out of the primary narrative until the owner decides Variant A or B (decision O-1).
- Do not add pages that exist only because a competitor has them. Section 7 lists the pages deliberately not created.

**What the site can do now, without waiting for any decision:** correct the copy that conflicts with live code, remove unbuilt channels from navigation, restate the Engage narrative, add a real product tour, fix in-page anchors and the soft 404, and set truthful per-route titles and descriptions. Section 13 lists the exact Session 3 scope.

---

## 2. Product truth constraints

These constraints bind every recommendation below. A public claim may use only the "may say" column of Section 5.

| # | Constraint | Basis |
|---|---|---|
| C1 | No public sales-contact route exists. "Contact Sales" leads to a page with no form, address, or `mailto`. | Matrix §2.7, P0-1 [F] |
| C2 | No self-service account creation exists. Accounts are created by an administrator. `/signup` is a static notice. | Matrix §2.8; `server/src/engage/routes.ts` [F] |
| C3 | Wholesale: no SMS adapter, no SMS route, no Alaris account, no legal entity in the repository. Commercial owner, counterparty, coverage, pricing, and operational scope are unresolved. | Matrix W-1, P0-2; master prompt §2.3 [F/D] |
| C4 | Email: templates, segments, campaigns, journeys, approval, and the send gate are implemented and tested. The only verified sending is in sandbox (SES sandbox, 2026-11-08). No live tenant sender exists. | Matrix E-1, E-13 [F] |
| C5 | Production `SEND_MODE`, `WEBSITE_VISITOR_ISSUANCE`, and `PRODUCT_SURFACE` values on Railway are unknown. The code default for `SEND_MODE` is `off`. | Matrix E-13 [F/D] |
| C6 | Website SDK loader, visitor command, consent banner, and `track`/`page` are present in code on `main` and in the live runtime. Production migration 148 and the ingestion route are unknown. The rollup and stats API are on `main` (commit `7580d545`, Phase 6c, migration 149; `GET /api/engage/website/installations/:id/events/stats`). The analytics dashboard is not built. Production migration state for 148 and 149 is still unverified. | Matrix §2.11 [F/D] |
| C7 | The public OpenAPI path `GET /api/engage/v1/openapi.json` returns the site shell on the public host. The API origin is a separate host and is not named publicly. | Matrix P1-2 [F] |
| C8 | WhatsApp: a live check ran in sandbox mode against the production API. Template approval webhook, header sends, and link-button sends are unverified. | Matrix W-WA-1; ADR-025 [F] |
| C9 | Journey approval, consent ledger, one-click unsubscribe, the send gate's rules, and the customer trail are implemented and covered by tests. | Matrix E-2, E-5, E-6, E-10, E-13, I-5 [F] |
| C10 | Copy drafts for message steps exist, pass personal-data screening, wait for approval, and never send. | Matrix A-1 [F] |
| C11 | Journey results compare treatment and holdout with an interval and a "significant" flag. No public figures exist. | Matrix E-12 [F] |
| C12 | No customer names, logos, testimonials, or metrics may appear. Kitapyurdu and Lilyana are prospects, not committed design partners. | `docs/roadmap/decisions-pending.md` D-08, Q-A [F] |
| C13 | No compliance, certification, or legal-status claim may appear. Role wording (controller, processor, sender) and data location need legal confirmation. | Matrix §9; `docs/compliance/tr-messaging-obligations.md` [F/D] |
| C14 | No pricing, ROI, time-to-launch, or uplift figure may appear. Those are hypotheses. | `docs/strategy/market-positioning.md` Q7 and Q9 (labelled H) [F] |
| C15 | Data hosting region is undecided (EU for development; Türkiye under review). No hosting claim may appear. | `decisions-pending.md` D-04 [D] |
| C16 | The legal entity is not formed. No public statement may describe a contracting company, an invoice, or a registered address. | `decisions-pending.md` D-03; master prompt §2.3 [D] |
| C17 | The market wedge is mid-market Turkish e-commerce. Other markets in the brief (Saudi Arabia, UAE, UK, US) have no evidence in the repository. | `market-positioning.md` Q3 [F/D] |

**Consequence [C]:** the public site can truthfully describe the workflow, the controls, the developer contract, and the channel architecture. It cannot yet promise a sales conversation, a self-service start, a wholesale service, live channel delivery, an event dashboard, or any number.

---

## 3. Audience decision maps

Each audience has its own map. The five stages are Recognition, Orientation, Trust, Fit, and Commitment. Each row names the evidence the visitor needs, the page or interaction that answers it, and the CTA it leads to.

### 3.1 Audience A: e-commerce and marketing decision-maker

*Typical roles: CRM manager, lifecycle marketer, e-commerce director, growth lead.*

| Stage | Visitor question | Psychological need | Evidence they need | Page or interaction that answers it | CTA |
|---|---|---|---|---|---|
| 1. Recognition | "Is this for a team like mine, selling online and sending customer messages?" | Fast self-sorting. Avoid reading a generic platform page. | The four nouns of their own work: customers, journeys, consent, send. | Home hero: "Customer messages, approved before they run." Subhead names approval, consent, and the send decision. | "Take the product tour" |
| 2. Orientation | "What do I actually build, and who does what?" | A mental model within two minutes. | One journey from trigger to approval to send, in the team's own roles (builder, approver). | Product tour, six steps (Section 9). Home shows the same five-step workflow as a static strip. | "Take the product tour" · "See email and journeys" |
| 3. Trust | "Will the tool stop me sending the wrong thing?" | Control over what leaves the company. Fear of an irreversible mistake. | Approval is required before activation (C9). The send decision shows the reason when a message is held. One-click unsubscribe is checked before a marketing email can be approved. | Journey page: approval step. Tour peak: a held message with its reason. Email page: unsubscribe requirement. | "See the send decision" (tour step) |
| 4. Fit | "Can my team run this without an engineer? Will it work with our e-commerce platform?" | Low setup effort. No hidden dependency. | Import of customers from CSV is verified (`docs/onboarding/csv-import-format.md`). The developer path is a separate, optional route. No platform connector exists, so the site must say the import route, not a connector. | Engage page "How a team starts" (import, templates, first journey). No connector list. | "Email the team" (Variant A, after O-2) |
| 5. Commitment | "What is the next step, and who answers?" | A real person and a reversible first step. | A named sales inbox with an honest response expectation, owner-supplied. A way to leave without signing anything. | Tour ending: summary of the four controls and one contact action. Contact page explains the sales route. | "Email the team" (Variant A) |

**Messign-specific evidence for this audience [F]:** approval before activation (`journeyRoutes.ts`, `/versions/:version/approve`, `/activate`); deactivation (`/deactivate`), which gives reversibility; consent ledger and one-click unsubscribe (`messaging/gate.ts`, `unsubscribe.ts`); customer trail (`profileTrail.ts`).

### 3.2 Audience B: technical evaluator

*Typical roles: engineering lead, integration engineer, CTO, technical product manager.*

| Stage | Visitor question | Psychological need | Evidence they need | Page or interaction that answers it | CTA |
|---|---|---|---|---|---|
| 1. Recognition | "Is there a real API and SDK, or only marketing?" | Quick proof of substance. | Three documented endpoints and one SDK loader, named exactly. | Home developer strip: endpoint names, `x-api-key`, loader URL. | "Read the developer docs" (after D-7 in §12) |
| 2. Orientation | "What is the event model, and what do the endpoints accept?" | Precision without reading a whole spec. | Endpoint list with request limits stated only where they exist (up to 500 events per request). Idempotency rules. | `/developers`: endpoint table, one request example per endpoint, idempotency section. | "Open the OpenAPI document" (after host decision) |
| 3. Trust | "Are the docs accurate, and does auth isolate tenants?" | Docs that match the running system. | OpenAPI served from the API origin (C7). Tenant binding: the key's tenant is the only tenant; a body naming another organisation is rejected (`ingest.ts`). Idempotency: `client_event_id` deduplicates events; a per-journey key deduplicates triggers. | Developer page "Behaviour you can rely on" section, each rule with its endpoint. | "Open the OpenAPI document" |
| 4. Fit | "Can we call it from our stack, and what do we need to set up?" | Low cognitive load. Copy-ready samples. | Auth header, base URL, request and response shapes, error format (`{error, issues}`), how to get a key (administrator-issued, §8). | `/developers` quick start: five steps, one code sample per endpoint, a sandbox note. | "Request an API key" (Variant A route, after O-2) |
| 5. Commitment | "Who do I talk to about the integration?" | A technical contact, not a generic form. | A named technical contact address, owner-supplied (O-2). | Developers page footer: technical contact. | "Email the technical team" |

**Messign-specific evidence for this audience [F]:** `v1Routes.ts` (three routes, `requireApiKey`, `requireScope`); `openapi.ts` (schemas, 429 responses, 500-event limit); `ingest.ts` (strict schemas, `organization_id` refused); journey trigger idempotency documented in OpenAPI; `sdk/src/runtime.ts` (consent-checked batching, idempotent event IDs on the server).

**Limits the technical page must state [F/C]:** no public docs site; no SMS API; no published rate limit numbers (429 exists, values not documented); website event ingestion status is not confirmed in production (P-2).

### 3.3 Audience C: enterprise, procurement, and operations evaluator

*Typical roles: CIO, operations lead, legal or procurement stakeholder.*

| Stage | Visitor question | Psychological need | Evidence they need | Page or interaction that answers it | CTA |
|---|---|---|---|---|---|
| 1. Recognition | "Is this a company I can contract with?" | Accountability. Avoid a faceless product. | A plain statement of who the software is and who is the sender. The entity is not formed (C16), so the statement must not name a contracting company. | Security page first paragraph; About page first paragraph. | "Read the security overview" |
| 2. Orientation | "Who owns the sending identity and the credentials?" | Clear ownership. | "The tenant is the sender": per-tenant accounts, admin-only sending settings, members without sending controls. | Security page "Who controls what" table (tenant, administrator, member, Messign operator). | "Read the security overview" |
| 3. Trust | "What operational controls exist, and can we switch sending off?" | Verifiable control, not certification. | Send gate with listed rules (consent, suppression, quiet hours, budget caps, sandbox allow-list, readiness, kill switch). Tenant switch starts off. The kill-switch drill was run on a scratch database (2026-11-23), not in production. | Security page "Controls" list. Each rule links to its explanation. State the drill's scope honestly. | "Ask for the onboarding checklist" (after O-2) |
| 4. Fit | "What is the onboarding path, and what do we need to provide?" | A bounded process with named responsibilities. | Onboarding checklist mapped to the gate (`docs/onboarding/onboarding-checklist.md`): readiness items per channel, DNS and email domain check, sender name, CSV import. Tenant-side items (DPA, İYS, WABA verification) are the tenant's responsibility. | Security page "Onboarding" section. The checklist is a downloadable document only after legal review (L-1). | "Ask for the onboarding checklist" |
| 5. Commitment | "Who supports us, and how do we escalate?" | A named escalation path. Avoid a sales process with no operator behind it. | Support model is not defined in the repository. | Contact page states the escalation path that the owner confirms (O-2, O-6). | "Email the team" (Variant A) |

**Messign-specific evidence for this audience [F]:** `REQUIRED_READINESS` in `gate.ts`; `senderIdentityMismatch` (sender name must match the From name); `settingsRoutes.ts` (`requireEngageAdmin`); onboarding checklist and kill-switch drill documents. The compliance table in `docs/compliance/tr-messaging-obligations.md` separates engineering controls from legal obligations; the site may reuse that separation.

**Do not show [C]:** certification badges, "compliant" wording, uptime figures, SLA numbers, and support hours (none defined).

### 3.4 Audience D: wholesale and messaging-infrastructure buyer

*Typical roles: messaging provider, carrier partner, enterprise communications buyer.*

This audience gets a separate journey. It must not be routed through the Engage workflow.

| Stage | Visitor question | Psychological need | Evidence they need | Page or interaction that answers it | CTA |
|---|---|---|---|---|---|
| 1. Recognition | "Who sells this, and is it for providers like me?" | Clarity on the counterparty before anything else. | Owner decision O-1 determines the answer. Under Variant A: the named business. Under Variant B: an enquiry route only. | Wholesale page first paragraph (variant-specific, Section 6.4). | "Start a partnership conversation" |
| 2. Orientation | "Is this a self-service API, a route conversation, or a managed relationship?" | Quick answer to a procurement question. | Stated model: partnership, agreement-first, no self-service checkout (a true statement under both variants). | Wholesale page "How we work" block. | "Start a partnership conversation" |
| 3. Trust | "What is actually available, and who is responsible for delivery?" | Honest limits. Distrust of marketing reach claims. | What the site will not claim: coverage, operators, rates, delivery figures. The repository has no route evidence (C3). | Wholesale page "What this page does not publish" block (explicit). | None |
| 4. Fit | "Can we connect, and what do we need to send us?" | Procurement readiness. | Owner-provided commercial requirements list (volume, destinations of interest, sender requirements). Not published. | Enquiry route only. | "Start a partnership conversation" |
| 5. Commitment | "Who do I speak to?" | A named person. | Named commercial contact (O-1, O-2). | Enquiry route. | "Email the partnership team" |

**Do not show [C]:** "global" reach, "our network", operator logos, country counts, route quality, delivery rates, rate cards, "A2P expertise" without a named counterparty.

---

## 4. Customer psychology principles

Principles are design disciplines, not tactics. Each one states the visitor problem, the mechanism on the site, where it applies, and the anti-pattern it rules out.

**P1. Cognitive fluency.** *Problem:* a visitor who cannot read the page in ten seconds leaves. *Mechanism:* one headline of at most nine words, one subhead of at most two lines, the same five workflow nouns everywhere (Profile, Consent, Segment, Journey, Send decision). *Where:* home hero, every page's first paragraph. *Anti-pattern:* metaphor headlines ("Every message. Every channel.") that require a decoder ring, and vocabulary changes between pages.

**P2. Recognition over recall.** *Problem:* visitors cannot remember a feature list. *Mechanism:* every claim is shown as the screen element the visitor will recognise (a journey card, a consent row, a send-decision line), not described in the abstract. *Where:* tour, email page, journey page. *Anti-pattern:* feature lists that must be memorised, and icon-only controls without labels.

**P3. Progressive disclosure.** *Problem:* the technical and legal layers overwhelm a marketer; the marketing layer frustrates an engineer. *Mechanism:* marketing pages stop at the workflow and the controls; the developer page and the security page hold the detail, with a link from the workflow page at the point where the detail matters. *Where:* journey page → developer page; email page → security page. *Anti-pattern:* a single long page for every audience.

**P4. Evidence placed next to the claim.** *Problem:* a claim without proof reads as marketing. *Mechanism:* each control claim sits beside the mechanism that enforces it (for example "approval required" next to the activation step; "consent checked" next to the gate rule list). *Where:* home proof strip, journey and email pages. *Anti-pattern:* a proof section at the bottom of the page detached from the claims.

**P5. Perceived control and reversibility.** *Problem:* buyers fear irreversible automation. *Mechanism:* show the controls that undo or stop: deactivate a journey, switch sending off (tenant switch starts off), replay or skip the tour, unsubscribe. *Where:* journey page ("Deactivate at any time"), security page, tour controls. *Anti-pattern:* claims that a system is "fully automated" with no stop control.

**P6. Autonomy and buyer agency.** *Problem:* forced sign-up or forced contact reduces trust. *Mechanism:* three equal first steps on home: take the tour (no data), read the product page (no data), email the team (owner-supplied address). No step requires a form. *Where:* home, footer. *Anti-pattern:* gated content behind a form, and pre-selected contact options.

**P7. Loss aversion framed as operational risk.** *Problem:* fear messaging erodes trust in a regulated category. *Mechanism:* describe the gate's behaviour as a concrete operational event: "A marketing message to a customer who has not consented is held before it is created. The send decision records the reason." No threat, no customer-loss numbers. *Where:* tour peak, security page. *Anti-pattern:* "You are losing customers every day", fines, or fear of regulators.

**P8. Social proof only when approved and verifiable.** *Problem:* the site has no approved customers, and fake proof is a trust risk. *Mechanism:* the proof used instead is the product's own mechanism (approval, consent, send decision) and, once verified, the onboarding steps. No logos, testimonials, counts, or case studies until written approval exists (C12). *Where:* none at launch. *Anti-pattern:* placeholder logos, "trusted by" lines, anonymous quotes, and "customers in N countries".

**P9. Specificity over superlatives.** *Problem:* "powerful", "seamless", "AI-driven" carry no information. *Mechanism:* state the exact limit or rule: "Up to 500 events per request", "One active email per profile", "Held when the customer has no marketing consent". *Where:* developer page, email page, security page. *Anti-pattern:* adjectives in place of rules, and unexplained "real-time" claims.

**P10. Reduced cognitive load during technical evaluation.** *Problem:* engineers abandon docs that take ten minutes to parse. *Mechanism:* one endpoint per block: method and path, one request example, one response example, the three rules that matter (auth, idempotency, limits where they exist). Copy buttons on code. Version and host shown once at the top. *Where:* developer page. *Anti-pattern:* prose-only API descriptions and examples that do not match the contract (C7).

**P11. Peak-end rule for the demo and contact flow.** *Problem:* a tour that ends weakly leaves no memory of the value. *Mechanism:* the peak is the held-message moment (the gate refusing a message with its reason). The end is a plain summary of the four controls and one contact action, with no countdown, no pop-up, and no second request. *Where:* product tour. *Anti-pattern:* a modal asking for an email at the peak, and an ending that repeats the pitch.

**P12. Trust repair when a visitor meets an unavailable area.** *Problem:* a removed channel page, an unknown URL, or a link to a feature that is not public leaves the visitor feeling misled. *Mechanism:* the page says what exists and where the nearest real content is, with one plain sentence on why the page moved. It never says "not built". *Where:* the not-found page; redirected URLs (`/sms`, `/solutions/enterprise`, `/infrastructure`, `/signup`). *Example copy:* "This page has moved. Read how journeys wait for approval, or take the product tour." *Anti-pattern:* a blank "Not on this site" page, a dead CTA, and an automatic redirect that drops the visitor on a different product.

---

## 5. Public feature-publishing policy

The five choices are: **Lead with it** · **Show inside an interactive preview** · **Mention only in a technical or sales context** · **Hide from public navigation** · **Do not publish until verified**.

"Demo candidate" means the item may appear in the product tour (Section 9) as a simulated screen. Every tour screen is labelled as a preview.

| Item | Choice | Exact verified product fact | Public page may say | Must not imply | Sitemap location | Demo candidate |
|---|---|---|---|---|---|---|
| **Email** | Lead with it | Templates, segments, campaigns, and journeys with email steps are built and tested. Sending is verified in sandbox. A tenant connects its own email account; none is live (C4). | "Build email journeys and campaigns. Each send is checked against consent before it is created." "Connect your own sending account." | Live sending from the customer's domain today; inbox placement; delivery rates; "sent in minutes" | `/email` (new) and `/engage` | Yes (journey step) |
| **Customer profiles** | Show inside an interactive preview | One active email and one active phone per profile; older values kept as history; upsert by the tenant's own customer ID; consent ledger; customer trail (`profiles.ts`, `profileTrail.ts`). | "One profile per customer, with a history of changes." | Identity graph; anonymous merge; real-time sync from a store (no connector exists) | `/engage` | Yes (customer card) |
| **Segments** | Show inside an interactive preview | Rule segments from attributes and order history; preview before saving; scheduled run enrols each profile once per run (`segments/compile.ts`, `runs.ts`). | "Segments from attributes and order history, previewed before use." | Predictive or AI segments; segment counts or sizes; "millions of profiles" | `/engage` | Yes (segment preview, no counts) |
| **Templates** | Show inside an interactive preview | HTML templates with variables; a missing variable denies the render; an email template must carry a one-click unsubscribe. WhatsApp templates map to Meta-approved templates. Visual editor wording is unresolved (matrix E-4). | "Templates with checked variables and a required unsubscribe link." | "Drag-and-drop builder" until F-4 is confirmed; "product blocks from your catalogue"; Turkish-language template library | `/email` | Yes (template with variables) |
| **Journeys** | Lead with it | Versions; approval before activation; triggers: event, API call, date attribute, segment; wait, branch, holdout, exit, re-entry; idempotent triggers; deactivation (`journeyRoutes.ts`). Form-based builder, not a canvas. | "Journeys wait for approval before they run. Pause or deactivate at any time." | Visual canvas; "real-time" without measurement; any trigger the product does not have; "unlimited" steps | `/journeys` (new) and `/engage` | Yes (flagship) |
| **Consent and unsubscribe** | Lead with it | Consent ledger per channel and purpose; a grant requires evidence; marketing sends without consent are denied by the gate; one-click unsubscribe (RFC 8058) on marketing email; an opt-out suppresses the address for every purpose (D-14). | "A consent record for every marketing message. One-click unsubscribe." | "İYS-certified", "legally compliant", "guaranteed consent", a live İYS connection (the client is exercised against a mock only) | `/security` and `/email` | Yes (denied send) |
| **Website SDK** | Mention only in a technical or sales context | Loader live on the public host (verified). Visitor command off unless the server flag is on (D-5). Runtime includes consent banner and `track`/`page` (live bundle). No tenant installation is verified. | On `/developers/website-sdk` after P-1 and P-2: "A small loader and documented commands for a site you own." | "No-code install", "cookieless", "GDPR-ready banner", "tracks every visitor", pop-ups | `/developers/website-sdk` (after verification) | No |
| **Website event tracking** | Do not publish until verified | Event SDK and server route are in code on `main`. Production migration 148 and the ingestion route are unknown (P-1, P-2). The rollup and stats API are on `main` (`7580d545`), but the dashboard is not built, and production migration state is unverified. Do not advertise event analytics. | Nothing, until P-1 and P-2 are confirmed. Then: "Record named events from a site you own." | Reports, dashboards, attribution, conversion measurement, uplift from site events | `/developers/website-sdk` (after verification) | No |
| **WhatsApp** | Show inside an interactive preview | Templates mirrored from Meta; journeys and campaigns send approved templates through the tenant's own WhatsApp Business account; STOP and error 131050 honoured; live checks partly complete (C8). | "Connect your own WhatsApp Business account. Journeys send approved templates." | "Live now", "approved by Meta for your numbers", template fees or pricing, "cheaper than SMS", delivery rates | `/whatsapp` (after P-6) | Yes (template approval state labelled as example) |
| **SMS campaigns** | Hide from public navigation | No SMS send path. Readiness items for SMS exist in code. No adapter, no contract (C3). | Nothing in public navigation or pages. Sales conversation only, answered on request. | "SMS is coming", "Turkish SMS", any SMS step, any SMS sender-ID claim | None | No |
| **Push notifications** | Hide from public navigation | Not implemented (no service worker, no permission prompt in `sdk/src`). | Nothing. | Any push claim, web or mobile | None | No |
| **Pop-ups** | Hide from public navigation | Not implemented. | Nothing. | Any on-site campaign layer | None | No |
| **Wholesale messaging** | Do not publish until verified (decision O-1) | No code. Commercial relationship outside the repository. Alaris docs request and adapter are blocked (WP-28). | Variant A or B text (Section 6.4). Nothing about coverage, rates, or delivery. | "Global", "our network", "second line of Messign", routes, operators, delivery guarantees, rate cards | `/wholesale` (after O-1) | No |
| **API** | Mention only in a technical or sales context | Three endpoints, `x-api-key`, OpenAPI document (served from the API origin). No SMS API (C7). | On `/developers`: endpoints, auth, idempotency, the API host once decided (D-7). | "REST messaging API", SMS sending via API, uptime, SLA, rate-limit numbers not in the contract | `/developers` | No (code samples only) |
| **Analytics** | Show inside an interactive preview | Journey results per group; difference between treatment and holdout with an interval; "significant" flag (`analytics/stats.ts`). No dashboard for site events yet. | "Journey results compare customers who received the journey with a holdout group." | Uplift figures; ROI; "proven"; revenue; any number at all in the preview | `/journeys` (preview, no numbers) | Yes, structure only |
| **AI drafting** | Show inside an interactive preview | Copy drafts for message steps; personal data screened from prompts; waits for approval; never sends (C10). | "Draft message copy, then approve it before it can run." | "AI agent", "autonomous", "self-improving", "learns from your customers", time saved, model names | `/journeys` (secondary) | Yes (draft → approve) |

**Rules that apply to every row [C]:**

- A feature is "live" only when C4, C5, or C6 says so. Otherwise it is described as a capability of the product in the tenant's own account.
- Words such as "agentic", "intelligent", "autonomous", and "AI-powered" are not used. AI appears only as "drafting", with approval.
- No row may add a number. The only numbers allowed on the site are fixed product limits from the code (for example, the 500-event request limit).

---

## 6. Narrative hierarchy

### 6.1 Primary public narrative: Engage

- **One-line promise:** *Customer messages, approved before they run.*
- **Subhead:** *Build journeys for your customers, have your team approve them, and see the reason for every message that is sent or held.*
- **Supporting proof:** three controls, each shown next to its mechanism: approval before activation (journey step); consent checked before a marketing send (gate row); one-click unsubscribe (email step).
- **Product mechanism:** journey version → approval → activation → each message passes the send gate → the customer trail keeps the decision.
- **Appropriate CTA:** primary "Take the product tour" (no data). Secondary "See email and journeys". Tertiary "Email the team" (Variant A, after O-2).
- **Prohibited until verified:** "AI-powered", "agentic", "global", "real-time", delivery rates, uplift, customer counts, compliance or certification words, "live in minutes", and any channel not in Section 5 as live.

### 6.2 Secondary public narrative: ownership of sender and data

- **One-line promise:** *Your team is the sender. Your customer data stays in accounts you control.*
- **Supporting proof:** the tenant owns its sending accounts and credentials; administrators hold sending settings; members do not; the send switch starts off.
- **Product mechanism:** per-tenant accounts (`credentials.ts`); admin-only settings routes (`settingsRoutes.ts`); tenant switch and sandbox allow-list in the gate.
- **Appropriate CTA:** "Read the security overview" (after L-1 and L-2). Until then, the paragraph appears on home with no CTA.
- **Prohibited until verified:** "we never store data outside Türkiye" (C15), "fully isolated" in production (P-4), "processor certified", "compliant with any law", "we are the controller".

### 6.3 Developer narrative

- **One-line promise:** *Send profiles and events, and start journeys, through one documented API.*
- **Supporting proof:** the three endpoints with their rules: `external_id` as the stable key; `client_event_id` deduplicates events; a per-journey idempotency key on triggers.
- **Product mechanism:** `v1Routes.ts` → `ingest.ts` → `journeys/engine.ts`. Tenant binding from the key.
- **Appropriate CTA:** "Read the developer docs" (after D-7 decides the API host). Before D-7: "Email the technical team" (after O-2).
- **Prohibited until verified:** "real-time", SLAs, rate-limit numbers, "SDKs for every platform", "one line of code", SMS APIs, event dashboards.

### 6.4 Wholesale narrative, with two variants

**Decision O-1 is not made in this document.** Both variants are written so that either can be chosen without changing Engage or the developer pages.

**Variant A: wholesale is commercially offered through a confirmed external or founder-owned business.**
- **One-line promise:** *A2P SMS and connectivity, offered by [named business] under its own written agreement.*
- **Supporting proof:** the named business and its contact. The site makes no technical claim beyond what that business confirms in writing.
- **Product mechanism:** none in Messign's product. The wholesale line is a commercial relationship. Messign's Engage product does not send SMS (C3).
- **Appropriate CTA:** "Start a partnership conversation" → named business contact or Variant A route, once the owner names the contact.
- **Prohibited until verified:** coverage lists, operator names, rates, delivery percentages, "global", "our network", "Messign's second line", any claim that Messign contracts with the buyer, any claim that the SMS platform is live.

**Variant B: wholesale is not publicly sellable yet.**
- **One-line promise:** *Wholesale messaging is discussed case by case. Send us your requirements.*
- **Supporting proof:** an explicit list of what this site does not publish (coverage, rates, delivery), which is true today.
- **Product mechanism:** none.
- **Appropriate CTA:** "Send your requirements" → enquiry route (Variant A mailbox, after O-2). The wholesale page is not in primary navigation.
- **Prohibited until verified:** everything listed for Variant A, plus any sentence that describes the offer as available.

**Neutral default that is safe under either variant [C]:** remove "global", "second line", coverage and routing claims, and keep the "what this page does not publish" block. Session 3 may apply this default now (Section 13).

---

## 7. Sitemap and page contracts

### 7.1 Proposed routes

Launch statuses: **Now** (launch with the Session 3 corrections) · **After O or L** (owner or legal decision) · **After P or verification** (product or production check) · **Not yet** (do not launch).

| Route | Primary audience | Job to be done | Primary CTA | Supporting CTA | Required evidence module | Interactive element | Localisation priority | Launch status |
|---|---|---|---|---|---|---|---|---|
| `/` | All four; A first | Explain the workflow and route each audience | Take the product tour | Read the developer docs (after D-7) | Proof strip (3 controls); workflow strip | Tour teaser (static until tour ships) | 1 (en), 2 (tr), 3 (ar) | **Now** (copy corrections in Session 3) |
| `/engage` | A | Understand what Engage does and how a team starts | Take the product tour | See email and journeys | Workflow; "how a team starts" (import, templates, first journey) | None | 1, 2, 3 | **Now** |
| `/product-tour` | A | Experience one journey end to end | Email the team (Variant A) | Replay; read the email page | Preview label on every screen | Six-step tour (Section 9) | 1, 2, 3 | **After P** (simulated screens checked against the real UI) |
| `/email` | A | Understand email campaigns and the unsubscribe rule | See the send decision (tour) | Read journeys | Consent and unsubscribe evidence; template rule | Template preview (labelled) | 1, 2, 3 | **Now** (sender wording as in §5) |
| `/journeys` | A | Understand approval and triggers | Take the product tour | Read the security overview | Approval step; trigger list; deactivate control | Journey step viewer (labelled) | 1, 2, 3 | **Now** |
| `/whatsapp` | A | Understand connected-account WhatsApp | Email the team (Variant A) | Read the email page | Template mapping rule; Meta approval requirement stated | Template status example (labelled) | 1, 2 | **After P** (P-6 verified) |
| `/developers` | B | Integrate the API | Read the OpenAPI document | Email the technical team (Variant A) | Endpoint table; idempotency rules; auth | Copy-ready samples | 1 (en) only at launch | **After D** (D-7 host decision); copy corrections now |
| `/developers/website-sdk` | B | Install the loader and commands | Email the technical team | Read the API | Loader URL; command list; consent rule | Copy-ready snippet | 1 | **After P** (P-1, P-2) |
| `/security` | C | Understand control, ownership, and onboarding | Ask for the onboarding checklist | Email the team | Ownership table; controls list; onboarding summary | None | 1, 2 | **After L** (L-1 and L-2) |
| `/about` | C, D | Understand who builds Messign and who is the sender | Email the team (Variant A) | Read the security overview | Plain company statement | None | 1, 2 | **After O** (O-6) |
| `/contact` | All | Reach a person | Email the team (Variant A) | Take the product tour | Named address; response expectation; short privacy line | None | 1, 2, 3 | **After O** (O-2) and **L** (L-1) |
| `/wholesale` | D | Understand the wholesale position | Variant-specific (Section 6.4) | Read what this page does not publish | Variant text; "what this page does not publish" | None | 1 | **After O** (O-1) |
| `/privacy`, `/terms`, `/support` | All | Read legal and support terms | None | None | Owner-approved text | None | 1, 2 (legal) | **After L** (L-1, L-2) |
| `/not-found` (any unknown path) | All | Find the nearest useful page | Take the product tour | Home | Trust-repair copy (P12) | None | 1, 2, 3 | **Now** |
| `/login` | Existing users | Sign in | Sign in | None | None | None | 1 | **Now** (unchanged) |
| `/signup` | — | Replaced by `/contact` | Email the team (Variant A) | None | None | None | — | **Now** as a redirect to `/contact` after O-2; until then keep the notice with a real next step |

### 7.2 Routes deliberately not created

These pages would exist only to advertise, or to imitate other sites. Each is **Not yet** or **Never**.

| Proposed page | Reason | Status |
|---|---|---|
| `/pricing` | No price exists. Market figures are hypotheses (C14). | Not yet |
| `/customers`, `/case-studies`, `/testimonials` | No approved customer (C12). | Not yet |
| `/integrations` (connector directory) | No e-commerce connector exists (matrix §3). | Not yet |
| `/sms`, `/push`, `/pop-ups` | Not built; a page would be a feature advertisement (Section 5). | Never on the public site |
| `/ai`, `/agents` | "Agentic" framing is rejected (Section 5). | Never |
| `/compare/insider-one`, `/compare/*` | Comparative claims need verification and invite fact disputes. | Not yet |
| `/docs` (standalone docs site) | One developer page covers the three endpoints today. | Not yet |
| `/blog`, `/resources`, `/webinars` | No content exists to publish; empty sections read as abandoned. | Not yet |
| `/status` | No status page or uptime measurement exists. | Not yet |
| `/request-access` | Variant B, which needs a privacy notice and a handling process first. | Not yet (Variant B only) |
| `/solutions/*` (four pages) | Duplicate Engage content; the enterprise and wholesale pages move to `/security` and `/wholesale`. Redirect the URLs. | Retire |
| `/infrastructure` | Merged into `/wholesale` (variant-specific). Redirect. | Retire |

### 7.3 Navigation

- **Primary navigation (at launch):** Product (Engage, Email, Journeys, Developers) · Security · About · Contact. WhatsApp joins Product after P-6.
- **Secondary navigation:** Developers (API, Website SDK after P-1 and P-2), Wholesale (after O-1).
- **Removed from navigation:** every "Solutions" item, the SMS, push, and pop-up items, and every status label.
- **Footer:** Product, Developers, Company, legal links (after L-1), Login.
- **Header CTA:** "Take the product tour" (replaces "Get Started" until O-2 is decided, and then stays the primary CTA).

---

## 8. CTA and conversion architecture

### 8.1 Visitor states

| State | Who | What they need first | Safe first step |
|---|---|---|---|
| S1 Browsing | Anyone new | Recognition | Product tour or Engage page |
| S2 Evaluating | Audience A after the tour | Trust and fit | Email page, journeys page, security overview |
| S3 Technical | Audience B | Contract and examples | Developer page, OpenAPI document |
| S4 Procurement | Audience C | Ownership and onboarding | Security overview, onboarding checklist |
| S5 Ready to talk | Any audience | A named person | Variant A email (or Variant B form, later) |
| S6 Wholesale | Audience D | Counterparty and scope | Wholesale page (variant-specific) |

### 8.2 CTA inventory

| CTA label | Visitor state | Destination | Data requested | Value received immediately | What happens after the click | Fallback if not ready | Required precondition |
|---|---|---|---|---|---|---|---|
| Take the product tour | S1 | `/product-tour` | None | Understanding of one journey in about two minutes | Summary card with CTAs | Read the Engage page | P (tour verified against UI) |
| See email and journeys | S1, S2 | `/email` or `/journeys` | None | Concrete workflow and controls | Tour link, contact link | Home | None |
| Read the developer docs | S3 | `/developers` | None | Endpoint list, auth, idempotency | Copy samples; OpenAPI link | Email the technical team | D-7 (API host) |
| Read the security overview | S4 | `/security` | None | Ownership and controls | Onboarding checklist link | Email the team | L-1, L-2 |
| Ask for the onboarding checklist | S4 | Checklist document (after review) or Variant A email | None (download) or email | Bounded onboarding steps | Team reply | Read security overview | L-1 (document review); O-2 |
| Email the team (Variant A) | S5 | `mailto:` the owner-supplied sales address, with a pre-filled subject naming the product and the reader's role (no personal data) | The reader's own email client (their address, their words) | A named inbox and the expected reply path | A person replies from the inbox | "What to include" list on the contact page (role, team size, current tool, channel interest) | O-2 (address and response commitment); L-1 (short privacy line) |
| Email the technical team | S3, S5 | `mailto:` technical contact | Same as above | Technical reply | Same | Developer docs | O-2 |
| Start a partnership conversation | S6 | Variant A: named business contact; Variant B: enquiry mailbox | Same as above | Partner reply | Same | Read "what this page does not publish" | O-1 |
| Sign in / Login | Existing users | `/login` | Credentials (existing users only) | Access to the workspace | Dashboard | None | None |
| Get Started (replaced) | — | Retired as a label. Replaced by "Take the product tour" in header and home. | — | — | — | — | O-2 before any change to `/signup` |
| Contact Sales (replaced) | — | Retired. Replaced by "Email the team" once O-2 exists. Until then, removed from primary positions and not shown as a dead link. | — | — | — | — | O-2 |

### 8.3 Variant A: public sales email route

**Flow:** home or product page → "Email the team" → the visitor's email client opens with `To:` the owner-supplied address and a subject such as "Messign Engage: [role]" → the visitor writes → the owner replies from the inbox.

- **Data collected by Messign:** none. The site stores nothing and sends nothing.
- **What the owner must supply:** one sales address, who answers, and a response expectation the owner can keep (for example, "We reply within two working days"; the site states only what is promised).
- **Legal precondition:** a short privacy line on the contact page explaining how an email the visitor sends is used to reply and how long it is kept. Legal review (L-1) approves the text.
- **Trade-offs:** no build cost; no personal data on the site; no attribution or lead scoring; depends on the visitor's mail client; the address is exposed to spam (accept it or use a shared alias). The owner is the only person who sees messages, so response time is the real product.

### 8.4 Variant B: lead form route (after a privacy notice and handling process)

**Flow:** home or product page → "Request a call" → form page → submit → confirmation with a named response expectation → the owner or a designated person handles the lead.

- **Fields (minimum):** name, work email, company, role, team size band, current tool (free text), channel interest (email, WhatsApp, API, wholesale), message (optional). No phone number at launch.
- **Data handling required first:** a privacy notice in Turkish and English covering the purpose, the retention period, the recipients, and any transfer outside Türkiye (L-1, L-4); a KVKK position on lawful basis for reply (L-2); a storage location for leads (not in a tenant's database; not in the engage tenant tables, which hold customers); a deletion route; an abuse control (rate limit; the honest spam approach chosen by the owner).
- **Trade-offs:** structured qualification and attribution; better routing; but a legal and operational load before the first lead, a data store that must be secured and governed, and a form that a visitor can read as a request for personal data. The form also makes the site a collector of personal data, which brings the site under privacy obligations it does not have today.

### 8.5 Recommendation

**Launch with Variant A.** It can go live as soon as O-2 and L-1 are answered, costs almost nothing to build, and collects nothing on the site. Move to Variant B only when the owner has a handling process, a retention rule, and a privacy notice that legal has approved. Until then, the site's conversion path ends in the visitor's own email, which is an honest and reversible step.

---

## 9. Interactive product-tour contract

### 9.1 Promise to the visitor

*"You will see one customer journey from the first trigger to the moment a message is sent or held. The screens are an illustration built from the product's real steps. The example customer is not a real person, and no real data is shown."*

The promise is stated on the first screen and again at the end. It is not a claim about any live tenant.

### 9.2 Beginning, middle, peak, and ending

| Moment | Content | Purpose |
|---|---|---|
| Beginning (step 1) | A customer card with example data: "Example customer", an email consent recorded with source and date, one active email. A preview label. | Orient; show that the customer record exists and has consent history. |
| Middle (steps 2 to 4) | A journey definition: trigger "cart updated", a 1-hour wait, a message step, a holdout branch. Then an approval step: the journey is drafted, the approver sees it, activation is blocked until approval. | Show the team's roles and the approval rule. |
| Peak (step 5) | Two send decisions side by side: one message **allowed** (consent present, reachable, within cap) and one **held** (no marketing consent). The held decision shows the rule that stopped it, in a sentence. | The trust moment: the system refuses the wrong send and says why. |
| Ending (step 6) | A summary of the four controls shown in the tour (approval, consent check, one-click unsubscribe, send decision trail), one primary CTA ("Email the team", Variant A), one secondary ("Read the journeys page"), and "Replay". | Close with control and a real next step. No pop-up, no form, no second pitch. |

### 9.3 Demo workflow and simulated screens

| Step | Screen | Simulated or real | Notes |
|---|---|---|---|
| 1 | Customer profile with consent history | Simulated (example data) | Shows one active email and history |
| 2 | Journey editor: trigger, wait, message, holdout | Simulated, mirrors `JourneyEditor.tsx` fields | Labels match the product's own step names |
| 3 | Approval step: "Activate" blocked until approved | Simulated | Shows the refusal state |
| 4 | Email template with variables and unsubscribe block | Simulated | No visual-editor claims until F-4 |
| 5 | Send decisions: one allowed, one held with reason | Simulated; the reason text mirrors the gate's denial codes (`consent`, `suppression`, `quiet_hours`, `frequency_cap`) | No delivery figure, no timing figure |
| 6 | Customer trail with the decision recorded | Simulated | Shows the trail as a list |

**Not in the tour:** any SMS step; any WhatsApp approval status presented as real (WhatsApp appears only in a labelled example after P-6); any analytics numbers; any uplift; any country, revenue, customer, or uptime figure.

### 9.4 How the tour says it is a preview without weakening it

- A persistent, small label in the top bar: **"Interactive preview · example data · not a live workspace"**.
- The label is text, not colour alone, and remains visible in every step.
- The final screen repeats the label beside the summary.
- Example names are generic ("Example customer"). No real customer name, company, or city.

### 9.5 Controls

| Control | Behaviour |
|---|---|
| Step navigation | A numbered step list. Click or keyboard to any step. The current step is announced. |
| Next and previous | Buttons and arrow keys. |
| Replay | Restarts from step 1. |
| Skip to the end | Jumps to the summary with the same CTAs. |
| Auto-advance | Off by default. If enabled, the visitor can pause; it stops at step 6 and does not loop. |
| Reduced motion | Step transitions are instant. No auto-advance. The visible state is identical. |
| Scroll-driven | Not used. Scroll does not change steps (no scroll hijacking). |
| Hover | Hovering a send-decision rule shows its one-sentence explanation. The same text is shown on focus and on tap. |
| Clickable elements | Step list, next, previous, replay, skip, rule explanations, the two CTAs. |
| Stateful elements | The current step, the approval state, and the decision set. State is held in the page, not in storage. |

### 9.6 Claims the tour may illustrate

- Approval is required before a journey activates.
- A marketing message is held when the customer has no marketing consent, and the decision records the reason.
- A marketing email carries a one-click unsubscribe link.
- A profile holds one active email address, with history of earlier values.
- A trail records each send decision.
- A draft message step waits for approval and does not send.

### 9.7 Claims the tour must not illustrate

Revenue, delivery, open or click rates, customer counts, countries, languages, compliance or certification, uptime or latency, SMS, push, pop-ups, WhatsApp approval by Meta, any timing benefit, any AI capability beyond "drafts for approval".

### 9.8 Mobile adaptation

- Vertical stepper; the step list becomes a horizontal chip row above the screen, scrollable with visible overflow.
- One screen visible at a time; the label and the CTAs stay within the thumb zone.
- Text at 16 px minimum for body and 14 px minimum for labels.
- Touch targets at least 44 by 44 pixels.

### 9.9 RTL adaptation

- The step order follows the reading direction: the stepper starts on the right; "next" and "previous" arrows are mirrored; the decision list reads right to left.
- Numbers and identifiers (dates, IDs, counts) keep their own direction. Email addresses, code, and URLs are always left to right.
- Arrow-key navigation is mirrored, so the key that means "next" moves in the direction of reading.

### 9.10 Accessibility requirements

- WCAG 2.2 AA. Text contrast at 4.5:1 for body text and 3:1 for large text and UI controls (measured failures listed in matrix §6.4 must be fixed first).
- Every screen has a text equivalent of its content in the page, not only in an image.
- Step changes are announced with a polite live region. The announcement is the step title only, to avoid repetition.
- Focus moves to the new step heading on step change. Focus is visible on every control.
- No flashing content. No motion that is required to understand the step.
- Auto-advance (if on) has a visible pause control, meeting WCAG 2.2.2.
- The tour works without JavaScript as a static page of the six steps.

### 9.11 Analytics events

Analytics events are **Unknown in scope until O-9 is decided**. The site has no analytics today (verified: no tag or script in the public site). If O-9 approves any measurement, the tour's events are:

| Event | Parameters | Personal data |
|---|---|---|
| `tour_started` | entry route | None |
| `tour_step_viewed` | step number (1 to 6) | None |
| `tour_completed` | reached step 6 (boolean) | None |
| `tour_skipped` | step number at skip | None |
| `tour_replayed` | count in session | None |
| `tour_rule_explained` | rule code (consent, suppression, quiet_hours, frequency_cap) | None |
| `tour_cta_clicked` | CTA identifier and variant | None |
| `tour_reduced_motion` | boolean from the media query | None |

No identifiers, no cookies set by the tour, no fingerprinting. Aggregates only. Measurement is blocked by the consent rule that the site itself would require (O-9).

---

## 10. Visual strategy brief for Session 5

This is a creative brief, not a design. Session 5 produces the design.

### 10.1 Emotional impression in the first ten seconds

Calm control. The visitor should feel that a careful team built a tool that will not surprise them: the page looks like a working control surface, not a poster. The first ten seconds should show one clear workflow card and one clear sentence.

### 10.2 Brand personality

A plainspoken operator: precise about what it does, quiet about how it looks, direct about limits. Turkish-rooted in its e-commerce focus, but not regional in tone.

### 10.3 Five adjectives

1. Exact
2. Calm
3. Accountable
4. Operational
5. Plainspoken

### 10.4 Five adjectives to avoid

1. Magical
2. Futuristic
3. Hype-driven
4. Urgent or pushy
5. Corporate-cold

### 10.5 Visual territory

- **Bird's territory (from its public page, [F] for the text):** developer-first. The page leads with "Build with the API, SDKs, CLI or hosted MCP server", a "Quickstart" route, and a product index. Its visual identity is the one the brief describes as a dark globe; that visual was **not confirmed** here, because the fetch returned the page's markdown source without styling or imagery. Treat the globe as a premise of the brief, not a verified fact.
- **Insider One's territory (from its public page):** "The only self-improving agentic customer engagement system" and "Unlock your peak potential". Its hero uses an image and product imagery for agents and audiences, and its CTA is "Get a demo" with a self-guided "Platform Tour". The orange agent portrait is a premise of the brief; the fetched text did not confirm colour or the portrait.
- **What Messign must own instead:** *the approval desk*: the place where a team sees what will be sent, who approved it, and why a message was held. The motif is the decision row (approved, held, and the reason in a sentence), not a globe, not a character, and not an agent.

### 10.6 What "premium" means in Messign's interface

- Precision in real interface detail: real labels, real states, real decision reasons. No decorative charts.
- Generous space around one idea per section.
- Typography that reads well at body size, with a clear hierarchy and no more than two weights per screen.
- Restraint in colour: one accent, one dark ground for the product preview, one light ground for reading.
- No gradients used as decoration. No glow. No stock imagery.

### 10.7 Asset types

| Asset | Type | Why |
|---|---|---|
| Product preview screens | UI capture from the product's own components, labelled as preview | Recognition (P2) and honesty (Section 9.4) |
| Decision row and workflow strip | Vector, built from real labels | Reusable across pages; no imagery needed |
| Brand mark | Vector (existing Dora-derived mark, to be confirmed by the owner, D-13) | Continuity |
| Developer code samples | Text in a code block | Copyable; accessible |
| 3D | **Not used in v1** | No product reason; costs performance and accessibility |
| Motion | Tour transitions and one hero reveal only | See 10.8 |
| Photography | **None** until the owner approves real photography of the team or customers | No fake people; no stock |

### 10.8 Animation role by section

| Section | Motion | Reduced-motion behaviour |
|---|---|---|
| Home hero | One reveal of the decision row (opacity and 8 px movement, under 400 ms) | Static |
| Home proof strip | None | Static |
| Product tour | Step transition (crossfade of content, under 250 ms) | Instant |
| Email and journeys pages | None, except a hover state on rule explanations | Static |
| Developer page | None | Static |
| Security page | None | Static |
| Footer, navigation | Menu open (under 180 ms) | Instant |

### 10.9 Performance limits

- **Current state [F]:** the live homepage loads a single main JavaScript bundle of about 875 KB (minified, not compressed) shared with the whole workspace app.
- **Limits proposed for Session 5 and later:**
  - Public routes load their own bundle, split from the workspace app.
  - Public JavaScript at most 150 KB gzipped on the first route, excluding the tour, which loads on demand.
  - No three.js or WebGL on any public route.
  - Largest Contentful Paint under 2.5 seconds on a mid-range phone on a good connection.
  - Cumulative Layout Shift under 0.1.
  - Fonts: system fonts or one self-hosted typeface subset. The repository does not currently load Inter; the choice belongs to Session 5.

### 10.10 Accessibility limits

- WCAG 2.2 AA throughout. Fix the measured contrast failures (matrix §6.4) before any new visual work: the kicker on dark sections at 2.87:1, and the 10 to 12 px sample labels at 3.78 to 4.44:1.
- Reduced motion honoured (Section 10.8).
- No information carried by colour alone.
- Visible focus on every interactive element.

### 10.11 Originality constraints

- No dark globe. No orange agent portrait. No character or mascot.
- No layout copied from another vendor's page. The tour is built around Messign's own six-step workflow.
- No product screenshot that depicts a real customer, a real brand, or a real person.

---

## 11. Localization and RTL strategy

*This section defines requirements. It does not implement localisation.*

### 11.1 Launch language order

1. **English (en):** launch language. Governs the developer pages and every legal text drafted first.
2. **Turkish (tr):** second. Home market and the wedge (C17). Requires a Turkish legal text drafted for Türkiye, not translated (decisions O-3 and O-4 in Section 12).
3. **Arabic (ar):** third. Requires the RTL build (Section 11.5) and a reviewed glossary before any Arabic page is published.

### 11.2 Decision that must be made before Turkish or Arabic

The repository's memory notes state that the product UI is English only, with customer emails and the unsubscribe page as the only exceptions. A public site in Turkish or Arabic changes that rule. **The owner must change the rule (O-4) before any Turkish or Arabic public page is built.**

### 11.3 URL strategy

- **Path-based locales.** English at the root (`/`), Turkish at `/tr/`, Arabic at `/ar/`. Same route names in every locale at launch. Localised slugs wait until the glossary is approved.
- **Why path-based:** one deployment, one sitemap per locale, simple hreflang, and no subdomain cost. Domain-based locales are rejected for now (operational cost; no evidence of need).
- **Every locale has every launch route.** A locale is never shown with missing pages; a missing translation falls back to English content with a visible note, not a redirect.

### 11.4 Locale priority order

Applied on every request, highest first:

1. **Explicit URL.** `/tr/...` or `/ar/...` always wins.
2. **Saved preference.** A language the visitor chose in the language menu, stored in a first-party preference. Set only by the visitor's action.
3. **Browser language.** `Accept-Language` on the server or `navigator.languages` in the page, matched to a supported locale. Used to pick a starting locale for a new visitor only.
4. **Country suggestion.** Only a suggestion, never a selection. Shown as a dismissible banner. Not used in v1 because the hosting country signal is unverified (matrix §5.1, Unknown).
5. **Fallback.** English.

### 11.5 Country-based suggestion behaviour

Country suggestions, if the signal becomes available, appear once per visitor as a banner. The banner is text, never a modal, and never changes the URL on its own.

| Country | Suggested locale | Behaviour |
|---|---|---|
| Türkiye (TR) | Turkish | Banner: "Türkçe olarak görüntülemek ister misiniz?" with a button and a dismiss. Not a redirect. |
| Saudi Arabia (SA) | Arabic | Banner in Arabic with English alternative. Not a redirect. Requires legal review of applicable rules before any Saudi-specific claim (L-6). |
| UAE (AE) | Arabic or English (visitor chooses) | Banner offering both. Not a redirect. Requires legal review (L-6). |
| United Kingdom (GB) | English | No banner. English is the default. |
| United States (US) | English | No banner. |
| Unsupported country or locale | English | Language menu visible; no banner; no redirect. |

**Note [C]:** for the markets listed in the brief, only the Turkish market has evidence in the repository (C17). The Saudi, UAE, UK, and US rows are the requirement for when those markets are chosen (O-3), not a decision to target them.

### 11.6 Forced redirects are prohibited

- No automatic redirect based on country, IP address, or browser language for any visitor, including crawlers.
- A visitor who lands on `/` is never moved to `/tr/` or `/ar/` by the server. The banner in 11.5 is the only prompt.
- Search engines always receive the page they request, with the alternates declared in the head (11.8).
- A visitor's choice in the language menu is respected on every later page and never overridden by the priority order.

### 11.7 Arabic RTL requirements by interface class

| Interface class | Requirement |
|---|---|
| Layout and page direction | `dir="rtl"` on the document root for Arabic routes only. Mirror the grid; the first column is on the right. |
| Navigation (header and menus) | Logo on the right, primary actions on the left. Menu panels open from the right. |
| Hero and headings | Right-aligned text. Headline line breaks chosen for Arabic, not copied from English. |
| Buttons and CTAs | Arrow icons mirror. Primary button stays the primary action on the leading side. |
| Product preview (tour and journey screens) | The UI shows Arabic labels with the product's real terms; the step order mirrors. |
| Forms (Variant B and any later form) | Labels right-aligned; inputs right-aligned except email, phone, URL, and code fields, which stay left-to-right with an explicit direction attribute. |
| Tables and lists | Columns mirror. Numerals and identifiers stay in their own direction. |
| Charts and numbers | Axes mirror where the meaning is time; numbers remain Western digits unless the owner decides otherwise. |
| Code samples and endpoints | Always left-to-right, with `dir="ltr"` on the block. Comments may be translated. |
| Email addresses, URLs, and product identifiers | Always left-to-right inside Arabic text, using isolation markup. |
| Icons with direction (arrows, chevrons, progress) | Mirror. Icons without direction (check, warning) do not. |
| Focus order | Follows the visual order in RTL. Verified with the keyboard. |
| Date and time | Localised format; time zone stated explicitly. |
| Phone numbers in copy | Left-to-right with isolation. |
| Typography | A typeface with Arabic support, chosen in Session 5. Line height larger than Latin text. |
| Motion | The reveal and tour transitions run in the reading direction; reduced-motion rules apply. |

### 11.8 What must be transcreated, not translated

- Headlines and the one-line promises in Section 6. These must be rewritten for the target language, not converted word for word.
- Calls to action. "Take the product tour" is a verb phrase that has a natural equivalent, not a literal one.
- Legal and privacy text. Drafted for each jurisdiction by a reviewer in that jurisdiction (L-1, L-6). It is never machine-translated and then published.
- The trust-repair copy (P12).
- Example data in the tour. Example names are local to the locale, generic, and never real.

**Not transcreated:** product names ("Messign", "Engage"), API identifiers, code, endpoint paths, and event names.

### 11.9 Public terminology glossary

Required before Turkish or Arabic. Each term needs an approved equivalent and an entry that says where it may be used and where it may not.

| Term (en) | Required entry |
|---|---|
| Customer | The end customer of the brand. Not "user" or "lead". |
| Profile | The record of one customer. |
| Consent | Permission to send a marketing message. Use the legal term for the jurisdiction. |
| Unsubscribe | Opt-out from marketing email. |
| Approval | Human approval before a journey runs. |
| Journey | An automated sequence of steps for a trigger. |
| Segment | A rule-based group of customers. |
| Send decision | The gate's allow, hold, or deny result with its reason. |
| Holdout | The group of customers who receive no message, for comparison. |
| Sender | The brand or company that sends a message. The tenant. |
| Sender name (başlık in Turkish) | The approved sender identity. Terminology must match the regulator's wording for the jurisdiction. |
| Template | A reusable message. |
| Preview | A simulated or example view. Never "demo" alone. |
| Connected account | An account the tenant owns and connects. |
| Wholesale | Commercial messaging sold to providers. Variant-dependent (O-1). |

**Rule [C]:** a term that has no approved equivalent in a language is not published in that language.

### 11.10 SEO requirements for alternate-language pages

- Each locale page has a self-referencing canonical URL.
- Each page lists every alternate locale in `hreflang`, including itself, and an `x-default` pointing to the English page.
- Alternates are reciprocal: if `/tr/engage` lists `/engage` as English, `/engage` lists `/tr/engage`.
- `<html lang>` and `dir` are set per locale.
- Titles and descriptions are written per locale, not translated from the English meta description.
- Each locale has its own sitemap listing its own pages, referenced from `robots.txt`.
- A locale page that is not yet translated is not indexed (`noindex`) until it is; it is never published as a copy of English under a Turkish URL.
- Pages must render without JavaScript for the first paragraph (Section 10.9 and matrix §5.3 both identify the current gap).

### 11.11 What Session 3 must not do about localisation

Session 3 must not add language switching, translation files, `hreflang`, or RTL styles. It may only prepare the URL structure and the sitemap plan in this document.

---

## 12. Owner, legal, and production decisions

Each decision has an ID, the input needed to resolve it, and a proposed default that keeps the public site truthful if no input is supplied.

### 12.1 Owner decisions (O)

| ID | Decision | Input needed | Proposed default if not supplied |
|---|---|---|---|
| O-1 | Wholesale variant (A: named external or founder-owned business; B: not publicly sellable) | Name of the commercial counterparty; the entity; whether the business may be named on the site; the commercial model; whether Messign may describe wholesale at all | Variant B wording, plus the neutral default in Section 6.4 (no "global", no "second line", no coverage) |
| O-2 | Sales email address, owner of the inbox, and response expectation | One address; who reads it; the response time the owner commits to | No "Email the team" CTA. Primary CTA becomes the product tour. The contact page explains the route without a button. |
| O-3 | Market scope at launch (Türkiye only, or other markets) | List of markets the site will target | Türkiye as the wedge (C17); English and Turkish; no other market named |
| O-4 | Change the English-only UI rule for public pages | Written decision to allow Turkish and Arabic public pages | English only |
| O-5 | Headline geography and category wording (for example "built for e-commerce teams") | Approved wording | "Customer messages, approved before they run." No geography |
| O-6 | How Messign is described on About (entity, founder, role) | Approved paragraph; whether a founder attribution is included | "Messign builds customer engagement software." No entity, no founder attribution, no processor claim |
| O-7 | Use of example names in the tour | Approval of generic example names | Generic names only ("Example customer") |
| O-8 | WhatsApp page at launch | Owner confirms launch after P-6 | After P-6 |
| O-9 | Any measurement on the public site (analytics) | Approval and a consent approach for the public site itself | None at launch |
| O-10 | Brand mark continuity (Dora-derived mark on the public site) | Confirmation that the mark is intended for the public site | Keep the current mark, with no new brand work |

### 12.2 Legal decisions (L)

| ID | Decision | Why it matters | Input needed | Proposed default if not supplied |
|---|---|---|---|---|
| L-1 | Privacy notice for the public site, the contact email, and any future form or document download | Any reply to a visitor's email processes personal data. A form would add more. | Approved text in Turkish and English; retention period; recipients | No privacy text published; contact page states only what the site stores (nothing) |
| L-2 | Controller and processor wording (Company, Security) | Section 6.2 and §3.3 depend on it | Approved role statement | Use "the tenant is the sender" only, with no controller or processor word |
| L-3 | Compliance and certification language | Prohibited unless verified and approved | Approved wording of "technical controls" versus legal obligations | No compliance word anywhere |
| L-4 | Data location and cross-border transfer | D-04 decides hosting; KVKK rules apply to transfers | Decision and legal basis | No hosting or location claim |
| L-5 | İYS role of Messign (intermediary or software only) | Decides what the site may say about İYS | Legal answer | Only "readiness record" and "mock-tested İYS client"; no integration claim |
| L-6 | Applicable law for Saudi Arabia, UAE, UK, and US | Required before any market-specific claim or legal text | Legal review per market | No market-specific legal text; markets not targeted |
| L-7 | Use of testimonials, logos, and case studies | Requires written approval from each named party | Written approval | None published (C12) |
| L-8 | Founder experience claim ("long practice in application-to-person SMS") | Attribution to Messign and factual accuracy | Owner and legal approval | Removed from the public site until L-8 is resolved |
| L-9 | Commercial and contract terms for pilots, trials, and any paid use | Determines what the site may say about trial or pricing | Approved terms | No trial, pricing, or contract language |

### 12.3 Production verification decisions (P)

| ID | Item to verify | Why it matters | Input needed | Proposed default if not verified |
|---|---|---|---|---|
| P-1 | Migrations 148 (events) and 149 (stats) on the production database | Decides whether event tracking may be described | Owner runs a read-only schema check (the production handoff procedure) | Event tracking not published (Section 5) |
| P-2 | Website events ingestion route on the production API | Same as P-1 | Owner smoke test with a test installation | Not published |
| P-3 | Railway values for `SEND_MODE`, `WEBSITE_VISITOR_ISSUANCE`, and `PRODUCT_SURFACE` | Decides whether any live send or visitor claim is true | Owner reads the values | Treat as off; no live claim |
| P-4 | Production isolation state for the engage database role and row-level security | Decides whether "fully isolated" may appear | Owner confirms the role and RLS state | Describe isolation as the design, not as a guarantee |
| P-5 | OpenAPI document served from the chosen API host | Decides whether the developer link works | Owner checks the chosen host with a key | Publish the path only after the host is confirmed (D-7) |
| P-6 | WhatsApp template approval webhook; header and link-button sends | Decides whether WhatsApp may be shown as live | Owner check at the Meta dashboard and a live test | WhatsApp described as a connected-account capability, no live claim |
| P-7 | Public copy matches the live SDK and API after every deploy | Prevents recurrence of the Session 1 conflict | A check step in each deploy | Session 3 checklist |

### 12.4 Product and commercial decisions that shape the copy

| ID | Decision | Default |
|---|---|---|
| D-7 | API host for the public developer contract | Use the host the owner confirms (P-5). Until then, the developer page names no host and the OpenAPI link is removed. |
| D-8 | Whether the tour uses a real journey from the product's own demo tenant | Use simulated screens only (Section 9). |
| D-9 | Whether Engage is described as "for e-commerce teams" or "for customer teams" | "For e-commerce and retail teams" (the wedge in C17), without geography. |

---

## 13. Session 3 implementation brief

### 13.1 Objective

Make the current public site truthful and navigable without waiting for owner, legal, or production decisions, and without building new feature pages. Session 3 is a correction session. It does not implement the tour, localisation, the lead form, or the visual redesign.

### 13.2 May be changed now (no decision needed)

| # | Change | Basis |
|---|---|---|
| 1 | Remove all customer-facing status vocabulary ("In the workspace", "Partly available", "Not built", "By partnership") from `content.ts`, `ui.tsx` status components, and page bodies. | Section 0 core rule |
| 2 | Remove SMS campaigns, push notifications, and pop-ups from navigation, the Engage page, the home channel list, and the Engage hero copy. | Section 5 (Hide from public navigation) |
| 3 | Restate the home hero as "Customer messages, approved before they run." with the subhead in Section 6.1. Remove "Every message. Every channel." and "global business messaging". | Section 6.1; C14, C17 |
| 4 | Restate the Website block on home and Engage to match Section 5: remove the "Website events: not built" and "Consent preferences: not built" rows. Replace with a single true statement that the public site does not describe website tracking yet (no claim either way). | Matrix §2.11; Section 5 (Do not publish until verified) |
| 5 | Replace "Get Started" in header, mobile menu, footer, and home with "Take the product tour" (link to the Engage page until the tour ships). Rewrite the `/signup` notice so it states that accounts are created by the owner's team and links to `/contact`. Do not change the `/signup` route itself yet. | C2; Section 8.2 |
| 6 | Remove "Contact Sales" buttons. Keep the `/contact` page text and its two cards, but remove the "Get Started" card. Do not add a `mailto` until O-2. | C1; O-2 default |
| 7 | Wholesale: apply the neutral default in Section 6.4 to the home block, `/infrastructure`, and `/solutions/wholesale`. Remove "global", "second line", coverage, routing, and delivery claims. Keep the "does not publish" block. | Section 6.4; C3 |
| 8 | Remove the "Solutions" menu and the four solution pages from navigation. Do not delete the routes yet; they remain reachable until redirects are set in a later session. | Section 7.2 |
| 9 | Fix in-page anchors so that `/engage#sms`-style links scroll to their section (no change of targets). | Matrix finding P1-3 |
| 10 | Return a real not-found response (HTTP 404) with the trust-repair copy (P12) for unknown paths and unknown solution slugs. | Matrix P1-4; Section 4 P12 |
| 11 | Set a truthful `<title>` and `<meta name="description">` per public route, using the copy from changes 3 to 7. Do not include any unverified claim. | Matrix P1-5; Section 11.10 (English only) |
| 12 | Add `robots.txt` allowing public routes, and a `sitemap.xml` listing only "Now" routes from Section 7.1. | Matrix P1-5; Section 7.1 |
| 13 | Remove the developer page's claim that the OpenAPI document is at `/api/engage/v1/openapi.json` on the public host; state that the contract is served from the API host and that a key is required. Name no host until D-7. | C7; Section 3.2 |
| 14 | Use the contrast fixes from matrix §6.4: the dark-section kicker colour and the sample labels, so that every text meets 4.5:1. | Matrix P1-8; Section 10.10 |
| 15 | Keep the tour and the consent banner out of the public copy until P-1, P-2, and product verification are done. | Section 5 |

### 13.3 Must not be changed yet (waiting on a decision)

| Item | Waits for |
|---|---|
| Any "Email the team" button, mailto, or contact address | O-2 |
| `/signup` route removal or redirect | O-2 |
| `/wholesale` page creation, the variant wording, the named counterparty | O-1 |
| Any privacy, terms, support, or security page | L-1, L-2, L-3 |
| Any statement about data location, İYS, controller or processor | L-2, L-4, L-5 |
| WhatsApp page or any WhatsApp live wording | P-6, O-8 |
| Event tracking or website consent wording | P-1, P-2 |
| The developer page's host and OpenAPI link | D-7, P-5 |
| Any analytics, tag, or measurement script | O-9 |
| Any Turkish or Arabic page, language switch, or `hreflang` | O-4, Section 11 build order |
| Any pricing, trial, or testimonial text | L-7, L-9, C14 |
| Production flags or any live-send statement | P-3 |

### 13.4 Acceptance for Session 3

- No customer-facing status vocabulary remains (change 1).
- No public page mentions SMS, push, or pop-ups (change 2).
- No public page contains "global", "second line", "AI-powered", "agentic", or "compliant" (changes 3, 7; C13).
- Every CTA on the site points to a real page or is removed (changes 5, 6).
- The developer page names no unverified host (change 13).
- Every public route has a truthful title and description (change 11).
- Unknown paths return 404 with trust-repair copy (change 10).
- In-page links scroll to their targets (change 9).
- Contrast passes the measured check (change 14).
- No file outside the public site copy, its navigation, and its head metadata is changed, and no dependency, configuration, route definition for workspace routes, or production setting is changed.

### 13.5 Process rule for Sessions 4 to 33

Before any session changes public copy, it checks the sentence against Section 5 ("may say" and "must not imply") and Section 2 (constraints C1 to C17). A sentence that fails either check is removed or moved to a sales or technical context. Any new claim needs a row in Section 5 first.

---

## Appendix A. Sources and limits of this document

- **Repository sources:** `docs/public-site/product-truth-matrix.md`, `docs/roadmap/decisions-pending.md`, `docs/strategy/market-positioning.md`, `docs/strategy/product-vision.md`, `docs/strategy/competitive-matrix.md`, `docs/compliance/tr-messaging-obligations.md`, `docs/onboarding/onboarding-checklist.md`, `docs/quality/kill-switch-drill-wp33.md`, `docs/roadmap/backlog.md`, `docs/roadmap/weekly-progress.md`, and `CLAUDE.md`.
- **Reading limits:** `docs/roadmap/weekly-progress.md` is 1,111 lines. The entries from 2026-11-27 onward were read in Session 1 and their conclusions used here. Older entries were not read in full. Entries that matter for public claims were checked by keyword search. Session 2 relies on the matrix for the code facts.
- **Competitor references:** Bird's public page (markdown source, fetched for this session) gives its headline, its developer-first positioning, and its primary CTAs ("Get Started" to sign-up, "Contact Sales" to a demo request). Its visual identity was not determinable from that source. Insider One's public page (text, fetched for this session) gives its headline "The only self-improving agentic customer engagement system", its CTAs ("Get a demo", "Platform Tour"), and its hero imagery. Its colours and the orange agent portrait were not confirmed. The visual premises in Section 10.5 come from the brief and are marked as such.
- **Not verified:** any production state listed in Section 12.3; any legal position; any market fact for markets without repository evidence.
- **No tests were run.** No code was changed.

---

## Appendix B. Decisions summary

| Decision | Recommendation | Owner |
|---|---|---|
| Public narrative | "Customer messages, approved before they run." (Section 6.1) | Owner (O-5) |
| Conversion variant at launch | Variant A, public sales email route | Owner (O-2) |
| Wholesale variant | Not chosen here. Neutral default applies until decided | Owner (O-1) |
| Launch languages | English first; Turkish second; Arabic third after RTL build and glossary | Owner (O-3, O-4) |
| Public analytics | None at launch | Owner (O-9) |
| Contact and legal pages | After privacy and role review | Legal (L-1, L-2) |
| Production flags and migrations | Verify before any live or events claim | Owner (P-1 to P-3) |
