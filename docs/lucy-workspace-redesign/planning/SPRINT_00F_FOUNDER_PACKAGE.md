# Sprint 00F founder decision package

**Date:** 2026-12-20
**Status:** Founder-approved on 2026-12-20. Historical review text below is preserved.
**Baseline:** Sprint 00E is the founder-approved planning reference. That approval does not certify implementation readiness or resolve any technical blocker.
**Later status:** Sprint 01 research was authorized on 2026-12-20 and is ready for owner review. No implementation, commit, push, or deploy.

This package was the decision gate. On 2026-12-20 the founder approved the 00E specification, OD-020 through OD-028 with OD-026 retirement-versus-gating deferred, the commercial release gates, and Sprint 01 for research only. The delegated-decision wording in the original package is historical.

## 1. Proposed product

Messign Engage is proposed as an AI-native customer engagement workspace. Lucy is the primary authenticated experience: a place to understand the business, create and edit marketing work, manage engagement, run approved campaigns, handle social operations, automate workflows, read performance, and resume unfinished work.

Lucy is one product identity. Existing services may stay separate behind that identity. Drafts, approvals, schedules, and executed actions stay distinct.

Sources: [MASTER_SPEC.md](../MASTER_SPEC.md), [FINAL_PRODUCT_SCOPE.md](./FINAL_PRODUCT_SCOPE.md).

## 2. Decision classes

### Founder-confirmed

These are already approved founder decisions. They describe the target product, not the current implementation.

- Lucy-first customer engagement workspace.
- Authenticated redesign, separate from the public website.
- Fifteen product principles, including persistent brand intelligence, hybrid organization, parallel tasks, proactive intelligence, and permission-controlled autonomy.
- Capability groups CREATE, ENGAGE, MANAGE, AUTOMATE, and UNDERSTAND.
- Safety rules: no implementation, schema change, public website change, send, publish, or deploy without later authorization.

Source: [OWNER_DECISIONS.md](../OWNER_DECISIONS.md).

### Delegated, awaiting founder confirmation

Historical text from the review package: OD-020 through OD-028 remain delegated. Sprint 00E used them as planning direction only. On 2026-12-20 the founder approved these decisions, with OD-026 retirement-versus-gating deferred.

| ID | Planning direction | Founder choice |
|---|---|---|
| OD-020 | Historical baseline `main` @ `a14b8875`; verify latest `main` before implementation; keep feature-branch work | Confirm, or name another baseline |
| OD-021 | Registry is planning input; now 91 capabilities after documented additions | Confirm, or request registry changes |
| OD-022 | Option C, incremental workspace architecture | Confirm, or choose another architecture |
| OD-023 | Push must join centralized execution controls before Lucy execution | Confirm, or define a different push rule |
| OD-024 | Email Studio uses operation-specific authorization; ordinary creation does not require admin | Confirm, or require admin |
| OD-025 | Lucy Instagram publish stays blocked until approval matches calendar publish | Confirm, or accept a different approval rule |
| OD-026 | Legacy marketing email stays out of Lucy until retirement or gating | Confirm preference for retirement, or require gating |
| OD-027 | Provisional navigation is an IA starting point only | Confirm as starting point, or replace the grouping |
| OD-028 | Strategic priority stays separate from sequence and release readiness | Confirm, or change the priority model |

The Sprint 00E commercial gates are also delegated and await founder confirmation.

### Unresolved proposals

- Final sidebar design.
- Color palette, typography, and layout.
- Physical database schema and API contracts.
- Exact push send-mode semantics.
- Whether legacy marketing email is retired or gated, after dependency analysis.
- Latest `main` commit to use at implementation time.
- Sprint 01 authorization.

## 3. Pillars and journeys

| Pillar | Purpose |
|---|---|
| Lucy Workspace | Home, conversation, composer, adaptive shell, task continuity |
| Creative Intelligence | Generate and edit images, video, email, and social content |
| Customer Engagement | Email, SMS, WhatsApp, push, pop-ups, campaigns, consent, delivery |
| Social Intelligence | Calendar, publishing, inbox, messages, comments, social analytics |
| Customer Intelligence | Profiles, segments, consent, customer history |
| Automation | Journeys, triggers, monitoring, later controlled autonomy |
| Business Intelligence | Campaign, business, revenue, growth, recommendations |
| Brand Intelligence | Confirmed brand facts, memory, and user correction |
| Workspace Management | Projects, library, roles, connections, settings, team, billing |

Most important journeys: create and edit an Instagram post, image, and Reel; create an email campaign; launch across channels; prepare an abandoned-cart journey; schedule a week of social content; reply in the inbox; resume a project; run parallel tasks; approve a Lucy-proposed campaign.

Personas and journeys are planning hypotheses. They are not validated user research. Full list: [CORE_USER_JOURNEYS.md](./CORE_USER_JOURNEYS.md).

## 4. Independent access and proposed navigation

Remain independently accessible: customers, segments, journeys, campaigns, templates, content library, calendar, inbox, Brand Hub, Connections, analytics, and Settings. Lucy uses the same records. No route is removed by this package.

Proposed future navigation, not a final sidebar:

- Primary: Lucy, Projects, Library, Engagement, Social, Insights.
- Secondary: Brand Hub, Connections, Settings.

Projects and Insights do not exist as tenant homes today. Social is thin today. Sprint 04 would research this grouping if the founder confirms OD-027 as a starting point.

## 5. Vision versus verified functionality

The approved vision is a persistent Lucy workspace with creative editing, multichannel engagement, social operations, automation, and intelligence.

Currently verified, within the audit limits:

- Tenant isolation, login, surface routing, audit trail.
- Consent and sending settings.
- Tenant Lucy message tab visibility, not a persistent Lucy workspace.
- Email Studio empty state and project list, not generation.
- Customers, templates, and opening a fixture journey.
- Customer intelligence trail.
- Public website and frozen Company-OS surfaces from the earlier audit.

Not verified or not present:

- Persistent Lucy conversations, projects, and parallel tasks.
- Image editing, video editing, inbox, live SMS, tenant pop-ups, Facebook.
- Live email, WhatsApp, Instagram publish, push, and paid generation.
- Tenant library, calendar, Brand Hub, and Unlayer.
- Billing and team management.

Registry counts remain: 91 capabilities; 15 verified, 19 implemented-unverified, 33 partial, 16 missing, 8 proposed. A verified screen is not proof that a provider works.

## 6. How 55 strategic P1 capabilities are sequenced

Strategic P1 means the capability stays in the product vision. It does not mean it ships first.

| Delivery treatment | Count | Examples |
|---|---|---|
| Foundation | 1 | Parallel tasks |
| Lucy core | 6 | Homepage, composer, projects, brand memory |
| Existing integration | 26 | Customers, journeys, Email Studio generation, Instagram drafts |
| Core multichannel project | 1 | Multichannel production |
| Blocked until safeguards or tenant access exist | 10 | Email Studio embedding, Unlayer, campaigns, push, library, calendar, Instagram publish, Brand Hub, campaign schedule |
| Later expansion, still P1 | 8 | Image editing, video editing, inbox, DMs, comments, live SMS, pop-ups, social analytics |
| Commercial readiness | 2 | Team management, billing |
| Preserve independently | 1 | Platform admin |

Research in Sprint 01 studies interaction principles. It does not remove P1 capabilities. Later delivery waits for dependencies and release gates. Source: [CAPABILITY_PRIORITY_MATRIX.md](./CAPABILITY_PRIORITY_MATRIX.md).

## 7. Design and engineering tracks

Track A is research and design. Track B is persistence, permissions, isolation, and execution safety.

Safe before backend prerequisites: Sprint 01 research, and later labeled prototypes. Not safe before prerequisites: production Lucy shell, embedded editors, channel execution, and autonomy.

Gates: research needs no backend; prototypes must be labeled; home and composer design need persistence and permission contracts; production shell needs those foundations implemented; editor embedding needs scoped editor state; channel execution needs approval, consent, send-mode, and provider verification; autonomy needs grants, audit, and revocation.

Source: [DESIGN_ENGINEERING_TRACKS.md](./DESIGN_ENGINEERING_TRACKS.md).

## 8. Commercial gates and open issues

| Gate | Expectation |
|---|---|
| Technical Preview | Existing auth and authorization, controlled access, no billing requirement |
| Internal Release | Basic team and role management, usage tracking, internal monitoring |
| Customer Pilot | Onboarding, invitations, roles, permissions, quotas, controlled AI and channel use, support |
| Commercial Production | Complete team management, billing, usage accounting, quotas, cost controls, monitoring, audit, privacy, retention |

Still open:

- Security: missing Lucy permissions; Instagram publish approval gap; push ignores `SEND_MODE`; legacy email send-state path; Lucy Studio HTTP role gap; employee UI mismatch.
- Persistence: no Lucy conversation store; Email Studio singleton; sessionStorage handoff.
- Providers: no E4 verification for live email, WhatsApp, Instagram, push, or paid generation.
- Baseline: checkout is still `feat/email-studio-persist-send` @ `5b911167`; latest `main` not verified; feature-branch work not reconciled; `db:seed` still fails; reel library runtime on `main` not opened.

None of these is resolved by this review package. Source: [TECHNICAL_BLOCKER_REGISTER.md](./TECHNICAL_BLOCKER_REGISTER.md).

## 9. Decisions the founder must approve

1. Accept the 00E master specification as the planning reference, or request changes.
   - Accept: later sprints use MASTER_SPEC.md.
   - Change: specification is revised before Sprint 01.
2. Confirm or reject each of OD-020 through OD-028.
   - Confirm: planning direction becomes founder-accepted.
   - Reject or amend: change control records the replacement.
3. Confirm the commercial release gates.
   - Confirm: billing stays a commercial-production requirement and does not block research.
   - Change: commercial timing is redefined.
4. Choose the Sprint 01 next step.
   - Authorize Sprint 01 research only.
   - Hold Sprint 01 and request specification changes.
5. Leave implementation unauthorized.
   - Implementation, baseline switching, provider tests, sends, and publishes remain closed until a later explicit authorization.

OD-026 still contains an open implementation choice: retire the legacy email path, or gate it. That choice can wait until dependency analysis, but Lucy must not use the path meanwhile.

## 10. Sprint 01 research scope and acceptance

Sprint 01 is not started. If authorized, it researches transferable principles from AI workspaces, creative tools, productivity products, and customer engagement platforms. It does not copy visuals, choose a design direction, or implement product changes.

Acceptance criteria if Sprint 01 is later authorized:

- Each named product category is investigated or the gap is disclosed.
- Findings cite screenshots or reliable sources.
- Unobserved competitor capabilities are marked unverified.
- Each finding becomes a principle to adopt, a pattern to reject, a later research question, or a non-applicable note.
- Findings do not change approved scope without change control.
- The research report is submitted for owner review.
- Sprint 02 does not start automatically.

Source: [SPRINT_01_RESEARCH_PLAN.md](./SPRINT_01_RESEARCH_PLAN.md).

## Pause

Founder review is required. Sprint 01 remains unstarted.
