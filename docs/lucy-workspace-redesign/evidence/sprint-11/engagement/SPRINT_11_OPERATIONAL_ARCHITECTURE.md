# Sprint 11 — Engagement & Social Management: design architecture

**Status:** Isolated design candidate for owner review, 2026-12-29. The founder's continuation after Sprint 10 is taken as a design baseline for progression, not production or final Sprint 11 approval. Sprint 12 has not started.

## Scope and direct access

Lucy remains the primary identity, while Campaigns, Journeys and Social are independently reachable operational records. Inbox is a future destination with no fabricated threads or reply action. Existing tenant Customers, Segments, Templates, Settings and current Engage routes must remain reachable during any later integration. A deep link should carry a tenant-safe record ID and return target, never duplicate mutable content in the conversation.

The prototype uses one fictional project and fixed IDs: campaign `CA-204`, journey `JO-031`, post `SO-087`, Lucy thread `TH-028`. They are browser-local examples, not existing tenant records. The current production stack does not have this unified project model, persistent Lucy conversation or tenant social inbox.

## Decision state contract

| Record | Fixture path | External action |
|---|---|---|
| Campaign | Previously approved V4 returning-customer scope → unsaved all-customer proposal → local V5 draft → request review → Reviewer approval → material edit returns to draft on Save | Schedule and Send disabled with distinct reasons. Approval alone never sends. |
| Journey | V2 24-hour wait → local V3 48-hour draft → review → local approval → material edit resets review | Activate disabled; trigger, consent and gate not verified. WhatsApp branch is a proposal only. |
| Social post | V1 caption → local V2 → review → local approval → material edit resets review | Publish disabled; connected account and approval-safe path unverified. |
| Inbox | Future information state only | No thread, DM, comment or reply API simulated. |

The role toggle is a simulated Preparer/Reviewer perspective. Preparer may edit, save and request review. Reviewer may approve a submitted clean version. In production, authorization must be enforced server-side on every operation, including tenant and record ownership; a client role toggle is not security. A material edit to an approved version must create a new draft/review requirement. A rejected, failed, scheduled, sent or published state needs its own audit record and recovery path; this study does not simulate those outcomes.

## Source-backed channel readiness

`planning/CHANNEL_EXECUTION_MATRIX.md`, `planning/CHANNEL_PRODUCT_SCOPE.md`, `audit/FEATURE_MATRIX.md` and `audit/SECURITY_CLOSURE_REPORT.md` were re-read on the Sprint 10 branch. These are historical source/runtime audits, not a fresh provider verification in Sprint 11.

| Channel | Current basis | Lucy design boundary |
|---|---|---|
| Email | Engage campaign/send gate and SES adapter; live SES unverified. Legacy marketing send outside `SEND_MODE` and excluded by OD-026. | Draft and review may be designed; no implied live send. |
| WhatsApp | Adapter and templates; live provider not exercised. | Journey fallback shown as proposed, not active. |
| Web push | Consent path exists; dispatch does not check central `SEND_MODE`. | Blocked until OD-023 controls are verified. |
| SMS | Gate/readiness/mock only, no live adapter. | Unavailable for execution. |
| Instagram | Post creation exists; direct publish lacks consistent approved-state requirement; live publish unverified. | Caption draft and review, with Publish blocked by OD-025. |
| Facebook | No Pages adapter/product surface in audit. | Unavailable. |

Inbox, DMs, comments and automated replies were missing in the audit. No customer message is invented in the prototype.

## Production integration sequence

1. Verify latest `main`, feature-branch reconciliation and current tenant runtime before changing application code.
2. Establish tenant-scoped campaign, journey, post and approval/version identities with durable task continuity. Preserve independent records and existing operational routes until replacements are verified.
3. Enforce separate prepare, review, approve, schedule, activate and execute permissions server-side. Record actor, version, time, changed fields and decision. A material edit invalidates approval.
4. Place every customer-reaching action behind channel-specific consent, central send-mode or approved exception, provider readiness, quotas, audit and revocation. Fix Web push and Instagram approval gaps before Lucy execution. Keep OD-026 legacy email path excluded until its later owner decision.
5. Verify Email/WhatsApp/push/Instagram live providers individually with controlled authorization. Unverified channels remain labeled unavailable. Build tenant Inbox and Facebook/SMS adapters as separate expansion work.
6. Test tenant isolation, authorization refusal, consent refusal, approval reset, concurrent version conflicts, schedule versus send, provider failure recovery, refresh and cross-device continuity, EN/TR content expansion and accessibility. Do not infer production safety from this browser-only prototype.

## Rollback and governance

This prototype changes no production route, backend, schema, consent record, send gate, provider credential or public site. Later integrations keep existing Engage tabs reachable and feature-flag new surfaces until records, permissions and recovery pass. Sprint 11 visual owner acceptance and production integration are separate gates; Sprint 12 is pending.
