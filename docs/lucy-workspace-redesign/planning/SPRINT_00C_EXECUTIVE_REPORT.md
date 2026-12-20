# Sprint 00C executive report

**Sprint:** 00C — Feature & Dependency Inventory
**Date:** 2026-12-20
**Status:** READY FOR OWNER REVIEW
**Next sprint:** 00D has not started.
**Implementation:** None. No application code, schema, route, public website, commit, or push.

Sprint 00B and Sprint 00B.1 are the accepted investigation baseline, subject to their documented verification limits. That acceptance does not certify unverified functionality, resolve security findings, or authorize production implementation.

## A. Executive summary

Messign already has a tenant-safe engage product and several separate Lucy and marketing surfaces. It does not yet have one durable Lucy workspace.

The canonical registry now lists 85 capabilities. Of those, 64 exist in some current form, 13 are missing, and 8 are proposed workspace capabilities. No channel is fully operational across generation, editing, persistence, preview, approval, scheduling, send, delivery, analytics, and recovery.

The critical path is tenant-safe access, permission and approval closure, durable conversations and artifacts, workspace isolation, then the Lucy shell and homepage. Existing operational panels should stay independently accessible while Lucy is added.

Recommended future baseline remains `main` @ `a14b8875`. That recommendation is not owner-verified as the implementation baseline. This sprint did not switch branches.

## B. Capability registry summary

Measured from [MASTER_CAPABILITY_REGISTRY.md](./MASTER_CAPABILITY_REGISTRY.md) after the registry was written.

| Family | Count |
|---|---|
| FOUNDATION | 10 |
| LUCY | 9 |
| CREATE | 12 |
| ENGAGE | 9 |
| MANAGE | 12 |
| AUTOMATE | 7 |
| UNDERSTAND | 8 |
| BRAND | 2 |
| PROJECT | 3 |
| SECURITY | 5 |
| PLATFORM | 8 |
| Total | 85 |

| Status | Count |
|---|---|
| verified | 15 |
| implemented-unverified | 19 |
| partial | 30 |
| missing | 13 |
| proposed | 8 |

| Priority | Count |
|---|---|
| P0 | 24 |
| P1 | 41 |
| P2 | 4 |
| P3 | 16 |

The Lucy tool registry lists 22 conceptual tools. It is not an API.

## C. Existing versus missing capabilities

Existing in some form: 64 capabilities with status verified, implemented-unverified, or partial.

Verified local behavior includes tenant isolation, login, surface routing, audit trail, consent, sending settings, tenant Lucy message tab visibility, Email Studio empty state and project list, customers, templates, journeys opened from the fixture, customer intelligence trail, and the public site and frozen Company-OS surfaces from 00B.

Missing: persistent Lucy conversations, image editing, video editing, inbox, direct messages, comments, Facebook publishing, automated replies, revenue attribution, growth opportunities, Lucy projects, parallel Lucy tasks, and billing.

Proposed: durable recovery, workspace isolation, adaptive shell, intelligent composer, Lucy homepage, Lucy tool orchestration, Lucy brand memory, and Lucy permissions.

Partial or unverified does not mean operational. Email campaigns, WhatsApp, push, Instagram publishing, image generation, and reel generation remain incomplete or provider-unverified.

## D. Recommended product priorities

P0 is the safe durable foundation: tenant isolation, persistence, isolation, permissions, approvals, send boundaries, and recovery.

P1 is the core experience built on that foundation: Lucy home and composer, existing editors, library, campaigns, journeys, brand, and operational panels.

P2 is proactive intelligence, engage performance, controlled autonomy, and guided onboarding.

P3 is expansion: inbox, social replies, image and video editing, live SMS, pop-ups, Facebook, revenue, billing, Dora, and frozen or out-of-scope surfaces.

These priorities do not replace [OWNER_DECISIONS.md](../OWNER_DECISIONS.md). Approved targets such as proactive intelligence and autonomy remain targets. They are sequenced after the prerequisites they need.

## E. Critical dependency path

1. Owner baseline decision.
2. Keep tenant Lucy on the engage boundary.
3. Close permission, approval, and send-mode prerequisites before exposing matching Lucy actions.
4. Persist conversations, artifacts, and recovery.
5. Isolate workspace and editor state.
6. Build the adaptive shell.
7. Add Lucy homepage and composer.
8. Integrate existing capabilities.
9. Expand only after those prerequisites.

Detail: [CRITICAL_PATH_ANALYSIS.md](./CRITICAL_PATH_ANALYSIS.md) and [PRODUCT_DEPENDENCY_GRAPH.md](./PRODUCT_DEPENDENCY_GRAPH.md).

## F. Parallel development opportunities

After a later owner authorization, permission closure, persistence design, editor-isolation design, and retention of current operational panels can proceed in parallel. Inbox, live SMS, billing, and missing editors can be researched independently. None of that work is authorized by 00C.

## G. Proposed persistent workspace domain model

The conceptual model covers organization, user, workspace, conversation, message, project, task, artifact, artifact version, brand context, connected account, approval, execution, and audit event.

It supports multiple conversations, projects, parallel tasks, simultaneous editors, reuse, recovery, versions, approvals, and scheduled execution only if those records are server-owned. Browser state is not recovery. No schema was designed or migrated.

See [WORKSPACE_DOMAIN_MODEL.md](./WORKSPACE_DOMAIN_MODEL.md).

## H. Lucy tool architecture

Lucy tools are classified as READ, GENERATE, MODIFY_DRAFT, REQUEST_APPROVAL, SCHEDULE, or EXECUTE_EXTERNAL_ACTION.

Draft generation is separate from approval, scheduling, and send. Until a Lucy permission model exists, Lucy must not receive external-execution tools. Existing services can sit behind one Lucy identity without rewriting every backend.

See [LUCY_TOOL_CAPABILITY_REGISTRY.md](./LUCY_TOOL_CAPABILITY_REGISTRY.md).

## I. Editor reuse recommendations

- Email Studio: adapter reuse after the singleton store is scoped, initialization uses an artifact id, and sessionStorage handoff is replaced.
- Unlayer: moderate refactor, tenant access still missing, fullscreen preferred over a narrow split.
- Journey forms: direct reuse if approve and activate stay separate.
- Campaign forms: adapter only after a saved draft exists; the current wizard starts a send.
- Reel preview: adapter, not a video editor.
- Library, media, and analytics: direct reuse once tenant access exists.

See [EDITOR_REUSE_STRATEGY.md](./EDITOR_REUSE_STRATEGY.md).

## J. Panel consolidation recommendations

Keep customers, templates, journeys, website, settings, calendar, admin, and the public site independently reachable. Improve Email Studio, library, brand, campaigns, and segments. Merge the two Lucy Studio labels later into one Lucy entry without deleting routes now. Hide Dora from tenants. Build Projects, Insights, and later Inbox.

The provisional navigation is a reasonable grouping, with cautions: Projects does not exist yet, Social is thin, and Insights is not yet a tenant home. Sidebar design is not final.

See [PANEL_CONSOLIDATION_STRATEGY.md](./PANEL_CONSOLIDATION_STRATEGY.md).

## K. Security and approval prerequisites

Before Lucy exposes a tenant action, the matching control must exist:

- Organization membership and tenant boundary.
- Role checks that match the UI.
- Connected-account ownership without exposing secrets.
- Separate draft, approval, schedule, and execute permissions.
- Audit logging.
- Instagram publish must require approval if Lucy can publish.
- Push needs an owner send-mode decision.
- Legacy marketing email send must stay unreachable to tenants and must not become a Lucy path while it ignores `SEND_MODE`.
- Email Studio role width needs an owner decision.
- Lucy Studio HTTP role gap remains a platform finding.

External execution stays blocked where safeguards are missing. No policy was changed.

See [PERMISSION_AND_APPROVAL_MATRIX.md](./PERMISSION_AND_APPROVAL_MATRIX.md).

## L. Proposed incremental delivery strategy

Layer 1 safe foundation, Layer 2 Lucy core, Layer 3 existing capability integration, Layer 4 expansion, Layer 5 intelligence and autonomy. These layers map onto Sprints 00D through 14. They do not replace that roadmap.

A frontend feature cannot be released before its technical prerequisite.

See [PRODUCT_RELEASE_SLICING.md](./PRODUCT_RELEASE_SLICING.md).

## M. Decisions requiring owner approval

1. Accept or replace `main` @ `a14b8875` as the future development baseline.
2. Accept this registry as the 00D scope input, or change priorities.
3. Confirm Option C remains the investigation recommendation, still not an approved technical decision.
4. Decide whether web push must honor `SEND_MODE`.
5. Decide whether Email Studio generate and template publish require admin.
6. Decide whether Instagram direct publish must require approved status before any Lucy publish action.
7. Decide whether legacy marketing email send is retired or brought under the send gate.
8. Decide whether the provisional navigation may proceed to Sprint 00D as a starting point.
9. Decide whether missing P3 capabilities stay out of the first release.

## N. Remaining blockers and verification limitations

- Recommended baseline: `main` @ `a14b8875`. Not owner-verified. This checkout remains `feat/email-studio-persist-send` @ `5b911167`.
- Tenant runtime verification was completed in 00B.1 on an isolated local tenant, with limits: no paid generation, no live send, no publish.
- Visual evidence: 23 PNGs in `evidence/sprint-00b/`, 53 PNGs in `evidence/sprint-00b-1/`.
- External integrations remain unverified at E4: SES, WhatsApp, Instagram, Fal, Web Push, Unlayer cloud, and live credentials.
- `db:seed` still fails because the user insert omits `tenant_id`.
- Reel library on `main` was not opened in a browser.
- 00B.1 acceptance does not resolve these limitations.
- Missing evidence prevents treating unverified channels as operational. It does not prevent owner review of this inventory. Final scope approval in 00D should keep those limits explicit.

Carry-forward findings remain open: missing Lucy persistence; multiple Lucy implementations; marketing Lucy limited to the platform org; Lucy Studio HTTP role gap; Instagram approval gap; calendar approval present; legacy email send ignores `SEND_MODE` with no provider call found and no tenant reachability; push send-mode assessment still required; Email Studio singleton state; sessionStorage handoff; tenant Lucy Studio tab is the message composer; Unlayer moderate refactor; seed failure.

These are recorded as architectural or safeguard gaps. They are not silently converted into confirmed exploitable vulnerabilities.

## O. Complete change declaration

Created:

- `docs/lucy-workspace-redesign/planning/MASTER_CAPABILITY_REGISTRY.md`
- `docs/lucy-workspace-redesign/planning/LUCY_TOOL_CAPABILITY_REGISTRY.md`
- `docs/lucy-workspace-redesign/planning/CAPABILITY_PRIORITY_MATRIX.md`
- `docs/lucy-workspace-redesign/planning/PRODUCT_DEPENDENCY_GRAPH.md`
- `docs/lucy-workspace-redesign/planning/CRITICAL_PATH_ANALYSIS.md`
- `docs/lucy-workspace-redesign/planning/WORKSPACE_DOMAIN_MODEL.md`
- `docs/lucy-workspace-redesign/planning/ADAPTIVE_WORKSPACE_MAPPING.md`
- `docs/lucy-workspace-redesign/planning/EDITOR_REUSE_STRATEGY.md`
- `docs/lucy-workspace-redesign/planning/PANEL_CONSOLIDATION_STRATEGY.md`
- `docs/lucy-workspace-redesign/planning/CHANNEL_EXECUTION_MATRIX.md`
- `docs/lucy-workspace-redesign/planning/PERMISSION_AND_APPROVAL_MATRIX.md`
- `docs/lucy-workspace-redesign/planning/PRODUCT_RELEASE_SLICING.md`
- `docs/lucy-workspace-redesign/planning/SPRINT_00C_EXECUTIVE_REPORT.md`

Updated:

- `PRODUCT_INVENTORY.md`
- `MASTER_SPEC.md`
- `MASTER_ROADMAP.md`
- `TECHNICAL_DECISIONS.md`
- `ACCEPTANCE_CRITERIA.md`
- `PROGRESS.md`

Unchanged: application code, database schemas, routes, public website, owner decisions, and prior audit evidence.

## Document index

| Document | Role |
|---|---|
| [MASTER_CAPABILITY_REGISTRY.md](./MASTER_CAPABILITY_REGISTRY.md) | Canonical capability list |
| [LUCY_TOOL_CAPABILITY_REGISTRY.md](./LUCY_TOOL_CAPABILITY_REGISTRY.md) | Conceptual Lucy tools |
| [CAPABILITY_PRIORITY_MATRIX.md](./CAPABILITY_PRIORITY_MATRIX.md) | P0–P3 |
| [PRODUCT_DEPENDENCY_GRAPH.md](./PRODUCT_DEPENDENCY_GRAPH.md) | Dependencies |
| [CRITICAL_PATH_ANALYSIS.md](./CRITICAL_PATH_ANALYSIS.md) | Critical path and parallel work |
| [WORKSPACE_DOMAIN_MODEL.md](./WORKSPACE_DOMAIN_MODEL.md) | Conceptual domain model |
| [ADAPTIVE_WORKSPACE_MAPPING.md](./ADAPTIVE_WORKSPACE_MAPPING.md) | Workspace modes |
| [EDITOR_REUSE_STRATEGY.md](./EDITOR_REUSE_STRATEGY.md) | Editor reuse |
| [PANEL_CONSOLIDATION_STRATEGY.md](./PANEL_CONSOLIDATION_STRATEGY.md) | Panel placement |
| [CHANNEL_EXECUTION_MATRIX.md](./CHANNEL_EXECUTION_MATRIX.md) | Channel stages |
| [PERMISSION_AND_APPROVAL_MATRIX.md](./PERMISSION_AND_APPROVAL_MATRIX.md) | Permissions and approvals |
| [PRODUCT_RELEASE_SLICING.md](./PRODUCT_RELEASE_SLICING.md) | Delivery layers |
| [SPRINT_00C_EXECUTIVE_REPORT.md](./SPRINT_00C_EXECUTIVE_REPORT.md) | This report |

## Acceptance

Sprint 00C is ready for owner review. Sprint 00D has not started.
