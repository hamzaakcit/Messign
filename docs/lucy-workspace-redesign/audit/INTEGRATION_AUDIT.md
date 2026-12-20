# Integration audit

**Sprint:** 00B
**Evidence:** E1. No external provider was called. E4 is not claimed for any integration.

Status words used here:

- **Implemented:** production code path exists.
- **Configured:** code can read credentials. This environment had no `server/.env`, so configuration was not observed.
- **Connected:** a tenant or workspace account is saved. Not verified here.
- **Verified:** exercised against the real provider in this audit. None were.
- **Production-ready:** implemented, gated, and previously exercised. This audit does not upgrade a path to production-ready without E3 or E4.

## Customer messaging

| Integration | Provider | Code status | Gate | Tenant credentials | Notes |
|---|---|---|---|---|---|
| Email | Amazon SES | Implemented | `SEND_MODE`, `evaluateGate`, `send_enabled`, readiness, consent, suppression | Yes, `engage.channel_accounts` | Adapter registered in `messaging/index.ts`. Webhook signature verification in the SES adapter. |
| WhatsApp | Meta Cloud API | Implemented | Same gate, plus template approval and pacing | Yes | Adapter registered. Live template-approval webhook remains an open backlog item in `docs/roadmap/backlog.md` (WP-40). |
| SMS | None live | Partial | Gate rules and readiness items exist | Readiness fields exist | `registerBuiltInAdapters` registers mock, SES, and WhatsApp only. No Alaris adapter. |
| Mock | Internal | Implemented | Sandbox only | Test accounts | Used by the test ladder. |
| Web push | Web Push | Implemented | Consent recheck at send. No `SEND_MODE` check in `pushDispatch.ts`. | Per installation VAPID keys | Separate from the message send gate. |
| İYS | İYS REST | Implemented against the documented client and mock | Does not send messages | Per-tenant İYS account | Sync job `engage/iys-sync`. |

## Social and website

| Integration | Status | Notes |
|---|---|---|
| Instagram publish | Implemented, gated by `SEND_MODE=live` | `instagramShare.ts`, engage publish UI, saved connection migration 139. |
| Facebook Pages | Missing as a separate adapter | Graph usage found for Instagram and WhatsApp. |
| Website SDK | Implemented | Site keys, consent, visitors, events. `sdk/` and `/api/engage/website/v1`. |
| Website pop-ups | Partial / legacy | Marketing popup CRUD remains under `/api/marketing/popups`. Engage website code has no popup module. The builder route for popups redirects. |
| Legacy calendar email | Implemented as a publisher adapter | Resend or SendGrid env keys. Not the engage SES path. |
| X and LinkedIn | Legacy publisher adapters | Platform tokens. Frozen surface for tenants. |

## Creative and storage

| Integration | Status | Notes |
|---|---|---|
| Fal image generation | Implemented | Platform key usage for stills was not fully re-traced in this pass. Reel rendering requires a tenant key except for the platform organization. |
| Fal reel video | Implemented behind `ENGAGE_REELS_ENABLED=true` | Veo / Kling path in `server/src/engage/reels/`. |
| Replicate | Missing | Creative module route is a health stub. |
| OpenAI / Gemini / Groq / Anthropic / LiteLLM | Implemented as gateway options | Which keys exist in a deployment was not inspected. |
| Supabase storage | Implemented for marketing images and related assets | Public URLs are required by the email studio rules. |
| Unlayer | Client embed | `VITE_UNLAYER_PROJECT_ID`. |

## E-commerce

No Shopify, ikas, IdeaSoft, or Ticimax API client was found. Email Studio commerce context is a manual adapter. Cart simulation exists for engage journeys.

## Completeness

| Area | Assessment |
|---|---|
| Engage email and WhatsApp | Production-shaped code, heavily tested in-repo. Not re-verified live in this audit. |
| SMS | Schema, gate, and mock only. |
| Web push | Implemented, with a different gate from customer messaging. |
| Social inbox, DMs, comments | Missing. |
| E-commerce connectors | Missing. |
| Paid generation | Not exercised. |
