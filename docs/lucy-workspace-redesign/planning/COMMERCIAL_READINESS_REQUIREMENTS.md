# Commercial readiness requirements

**Sprint:** 00D
**Status:** Assessment requirements. A visually complete product is not commercially ready.

## Requirements

| Area | Current state | Needed for commercial production |
|---|---|---|
| Organization onboarding | Platform overlay seen in 00B; tenant onboarding unverified | Durable tenant onboarding |
| User management | Roles exist; engage team UI not found | Invite, disable, role assignment |
| Tenant isolation | Verified HTTP boundary | Same boundary for Lucy records |
| Connected accounts | Credential store exists; live credentials not inspected | Safe connect, rotate, disconnect |
| Usage tracking | AI budget exists in source | Visible usage for AI and channels |
| AI generation costs | Metering exists; providers not inspected | Cost visibility and quotas |
| Channel usage | Message records exist | Per-channel usage |
| Billing | No billing UI found | Plan, invoices, payment state |
| Subscription management | Missing | Plan changes by authorized admin |
| Quotas | AI budget partial | Enforce and explain limits |
| Permission management | Partial role checks | Operation-specific grants |
| Customer support | Not assessed as a product surface | Support path for tenant admins |
| Operational monitoring | Partial job and audit records | Failure visibility |
| Audit logging | Engage audit exists | Lucy actions included |
| Data retention | Not defined in this project | Retention and deletion rules |
| Privacy controls | Consent verified; prompt screening source-only | Privacy review before commercial use |

## Readiness levels

| Level | Meaning |
|---|---|
| Technical preview | Safe internal demonstration. Billing may be absent if disclosed. External send stays off or sandboxed. |
| Internal release | Messign staff can use durable Lucy on a non-customer tenant. |
| Customer pilot | Named tenants, support path, consent, audit, and send controls verified. Live providers still need E4 evidence. |
| Commercial production | Billing, team management, quotas, monitoring, retention, privacy, and verified channel execution. |

## Rule

Commercial production requires the commercial row above. Preview and pilot must state which commercial requirements are still open.
