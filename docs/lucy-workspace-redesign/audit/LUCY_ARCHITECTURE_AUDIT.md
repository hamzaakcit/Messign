# Lucy architecture audit

**Sprint:** 00B
**Evidence:** E1 unless a later section says otherwise. No paid model call was made.

## Verdict

Lucy is not one conversation system. The current product has four separate Lucy-facing paths, and the richest streaming marketing agent is present in code but not mounted on the live Lucy page.

| Path | User entry | Persistence | Streaming |
|---|---|---|---|
| Offer hub | `/marketing` | Offer and content rows | None |
| Lucy Studio | `/marketing/offer/new` | Chat is React state. Drafts persist after approve. | None. JSON request/response. |
| Engage Lucy Studio | `/marketing` tab `lucy-messages` | Tab-local React state only | None |
| AI Email Studio | `/marketing/email-studio` | `engage.ai_email_projects` and generations; HTML synced to `marketing_content` | Socket progress |
| Dora marketing rail | `DoraRail` | Client messages; Dora sessions exist for the global Dora page | SSE on `/api/v2/ai/answer` |

ADR-016 describes a Lucy chat tab on the merged page. Current `LucyMarketingPage` is an offer list. `DoraRail` is not imported by any production page. The visible **Ask Lucy** control navigates to `/marketing/offer/new`.

Engage tenants never receive the Company-OS Lucy Studio. `MarketingEntry` shows `EngageHub` for tenants. Their Lucy surface is the admin-only message studio, which drafts email, SMS, and WhatsApp copy and does not save the conversation.

## C1. Conversation architecture

### Lucy Studio

- Creation: composer submit calls `POST /api/marketing/lucy-studio/turn` (`LucyStudioPage.tsx`, `lucyStudioApi.ts`).
- The server accepts at most 24 messages (`lucyTurnSchema` in `server/src/services/marketing/lucyStudio.ts`).
- Greetings and some duration choices are scripted and skip the model.
- The thread lives in component state. Changing shop remounts the conversation (`key={shop:channel}`).
- Refresh loses the thread. A committed draft can be found again through the idempotent `requestId` path (`getLucyDraft` / `createLucyDraft` in `server/src/dal/marketing/content.ts`).
- No attachment or multimodal turn payload.
- Voice: browser speech recognition in `LucyDictation.tsx`.
- Errors revert the optimistic user message. Personal-data screening returns 422.
- Ownership of drafts: organization plus author, with a `lucy-draft:{requestId}` tag.

### Engage message studio

- `POST /api/engage/lucy-messages/turn` and `/revise`.
- Admin only.
- At most one clarification.
- Leaving the tab warns that the conversation and drafts exist only on that tab (`LucyMessagesView.tsx`).

### Dora

- Global Dora history uses `dora_sessions` and `dora_messages`.
- `server/src/routes/doraHistory.ts` inserts sessions with raw `query()` and does not set `tenant_id` in the insert shown at lines 35–38.
- The marketing rail that would use Dora streaming is unmounted.

### Isolation

- Engage Lucy routes use `requireEngageUser` and the JWT organization.
- Marketing Lucy Studio uses `reimbursementAuth`, which binds the request to the organization whose slug is `messign`.
- Tenant tokens cannot call `/api/marketing` because of `tenantGuard`.

## C2. AI orchestration

Prompt text is not reproduced here. Purpose only.

| Caller | Model path | Purpose |
|---|---|---|
| Lucy Studio turn | `buildLucyChatCall` → fast tier, optional `LUCY_CHAT_MODEL` | Return a question or a brief as JSON |
| Lucy Studio draft | `buildCallLLM` | Caption, reel package, or email-studio enqueue |
| Engage messages | `generateText` fast tier | Campaign copy for email, SMS, WhatsApp |
| Email Studio agents | Gateway tiers | Creative direction, copy, React Email source, QA |
| Dora marketing flow | Classifier, planner, sub-orchestrator, tools | Present in `server/src/services/ai/v2/pipeline.ts` and `marketingAgentFlow.ts`; not mounted on `/marketing` |

Lucy Studio instructions currently say WhatsApp drafting is paused (`lucyStudio.ts` around line 405).

Controls found in code:

- Per-tenant AI budget and telemetry (`meterAiCall`, `ai_tenant_budgets`). Engage Lucy returns 402 when the budget is exhausted.
- Personal-data screening on Studio and Engage message turns.
- Email Studio queue retries with backoff.
- Gateway retries. Exact provider order depends on environment and was not runtime-verified.

`server/src/agents/marketing/` does not exist on this checkout. The strategist prompt is `server/src/modules/marketing/prompts/marketingContentStrategistPrompt.ts`.

## C3. Task execution

| Task | Mode | Recovery |
|---|---|---|
| Studio turn | Synchronous HTTP | Lost on refresh |
| Studio draft | Synchronous HTTP; email enqueues a job | Draft row survives |
| Email Studio generation | BullMQ `engage-ai-email-studio` | Project id and socket rejoin |
| Reel render | Fal job row, client poll | Reopen panel; one in-flight reel per organization |
| Journey tick and message dispatch | pg-boss | Durable engage tables |

Lucy does not currently run multiple independent conversational tasks with shared server-side conversation state. Two browser tabs can hold two Studio threads because each thread is local. Email Studio can hold multiple projects. A second reel start for the same organization is refused while one job is in flight.

## C4. Generated content

| Artifact | Stored | Survives refresh | Survives new login |
|---|---|---|---|
| Instagram post or story draft | `marketing_content` | Yes, after approve | Yes, if the marketing API can read the row |
| Reel package and cover | `marketing_content` | Yes, after approve | Same |
| Reel MP4 | `engage.reel_video_jobs` and object storage | Yes, when the job completed | Same |
| Email Studio HTML | engage email tables and synced `marketing_content` | Yes | Same |
| Engage message drafts | Browser tab only | No | No |
| Studio chat | Browser memory only | No | No |

Existing assets were not opened in a browser in this source pass. Runtime confirmation is tracked in [UX_AUDIT.md](./UX_AUDIT.md).

## C5. Intelligent interaction

Lucy Studio uses starter chips, choice controls (`LucyQuestionChoices`), and an explicit approve step before draft creation. The model is instructed to ask a small number of questions. Shop context comes from `sessionStorage` key `messign.contentTenant` and does not switch the signed-in organization.

Engage message studio asks at most one clarification, then shows three channel drafts.

Connected-account state lives in engage settings and Instagram connection UI, not inside the Studio turn.

## C6. Frontend architecture

```mermaid
flowchart TD
  MainContent --> MarketingEntry
  MarketingEntry --> MarketingLayout
  MarketingEntry --> EngageHub
  MarketingEntry --> EmailStudioRoute
  MarketingLayout --> LucyMarketingPage
  MarketingLayout --> LucyStudioPage
  MarketingLayout --> Calendar
  MarketingLayout --> Builder
  MarketingLayout --> Shop
  LucyMarketingPage --> ContentDetailPanel
  LucyStudioPage --> LucyQuestionChoices
  LucyStudioPage --> LucyDictation
  LucyStudioPage --> ReelVideoPanel
  EngageHub --> LucyMessagesView
  EngageHub --> JourneyEditor
```

State:

- Auth: Zustand `authStore`
- Marketing detail: `MarketingContext`
- Email Studio: `useEmailStudioStore` plus React Query
- Engage hub: local workspace state and query-string panels
- Studio conversation: component state

Reusable primitives worth keeping: `ViewportWrapper`, `BentoCard`, engage `ui.tsx` fields, `ContentDetailPanel`, Email Studio canvas, Unlayer wrapper, `JourneyEditor`.

## Suitability for the approved vision

The current Lucy paths can draft some creative and campaign copy, and Email Studio can persist a generated email. They do not yet provide a persistent Lucy conversation, a single composer across CREATE / ENGAGE / MANAGE / AUTOMATE / UNDERSTAND, parallel task state, or conversation-to-editor continuity after refresh.

The infrastructure worth preserving is underneath those screens: content rows, email studio jobs, reel jobs, engage send gate, templates, journeys, and brand/product truth. The conversation shell is the part that does not yet match the approved vision.
