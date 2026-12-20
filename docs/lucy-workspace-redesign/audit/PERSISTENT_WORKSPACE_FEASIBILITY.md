# Persistent workspace feasibility

**Sprint:** 00B.1
**Evidence:** E1 schema and services, E3 schema inspection on the local databases. No migration was written or applied by this sprint beyond the throwaway tenant fixture’s own migrate.
**Prior notes:** [DATA_ARCHITECTURE.md](./DATA_ARCHITECTURE.md)

The names below are logical concepts. They are not approved table names.

## Concept map

| Concept | Existing equivalent | Partial equivalent | Missing | Ownership | Tenant isolation | Persistence | Lifecycle | Reuse | Future change |
|---|---|---|---|---|---|---|---|---|---|
| Conversation | None for Lucy | `dora_sessions` | Lucy thread identity, tenant-safe writes | Dora: user id. Lucy: none | Dora table has `tenant_id NOT NULL` and RLS, but the history writer omits tenant context and uses raw `query()` | Postgres | Dora prunes to 50 sessions per user | Low until writes are fixed | New conversation record on the engage tenant boundary |
| Message | None for Lucy | `dora_messages` | Lucy turn store | Via session | Same as Dora | Postgres | Cascades with session | Low | Store turns with conversation id and tenant id |
| Project | None for Lucy | Email Studio project; Company-OS `projects`; offer parent content | Hybrid Lucy project | Org / creator | Email projects use `organization_id` and engage RLS | Postgres | Email project status idle/queued/generating/ready/failed | Medium for email | Do not reuse Company-OS projects as Lucy projects without a tenant review |
| Task | Email Studio job; reel job; journey tick | BullMQ and pg-boss jobs | User-visible Lucy task list | Org on email/reel jobs | Engage tenant on those rows | Redis queue plus DB status | Email retries twice | Medium | Durable task row keyed by tenant, conversation, and artifact |
| Artifact | `marketing_content`; engage templates; email generation HTML | Tab-local Lucy message drafts | One artifact identity across channels | Org | Marketing uses org and tenant keys. Engage uses org. | Postgres and object storage | Content statuses; template versions | High for existing rows | Stable artifact id Lucy can reopen |
| Artifact version | `ai_email_generations.version_number`; journey versions; template versions | Content history in some studios | Versioning for Lucy message drafts and Studio chat | Parent row + org | Same as parent | Postgres | Immutable versions on journeys and templates | High | Reuse version tables; do not overwrite published versions |
| Workspace context | Auth session; `sessionStorage` shop key; Email Studio Zustand store | Query params `projectId`, `contentId` | Restorable workspace: conversation, task, artifact, panel | Browser or user | Shop key is not the tenant | Mostly client memory | Lost on refresh for Lucy and customer panels | Low | Server workspace context, not only client state |
| Approval | Journey version approve; copy-draft approve; marketing content approval | Campaign confirm checkbox | Lucy action approval distinct from send | Admin or manager | Engage admin checks | Postgres | Approve then activate | High | Keep human approval; expose it as a Lucy gate |
| Execution | Send gate, journey tick, campaign start, Instagram publish | Email Studio job execution | Lucy must not become the sender | Admin + gate | Tenant + `SEND_MODE` + consent | Decisions append-only | Hold, defer, allow, deny | High | Lucy may request; execution stays on existing gates |
| Audit event | `engage.audit_log` hash chain; send decisions; customer trail | Marketing activity in places | Lucy conversation audit | Org | Engage RLS; audit log append-only | Postgres | Immutable | High | Record Lucy draft, approve, and handoff events |

## Email Studio as a reusable pattern

Yes, as a pattern, not as a universal table.

Reusable pieces:

- Tenant-owned project row
- Monotonic generation versions with parent version
- Status and last error on the project
- Queue payload that carries `organizationId`, `userId`, and `projectId`
- Socket progress and later reload by project id
- Export to an engage template without sending

Limits:

- It stores email HTML and React Email source, not Instagram, reel, or SMS artifacts.
- Generate and publish-template are available to any engage user, not only admin.
- Lucy Studio chat is not linked to the email project.
- Syncing compiled HTML back to `marketing_content` updates the existing content row in place. Email generation versions remain on `ai_email_generations`. The marketing row is not itself a version history.
- Export handoff can stash HTML in `sessionStorage`, which does not survive a new browser session.

Other generated content should copy the project/version/job shape. It should not be forced into `ai_email_generations`.

## Background tasks and parallel work

Existing infrastructure can support durable parallel jobs:

- BullMQ workers, including Email Studio
- pg-boss for engage journey and dispatch work, and marketing `batch_jobs` with a cancelled status
- Reel job rows with a one-in-flight rule per organization

It does not yet support a Lucy workspace with several user-visible tasks:

- No task list tied to a conversation
- Studio and engage Lucy turns are synchronous and vanish on refresh
- Reel concurrency is intentionally limited per organization
- Email Studio retries can duplicate provider work if a job is retried after a partial success; the worker persists status, but a workspace would still need idempotent task keys

## Refresh, logout, restore, cancel, retry, duplicates

| Risk | Current behavior |
|---|---|
| Refresh | Lucy threads and tenant customer panels are lost. Email projects can be reloaded if the id is known. Tenant hub URL does not store the open panel. |
| Logout | Client auth clears. Server artifacts that were saved remain. Tab-local drafts do not. |
| Session restore | Login returns the user to `/marketing` for tenants. It does not restore the last Lucy task. |
| Cancellation | No Lucy turn cancel beyond browser abort. Email Studio cancel was not found as a user action in this pass. Journey stop exists for admin and was not clicked. |
| Retries | Email queue attempts 2. Gateway retries exist in source. A retried generation can create another version or repeat provider cost. |
| Duplicate execution | Campaign start uses an idempotency key. Lucy Studio draft uses `requestId`. Engage Lucy message turns have no server idempotency key because they persist nothing. |

## Feasibility verdict

A persistent workspace is feasible on existing engage ownership, version tables, audit log, and job queues. It is not feasible by renaming the current Lucy screens.

Prerequisites before a workspace UI can honestly restore work:

1. Tenant-safe conversation and message persistence
2. Artifact identity that survives refresh
3. Task records for queued generation
4. Permission checks that match the UI

Those are later implementation decisions. This sprint does not approve a schema.
