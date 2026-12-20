# Product capability contracts

**Sprint:** 00D
**Status:** Product contracts for UX and engineering planning. Not API specifications.
**Registry:** [MASTER_CAPABILITY_REGISTRY.md](./MASTER_CAPABILITY_REGISTRY.md)

Every registry capability is represented. Major capabilities have a full contract. Supporting capabilities have a compact contract with the same required fields.

Release eligibility uses [CAPABILITY_PRIORITY_MATRIX.md](./CAPABILITY_PRIORITY_MATRIX.md). Unverified behavior stays unverified.

## Major contracts

### LUCY-005 Persistent conversations

- User objective: Continue a Lucy thread after refresh or login.
- Target user: Any authorized Engage user.
- Problem: Current Lucy turns are not a durable tenant conversation.
- Entry: Lucy homepage and conversation history.
- Behavior: Each thread has an identity, ordered messages, and tenant ownership.
- Input: User message, workspace context.
- Output: Stored conversation and reply.
- Artifact: Conversation and messages.
- Persistence: Server-owned. Browser memory is not sufficient.
- Editing: User can continue, rename, or archive according to permission.
- Permission: Conversation owner and permitted roles in the same tenant.
- Approval: None for conversation storage.
- Recovery: Reload by conversation id.
- Existing: Missing for Lucy.
- Improvement: Build tenant-safe persistence. Do not reuse Dora history writes.
- Dependencies: FOUNDATION-001, FOUNDATION-008.
- Acceptance: A saved thread reopens after refresh and after a new login, and another tenant cannot read it.
- Release: foundation.

### LUCY-007 Lucy homepage

- User objective: Start and resume work from Lucy.
- Target user: Signed-in Engage user.
- Problem: Tenant home is the customer hub; platform home is the Company-OS dashboard.
- Entry: Authenticated home.
- Behavior: Show current work, recommendations the user may see, and a composer.
- Input: Session, open projects, permitted insights.
- Output: Entry into a conversation, project, or operational interface.
- Artifact: None required to open the home.
- Persistence: Home state recovers open work from server records.
- Editing: Not an editor.
- Permission: Role-aware content.
- Approval: None.
- Recovery: Refresh returns the same home and unfinished work links.
- Existing: Proposed.
- Improvement: Replace the tenant customer-hub landing without removing customer access.
- Dependencies: LUCY-001, LUCY-005, FOUNDATION-010.
- Acceptance: A tenant lands on Lucy and can resume a saved project.
- Release: core.

### CREATE-002 Image editing

- User objective: Change a generated or uploaded image without starting over.
- Target user: Content creator, designer, marketing manager.
- Problem: Only regeneration exists.
- Entry: Lucy, Creative Canvas, Library.
- Behavior: Edit creates a new version and keeps the prior version.
- Input: Artifact id, edit instruction or manual edit.
- Output: New image version.
- Artifact: Image.
- Persistence: Versioned artifact.
- Editing: Conversational and manual.
- Permission: Edit permission. Admin is not required for ordinary editing.
- Approval: Required only before external publish.
- Recovery: Restore the previous version.
- Existing: Missing.
- Improvement: Build a professional editor.
- Dependencies: CREATE-001, PROJECT-003.
- Acceptance: An edit saves a new version and the original remains recoverable.
- Release: expansion. Strategic priority remains P1.

### CREATE-004 Video editing

- User objective: Edit a Reel timeline.
- Target user: Content creator, social media manager.
- Problem: Preview and generation exist; timeline editing does not.
- Entry: Lucy, Video Workspace, Library.
- Behavior: Timeline edits create a new version.
- Input: Reel artifact, edit actions.
- Output: New video version.
- Artifact: Video.
- Persistence: Versioned artifact and job status.
- Editing: Conversational and manual timeline editing.
- Permission: Edit permission.
- Approval: Required before publish.
- Recovery: Reopen the last saved version and failed job.
- Existing: Missing.
- Improvement: Build a timeline editor. Reel preview is not that editor.
- Dependencies: CREATE-003, CREATE-009.
- Acceptance: A saved timeline edit reopens and the prior version remains.
- Release: expansion.

### CREATE-005 AI Email Studio

- User objective: Generate and revise email HTML.
- Target user: Marketing manager, content creator.
- Problem: Studio works as a page, but state is a singleton and handoff uses sessionStorage.
- Entry: Independent Email Studio route, later Lucy Content Editor.
- Behavior: Open by project id, generate, revise, save versions.
- Input: Brief, brand context, project id.
- Output: Email project and generation.
- Artifact: Email.
- Persistence: Existing project and generation records.
- Editing: AI revise and visual review.
- Permission: OD-024 operation-specific rights. Ordinary generation does not require admin.
- Approval: Template publish and campaign execution are separate operations.
- Recovery: Reload project by id. Do not depend on sessionStorage.
- Existing: Verified empty studio and project list. Generation unverified in 00B.1.
- Improvement: Scope store per workspace; replace handoff.
- Dependencies: FOUNDATION-009, PROJECT-003.
- Acceptance: Two workspaces can edit different projects without sharing state, and refresh restores the open project.
- Release: blocked until isolation is verified.

### ENGAGE-001 Email campaigns

- User objective: Prepare and, when authorized, send an email campaign.
- Target user: Marketing manager, CRM manager.
- Problem: Campaign UI can start a send; a saved Lucy draft is missing. Live SES is unverified.
- Entry: Campaigns interface and Lucy Campaign Workspace.
- Behavior: Draft, preview, select audience, check consent, approve, schedule or execute.
- Input: Template, segment, campaign name.
- Output: Campaign draft, then execution record if sent.
- Artifact: Campaign.
- Persistence: Draft must survive refresh before send.
- Editing: Draft fields remain editable until approval.
- Permission: Separate prepare, approve, schedule, and execute rights.
- Approval: Required before execution.
- Recovery: Failed send shows the decision and can be retried only with idempotency.
- Existing: Partial. Empty campaigns tab verified. Send not clicked.
- Improvement: Draft persistence and approval before send.
- Dependencies: MANAGE-009, AUTOMATE-002, FOUNDATION-004, ENGAGE-007.
- Acceptance: A draft can be saved and reopened, and send is refused without approval and gate passage.
- Release: blocked for Lucy execution until those controls exist. Live delivery remains unverified.

### ENGAGE-002 SMS

- User objective: Prepare and send SMS under consent and legal readiness.
- Target user: CRM manager, marketing manager.
- Problem: Gate and mock exist. No live SMS adapter.
- Entry: Campaigns and Lucy.
- Behavior: Same campaign stages as email, on a live adapter.
- Input: SMS draft, audience, consent.
- Output: SMS campaign and delivery state.
- Artifact: SMS draft and campaign.
- Persistence: Draft and send record.
- Editing: Draft editor.
- Permission: Prepare versus execute.
- Approval: Required before send.
- Recovery: Show provider failure and retry rules.
- Existing: Partial mock path.
- Improvement: Live adapter, readiness, and tenant UI.
- Dependencies: FOUNDATION-004, ENGAGE-007.
- Acceptance: A consented send is attempted only through the gate, and delivery state is stored.
- Release: expansion. Strategic priority P1. Not operational today.

### ENGAGE-004 Web push

- User objective: Send a website push campaign safely.
- Target user: E-commerce manager, marketing manager.
- Problem: Push checks consent and ignores `SEND_MODE`.
- Entry: Website operations and later Lucy.
- Behavior: Draft, audience, consent, approval, then gated execution.
- Input: Push copy, installation, audience.
- Output: Push campaign and send record.
- Artifact: Push draft.
- Persistence: Campaign and send rows.
- Editing: Draft before approval.
- Permission: Admin or explicit execute permission.
- Approval: Required before Lucy execution.
- Recovery: Failed push remains visible.
- Existing: Implemented, live send unverified, no fixture installation.
- Improvement: OD-023 centralized controls before Lucy execution.
- Dependencies: MANAGE-010, FOUNDATION-004.
- Acceptance: Lucy cannot execute push while send-mode, approval, consent, or audit is missing.
- Release: blocked.

### ENGAGE-005 Pop-ups

- User objective: Create and show a website pop-up.
- Target user: E-commerce manager, designer.
- Problem: Legacy marketing popup API exists. Tenants have no engage popup product.
- Entry: Website operations, Library, Lucy.
- Behavior: Draft, preview, approve, publish to the tenant site.
- Input: Copy, design, site installation.
- Output: Pop-up artifact.
- Artifact: Pop-up.
- Persistence: Tenant-owned draft and published version.
- Editing: Visual and copy editing.
- Permission: Edit versus publish.
- Approval: Required before publish.
- Recovery: Restore prior version.
- Existing: Partial legacy path.
- Improvement: Tenant-safe popup product.
- Dependencies: MANAGE-010, FOUNDATION-001.
- Acceptance: A tenant can save, preview, and recover a pop-up draft without using the platform marketing API.
- Release: expansion.

### MANAGE-006 Unified inbox

- User objective: Review customer conversations in one place.
- Target user: Social media manager, CRM manager.
- Problem: No inbox product exists.
- Entry: Social, independent inbox, Lucy.
- Behavior: List threads, open a thread, prepare a reply.
- Input: Connected accounts, filters.
- Output: Thread view and reply draft.
- Artifact: Inbox thread and reply draft.
- Persistence: Threads and drafts.
- Editing: Reply draft editing.
- Permission: Read versus reply.
- Approval: Required before send, unless a later autonomy grant says otherwise.
- Recovery: Reopen the thread and unsent draft.
- Existing: Missing.
- Improvement: Build inbox after connections and permissions.
- Dependencies: MANAGE-001, MANAGE-005, SECURITY-004.
- Acceptance: A saved reply draft reopens, and send is refused without permission.
- Release: expansion. Strategic priority P1.

### AUTOMATE-001 Journeys

- User objective: Build a customer journey and activate it only after approval.
- Target user: CRM manager, marketing manager.
- Problem: Journey builder exists. Activation was not clicked in the audit.
- Entry: Journeys interface and Lucy Automation Builder.
- Behavior: Save draft version, approve, then activate.
- Input: Steps, templates, triggers.
- Output: Journey version.
- Artifact: Journey.
- Persistence: Existing journey versions.
- Editing: Form editing, later Lucy-prepared draft.
- Permission: Admin write today; future operation-specific rights.
- Approval: AUTOMATE-007 before activation.
- Recovery: Reopen the saved version.
- Existing: Verified open of fixture journey.
- Improvement: Keep approve and activate separate. Add monitoring.
- Dependencies: MANAGE-009, ENGAGE-007.
- Acceptance: A draft can be saved without activation, and activation requires approval.
- Release: integration.

### BRAND-001 Brand and product truth

- User objective: Maintain confirmed brand and product facts.
- Target user: Business owner, marketing manager, designer.
- Problem: Brand profiles exist on the platform shop. Tenants cannot open that page.
- Entry: Brand Hub, independently and from Lucy.
- Behavior: Store logo, colors, tone, guidelines, and product facts as confirmed records.
- Input: User-provided brand facts.
- Output: Brand profile.
- Artifact: Brand record.
- Persistence: Tenant-owned brand records.
- Editing: Direct Brand Hub editing.
- Permission: Brand edit role.
- Approval: Guidelines become approved only when a user confirms them.
- Recovery: Reload the saved profile.
- Existing: Partial. Platform shop screen seen. Tenant URL shows the hub.
- Improvement: Tenant Brand Hub. Do not treat inferred suggestions as confirmed facts.
- Dependencies: FOUNDATION-001.
- Acceptance: A tenant can save and reopen brand facts, and another tenant cannot read them.
- Release: blocked until tenant access exists.

### PROJECT-001 Lucy projects

- User objective: Organize conversations and artifacts as ongoing work.
- Target user: Any Engage user.
- Problem: Offers, email projects, and campaigns are separate. Lucy projects do not exist.
- Entry: Projects, Lucy, Library.
- Behavior: A project groups conversations, tasks, and artifacts.
- Input: Name, linked work.
- Output: Project record.
- Artifact: Project.
- Persistence: Server-owned project identity.
- Editing: Rename, add, archive.
- Permission: Tenant and project access.
- Approval: None for project creation.
- Recovery: Reopen the project and its unfinished tasks.
- Existing: Missing as Lucy projects.
- Improvement: Hybrid conversation and project organization.
- Dependencies: LUCY-005, PROJECT-003.
- Acceptance: An unfinished project reopens with its artifacts after login.
- Release: core.

### SECURITY-004 Lucy permissions

- User objective: Know what Lucy may read, draft, approve, schedule, or execute.
- Target user: Organization administrator, every Lucy user.
- Problem: No Lucy-specific permission model exists.
- Entry: Settings, and every Lucy action.
- Behavior: Each Lucy action checks membership, role, operation, and approval state.
- Input: User, action, artifact.
- Output: Allow or refuse, with audit.
- Artifact: Permission decision.
- Persistence: Role and grant records.
- Editing: Admin changes grants.
- Permission: Least privilege, OD-024.
- Approval: External actions require approval unless a later autonomy grant exists.
- Recovery: Refused actions leave drafts intact.
- Existing: Proposed.
- Improvement: Define the model before Lucy tools execute.
- Dependencies: SECURITY-001, SECURITY-002.
- Acceptance: Lucy cannot send, publish, or push without the matching permission and approval.
- Release: foundation.

### PLATFORM-005 Billing

- User objective: Understand plan, usage, and charges.
- Target user: Business owner, organization administrator.
- Problem: No billing UI was found.
- Entry: Settings.
- Behavior: Show subscription, usage, quotas, and invoices when commercial launch requires them.
- Input: Organization billing account.
- Output: Billing state.
- Artifact: Usage and invoice records.
- Persistence: Durable billing records.
- Editing: Admin billing changes.
- Permission: Billing admin.
- Approval: Plan changes require authorized admin action.
- Recovery: Failed payment state is visible.
- Existing: Missing.
- Improvement: Build for commercial production. Not required to prove a technical preview.
- Dependencies: FOUNDATION-001, FOUNDATION-006.
- Acceptance: A commercial tenant can see usage and plan state. A preview environment may omit charging only if that limit is explicit.
- Release: commercial.

## Compact contracts for remaining capabilities

| ID | Objective | User | Behavior | Persistence | Permission | Approval | Existing | Release |
|---|---|---|---|---|---|---|---|---|
| FOUNDATION-001 | Keep tenant data separate | All users | Session org is the only authority | Org and tenant rows | Membership | None | verified | foundation |
| FOUNDATION-002 | Sign in and restore session | All users | JWT and refresh cookie | Auth records | Credentials | None | verified | foundation |
| FOUNDATION-003 | Show the correct surface | All users | Engage tenants stay on engage routes | Org product | Session | None | verified | foundation |
| FOUNDATION-004 | Decide if a message may leave | Admin | Gate records allow or block | Send decisions | Execute right | Before send | implemented-unverified | foundation |
| FOUNDATION-005 | Record changes | Admin, auditor | Append audit events | Audit log | Tenant read | None | verified | foundation |
| FOUNDATION-006 | Meter AI use | All Lucy users | Budget check before model calls | Budget rows | Tenant | None | implemented-unverified | foundation |
| FOUNDATION-007 | Reproduce local seed | Developers | Fresh seed succeeds | Local only | Local | None | partial | foundation |
| FOUNDATION-008 | Recover important work | All users | Reopen conversations, tasks, artifacts | Server records | Owner | None | proposed | foundation |
| FOUNDATION-009 | Keep workspaces independent | All users | No shared mutable editor state | Workspace identity | Owner | None | proposed | foundation |
| FOUNDATION-010 | Host the right editor | All users | Switch modes without losing context | Workspace context | Role | None | proposed | core |
| LUCY-001 | One Lucy identity | All users | One Lucy, separate services allowed | Shared conversation later | Varies | None | partial | core |
| LUCY-002 | Platform creative brief | Platform marketing user | Clarify and draft | Content after commit | Marketing auth | Before publish | implemented-unverified | integration |
| LUCY-003 | Draft channel copy | Engage admin today | Turn and revise copy | None today | Admin today | None for draft | verified UI | integration |
| LUCY-004 | Keep Dora isolated | Platform only | Do not expose to tenants | Dora sessions | Company-OS | None | partial | preserve |
| LUCY-006 | Understand the current task | All Lucy users | Composer uses workspace context | Conversation | Lucy user | None | proposed | core |
| LUCY-008 | Clarify and dictate | All Lucy users | Few questions; voice input | Conversation | Lucy user | None | implemented-unverified | core |
| LUCY-009 | Call approved tools | Lucy user | Tools follow execution class | Task and artifact | SECURITY-004 | By class | proposed | foundation |
| CREATE-001 | Generate a still | Creator | Draft image artifact | Versioned image | Generate right | Before publish | implemented-unverified | integration |
| CREATE-003 | Generate a reel | Creator, admin generate today | Job and preview | Reel job | Generate right | Before publish | implemented-unverified | integration |
| CREATE-006 | Visually edit a design | Designer | Fullscreen Unlayer where needed | Design JSON and HTML | Edit right | Before publish | partial | blocked |
| CREATE-007 | Draft an Instagram post | Social manager | Caption and media draft | Content artifact | Draft right | Before publish | implemented-unverified | integration |
| CREATE-008 | Draft a Story | Social manager | Story draft | Content artifact | Draft right | Before publish | implemented-unverified | integration |
| CREATE-009 | Draft a Reel package | Social manager | Storyboard, cover, optional MP4 | Content and reel job | Draft right | Before publish | partial | integration |
| CREATE-010 | Draft marketing copy | Creator | Channel copy draft | Saved copy | Draft right | Before use in send | implemented-unverified | integration |
| CREATE-011 | Produce a launch set | Marketing manager | One project, several artifacts | Project artifacts | Draft right | Per channel | partial | core |
| CREATE-012 | Reopen saved reels | Creator | Library of saved reels | Reel jobs | Tenant user | None | implemented-unverified | integration |
| ENGAGE-003 | WhatsApp campaign | Marketing manager | Approved template to audience | Campaign and messages | Execute right | Template and campaign | implemented-unverified | blocked |
| ENGAGE-006 | Transactional journey message | CRM manager | Send only under journey rules | Messages | Active approved journey | Journey approval | partial | integration |
| ENGAGE-007 | Honor consent | All operators | Block non-consented marketing | Consents | Tenant | None | verified | foundation |
| ENGAGE-008 | Control sending readiness | Admin | Tenant switch and readiness | Settings | Admin | None | verified | foundation |
| ENGAGE-009 | Legacy email send-state | Platform marketing | Must not enter Lucy execution | Legacy campaign row | Marketing auth | OD-026 | partial | blocked |
| ENGAGE-010 | Schedule a campaign | Marketing manager | Save a future execution | Schedule record | Schedule right | Before schedule | missing | blocked |
| ENGAGE-011 | See delivery state | Operator | Show sent, failed, delivered | Message events | Read right | None | partial | integration |
| MANAGE-001 | Find and inspect customers | CRM user | Search and open trail | Profiles | Read right | None | verified | integration |
| MANAGE-002 | Reopen content | Creator | Library of artifacts | Content rows | Read right | None | partial | blocked |
| MANAGE-003 | Plan the calendar | Social manager | Schedule approved content | Calendar rows | Schedule right | Before publish | partial | blocked |
| MANAGE-004 | Publish Instagram | Social manager | Publish only after approval | Content and publish record | OD-025 | Required | implemented-unverified | blocked |
| MANAGE-005 | Connect social accounts | Admin | Connect without exposing secrets | Connection | Admin | None | partial | integration |
| MANAGE-007 | Reply to DMs | Social manager | Draft and send replies | Thread | Reply right | Before send | missing | expansion |
| MANAGE-008 | Manage comments | Social manager | Review and reply to comments | Comment records | Moderate right | Before public reply | missing | expansion |
| MANAGE-009 | Keep templates | Marketing manager | Versioned templates | Templates | Manage right | WhatsApp template approval | verified | integration |
| MANAGE-010 | Operate website install | Admin | Install SDK and inspect visitors | Installations | Admin | None | partial | integration |
| MANAGE-011 | Publish to Facebook | Social manager | Facebook publish after approval | Future records | Publish right | Required | missing | expansion |
| MANAGE-012 | Approve AI copy | Admin | Approve copy into a template version | Copy drafts | Admin | Is the approval | implemented-unverified | integration |
| AUTOMATE-002 | Define a segment | CRM manager | Save segment rules | Segment versions | Write right | None for draft | partial | integration |
| AUTOMATE-003 | Trigger journeys | CRM manager | Start from event or date | Events | Admin | Journey approval | implemented-unverified | integration |
| AUTOMATE-004 | Auto-reply | Social manager | Reply only within grant | Reply records | Autonomy grant | Configurable | missing | intelligence |
| AUTOMATE-005 | Automate campaigns | Marketing manager | Keep human start unless granted | Campaigns, journeys | Execute right | Required | partial | integration |
| AUTOMATE-006 | Controlled autonomy | Admin | Lucy acts only inside grant | Grants, audit | Explicit grant | Required | partial | blocked |
| AUTOMATE-007 | Approve a journey | Admin | Approve version before activation | Journey versions | Approver | Is the approval | implemented-unverified | foundation |
| AUTOMATE-008 | Monitor automation | Operator | See status, cancel, retry | Task and journey status | Operator | None | partial | core |
| UNDERSTAND-001 | Understand a customer | CRM user | Read trail; do not invent facts | Profiles | Read right | None | verified | integration |
| UNDERSTAND-002 | Read campaign results | Marketing manager | Show metrics and limits | Events | Read right | None | partial | integration |
| UNDERSTAND-003 | Attribute revenue | Executive | Attribute only with commerce data | Future | Read right | None | missing | intelligence |
| UNDERSTAND-004 | Read social performance | Social manager | Tenant-safe social metrics | Future | Read right | None | partial | expansion |
| UNDERSTAND-005 | Read business performance | Executive | Engage performance, not frozen dashboard | Metrics | Read right | None | partial | intelligence |
| UNDERSTAND-006 | Find growth opportunities | Owner, executive | Opportunity with evidence | Recommendation | Read right | Before action | missing | intelligence |
| UNDERSTAND-007 | Recommend next actions | All Lucy users | Recommendation, not execution | Recommendation | Read right | Before action | partial | intelligence |
| UNDERSTAND-008 | Read website analytics | E-commerce manager | Visitor and event metrics | Installations, events | Admin | None | partial | integration |
| UNDERSTAND-009 | Predict only with data | Executive | Show uncertainty or withhold | Prediction record | Read right | Before action | missing | intelligence |
| BRAND-002 | Give Lucy brand memory | All Lucy users | Use approved brand context | Brand memory | Read right | User confirms learning | proposed | core |
| BRAND-003 | Correct brand information | Brand editor | Review, correct, remove | Brand records | Edit right | Confirm guidelines | partial | integration |
| PROJECT-002 | Run parallel tasks | All Lucy users | Independent task identity | Task records | Owner | None | missing | foundation |
| PROJECT-003 | Keep artifact versions | Creator | Immutable versions | Version rows | Edit right | None | partial | foundation |
| SECURITY-001 | Enforce roles | Admin | UI and API agree | Roles | Admin | None | partial | foundation |
| SECURITY-002 | Separate approval | Approver | Draft is not approval | Approval records | Approver | Is the approval | partial | foundation |
| SECURITY-003 | Use tenant accounts only | Admin | Secrets stay write-only | Channel accounts | Admin | None | implemented-unverified | foundation |
| SECURITY-005 | Keep personal data out of prompts | All Lucy users | Screen prompts | None | Lucy path | None | implemented-unverified | foundation |
| PLATFORM-001 | Enter the product | All users | Login | Auth | Credentials | None | verified | foundation |
| PLATFORM-002 | Manage settings | Admin | Independent settings | Settings | Admin | None | partial | integration |
| PLATFORM-003 | Platform admin | Platform admin | Keep platform admin | Admin tables | Admin | None | partial | preserve |
| PLATFORM-004 | Store channel credentials | Admin | Write-only secrets | Channel accounts | Admin | None | implemented-unverified | integration |
| PLATFORM-006 | Public marketing site | Public | Unchanged by this project | None | Public | None | verified | out-of-scope |
| PLATFORM-007 | Frozen Company-OS | Workspace user | Remain behind surface | Company-OS | Workspace | None | verified | preserve |
| PLATFORM-008 | Guided onboarding | New tenant user | AI-guided start | Onboarding state | User | None | partial | core |
| PLATFORM-009 | Manage the team | Org admin | Invite, disable, assign roles | Users, roles | Admin | None | missing | commercial |

## Shared contract rules

- Required input never includes another tenant’s identifier as authority.
- Expected output of a generate or edit action is a durable draft, not a send.
- Error recovery keeps the last saved version and shows the failure.
- Acceptance criteria above are future product criteria. They are not claims that the current product already meets them.
