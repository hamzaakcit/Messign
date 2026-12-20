# Sprint 00B.1 closure report

**Status:** READY FOR OWNER REVIEW
**Date:** 2026-12-20
**Checkout audited:** `feat/email-studio-persist-send` @ `5b911167`
**Recommended future baseline:** `main` @ `a14b8875`
**Sprint 00C:** not started
**Owner approval:** not granted

This report closes the conditional gaps from Sprint 00B. It does not approve the redesign.

## 1. Recommended development baseline

Do not use the current feature branch as the future implementation baseline. Its only unique commit is already on `main` as #155, with an identical patch. `main` also contains the saved reel library (#159). Public site files and the inspected shell routing files do not differ.

Detail: [BASELINE_BRANCH_ASSESSMENT.md](./BASELINE_BRANCH_ASSESSMENT.md).

## 2. Actual tenant-facing experience

An isolated local engage tenant was inspected with an admin and an employee. Both land on `/marketing`. There is no organization picker. The admin hub is customers, journeys, campaigns, segments, templates, Lucy Studio, website, and settings. Lucy is an admin tab for campaign-message drafts, not the home page. Calendar, content library, social, pop-up builder, and Company-OS Lucy are absent. Unknown marketing URLs render the customers hub.

Detail and screenshots: [TENANT_EXPERIENCE_AUDIT.md](./TENANT_EXPERIENCE_AUDIT.md), [../evidence/sprint-00b-1/](../evidence/sprint-00b-1/).

## 3. Lucy backend comparison

Three Lucy backends remain. Engage Lucy messages are tenant-safe and stateless. Marketing Lucy Studio has the richer brief flow and is closed to tenants. Dora has streaming and tools, is unmounted, and is closed to tenants. Email Studio is the durable generation service.

No single implementation is a sufficient foundation. The engage tenant boundary plus Email Studio persistence is the best existing base. Recommendations: adapt Studio, extend engage messages only as a copy tool, isolate Dora, preserve Email Studio.

Detail: [LUCY_BACKEND_COMPARISON.md](./LUCY_BACKEND_COMPARISON.md).

## 4. Persistent workspace feasibility

Email projects, generation versions, journey versions, template versions, the engage audit log, and job queues can support a future workspace. Lucy conversations, messages, workspace context, and user-visible parallel tasks are missing. Refresh loses tenant panels and Lucy drafts.

Detail: [PERSISTENT_WORKSPACE_FEASIBILITY.md](./PERSISTENT_WORKSPACE_FEASIBILITY.md).

## 5. Component reusability

Journey editor, customer list, templates, segments, and campaign panels can be embedded or adapted. Email Studio needs an adapter, and its Zustand store is a singleton. Unlayer has a clean component interface, but it still needs width and a marketing host tenants do not have. Lucy Studio page and Engage hub are shells.

Detail: [COMPONENT_EMBEDDABILITY_MATRIX.md](./COMPONENT_EMBEDDABILITY_MATRIX.md).

## 6. Security findings

Tenant tokens were refused by marketing and Dora routes at runtime. Employee writes for journeys, campaigns, segments, templates, and Lucy messages returned 403. Employee Email Studio generate reached validation, so that path is not admin-only. Email Studio template publish has no admin check in source. Web push still ignores `SEND_MODE`. Dora history inserts omit `tenant_id`; on the migrated local schema that column is `NOT NULL`, and the write was not executed.

A later source pass added three further missing safeguards, none of them runtime-executed: Instagram publish checks manager/admin but not approved status; legacy `POST /api/marketing/emails/:id/send` marks a campaign sent without `SEND_MODE`; Lucy Studio HTTP routes do not apply the marketing module’s manager/admin tool roles.

Detail: [SECURITY_CLOSURE_REPORT.md](./SECURITY_CLOSURE_REPORT.md).

## 7. Database seed findings

| Item | Finding |
|---|---|
| Command | `npm run db:seed` → `tsx src/db/seed.ts` |
| Entity | `reimbursement_users` insert in `server/src/db/seed.ts` lines 96–100 |
| Migration | `000_baseline.sql` defines `reimbursement_users.tenant_id uuid NOT NULL` with no default. Local `messign_audit` matches. |
| Expected ownership | `tenant_id` equals `organization_id`, as `provisionOrganization.ts` already does |
| Helper gap | `ensureCoreSeedTenantColumns` does not include `reimbursement_users` |
| New environments | Yes. A fresh migrated database cannot complete `db:seed`. 00B observed the failure and rolled back. |
| Supported fixture | `engageE2eSeed` / `provisionOrganization` sets `tenant_id` and was used for the tenant audit |
| Automated tests | Server tests that insert users already set `tenant_id`. Engage e2e seed does not depend on `db:seed`. Workspace demo login and `db:setup` remain blocked on a fresh database. |
| Remediation for a later authorized sprint | Include `tenant_id` in the seed insert, set it to the organization id, and stop documenting `db:seed` as the engage tenant fixture. Do not edit an already applied migration. |

The seed implementation was not modified.

## 8. Product capability gaps

Verified tenant operations exist for customers, journeys, templates, and empty campaign/segment states. Persistent Lucy conversations, project organization, parallel task management, unified inbox, image and video editing, live SMS, billing, and revenue attribution are missing or unverified. Several missing items belong to later expansion, not to the first workspace slice.

Detail: [PRODUCT_CAPABILITY_GAPS.md](./PRODUCT_CAPABILITY_GAPS.md), [FEATURE_MATRIX.md](./FEATURE_MATRIX.md).

## 9. Architecture options and recommendation

Option A, extend one current Lucy, is too narrow or tenant-unsafe. Option B, a unified orchestrator, is the long-term shape. Option C, incremental workspace architecture on the engage boundary, is the recommendation.

Detail: [ARCHITECTURE_OPTIONS.md](./ARCHITECTURE_OPTIONS.md).

## 10. Remaining blockers and limits

- Paid generation was not run.
- No live send, push, or publish was run.
- Reel library on `main` was not opened.
- Platform product `all` was not re-captured.
- Website installations and social connections were empty or absent.
- Dora insert failure was not executed.
- Cross-tenant reads were not attempted.
- `db:seed` is still broken.
- Accessibility was not a full assistive-technology audit.
- Dev login can show a credential hint after auto-login failure.

These limits are disclosed. They do not make the unrun checks verified.

## 11. Visual evidence

53 PNG files under `evidence/sprint-00b-1/`, plus the 00B set. Login evidence is the clean form. Viewports include 1440, 1280, 768, 390, and 320.

## 12. Risk register

Updated in [RISK_REGISTER.md](./RISK_REGISTER.md). New items cover tenant URL masking, employee UI/API mismatch, Email Studio role gap, and the baseline recommendation.

## 13. Readiness for Sprint 00C

Sprint 00B.1 is ready for owner review. Sprint 00C must not start until the owner approves. The audit is sufficient to plan feature and dependency inventory, provided the owner accepts the baseline recommendation and the disclosed limits.

## 14. Change declaration

Application code: unchanged.
Database schemas: unchanged. The throwaway local database `messign_tenant_audit` was created and migrated by the established e2e seed so the tenant UI could be inspected.
Production configuration: unchanged.
Public website: unchanged.
Commit and push: not done.
Deploy: not done.

Local-only artifacts, not product changes: gitignored env files, throwaway database, e2e credential files under `e2e-engage/.auth/`, and the separate tenant dev servers on ports 3200 and 3201.

## Document index

| Document | Purpose |
|---|---|
| [BASELINE_BRANCH_ASSESSMENT.md](./BASELINE_BRANCH_ASSESSMENT.md) | Git baseline and recommendation |
| [TENANT_EXPERIENCE_AUDIT.md](./TENANT_EXPERIENCE_AUDIT.md) | Real tenant UI |
| [LUCY_BACKEND_COMPARISON.md](./LUCY_BACKEND_COMPARISON.md) | Lucy backends and lifecycles |
| [PERSISTENT_WORKSPACE_FEASIBILITY.md](./PERSISTENT_WORKSPACE_FEASIBILITY.md) | Durable workspace concepts |
| [COMPONENT_EMBEDDABILITY_MATRIX.md](./COMPONENT_EMBEDDABILITY_MATRIX.md) | Component reuse |
| [SECURITY_CLOSURE_REPORT.md](./SECURITY_CLOSURE_REPORT.md) | Security closure |
| [PRODUCT_CAPABILITY_GAPS.md](./PRODUCT_CAPABILITY_GAPS.md) | Gap register |
| [ARCHITECTURE_OPTIONS.md](./ARCHITECTURE_OPTIONS.md) | Options A/B/C |
| [FEATURE_MATRIX.md](./FEATURE_MATRIX.md) | Updated matrix |
| [RISK_REGISTER.md](./RISK_REGISTER.md) | Updated risks |
| [../PROGRESS.md](../PROGRESS.md) | Sprint status |
| [../evidence/sprint-00b-1/README.md](../evidence/sprint-00b-1/README.md) | Screenshot index notes |
| [SPRINT_00B_EXECUTIVE_REPORT.md](./SPRINT_00B_EXECUTIVE_REPORT.md) | Previous 00B report, preserved |
