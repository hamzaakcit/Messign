# Workspace domain model

**Sprint:** 00C
**Status:** Conceptual model only. No migration. No physical schema.

## Concepts

| Concept | Existing equivalent | Ownership | Lifecycle | Persistence expectation | Authorization | Recovery | Reusable infrastructure |
|---|---|---|---|---|---|---|---|
| Organization | `organizations` | Platform | Created, active, disabled | Durable | Tenant guard | Restore from database | Existing org tables |
| User | `reimbursement_users`, engage role | Organization | Invited, active, disabled | Durable | Role checks | Re-login | Existing auth |
| Workspace | None. Closest: browser tab and Email Studio page | User within organization | Open, background, closed | Must be durable if it holds unsaved work | Same user and tenant | Reopen by workspace id | None yet |
| Conversation | None for Lucy. Dora sessions are not tenant-safe | User and organization | Active, archived | Durable messages | Owner and permitted roles | Reload thread | Do not reuse Dora writes until tenant_id is fixed |
| Message | Lucy turn in memory; engage Lucy has no store | Conversation | Sent, failed | Durable | Conversation access | Reload | None for Lucy |
| Project | Offer parent, email project, engage campaign | Organization | Draft, active, archived | Durable | Tenant and role | Reopen | `marketing_content` parent, `ai_email_projects`, campaigns |
| Task | Email generation job, reel job | Project or conversation | Queued, running, failed, done, cancelled | Durable status | Tenant | Resume or show failure | BullMQ, pg-boss, reel jobs |
| Artifact | Content row, email HTML, template, reel, image | Project and organization | Draft, approved, published | Durable | Tenant | Reopen latest saved version | Existing content and template rows |
| Artifact version | Email generations, template versions, journey versions | Artifact | Immutable snapshot | Durable | Same as artifact | Restore a version | Existing version tables |
| Brand context | Brand profiles, Email Studio brand fields | Organization | Draft facts, approved facts | Durable | Brand readers and editors | Reload | Shop and brand APIs |
| Connected account | `engage.channel_accounts`, Instagram connection | Organization | Connected, revoked | Durable, secrets encrypted | Admin write; Lucy never reads secrets | Reconnect | Existing credential store |
| Approval | Journey approve, copy draft approve, content approve | Organization | Requested, approved, rejected | Durable | Approver role | Show decision | Existing approval routes |
| Execution | Send decision, publish attempt, campaign start | Organization | Blocked, queued, sent, failed | Durable | Execute permission plus gate | Retry only with idempotency | Send gate, publish routes |
| Audit event | `engage.audit_log` | Organization | Append-only | Durable | Tenant read | Immutable | Existing audit log |

## Relationships

- An organization has users, brand context, connected accounts, projects, and audit events.
- A user may own several workspaces.
- A workspace points at one conversation and at most one active editor artifact.
- A conversation may belong to a project.
- A project contains tasks and artifacts.
- An artifact has versions.
- An approval refers to one artifact version or journey version.
- An execution refers to an approval when the action is external.
- A task writes audit events and may create an artifact version.

## Required behaviors

| Need | How the model supports it |
|---|---|
| Multiple conversations | Each conversation has its own id and message list |
| Multiple projects | Projects are organization-owned and independent of the open workspace |
| Parallel tasks | Tasks have their own ids and status; they do not share editor state |
| Simultaneous editors | Each workspace owns its editor state; artifacts are saved by id |
| Content reuse | Artifacts can be referenced by more than one project without copying mutable editor state |
| Cross-session recovery | Workspace, conversation, task, and artifact ids are server-owned |
| Version history | Versions are immutable snapshots |
| User approvals | Approval is a separate record from the draft |
| Scheduled execution | A schedule references an approved artifact and waits for execution controls |

## What must not be assumed

- Email Studio projects are not Lucy projects.
- `marketing_content` is not tenant-reachable today.
- Browser state, including `sessionStorage`, is not recovery.
- This model does not approve a table design.
