# Sprint 04 information architecture

**Date:** 2026-12-20
**Status:** Proposal for owner review. Not founder-approved navigation. Not a visual design.
**Contract title:** Information Architecture & Navigation
**Audit:** [SPRINT_04_NAVIGATION_AUDIT.md](./SPRINT_04_NAVIGATION_AUDIT.md)
**Owner report:** [SPRINT_04_EXECUTIVE_REPORT.md](./SPRINT_04_EXECUTIVE_REPORT.md)

OD-027 remains a starting point: Lucy, Projects, Library, Engagement, Social, Insights, with Brand Hub, Connections, and Settings secondary. This proposal researches that grouping. It does not freeze labels or a sidebar.

## 1. Role, persona, and journey mapping

The six roles organize the nine 00D personas. The personas are not deleted.

| Working role | Earlier personas | Starting point | Recurring destinations | Priority journeys | Other 18-journey coverage |
|---|---|---|---|---|---|
| Marketing or e-commerce manager | Marketing manager, e-commerce manager | Lucy Home or Campaigns / Journeys | Projects, Campaigns, Journeys, Templates, Segments | J1, J2, J5, J6, J7, J8 | 4, 5, 6, 7, 8, 13, 14, 18 |
| Social media manager | Social media manager | Lucy Home or Calendar | Library, Calendar, Connections | J3, J4 | 1, 3, 9, 10 |
| Designer or content creator | Content creator, designer | Lucy Home or Library | Editors, Library, Brand Hub | J2, J3, J4, J7 | 1, 2, 3, 13 |
| CRM or engagement manager | CRM manager | Customers or Journeys | Customers, Segments, Journeys, Templates | J6, J9 | 6, 7, 8, 10 |
| Owner or executive | Business owner, CEO or executive | Lucy Home review items or Insights | Approvals, Insights, Settings read | J8 | 11, 12, 18 |
| Organization administrator | Organization administrator | Settings or Connections | Settings, Connections, team later | Supports all journeys | 15, 16 |

Journey 16 onboarding and journey 17 brand guidelines are not priority journeys. They remain in the 18. Journey 2 image editing and journey 10 inbox remain approved and later.

## 2. Conceptual hierarchy

1. **Lucy Home** starts a task, resumes work, and shows items waiting for review. It is not a dense dashboard.
2. **Projects, tasks, conversations, artifacts, versions** are the durable work. A conversation is attached to that work. It is not a second product.
3. **Editors** open an artifact and return to the same project and conversation.
4. **Operational records** stay directly reachable: customers, segments, journeys, campaigns, templates, library, calendar, analytics, connections, Brand Hub, settings, and future inbox.
5. **Review states** are discoverable from Home, the artifact, and the operational record: draft, generating, ready for review, approved, rejected, scheduled, sent or published or activated, failed, cancelled, paused.
6. **Organization context** shows organization, role, brand status, and connection status. Secrets stay in Connections.

## 3. Two navigation structures

### Model A — Lucy plus grouped destinations

Primary: Lucy, Projects, Library, Engagement, Social, Insights.
Secondary: Brand Hub, Connections, Settings.
Engagement contains Customers, Segments, Journeys, Campaigns, Templates.
Social contains Calendar, and later Inbox and comments.
A record can be opened from its group or from Lucy.

### Model B — Lucy plus the current operational tabs

Primary: Lucy, Customers, Journeys, Campaigns, Segments, Templates, Email Studio, Settings.
Projects, Library, Social, and Insights appear only inside Lucy until those products exist.

### Evaluation

| Criterion | Model A | Model B |
|---|---|---|
| Nine priority journeys | Home, project, editor, review, and direct record each have a place | Direct tabs match today’s tenant habits. Projects and resume have no home. |
| First use | More labels to learn | Fewer labels, but Lucy is one tab among operations |
| Return visit | Unfinished work and review have a place | Return still depends on remembering a tab |
| Direct professional access | Records stay reachable inside Engagement | Strongest match to current tabs |
| Mobile | Groups can collapse. Labels must stay short | Many top-level tabs already wrap at 390px in the audit |
| 91-capability growth | Inbox, library, calendar, insights have a group | New capabilities crowd the tab strip |

**Recommendation:** Model A, as a research structure only. Trade-off: it asks current tenants to learn groups, while Model B preserves today’s tab strip and has no durable place for projects, library, or review. Model A must keep every current tenant tab reachable inside Engagement, so Customers, Journeys, Campaigns, Segments, and Templates are not hidden behind chat. Sprint 06 still owns visual direction. This is not a founder-approved sidebar.

## 4. Wayfinding

- **Global navigation** reaches Lucy Home and the destination groups. It does not change with the open artifact.
- **Contextual navigation** belongs to the open project, artifact, or record: versions, review, related customer or journey.
- **Search or command entry** is justified for returning professionals who know a customer, campaign, or project name. It is a proposed capability, not a current tenant feature. Hypothesis: experts use it more than novices.
- **Orientation** names the group, the record, and the state. A breadcrumb or equivalent is required. The visual form is not chosen.
- **Recent work** on Home is a short list, not every module.
- **Deep links** open the same record id from Lucy and from the operational interface.
- **Empty states** say what is missing and the next safe action. They do not imply a send.
- **Back and return** restore the previous project or record. Unsaved work asks save or discard.
- **Parallel tasks** stay listed. Switching tasks does not close the other task.
- **Same artifact:** Lucy opens artifact id X. Library or the editor opens the same id X. The conversation link remains on the artifact.

## 5. Destination map

Status words: verified current, implemented-unverified, prototype, future, proposed. Proposed means no current tenant route.

| Proposed destination | Current route or tab | Owner area | Role access | Record | Status | Capabilities |
|---|---|---|---|---|---|---|
| Lucy Home | None. Tenant lands on Customers | Lucy | Signed-in tenant | Home state | Proposed | LUCY-007 |
| Composer / conversation | Admin Lucy Studio tab; Email Studio separate | Lucy | Admin for current Lucy tab | Conversation | Current tab verified empty; persistence future | LUCY-003, LUCY-005, LUCY-006 |
| Projects | None | Projects | Tenant, by permission | Project | Proposed | PROJECT-001 |
| Tasks | None as a user list | Projects | Tenant | Task | Proposed | PROJECT-002 |
| Library | None for tenants | Library | Tenant | Artifact | Future. Platform hub is not tenant-reachable | MANAGE-002, PROJECT-003 |
| Email Studio | `/marketing/email-studio` | Library / editor | Engage user today | Email project | Verified empty list; generation unverified | CREATE-005 |
| Customers | `/marketing` tab | Engagement | Engage user | Customer | Verified list and trail | MANAGE-001 |
| Segments | Tab | Engagement | Read all; write admin | Segment | Verified empty state | AUTOMATE-002 |
| Journeys | Tab | Engagement | Read; write admin | Journey | Verified fixture open | AUTOMATE-001, AUTOMATE-007 |
| Campaigns | Tab | Engagement | Read; send admin | Campaign | Verified empty; send not clicked | ENGAGE-001 |
| Templates | Tab | Engagement | Read; write admin | Template | Verified two templates | MANAGE-009 |
| Calendar | Tenant URL shows hub | Social | Future tenant | Schedule | Future for tenants | MANAGE-003 |
| Inbox | None | Social | Future | Thread | Future | MANAGE-006 |
| Insights | Journey results exist in panel | Insights | Engage reader | Metrics | Partial | UNDERSTAND-002 |
| Brand Hub | Tenant shop URL shows hub | Secondary | Future tenant | Brand | Future for tenants | BRAND-001, BRAND-003 |
| Connections | Settings / shop, not a tenant social suite | Secondary | Admin | Connection status | Implemented-unverified | MANAGE-005, SECURITY-003 |
| Settings | Admin tab | Secondary | Admin | Settings | Verified screen | ENGAGE-008, PLATFORM-002 |
| Image editor | None | Editor | Future | Image version | Future | CREATE-002 |
| Video editor | None | Editor | Future | Reel version | Future | CREATE-004 |
| Pop-ups | Tenant builder URL shows hub | Engagement or Social | Future | Pop-up | Future for tenants | ENGAGE-005 |
| Live SMS | No live adapter | Campaigns | Future | Message | Future | ENGAGE-002 |

Legacy marketing email send and current Instagram publish are not Lucy destinations for approval-safe execution. ENGAGE-009 and MANAGE-004 stay blocked for that use.

## 6. Information at each level

| Level | Show immediately | Do not put here |
|---|---|---|
| Lucy Home | Start, short unfinished list, items waiting for review, missing setup | Full customer table, all metrics, every channel control |
| Project or task | Goal, artifacts, task status, conversation link | Organization settings |
| Beside an editor | Artifact name, version, save state, brand context, return to Lucy | Send controls unless the user opened review |
| Operational interface | The record list, status, consent or readiness, permitted actions | A second copy of the artifact |

## 7. Where review controls are discovered

- Home: items waiting for this user’s review.
- Artifact: state label, and Review if the user may request or decide.
- Operational record: the same state on the campaign, journey, or post.
- Execution control appears only for a user with execution permission, after approval, consent, and gate. A blocked control names the reason.
- Recommendation cards offer Open or Dismiss. They do not offer a silent Send.
- Future automation, when verified, shows scope, limit, audit, Pause, and Revoke in Settings or the automation record. It is not shown as available now.

Planning rules carried forward, not implemented: material change returns work to review; draft permission is separate from approval, scheduling, and execution; recommendations do not execute.

## 8. Priority journey continuity

| Journey | Start | Find the record | Change or review | Leave and resume |
|---|---|---|---|---|
| J1 Home | Proposed Lucy Home | Unfinished list | Start or open | Home remains the return point |
| J2 Email | Lucy or Email Studio | Email project id | Editor, save version | Reopen project. Current handoff is not yet safe |
| J3 Instagram | Lucy or Library, future | Post artifact | Edit, submit review | Draft remains unpublished |
| J4 Reel | Lucy or future library | Reel task | Preview, later editor | Task status survives leave. Future |
| J5 Multichannel | Lucy project, future | Project and child artifacts | Per artifact | Project reopens with each state |
| J6 Journey | Journeys tab or Lucy | Same journey id | Draft, then separate approval | Journeys tab remains the direct path |
| J7 Parallel | Home task list, future | Either task | Switch without closing the other | Both visible after refresh. Future |
| J8 Approval | Home review item or record | Saved version | Approve or decline | Same review reopens. Approval is not send |
| J9 Direct record | Customers, Campaigns, or Journeys | List and deep link | Read or edit by role | No chat required. Refresh restore is a requirement; customer panel restore is not current |

## 9. Language, keyboard, responsive, screen reader

- English labels first. Turkish labels are required for every destination and state. Working pairs for testing, not final copy: Lucy / Lucy, Projects / Projeler, Library / Kitaplık, Engagement / Etkileşim, Social / Sosyal, Insights / İçgörüler, Brand Hub / Marka, Connections / Bağlantılar, Settings / Ayarlar, Customers / Müşteriler, Journeys / Yolculuklar, Campaigns / Kampanyalar.
- Long Turkish labels must wrap or shorten without hiding the destination.
- Every destination and review action is reachable by keyboard.
- At narrow widths, groups collapse. Current tenant tabs already wrap at 390px. The proposal must not add a second wrapping strip.
- Screen-reader orientation announces the destination, the record name, and the state.
- No palette, type, or high-fidelity layout is selected.

## 10. Later participant tasks

Not conducted. Do not treat these as findings.

1. Start from Home and resume unfinished work.
2. Open a customer without chat, then open the same customer from Lucy.
3. Edit an email and return to Lucy.
4. Find a post that is waiting for review.
5. Switch between two tasks.
6. Say whether approving a campaign sends it.
7. Repeat the destination names in Turkish and note any label that does not fit.

## 11. Assumptions and risks

- Model A is a recommendation, not an approved navigation.
- Persistence, library, Brand Hub, and review queues do not exist for tenants yet. The IA must label them proposed.
- Current routes stay until a verified replacement exists.
- B-01 and B-02 remain prerequisites for later implementation.
- Mobile and Turkish label tests are unvalidated.
