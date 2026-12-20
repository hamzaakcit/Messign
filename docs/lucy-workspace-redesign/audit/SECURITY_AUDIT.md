# Security and authorization audit

**Sprint:** 00B
**Evidence:** E1. No exploit was attempted. No secret was read from a live environment file, because none was present.

## Authentication

- Email and password login, JWT access token, HttpOnly refresh cookie, refresh rotation and reuse detection (`160_auth_refresh_reuse.sql`).
- Session fingerprinting in production unless relaxed.
- Dev auto-login exists in `client/src/App.tsx` for non-production builds. The demo password is present in client source. Engage organizations are excluded from some dev auth shortcuts in `authService.ts`.
- `/signup` does not provision a tenant.

## Tenant boundary

`tenantGuard` allows an organization with product `engage` to call only `/api/auth`, `/api/engage`, and `/api/health`.

`requireEngageUser` checks that the JWT organization matches the user row and that the organization product is `engage` or `all`.

`reimbursementAuth` ignores the JWT organization and loads the user from the `messign` organization. That is acceptable only while tenant tokens cannot reach those routes. It is not a multi-tenant marketing API.

## Roles

Engage uses a coarse admin check. Campaign start, journey activation, credential writes, and Lucy message drafting require admin.

Marketing approval and Instagram publish require manager or admin (`approvalRole.ts`, content publish route).

API keys have scopes `ingest` and `journeys:trigger`.

There is no fine-grained permission that separates “Lucy may draft” from “Lucy may send” beyond the existing human admin actions and the send gate. Lucy does not currently send.

## Action distinction

| Action | Current control |
|---|---|
| Read | Authenticated engage user or marketing user |
| Generate a draft | Studio draft, copy draft, email studio generate |
| Edit a draft | Content update, template version, email revision |
| Schedule | Calendar and journey delays |
| Publish social | Manager/admin and `SEND_MODE=live` |
| Send a campaign | Engage admin, send gate, `SEND_MODE`, `send_enabled`, readiness |
| Execute a journey | Approved active version, journey tick, send gate |

The system can distinguish these actions for engage sends. It does not yet expose that distinction as Lucy tool permissions, because Lucy is not the actor that sends.

## Credentials

Engage channel secrets are encrypted and stored on `engage.channel_accounts`. The engage role cannot update secrets or delete those rows. Reel provider keys are stored separately and encrypted.

Legacy social adapters still read platform environment tokens.

## Audit and limits

- Engage audit log is hash-chained and append-only (migration 158).
- AI calls are metered with a tenant budget.
- Send decisions are append-only. `claim_message` requires a recent allow decision.

## Risks

| Risk | Severity | Evidence |
|---|---|---|
| Tenant escape if `tenantGuard` is bypassed or a new route is mounted outside it | High | ADR-017 records a previous tenant read of Company-OS data |
| Marketing API is single-organization | High for any future tenant use of Lucy Studio | `reimbursementAuth.ts` |
| Dora history insert without tenant context | High for isolation correctness | `doraHistory.ts` |
| `requireAuth` organization fallback | Medium | `requireAuth.ts` |
| Session blacklist fails open if Redis errors | Medium | `authMiddleware.ts` |
| Dev auto-login and demo password in client source | Medium outside production | `App.tsx` |
| Web push is outside `SEND_MODE` | Medium | `pushDispatch.ts` checks consent, not the global send mode |
| Legacy performance webhook has no provider signature | Medium | `performanceRoutes.ts` |
| Profile erasure API missing | Medium for data-subject requests | WP-35 todo |
| No compliance claim is made by this audit | — | Controls are not a legal certification |

Lucy permissions were not expanded.
