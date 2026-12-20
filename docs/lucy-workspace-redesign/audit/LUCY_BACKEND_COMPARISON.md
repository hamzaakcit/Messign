# Lucy backend comparison

**Sprint:** 00B.1
**Evidence:** E1 source tracing, plus E2 where named tests exist. No paid model call was made.
**Prior audit:** [LUCY_ARCHITECTURE_AUDIT.md](./LUCY_ARCHITECTURE_AUDIT.md)

The previous audit found that Lucy is not one conversation system. This comparison covers the three Lucy backends and treats AI Email Studio as a related generation service, because Lucy email drafts enqueue it.

Nothing in this document retires or removes code.

## The implementations

### 1. Marketing Lucy Studio

| Topic | Finding |
|---|---|
| Name | Lucy Studio |
| Source | `server/src/routes/marketing/lucyStudio.ts`, `server/src/services/marketing/lucyStudio.ts`, `server/src/services/marketing/lucyChatModel.ts`, `server/src/dal/marketing/content.ts` |
| Routes | `POST /api/marketing/lucy-studio/turn`, `POST /api/marketing/lucy-studio/draft` |
| Authn | `requireJwt` then `reimbursementAuth` on the marketing module router |
| Tenant ownership | `reimbursementAuth` binds to organization slug `messign`. Engage tenant tokens are refused by `tenantGuard` before this router. Runtime tenant call returned 403. |
| Conversation | Client sends the thread. Server accepts a bounded message list. No server conversation id. |
| Prompt | Chat model returns JSON question or brief. Draft path builds channel content. Personal-data screening is applied. |
| Orchestration | Synchronous HTTP. Email drafts can enqueue Email Studio. |
| Tools | No general tool loop. Channel-specific generators. |
| Models | `buildLucyChatCall`: fast tier, optional `LUCY_CHAT_MODEL` default `gpt-6-luna`, fallback when set to `off`. Draft uses `buildCallLLM`. |
| Capabilities | Instagram post/story, reel package, email brief. WhatsApp drafting is paused in Studio instructions. |
| Context | Shop key from the client (`messign`, `florist`, `bookstore`), not the signed-in tenant switch. |
| Artifacts | Draft rows in marketing content after approve. Chat itself is not stored. |
| Tasks / queue | Email generation uses BullMQ `engage-ai-email-studio`. Other drafts are request/response. |
| Streaming | None. |
| Errors | 400 validation, 409 reused request id, 422 studio/caption errors, 502 provider or dependency failures. |
| Integrations | Fal/image and reel paths exist downstream. Not invoked here. |
| Frontend | `LucyStudioPage.tsx`, `lucyStudioApi.ts`. Entry from platform Lucy hub. The engage hub also labels its admin tab “Lucy Studio”, but that tab is `LucyMessagesView`, not this page. |
| Role gate | Marketing module `requiredRoles` apply to tools. These HTTP routes do not check manager or admin. |
| Tests | `server/src/__tests__/modules/marketing/lucyStudio.test.ts`, `lucyChatModel.test.ts`, `lucyPersona.test.ts` |
| Production dependencies | Marketing database, AI gateway, Redis for email jobs, engage DB when email studio is used |

**Recommendation:** Adapt. Keep the conversation UX and draft idempotency. Do not use this API as the tenant foundation.

### 2. Engage Lucy message studio

| Topic | Finding |
|---|---|
| Name | Engage Lucy messages / tenant Lucy Studio tab |
| Source | `server/src/engage/lucyMessageRoutes.ts`, `server/src/engage/copy/lucyMessages.ts` |
| Routes | `POST /api/engage/lucy-messages/turn`, `POST /api/engage/lucy-messages/revise` |
| Authn | `requireEngageUser` and `requireEngageAdmin` |
| Tenant ownership | JWT organization, `withEngageTenant` inside engage services, AI call metered with tenant id |
| Conversation | Stateless. Brief, optional one clarification, drafts returned to the client. |
| Prompt | Fixed copywriter rules. JSON only. Personal-data screen. No URLs or HTML. |
| Orchestration | One `generateText` call, fast tier |
| Tools | None |
| Models | Gateway fast tier only |
| Capabilities | Email, SMS, and WhatsApp copy drafts. Does not send. |
| Context | Brief and language `tr` or `en`. No customer profile payload. |
| Artifacts | None on the server. UI warns that drafts live only on the tab. |
| Tasks / queue | None |
| Streaming | None |
| Errors | 400, 402 budget, 422, 502 |
| Frontend | `LucyMessagesView.tsx` on the engage hub, admin only. Runtime: admin saw the empty composer; employee API returned 403. |
| Tests | `server/src/__tests__/engage/engageLucyMessages.unit.test.ts` |
| Production dependencies | Engage auth, AI gateway, tenant budget |

**Recommendation:** Extend for tenant-safe copy drafting, and isolate it from send. It is the only Lucy HTTP API a tenant can call today. It is not yet a workspace orchestrator.

### 3. Dora marketing agent

| Topic | Finding |
|---|---|
| Name | Dora v2 with marketing sub-orchestrator |
| Source | `server/src/services/ai/v2/pipeline.ts`, `server/src/services/ai/marketing/marketingAgentFlow.ts`, `marketingAgentOrchestrator.ts`, `client/src/pages/marketing/components/DoraRail.tsx`, `client/src/hooks/useDoraChat.ts` |
| Routes | `POST /api/v2/ai/answer` (SSE). History on `/api/dora/sessions`. |
| Authn | `requireAuth` for Dora routes. Tenant tokens cannot call `/api/dora` or, by prefix, are outside the tenant allow-list. Runtime tenant `GET /api/dora/sessions` returned 403. |
| Tenant ownership | History insert does not set `tenant_id`. See security closure. |
| Conversation | Client messages plus optional Dora sessions |
| Prompt / orchestration | Classifier, planner, marketing sub-orchestrator when `marketingAgentMode` or marketing path/domain matches |
| Tools | Marketing specialist tools through the Dora tool path |
| Models | Dora gateway routing. Not re-verified at runtime. |
| Capabilities | Broadest tool surface in code |
| Streaming | SSE |
| Persistence | `dora_sessions` / `dora_messages` exist. Marketing rail is not mounted on a production page. |
| Frontend | `DoraRail` is not imported by the live Lucy page. Tests mock it. |
| Tests | `server/src/__tests__/agents/marketingAgentFlow.test.ts` and Dora tests |
| Production dependencies | Dora v2 flag, AI gateway, Company-OS auth |

**Recommendation:** Isolate. Do not mount it for tenants. Revisit only after tenant-safe history writes and an explicit product decision. The streaming and tool patterns may later inform a new orchestrator. The current mount and history writer are not a tenant foundation.

### Related: AI Email Studio

Not one of the three Lucy chat backends. It is the durable generation service Lucy email already uses.

| Topic | Finding |
|---|---|
| Routes | `/api/engage/email-studio/*` |
| Auth | `requireEngageUser`. No admin check on generate, revise, export, or publish-template. |
| Persistence | `engage.ai_email_projects` and `engage.ai_email_generations`, tenant RLS |
| Queue | BullMQ, 2 attempts, exponential backoff |
| Realtime | Socket `email-studio:join` |
| Frontend | `EmailStudioPage` via `EmailStudioRoute` |
| Runtime | Tenant admin and employee both opened the empty studio. Projects list 200. |

**Recommendation:** Preserve and extend as the artifact/job pattern for generated email. Add an explicit Lucy permission decision before it becomes a general employee tool.

## Comparative matrix

| Dimension | Lucy Studio | Engage Lucy messages | Dora marketing agent | Email Studio |
|---|---|---|---|---|
| Tenant-safe API | No | Yes | No | Yes |
| Server conversation | No | No | Partial, unsafe writes | Project, not chat |
| Artifact versions | Content row after draft | No | Content tools possible | Generation versions |
| Streaming | No | No | Yes | Socket progress |
| Queue | Email only | No | Not the Lucy page path | Yes |
| Admin-only | Marketing roles | Yes | Company-OS auth | No |
| Live tenant UI | No | Admin tab | No | Route yes |
| Suitable as sole foundation | No | No | No | No |

## Shared and duplicated behavior

- Three separate prompt stacks write marketing copy.
- Personal-data screening exists on Studio and Engage messages.
- Email Studio is shared by Lucy Studio drafts and the tenant Email Studio route.
- None of the three Lucy backends stores a tenant conversation that survives refresh.
- Send is outside all three. Campaign start, journey activation, and the send gate remain separate.

## Foundation for a future unified tenant-safe orchestrator

No existing implementation is sufficient by itself.

The most suitable foundation is the engage tenant boundary: `tenantGuard`, `requireEngageUser`, `withEngageTenant`, AI budget metering, Email Studio persistence and jobs, and the send gate. Engage Lucy messages can supply the first tenant-safe Lucy HTTP contract. Lucy Studio can supply interaction patterns. Dora should stay isolated until its history and tenant exposure are redesigned.

Building the future orchestrator on `/api/marketing` would exclude engage tenants. Building it on current Dora history would inherit the tenant-write defect.

## Request lifecycles

Each row distinguishes source tracing from runtime. Runtime in 00B.1 is the tenant stack unless noted. Paid generation was not invoked, so AI steps are source-traced.

### Lucy brief submission

1. Entry: platform `/marketing/offer/new`, or tenant admin Lucy Studio tab. These are different products.
2. Frontend state: React state only.
3. API: marketing turn, or engage lucy-messages turn.
4. Authn: JWT.
5. Authz: marketing org binding, or engage admin. Employee engage turn returned 403 at runtime.
6. AI: chat model or fast-tier copy model. Not called in this sprint.
7. Service: `draftLucyStudioTurn` or `draftLucyMessages`.
8. Provider: AI gateway.
9. DB: none for the turn.
10. Response: question or brief/drafts JSON.
11. Errors: validation and 502 paths in source.
12. Refresh: thread lost.
13. Cross-session: none.
14. Visible result: composer. Tenant empty composer verified. Generated reply not verified.

### AI email generation

1. Entry: Email Studio page, or Lucy Studio email draft on the platform path.
2. State: `useEmailStudioStore` and route query params.
3. API: `POST /api/engage/email-studio/projects/generate`.
4–5. Engage user. Employee passed authz and failed validation on a short prompt.
6–8. Queue worker, multi-agent pipeline, AI gateway and asset generation.
9. Project and generation rows.
10. 202 with project and job id.
11. Project status `failed` if enqueue fails. Worker retries twice.
12. Project id can be reopened. Socket rejoin exists in source.
13. Server rows survive a new session if the user can list projects.
14. Runtime verified only the empty studio. Generation was not run.

### Existing artifact retrieval

Email Studio `GET /projects` returned an empty list for the tenant fixture (E3). Marketing content list is closed to tenants (403, E3). Platform 00B runtime listed empty offers. Retrieval of a previously generated tenant artifact was not available in this fixture.

### Email editing

Unlayer builder is a platform marketing route and is not mounted for tenants. Email Studio revision is `POST .../revise` in source. Tenant runtime did not open a generated email, because none existed. Engage templates can be edited as new versions by admin APIs.

### Campaign draft creation

Engage “New campaign” is a send wizard, not a saved draft. `POST /api/engage/campaigns` starts a campaign and requires admin. Employee POST returned 403. The wizard was opened and not submitted. There is no separate campaign-draft entity in this path.

### Journey draft creation

`JourneyEditor` saves a draft version. Approve and activate are separate admin routes. Employee create returned 403. The editor opened for the employee in the UI. Save was not submitted. Existing journey detail was viewed by the admin.

### Social content preparation

Platform Lucy Studio can draft Instagram content. Tenants do not get that studio. No tenant social composer was present. Not runtime-verified beyond absence.

### Reel preview

`ReelVideoPanel` is used from Lucy Studio after a reel draft. Tenants on this checkout have no reel library route. `main` adds `/marketing/reels`. Preview was not opened. No reel was generated.

### Existing message draft creation

Engage copy drafts (`/api/engage/copy-drafts`) are an admin approval queue for journey message copy. Tenant templates tab showed none waiting. Lucy message drafts are tab-local and were not generated.

## Conclusion

Preserve Email Studio persistence and the engage authorization boundary. Extend Engage Lucy messages only as a tenant copy tool. Adapt Lucy Studio interaction design onto a tenant-safe API. Isolate Dora. Consolidate later, behind one orchestrator, rather than growing a fourth prompt stack.
