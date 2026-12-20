# Technical blocker register

**Sprint:** 00E
**Status:** Open blockers carried forward. None is resolved by this sprint.

| ID | Blocker | Severity | Evidence | Capability | Sprint | Required resolution | Owner | Blocks | Acceptance test |
|---|---|---|---|---|---|---|---|---|---|
| B-01 | Latest `main` not verified for implementation | High | E1 historical baseline `a14b8875` | OD-020 | Before implementation | Verify latest appropriate `main` | Engineering, owner accepts | Integration, pilot, production | Recorded commit and diff review |
| B-02 | Feature-branch work not reconciled | High | E1 checkout `5b911167` | CREATE-005, CREATE-012 | Before implementation | Reconcile persist-send and reel library without losing work | Engineering | Integration | Both Email Studio persist-send and reel library present |
| B-03 | Lucy conversation persistence missing | High | E1 | LUCY-005 | 08 | Tenant-safe conversation store | Engineering | Integration, pilot, production | Thread reopens after refresh and login; other tenant refused |
| B-04 | Lucy permission model missing | High | E1 | SECURITY-004 | Foundation | Operation-specific Lucy permissions | Engineering, owner | Integration, pilot, production | Lucy external action refused without grant |
| B-05 | Instagram direct publish skips approved status | High | E1 | MANAGE-004 | 11 | Same approval policy as calendar publish | Engineering | Lucy publish, pilot | Unapproved draft cannot publish |
| B-06 | Web push ignores `SEND_MODE` | High | E1 | ENGAGE-004 | Foundation / 11 | OD-023 centralized controls | Engineering | Lucy push, pilot | Push refused when send mode forbids it |
| B-07 | Legacy marketing email send-state path | Medium | E1 | ENGAGE-009 | Foundation | OD-026 retire or gate after dependency analysis | Engineering | Lucy email execution | Path cannot mark sent outside controls |
| B-08 | Email Studio singleton state | High | E1 | CREATE-005, FOUNDATION-009 | 09 / 10 | Workspace-scoped store | Engineering | Editor embedding | Two workspaces edit different projects independently |
| B-09 | SessionStorage export handoff | High | E1 | CREATE-005 | 09 / 10 | Artifact-id handoff | Engineering | Editor embedding, recovery | Refresh restores project without sessionStorage |
| B-10 | Unlayer tenant availability and embedding | Medium | E1, E3 tenant route shows hub | CREATE-006 | 10 | Tenant access and usable width | Engineering, design | Integration | Tenant can open, save, and recover a design |
| B-11 | `db:seed` omits `tenant_id` | High | E1, E3 00B failure | FOUNDATION-007 | Before implementation | Reproducible local seed | Engineering | Development baseline | Fresh migrate plus seed succeeds |
| B-12 | E4 providers unverified | High | E1, no E4 | ENGAGE-001, ENGAGE-003, MANAGE-004, CREATE-001, ENGAGE-004 | 11 / 14 | Authorized provider verification | Engineering, owner | Pilot, production | Provider receipt recorded for each live channel claimed operational |
| B-13 | Reel library runtime on `main` unverified | Medium | E1 Git only | CREATE-012 | Before integration | Open and verify on verified baseline | Engineering | Integration | Saved reel reopens |
| B-14 | Marketing Lucy not tenant-reachable | High | E3 | LUCY-002 | Foundation | Keep tenant Lucy on engage boundary | Engineering | Pilot | Tenant token cannot call marketing Lucy |
| B-15 | Lucy Studio HTTP lacks manager/admin tool roles | Medium | E1 | LUCY-002, SECURITY-001 | Foundation | Align HTTP roles with tool roles or replace the path | Engineering | Platform Lucy exposure | Unauthorized role refused |
| B-16 | Employee UI shows writes the API refuses | Medium | E3 | SECURITY-001 | Integration | UI matches server authorization | Engineering, design | Pilot | Employee cannot start a refused write from the UI |

## Design impact

B-01 through B-16 do not block Sprint 01 research or labeled prototypes. B-03, B-04, B-08, and B-09 block production Lucy integration. B-05, B-06, B-07, and B-12 block customer-facing execution. B-11 blocks a reproducible development baseline.
