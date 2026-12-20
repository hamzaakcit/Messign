# Data architecture

**Sprint:** 00B
**Evidence:** E1 from migrations and access helpers. No database was queried at the time of this writing. No migration was run.

## Stores

| Store | Role |
|---|---|
| `public` schema | Company-OS, auth users, legacy marketing content, Dora sessions |
| `engage` schema | Tenant engagement data |
| Redis | BullMQ, optional Socket.io adapter, session blacklist |
| Supabase storage | Generated images and related media |
| Browser storage | Auth persist, `sessionStorage` shop key, tab-local Lucy drafts |

## Measured schema facts

| Measurement | Count |
|---|---|
| SQL files in `server/src/migrations/` | 51 |
| Latest migration number | 161 |
| Missing number in the sequence | 154 |
| `CREATE TABLE` statements across those files | 299 |
| `CREATE TABLE` statements in `000_baseline.sql` | 230 |
| Distinct `engage.*` tables created by migrations | 64 |

The 299 figure counts statements, including baseline tables. It is not a live database table count.

After local migrations and server boot on the loopback database `messign_audit`, `pg_tables` reported **234** tables in `public` and **66** tables in `engage` (E3). The live counts include runtime-created tables, so they are not identical to the migration statement counts.

## Ownership

```mermaid
erDiagram
  organizations ||--o{ reimbursement_users : has
  organizations ||--o{ marketing_content : owns
  organizations ||--o{ engage_profiles : owns
  engage_profiles ||--o{ engage_identifiers : has
  engage_profiles ||--o{ engage_consents : has
  engage_journeys ||--o{ engage_journey_versions : versions
  engage_campaigns }o--|| engage_templates : pins
  engage_campaigns }o--|| engage_segments : pins
  marketing_content ||--o{ marketing_content : parent_offer
  ai_email_projects ||--o{ ai_email_generations : versions
```

Engage tables use `organization_id` and cascade from `organizations`. Marketing content uses both `organization_id` and `tenant_id`. Some older marketing tables still use `workspace_id`.

## Access

- Legacy marketing DAL uses `withTenantQuery`.
- Engage uses `withEngageTenant` on `ENGAGE_DATABASE_URL`.
- `doraHistory.ts` uses raw `query()`.

## Hybrid conversation and project model

Current structures do not support the approved hybrid organization.

| Entity | Conversation link | Project link |
|---|---|---|
| Lucy Studio thread | None | None |
| `dora_sessions` | Self | No project id |
| `marketing_content` | None | Optional campaign name / parent offer |
| `engage.ai_email_projects` | None | Self |
| `public.projects` | None | Company-OS projects, no engage conversation |

A future hybrid model can reuse organization ownership, content parent/child rows, and email project ids. It needs a new conversation identity. That is a design task for a later sprint, not a migration in this sprint.

## Lifecycle and deletion

- Engage profiles are erased with `erased_at`. Migrations revoke DELETE on profiles.
- Consents, suppressions, events, and send decisions are append-only.
- Website visitor withdrawal retention is 30 days in migration 147.
- Tenant event retention defaults to 365 days on `engage.tenant_settings`.
- Dora sessions are pruned to 50 per user.
- No tenant HTTP route for profile erasure was found in `profileRoutes.ts` during the data pass. WP-35 remains todo in the backlog.

## Risks

- Two tenant keys on legacy tables.
- Runtime table creation in `initNewTables` can diverge from the baseline `dora_sessions` shape.
- Tab-local Lucy drafts are a data-loss path on refresh.
- Marketing content written through `reimbursementAuth` is bound to the `messign` organization.
- Orphan risk: email studio projects and marketing content are linked through `body_design`, not a foreign key.
