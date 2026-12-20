# Sprint 02 experience architecture

**Date:** 2026-12-20
**Status:** Ready for owner review. Product architecture only. Not a schema, navigation design, or implementation.
**Inputs:** [MASTER_SPEC.md](../MASTER_SPEC.md), audits, [MASTER_CAPABILITY_REGISTRY.md](./MASTER_CAPABILITY_REGISTRY.md), [CORE_USER_JOURNEYS.md](./CORE_USER_JOURNEYS.md), Sprint 01 research, [TECHNICAL_BLOCKER_REGISTER.md](./TECHNICAL_BLOCKER_REGISTER.md).
**Flows:** [SPRINT_02_FLOWS.md](./SPRINT_02_FLOWS.md)
**Owner report:** [SPRINT_02_EXECUTIVE_REPORT.md](./SPRINT_02_EXECUTIVE_REPORT.md)

Sprint 01 is accepted as a research baseline with documented evidence limits. That acceptance does not validate competitor behavior behind logins, and it is not a Messign user study.

## 1. Central relationship

Lucy is the primary way to start and resume work. The durable objects are the project, the task, the artifact, and the artifact version. Conversation is how Lucy and the user discuss those objects. Editors and operational interfaces open the same records. A professional can also open those records without a conversation.

```mermaid
flowchart LR
  Home[Lucy Home] --> Composer[Composer and conversation]
  Home --> Direct[Direct operational interface]
  Composer --> Task[Task]
  Task --> Artifact[Artifact and version]
  Artifact --> Editor[Editor or operational interface]
  Editor --> Artifact
  Artifact --> Review[Review and approval]
  Review --> Action[Authorized external action]
  Direct --> Artifact
  Project[Project] --> Task
  Project --> Artifact
  Composer --> Project
```

Current status: this relationship is target architecture. Lucy conversations, projects, parallel tasks, and the adaptive shell are missing or proposed. Email projects, journey versions, customer records, and the send gate exist in parts. See the capability matrix in section 10.

## 2. Product areas

These are product areas, not final sidebar items. OD-027 navigation stays provisional until Sprint 04.

| Area | Job | Shares records with | Independent access |
|---|---|---|---|
| Lucy Home | Start, resume, and see what needs the user | Projects, tasks, approvals, recommendations | Yes, as the authenticated home. Not live today. Tenant home is the customer hub. |
| Composer and conversation | State intent, clarify, attach context, discuss a draft | Conversation, project, task, artifact | Yes. A conversation is optional for direct edits. |
| Adaptive workspace | Open the editor or interface the task needs | Artifact id, conversation id | The editor can also open from Library, Campaigns, or Journeys. |
| Projects and content library | Find, resume, duplicate, and compare work | Artifacts, versions, tasks | Yes. Tenant library is missing today. Platform library is partial. |
| Customer engagement and automation | Customers, segments, campaigns, journeys, templates | Same engage records Lucy would open | Yes. Customers and journey open are verified within audit limits. |
| Social operations | Posts, calendar, connections, later inbox and comments | Content artifacts, connections | Yes, when the tenant surface exists. Inbox is missing. |
| Insights | Read results and explain limits | Campaign, journey, website metrics | Yes. Read-only. |
| Brand, connections, settings | Confirmed brand facts, channel status, send controls | Brand records, connection status, settings | Yes. Lucy sees status, never secrets. Tenant Brand Hub is missing. |

Lucy Home does not replace Customers, Journeys, Campaigns, Templates, Library, Calendar, Brand Hub, Connections, Insights, or Settings. Those interfaces keep their own entry. Lucy opens the same object by id.

## 3. Transitions

For every transition, unsaved changes require a save, discard, or stay decision. A failed load keeps the previous object visible and names the failure. Retry repeats the same task id. It does not create a second external action.

| Transition | User sees and controls | What stays linked | Unsaved changes | Loading, failure, recovery | Permission | Current status |
|---|---|---|---|---|---|---|
| Start a request | Composer, visible context, optional project | New or current conversation | None yet | Send failure keeps the typed request | Signed-in tenant user | Lucy composers exist and are not one persistent conversation. LUCY-005 missing. |
| Open a direct tool | The operational interface, no chat required | Record id. Conversation optional | Interface dirty state | Record reload by id | Role for that record | Customers, templates, journeys reachable. Tenant library, calendar, Brand Hub missing. |
| Attach context | Brand, project, channel, account status, removable chips or equivalent | Context ids on the conversation or project | Context change does not rewrite a saved artifact until the user applies it | Missing context is shown as missing | Read permission for that context | Brand memory proposed. Tenant brand surface missing. |
| Clarify | One question when a missing fact changes the result | Same conversation and task | Draft not started, or draft marked incomplete | User can skip only if the draft can proceed safely | Same as draft | LUCY-008 implemented-unverified. |
| Prepare a draft | Generating state, then the artifact | Task, artifact, conversation, project | Generation writes a version only after success | Failure keeps the prior version and offers retry on the same task | Draft permission. SECURITY-004 missing. | Channel-specific. Email generation not invoked in the audit. |
| Open editor | Editor for that artifact, conversation still recoverable | Artifact id, not sessionStorage | Dirty flag before leave | Reload artifact id | Edit permission | Email Studio exists with singleton and sessionStorage limits. B-08, B-09. |
| Manual or conversational edit | Same artifact, either control | New version on save | Unsaved until save | Save failure keeps local edits and says they are unsaved | Edit permission | Email versions partial. Lucy message drafts have no versions. |
| Return to Lucy | Conversation plus the saved artifact | Same ids | Prompt if dirty | If save failed, return is blocked or explicitly discards | Same user | Not implemented as one workspace. |
| Save, resume, duplicate, compare, recover | Artifact, versions, project | Project and artifact | Save creates or updates a version | Refresh reloads server records | Tenant and role | Email project reopen exists. Lucy resume missing. |
| Request review | Artifact version, audience or channel, readiness, missing controls | Approval record points at the version | Review uses the saved version | If readiness fails, review stays blocked with the reason | Request role | Approval flows partial. Instagram publish skips approved. |
| Schedule or execute | Explicit action, channel, account, consent, gate result | Approval, execution, audit | Execution uses the approved version | Duplicate submit is refused. Failure is visible and retryable only with idempotency | Executor role, approval, consent, gate | Gate implemented-unverified. Live send not exercised. Lucy execution not available. |

## 4. Trust and control states

A recommendation is not an external action. Generating is not approval. Approval is not send.

| State | Meaning | User can | Not the same as |
|---|---|---|---|
| Draft | Saved work with no external effect | Edit, duplicate, request review, discard | Approved or sent |
| Generating or processing | A task is running | Leave, see status, cancel if the task supports cancel | A finished artifact |
| Ready for review | A saved version is complete enough to inspect | Open review, edit, which returns it to draft | Approved |
| Approved | An authorized person accepted that version | Schedule or execute if other controls pass | Sent |
| Rejected | An authorized person declined that version | Revise, which creates a new review | Deleted |
| Scheduled | Approved work is set for a later time | Reschedule or cancel before execution starts | Sent |
| Sent, published, or activated | The external action was accepted by the execution path | Inspect the result. Recall is not assumed | Approved |
| Failed | The task or execution did not complete | See the reason, retry the same action id | Cancelled |
| Cancelled | The user or system stopped the task before completion | Start a new task if still needed | Failed |
| Paused | An automation or schedule is held | Resume or stop | Draft |

A later edit to an approved version returns that object to review. Braze official docs, read on 2026-12-20, say a saved change resets campaign approval statuses, and that approval is off by default. Messign should not copy that default. The architecture recommendation is that an external action requires approval of the version being executed. That is a product rule for later design, not a new founder decision.

Authorized automation, when it exists later, needs a named scope, a limit, an audit record, and a revoke control. AUTOMATE-006 is partial and P2. It stays unavailable until SECURITY-004, the send gate, consent, and audit are implemented and verified. Lucy must not show an automation as active before that.

Blocked actions show the reason: missing permission, missing approval, missing consent, disconnected account, send mode, quota, or capability not available. Unavailable is a visible state.

## 5. Context, memory, and personalization

| Context | User must be able to | Confirmed versus inferred | Current status |
|---|---|---|---|
| Organization and user | See which organization and role are active | Session facts are confirmed | Login and tenant isolation verified. |
| Brand | Inspect, correct, and remove brand facts Lucy uses | Confirmed facts stay distinct from suggestions | BRAND-001 partial, tenant Brand Hub missing. BRAND-002 proposed. BRAND-003 partial. |
| Project and conversation | See which project and conversation are open | User-selected project is confirmed | PROJECT-001 missing. LUCY-005 missing. |
| Channel and account | See channel and whether an account is connected | Connection status is confirmed. Channel inferred from the request stays editable | SECURITY-003 implemented-unverified. Secrets never shown to Lucy. |
| Role and permission | See why an action is unavailable | Role is confirmed | SECURITY-001 partial. SECURITY-004 proposed. |
| Assets and prior work | Open the asset Lucy used | Prior work is a record, not a hidden memory | Email projects exist. Tenant library missing. |
| Suggestions | Dismiss a suggestion. A suggestion does not execute | Suggestion is labeled as a suggestion | UNDERSTAND-007 partial and not tenant-safe. |

No automatic learning is specified. Personal data stays out of model prompts. SECURITY-005 is implemented-unverified.

## 6. Tasks, artifacts, and editors

Conceptual relationships, not a schema:

- A conversation may belong to one project and may discuss many artifacts.
- A project contains tasks and artifacts.
- A task produces or updates one artifact, or fails without replacing the last good version.
- An artifact has versions. Approval and execution refer to one version.
- A workspace is the user’s current view of one conversation and at most one active editor. A second workspace must not share editor state.

Parallel tasks: each task has its own status. Starting a second task does not cancel the first. PROJECT-002 is missing.

Two editing sessions: two artifacts, or two projects, need independent editor state. Email Studio’s module singleton violates this today. B-08.

Refresh and cross-session recovery: reopen by project, conversation, task, and artifact id. Email projects can be reopened from the project list. The Lucy handoff uses sessionStorage. B-09. Customer detail loses the open panel on refresh.

Cancellation and retry: cancel marks the task cancelled. Retry uses the same task id. A second click must not create a second send. Duplicate-action prevention is required before any Lucy execution.

Unlayer: tenant route currently shows the hub. Fullscreen is the expected width. CREATE-006 partial. B-10. Do not embed Unlayer in a narrow split until width is proven.

Reuse:

| Existing piece | Reuse | Adapter or dependency |
|---|---|---|
| Email Studio | Adapter | Scoped store, artifact id, replace sessionStorage |
| Journey form | Direct reuse | Keep save, approve, and activate separate |
| Campaign form | Adapter | Draft persistence before Lucy prepare. Today the form starts a send path. |
| Customer and template panels | Direct reuse | Same records Lucy opens |
| Reel preview | Adapter | Job id. Generation unverified and paid. |
| Unlayer | Later adapter | Tenant access and width |
| Content library | After tenant access | Tenant-safe API |
| Dora conversation tables | Do not reuse yet | tenant_id writes are unsafe |

## 7. Research gap closed in this sprint

Braze official documentation loaded in the browser on 2026-12-20. Evidence: [../evidence/sprint-02/](../evidence/sprint-02/).

Documented, not observed in the dashboard:

- Approval workflow is off by default for campaigns and Canvases.
- A permitted user approves each summary section before launch. Default section status is Pending Approval.
- A later saved change resets approval statuses.
- Campaign approval is not supported for API campaigns and Transactional Email campaigns.
- Operator inherits the logged-in user’s permissions.
- By default, Operator requires explicit approval before a change. Launching a campaign still requires confirmation even if auto-approve is on.

Architecture use: Messign can treat “prepare, then a separate confirmed launch” as a documented industry control. Messign should not adopt approval-off as the default. Dashboard behavior remains unverified.

Still open: logged-in competitor workspaces, mobile product UI, Messign user research, live provider sends.

## 8. Priority sequence

The Sprint 00–14 roadmap stays. This sequence orders research, design, and later implementation. It does not remove scope.

| Order | Work | Why this order | Readiness | Release note |
|---|---|---|---|---|
| 1 | Sprint 03–06 research, journeys, navigation, design system, visual directions | Architecture is not a validated experience | Sprint 02 maps relationships only | No production release |
| 2 | Safe workspace foundations: persistence, isolation, Lucy permissions, role alignment, send-gate exceptions | Resume, parallel work, and any execution depend on these | LUCY-005 missing. SECURITY-004 proposed. B-03, B-04, B-08, B-09 open | Required before pilot claims |
| 3 | Reuse existing capabilities: customers, journeys, templates, Email Studio, consent, settings | Highest current evidence | Several verified within audit limits | Reuse does not make generation or send verified |
| 4 | High-value missing creative and engagement: tenant library, email handoff, Instagram draft and approval-safe publish, campaign draft, journey prepare | Frequent tenant tasks | Partial or missing | Publish and send stay blocked until B-05, B-06, B-12 |
| 5 | Image editor, timeline editor, inbox, comments, live SMS, pop-ups | Approved vision, lower current readiness | Missing or partial | Later expansion. Not dropped |
| 6 | Insights depth, recommendations, controlled autonomy | Needs trustworthy data and permissions | Partial or missing. AUTOMATE-006 is P2 | Not before controls are verified |

P1 items are not equal. PROJECT-002, LUCY-006, LUCY-007, and BRAND-002 matter early because home, composer, and continuity depend on them. CREATE-002, CREATE-004, and MANAGE-006 remain approved and later.

## 9. Synchronization gates

- Research and labeled prototypes may continue. They must say they are prototypes.
- Production Lucy integration waits for conversation persistence, Lucy permissions, workspace isolation, and artifact-id handoff.
- Customer-facing send or publish waits for approval consistency, send-mode coverage, and authorized provider verification.
- Sprint 03 does not start until the owner reviews Sprint 02.
- OD-026 remains deferred. Lucy does not use the legacy marketing email send-state path.

## 10. Existing versus target

| Capability | Current | Target home |
|---|---|---|
| FOUNDATION-001 tenant isolation | Verified | Every area |
| FOUNDATION-002 authentication | Verified | Login, outside Lucy chrome |
| FOUNDATION-003 surface routing | Verified | Lucy Home entry without losing tenant routing |
| FOUNDATION-004 send gate | Implemented-unverified | Review and execution |
| FOUNDATION-005 audit | Verified | Execution and later Lucy actions |
| FOUNDATION-006 AI budget | Implemented-unverified | Composer and generation |
| FOUNDATION-007 seed | Partial | Development baseline, not a user area |
| FOUNDATION-008 recovery | Proposed | Projects, tasks, artifacts |
| FOUNDATION-009 isolation | Proposed | Adaptive workspace |
| FOUNDATION-010 shell | Proposed | Adaptive workspace |
| LUCY-001 one identity | Partial | Lucy Home and composer |
| LUCY-005 conversations | Missing | Composer and conversation |
| LUCY-009 tools | Proposed | Composer, behind permissions |
| ENGAGE-007 consent | Verified | Review and customer record |
| ENGAGE-008 sending settings | Verified | Settings, independent |
| ENGAGE-009 legacy email send | Partial | Out of Lucy execution until OD-026 |
| AUTOMATE-007 journey approval | Implemented-unverified | Journeys and review |
| PROJECT-003 versions | Partial | Artifacts |
| SECURITY-001 roles | Partial | Every action |
| SECURITY-002 approvals | Partial | Review |
| SECURITY-003 connected accounts | Implemented-unverified | Connections |
| SECURITY-004 Lucy permissions | Proposed | Every Lucy action |
| SECURITY-005 prompt privacy | Implemented-unverified | Composer |
| PLATFORM-001 login | Verified | Login |

Every current P0 capability has an architecture home above. Non-P0 capabilities keep the homes in [ADAPTIVE_WORKSPACE_MAPPING.md](./ADAPTIVE_WORKSPACE_MAPPING.md) and [OPERATIONAL_INTERFACE_SCOPE.md](./OPERATIONAL_INTERFACE_SCOPE.md).

## 11. Open questions

- On return, what should Lucy Home show first? Sprint 03.
- Which context chips are required before a draft? Sprint 03 and 08.
- Should a campaign approval reset after any edit, including a typo fix? Recommended yes for the executed version. Founder confirmation if this becomes a product rule.
- Can an employee request review while only an admin approves? Current roles are partial. SECURITY-001.
- Phone behavior for editor return. Evidence missing.
- Whether Unlayer or Email Studio HTML is the tenant email editor. Unresolved dependency, not decided here.

## 12. Founder input

No new product decision is required to accept this architecture as a planning map. Optional confirmations are listed in the executive report. Accepting Sprint 02 does not authorize implementation or Sprint 03.
