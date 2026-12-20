# Security closure report

**Sprint:** 00B.1
**Evidence:** E1 source, E3 tenant runtime probes. No cross-tenant access was attempted. No send or publish was triggered. No policy was changed.
**Prior audit:** [SECURITY_AUDIT.md](./SECURITY_AUDIT.md)

## Classification key

- Confirmed vulnerability: a reachable path that breaks an intended boundary, verified at runtime or by an unambiguous write path
- Architectural limitation: the design is single-tenant or split, and the current guard still holds
- Missing safeguard: a control the product otherwise uses is absent on this path
- Unverified risk: source concern without a runtime proof
- Intentional product restriction: the narrower behavior matches the current engage/tenant rules

## Findings

### Marketing Lucy organization restriction

**Classification:** Architectural limitation, with tenant exposure currently blocked.

`/api/marketing` uses `requireJwt` and `reimbursementAuth`, which loads the user from organization slug `messign`. That API is not multi-tenant.

The marketing module lists `requiredRoles: ['manager', 'admin']` for tools. The Lucy Studio HTTP routes do not apply that role check. Any authenticated `messign` reimbursement user who passes `reimbursementAuth` can call turn and draft. That is a missing safeguard relative to the module role list. It was not runtime-tested with a non-manager platform user.

Reachability for an engage tenant: `tenantGuard` allows only `/api/auth`, `/api/engage`, and `/api/health`. Runtime tenant calls to `/api/marketing/lucy-studio/turn` and `/api/marketing/content` returned 403 `Not available for this organization`.

This is safe only while that guard remains in front of every marketing route. It is not a foundation for tenant Lucy.

### Dora history writes without tenant context

**Classification:** Missing safeguard. Not confirmed as a successful cross-tenant write on the migrated local schema.

`doraHistory.ts` inserts `dora_sessions (user_id, title)` with raw `query()` and does not set `tenant_id`. The migrated table requires `tenant_id NOT NULL` and has no default. Local databases `messign_audit` and `messign_tenant_audit` both have that column, forced RLS, and tenant policies.

A write was not attempted. On this schema the insert should fail rather than store an unscoped row. If a database were created from `initNewTables.ts`, `dora_sessions` is created without `tenant_id`. That startup path still exists.

Tenant tokens cannot reach `/api/dora/sessions` (runtime 403). Platform users can. The defect is real for Company-OS history correctness. It is not a verified tenant escape.

`query()` uses the main database pool. If that role bypasses RLS, policies would not save a future writer that did supply a tenant id incorrectly. That bypass question is unverified for production roles.

### Tenant token boundary

**Classification:** Intentional product restriction, verified for the probed routes.

Runtime tenant admin token:

- `/api/engage/me` 200, product `engage`
- `/api/marketing/*` 403
- `/api/dora/sessions` 403

Socket tenant checks were not re-probed in the browser beyond normal page load. Source still treats an engage organization as closed outside the allow-list.

### Lucy conversation ownership

**Classification:** Architectural limitation.

Marketing Lucy Studio turns are not stored as conversations. Drafts are marketing content owned by the messign organization and author tag. Engage Lucy message turns store nothing. Email Studio projects are listed by organization, not by a private conversation owner. Any engage user in the tenant can list projects. That is organization ownership, not per-user conversation ownership.

No second tenant existed in this fixture, so cross-tenant project reads were not tested. Same-tenant employee project list returned 200 with an empty list.

### Web push outside SEND_MODE

**Classification:** Missing safeguard, confirmed in source. Not executed.

`pushDispatch.ts` re-checks subscription status and website marketing consent, then calls `web-push`. A search of `server/src/engage/website` found no `SEND_MODE` check. Campaign and journey dispatch do consult `SEND_MODE` through the send gate.

Push test send is admin-only and was not invoked. The tenant fixture had no website installation, so the push UI had nothing to send.

This remains a product decision: operators can believe `SEND_MODE=off` stops every channel, and push does not use that switch.

### Send gate coverage

**Classification:** Intentional for email and WhatsApp engage messages. Missing for web push. Partial for SMS.

`evaluateGate` is the writer of send decisions for engage message dispatch. `SEND_MODE=off` holds without writing a decision. Journey tick does nothing useful for sending when mode is off.

SMS has gate and mock behavior, and no live SMS adapter. Instagram publish uses `SEND_MODE=live` in `instagramPublishMode.ts`, which is a separate legacy path, not `evaluateGate`.

The tenant customer trail showed sandbox allow decisions from the fixture simulation. Browse-time mode was off. No new send was started.

### Publishing approval coverage

| Action | Control | Classification |
|---|---|---|
| Campaign start | Admin + gate | Intentional, employee POST 403 at runtime |
| Journey approve/activate | Admin | Intentional in source |
| Template create | Admin | Employee POST 403 at runtime |
| Engage Lucy drafts | Admin | Employee POST 403 at runtime |
| Instagram publish | Manager/admin and live send mode | Source only; tenant UI has no publish control. `shareToInstagram` does not require content status `approved`. The calendar publish path does. Missing safeguard. |
| Legacy marketing email send | `POST /api/marketing/emails/:id/send` marks the campaign sent and emits an event. No `SEND_MODE` check. No provider call was found on that path. | Missing safeguard. Tenant tokens cannot reach it. Not invoked. |
| Email Studio publish-template | `requireEngageUser` only; `createTemplate` does not check role | Missing safeguard relative to `POST /api/engage/templates` |
| Email Studio generate | `requireEngageUser` only | Missing safeguard if generation is meant to be admin-only. Employee request reached validation (400), not 403. Generation was not started. |

Employee UI also shows create buttons that the API refuses. That is a missing UI safeguard, not a confirmed unauthorized write.

## Proposed Lucy security acceptance matrix

For a later implementation sprint. Not approved policy.

| ID | Requirement | Current state |
|---|---|---|
| S1 | Tenant token cannot call marketing Lucy, Dora, or Company-OS APIs | Holds on probed routes |
| S2 | Lucy conversation rows carry tenant id and are written through tenant context | Missing |
| S3 | A user can read only conversations they are allowed to see | No Lucy conversation store |
| S4 | Lucy draft permission is explicit and separate from send/publish | Partial, and inconsistent between Lucy messages and Email Studio |
| S5 | Employee cannot open write editors the API will refuse | Fails in the tenant UI |
| S6 | Every customer-reaching channel honors `SEND_MODE` or an owner-approved exception | Push does not. Legacy marketing email send also does not. |
| S7 | Send and publish remain behind existing admin, consent, and gate checks | Holds for engage campaigns and journeys. Instagram publish checks role, not approved status. |
| S8 | Lucy cannot place personal customer data into model prompts | Screening exists on current Lucy draft paths; not re-tested with a model call |
| S9 | Refresh and logout do not leak another user’s in-memory drafts across accounts on a shared browser | Not tested |
| S10 | Dev login hints never appear on a tenant or production login | Fails on the local dev tenant stack |

## What was not done

No other tenant was created for an isolation attack. No push, email, or WhatsApp send was triggered. No security policy was edited.
