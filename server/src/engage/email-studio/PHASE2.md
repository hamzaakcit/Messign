# AI Email Studio — Phase 2 notes

## Canonical paths (Messign Engage)

| Concern | Path |
|--------|------|
| Migration | `server/src/migrations/161_engage_ai_email_studio.sql` |
| Repository | `aiEmailRepository.ts` (`withEngageTenant`, tables `engage.ai_email_*`) |
| Surgical revision | `agents/surgical-revision.agent.ts` |
| Queue / worker | `queue/emailStudioQueue.ts`, `queue/emailStudioWorker.ts` |
| HTTP | `emailStudioRoutes.ts` → `/api/engage/email-studio` |

Compatibility re-exports exist at the Phase 2 brief filenames (`ai-email.repository.ts`, `surgical-reviser.agent.ts`, `queues/email-generation.worker.ts`, `ai-email.routes.ts`).

## Tenant isolation (do not “fix” this)

- Session variable is **`app.current_tenant`**, set by `withEngageTenant`.
- RLS uses **`engage.current_org_id()`**.
- Do **not** use `app.current_organization_id` — that setting is unused here and would leave RLS open or empty.

## Apply migration

Coding agents must not run production migrations. Locally (loopback only):

```bash
npm run db:migrate:local --workspace=server
```

## Socket.io

Engage JWTs may connect for Email Studio only:

1. Client emits `user:join` (joins `org:{organizationId}`).
2. Client emits `email-studio:join` with `{ projectId }` (membership checked, then joins `email-project:{projectId}`).
3. Worker emits `email-studio:progress` to both rooms.
