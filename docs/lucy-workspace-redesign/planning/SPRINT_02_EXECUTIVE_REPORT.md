# Sprint 02 executive report

**Date:** 2026-12-20
**Status:** Accepted on 2026-12-20 as the product-architecture baseline for progression, subject to the founder’s review. This does not certify unverified functionality or resolve technical blockers.
**Scope:** Product and experience architecture only. No implementation, visual direction, or Sprint 03.

Detail: [SPRINT_02_EXPERIENCE_ARCHITECTURE.md](./SPRINT_02_EXPERIENCE_ARCHITECTURE.md)
Flows: [SPRINT_02_FLOWS.md](./SPRINT_02_FLOWS.md)
Evidence: [../evidence/sprint-02/README.md](../evidence/sprint-02/README.md)

## 1. Architecture in one page

Lucy is the primary entry. Projects, tasks, artifacts, and versions are the durable work. Conversation discusses that work. Editors and operational interfaces open the same records. A professional can open Customers, Journeys, Campaigns, and the other records without chat.

A draft, a review, an approval, and an external action are different states. A recommendation is not an action. Authorized automation stays unavailable until permissions, gate, consent, audit, limits, and revocation exist and are verified.

## 2. What is current and what is target

Verified within audit limits: tenant isolation, login, surface routing, customer trail, consent, sending settings, Email Studio empty state and project list, fixture journey open.

Not current Lucy behavior: persistent conversations, Lucy projects, parallel tasks, tenant library, tenant Brand Hub, image editor, timeline editor, inbox, Lucy campaign proposal, approval-safe Instagram publish, live provider sends.

## 3. Research update

Braze official docs were readable in the browser on 2026-12-20. Approval is off by default, a saved edit resets approval, and Operator launch still requires confirmation. This is documentation, not a dashboard observation. Messign architecture uses the prepare-then-confirm pattern and does not adopt approval-off as a default.

Logged-in competitor apps, mobile product UI, and Messign user research remain open.

## 4. Priority

Keep the Sprint 00–14 roadmap. Sequence later work as: research and design; persistence, isolation, and permissions; reuse of verified records and Email Studio; tenant library, approval-safe social, campaign drafts, and journey prepare; then missing editors, inbox, and later intelligence. P1 capabilities are not equal. Approved later scope stays in the vision.

## 5. Decisions

Accepting this sprint accepts a planning map only.

Optional founder input, not required to record the map:

1. Confirm that an edit to an approved version returns it to review before execution.
2. Confirm that employees may prepare drafts while approval and send stay with authorized roles, once SECURITY-001 is aligned.
3. OD-026 remains deferred.

## 6. Change declaration

Created:

- `planning/SPRINT_02_EXPERIENCE_ARCHITECTURE.md`
- `planning/SPRINT_02_FLOWS.md`
- `planning/SPRINT_02_EXECUTIVE_REPORT.md`
- `evidence/sprint-02/`

Updated: owner decisions, master specification status, roadmap, acceptance criteria, UX research index, visual review log, progress, product inventory status, Sprint 01 executive status line.

Unchanged: application code, schemas, routes, public website, branch `feat/email-studio-persist-send`. No commit, push, deploy, send, publish, or paid generation. Sprint 03 has not started.
