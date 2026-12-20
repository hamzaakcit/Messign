# Risk register

**Sprint:** 00B, updated in 00B.1

| ID | Risk | Severity | Impact | Evidence | Mitigation for later work |
|---|---|---|---|---|---|
| R-01 | Redesign treats the offer hub as if it were a persistent Lucy workspace | High | Wrong architecture | Lucy Studio state is local; hub is a list | Design conversation persistence before UI build |
| R-02 | Tenant users are given Company-OS Lucy routes | High | Tenant isolation failure | `reimbursementAuth` and ADR-017 | Keep tenant Lucy on `/api/engage` |
| R-03 | Navigation consolidation deletes send or consent controls | High | Compliance and data loss | Engage settings, unsubscribe, gate | Hide only; keep APIs and admin gates |
| R-04 | Lucy is allowed to send or publish | High | Unauthorized customer contact | ADR-009; campaign start is admin-only | Keep human approval and send gate |
| R-05 | Web push sends while operators believe `SEND_MODE=off` stops every channel | High | Unexpected customer notification | `pushDispatch.ts` has no `SEND_MODE` check | Document and decide explicitly before any Lucy push action |
| R-06 | SMS is presented as available | Medium | False product claim | No live SMS adapter | Mark SMS as partial until an adapter exists |
| R-07 | Paid generation during design exploration | Medium | Cost | Fal image and reel paths | Use existing assets; require approval for new generation |
| R-08 | Public website regressions from shared SPA work | High | Public launch surface | Shared `client/` | Keep public routes out of redesign diffs |
| R-09 | Stale docs drive scope | Medium | Rebuild of already-built engage features | 2026-11-07 maturity matrix | Use this audit, then re-verify in 00C |
| R-10 | Audit checkout is not `main` | Medium | Findings may differ from production branch | Feature branch lacks the saved reel library that `main` has | Use `main` @ `a14b8875` as the future baseline if the owner accepts the 00B.1 assessment |
| R-11 | Local runtime incomplete | Medium | Visual claims weaker than source claims | See TESTING_REPORT | Do not mark visual audit complete without screenshots |
| R-12 | Personal data enters model prompts | High | Privacy | ADR-009; Studio PII screen | Keep screening; do not add profile data to prompts |
| R-13 | Credential forms leak secrets into logs or docs | High | Secret exposure | Credential store design | Write-only UI; never screenshot secrets |
| R-14 | Journey or campaign activation from a redesigned Lucy without admin checks | High | Unauthorized send | `requireEngageAdmin` on campaign create | Preserve server checks |
| R-15 | Tenant marketing URLs render the customers hub with a misleading breadcrumb | Medium | Users and later redesign work misread missing pages as present | 00B.1 tenant screenshots | Treat those routes as absent on the tenant surface |
| R-16 | Employee UI opens create editors that the API refuses | Medium | Confusing permission model; later Lucy UI may copy the same gap | Employee screenshots; API 403 | Hide or disable writes in the UI; keep server checks |
| R-17 | Email Studio generate and publish-template are open to any engage user | High | Employee can generate or publish a template if a later UI exposes it | Route uses `requireEngageUser` only; employee generate reached validation | Owner decision, then align with template admin checks |
| R-18 | Dev login failure shows a credential hint | Medium | Local tenant and demo credentials appear in the UI | Observed on the tenant login page; screenshots discarded | Keep hints out of evidence; fix only in a later authorized sprint |
| R-19 | Redesign starts from the feature branch instead of `main` | Medium | Misses the saved reel library already on `main` | Identical persist-send patch; `main` has #159 | Follow the baseline recommendation |
| R-20 | Instagram publish does not require approved content status | High | A manager can publish an unapproved draft | `shareToInstagram` checks channel and live mode, not `approved` | Require the same approval check as calendar publish |
| R-21 | Legacy marketing email send ignores `SEND_MODE` | Medium | Campaign row can be marked sent while operators believe sending is off | `sendEmailCampaign` updates status only; no provider call found | Gate or retire that path before Lucy can call it |
| R-22 | Two embedded Email Studios would share one Zustand store | Medium | Split view corrupts the active project or prompt | `useEmailStudioStore` is a module singleton | Scope the store before embedding two instances |

No production incident was observed in this audit. These are code and process risks.
