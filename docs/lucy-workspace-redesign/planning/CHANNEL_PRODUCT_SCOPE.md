# Channel product scope

**Sprint:** 00D
**Status:** Intended product experience. Current implementation remains as recorded in [CHANNEL_EXECUTION_MATRIX.md](./CHANNEL_EXECUTION_MATRIX.md). No channel is fully operational.

E4 provider verification remains absent for SES, WhatsApp, Instagram, Web Push, and Facebook.

## Intended stages

Every supported channel must eventually provide creation, editing, preview, draft persistence, audience selection, consent validation, approval, scheduling, execution, delivery tracking, analytics, and failure recovery.

## Channel scope

| Channel | Intended experience | Current limit | Lucy execution |
|---|---|---|---|
| Email | Full campaign and transactional path through Email Studio, templates, segments, approval, gate, delivery, analytics | Strongest current channel; live SES unverified; legacy send path excluded by OD-026 | Blocked until draft, approval, and gate are verified |
| SMS | Same campaign stages on a live adapter | Mock and readiness only; no live adapter | Unavailable |
| WhatsApp | Approved templates, campaign stages, delivery | Adapter exists; live send unverified | Blocked until live path is verified |
| Web push | Draft, consent, approval, centralized send controls, delivery | Consent checked; `SEND_MODE` not checked; OD-023 | Blocked |
| Pop-ups | Tenant draft, preview, approval, publish, recovery | Legacy marketing API only | Unavailable |
| Instagram | Draft, edit, calendar, approval on every publish path, publish, analytics | Platform create exists; direct publish skips approved status; live publish unverified | Blocked by OD-025 |
| Facebook | Same social stages as Instagram | No adapter or product surface | Unavailable |

## Rules

- Partial implementation is not operational completeness.
- Audience selection and consent validation are required before marketing execution.
- Scheduling does not publish.
- Failure recovery shows the failed execution and the last draft.
- Lucy must say when a channel is unavailable.
