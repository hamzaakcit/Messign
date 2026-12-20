# Sprint 03 journey and needs synthesis

**Date:** 2026-12-20
**Status:** Ready for owner review. Hypotheses and a research protocol. No participant sessions were conducted.
**Architecture:** [SPRINT_02_EXPERIENCE_ARCHITECTURE.md](./SPRINT_02_EXPERIENCE_ARCHITECTURE.md)
**Flows:** [SPRINT_02_FLOWS.md](./SPRINT_02_FLOWS.md)
**Owner report:** [SPRINT_03_EXECUTIVE_REPORT.md](./SPRINT_03_EXECUTIVE_REPORT.md)

## Evidence classes

| Class | What this sprint uses |
|---|---|
| Observed Messign behavior | Tenant audit: login, customer hub, customer trail, journey open, empty campaigns and segments, Email Studio empty state, employee UI mismatch, refresh drops the customer panel. |
| External sources | Sprint 01 and Sprint 02 documentation findings. Not Messign user evidence. |
| Founder direction | Lucy-first, direct operational access, approval before external action, English-first with Turkish second. |
| Design hypotheses | Role needs, journey friction, timing targets, and the two approval policies below. |
| User research | None. No interviews, scores, or preference findings. |

The nine 00D personas remain unvalidated. This sprint groups them into six role hypotheses.

## 1. Role hypotheses

| Role | Objective | Permission need | Information need | Workflow difference |
|---|---|---|---|---|
| Marketing or e-commerce manager | Prepare campaigns and journeys | Draft; approval and send only if granted | Audience, consent, readiness, unfinished work | Mix of Lucy brief and direct campaign or journey records |
| Social media manager | Prepare posts and later replies | Draft and schedule request; publish only if granted | Calendar, connection status, review state | Needs library and calendar. Inbox is future. |
| Designer or content creator | Edit the artifact | Edit drafts. No execute by default | Brand facts, versions, editor | Direct editor more than chat |
| CRM or engagement manager | Inspect customers, consent, journeys | Read customers; writes by role | Trail, consent, failed messages | Direct records first. Lucy assists. |
| Business owner or executive | Decide and see risk | Approve or delegate | Pending approvals, outcome, uncertainty | Low density. Not an editor-first path. |
| Organization administrator | Roles, connections, send controls | Admin operations. Secrets write-only | Connection state, readiness, audit | Settings and Connections, not Lucy chat |

Where roles overlap: marketing and e-commerce managers share campaign and journey preparation. Owner and executive share decision review. Designer and content creator share artifact editing. They stay separate where permissions or density differ.

Current evidence: the tenant has admin and employee. Employee API writes return 403, while the UI still shows create buttons. That mismatch is observed. It is not a user-research finding.

## 2. Journeys

Each journey is a target task. Current behavior is stated separately. Acceptance criteria are hypotheses until tested.

### J1. Start a new task from Lucy Home

- **Objective:** Begin work or resume it.
- **Start:** Signed-in tenant. Today the landing is the customer hub, not Lucy Home.
- **Inputs:** Intent. Useful context: unfinished projects, items waiting for review, role.
- **User decides:** Start new, resume, or open a direct tool. **Lucy may suggest:** a recent project or a missing setup item, labeled as a suggestion.
- **Transition:** Home to composer, or home to a direct interface.
- **States:** Empty first use, returning with unfinished work, blocked setup.
- **Load:** A home that lists every module forces scanning. A blank composer forces recall.
- **Recovery:** Leaving home must not discard a typed request that was not sent.
- **Boundary:** Home does not send or publish.
- **Current:** LUCY-007 proposed. Tenant lands on customers. Verified.
- **Hypothesis:** A returning user can name their unfinished work from the home without searching chat history.
- **Accept when tested:** In a labeled prototype, the user opens the unfinished item or starts a new task, and can also open Customers without using chat.

### J2. Create, edit, and save a branded email

- **Objective:** A saved editable email. Not a send.
- **Inputs:** Offer or purpose. Useful context: confirmed brand facts, prior template.
- **User decides:** Accept, edit, or discard. **Lucy may suggest:** subject and structure.
- **Transition:** Composer to Email Studio, then back with the saved version.
- **Artifacts:** Email project and version.
- **Load:** Losing the draft on handoff. Brand facts the user cannot see.
- **Recovery:** Refresh reopens the project. Undo restores the previous version.
- **Boundary:** Save is not approval or send.
- **Current:** Project list verified. Generation not invoked. Brand Hub absent for tenants. Handoff uses sessionStorage. B-08, B-09.
- **Hypothesis:** The user can change one section and find the same draft after refresh.
- **Accept when tested:** Saved version reopens. Unsaved leave asks save or discard. No send occurs.

### J3. Instagram post prepared for review

- **Objective:** A post draft submitted for review. Not published.
- **Inputs:** Product and channel. Useful context: brand, prior posts if a library exists.
- **User decides:** Submit or keep editing. **Lucy may suggest:** caption and format.
- **Transition:** Draft to editor to review.
- **Load:** Treating a generated image as editable when only regeneration exists.
- **Recovery:** Draft survives leave. Reject returns it to draft.
- **Boundary:** Review is not publish. Publish stays blocked until OD-025 and B-05.
- **Current:** Platform draft path unverified. Tenant library and social tabs missing. Image editor missing.
- **Hypothesis:** The user can say whether the post is unpublished.
- **Accept when tested:** Review shows the saved version and states that publish has not happened.

### J4. Prepare a Reel and resume later

- **Objective:** Leave and later reopen the same Reel task.
- **Inputs:** Product, length. Useful context: brand, existing reel if any.
- **User decides:** Wait, leave, cancel, or retry. **Lucy may suggest:** a package.
- **Transition:** Task status remains visible after leave.
- **Load:** A long job with no status. Confusing preview with a timeline editor.
- **Recovery:** Resume shows generating, failed, or ready. Cancel does not delete a completed prior version.
- **Boundary:** Generation is not publish. Paid generation stays gated.
- **Current:** Reel generation unverified. Timeline editor missing. Library runtime unverified.
- **Hypothesis:** After leaving, the user can find the task and its status.
- **Accept when tested:** With a fixture job, status is visible after navigation away. No paid provider call in the test unless separately authorized.

### J5. Multichannel campaign from one brief

- **Objective:** One project with separate channel drafts.
- **Inputs:** Brief, channels, date. Useful context: connections and consent.
- **User decides:** Which channels to include. **Lucy may suggest:** a channel set, and must name unavailable channels.
- **Transition:** Project to each artifact editor.
- **Load:** One status for the whole launch hides a failed channel.
- **Recovery:** Each artifact keeps its own version and review state.
- **Boundary:** Each external channel has its own approval. No silent send.
- **Current:** PROJECT-001 missing. CREATE-011 partial. Tenant pop-ups missing.
- **Hypothesis:** The user can see which channel drafts exist and which channels are unavailable.
- **Accept when tested:** Project shows per-artifact state. Unavailable channel is named.

### J6. Inspect or prepare an abandoned-cart journey

- **Objective:** Understand or draft a journey. Not activate it.
- **Inputs:** Journey id or brief. Useful context: templates, consent, trigger.
- **User decides:** Edit, request approval, or leave active. **Lucy may suggest:** delay and channel.
- **Transition:** Lucy or Journeys opens the same journey record.
- **Load:** Draft and active looking the same. Activation mixed with save.
- **Recovery:** Unsaved journey edits ask before leave. Stop was not clicked in the audit.
- **Boundary:** Save, approve, and activate stay separate.
- **Current:** Fixture journey open verified. Approve and activate not clicked. Lucy journey tool missing.
- **Hypothesis:** The user can tell a draft journey from an active one, and can open it without chat.
- **Accept when tested:** Direct Journeys path and Lucy path open the same record. Activation does not occur on inspect.

### J7. Resume a project while another task runs

- **Objective:** Continue one project without losing a running task.
- **Inputs:** Project and task ids.
- **User decides:** Switch, cancel, or retry. **Lucy may suggest:** nothing that cancels the other task.
- **Transition:** Task list to either workspace.
- **Load:** A second task that replaces the first editor state.
- **Recovery:** Refresh shows both tasks. Retry uses the same task id.
- **Boundary:** Neither task executes externally by itself.
- **Current:** PROJECT-002 missing. Email Studio singleton. Customer panel lost on refresh. Verified loss of panel state.
- **Hypothesis:** Both tasks remain visible after refresh.
- **Accept when tested:** Two fixture tasks remain distinct after refresh. Opening one does not clear the other.

### J8. Review and approve a proposed action

- **Objective:** Approve or decline a saved version.
- **Inputs:** Artifact version, audience or channel, account, timing, consent, readiness.
- **User decides:** Approve, reject, or edit. **Lucy may suggest:** risks. Lucy does not approve.
- **Transition:** Review opens the same record. Execution is a later explicit action.
- **Load:** Approval without seeing audience or channel.
- **Recovery:** Reject keeps the draft. A material edit after approval returns the work to review.
- **Boundary:** Approval is not send. Recommendation is not approval.
- **Current:** Approval routes partial. Lucy proposal identity missing. Instagram publish skips approved.
- **Hypothesis:** The reviewer can state what will happen if they approve, and that approval alone does not send.
- **Accept when tested:** Review shows version, audience or channel, and execution state. Decline produces no external action.

### J9. Open a customer, campaign, or journey without chat

- **Objective:** Reach the operational record directly.
- **Inputs:** Record identity or list search.
- **User decides:** Open, edit if permitted. **Lucy may suggest:** a record, but is not required.
- **Transition:** Direct interface. Lucy can later open the same id.
- **Load:** Forcing chat for a lookup. High-density lists that hide consent or status.
- **Recovery:** Refresh should restore the open record. Today customer detail does not.
- **Boundary:** Read follows role. Employee write refusal must match the UI.
- **Current:** Customers and journey open verified. Campaign list empty. Employee UI mismatch verified.
- **Hypothesis:** An expert can open the record and complete a read task without starting a conversation.
- **Accept when tested:** Customer, journey, and campaign records open from their lists. Refresh behavior is recorded honestly.

## 3. Psychology principles

These are design consequences, not findings that Messign users prefer a pattern.

| Principle | Consequence for a Messign user |
|---|---|
| Recognition versus recall | Unfinished projects, review items, and record names should be visible. The user should not have to remember a chat title to resume. |
| Cognitive load and progressive disclosure | Home shows start, resume, and waiting review. Journey delays, Liquid, and channel settings stay on the record until needed. |
| First use and return | First use needs a useful empty state and missing setup. Return needs unfinished work. Today both land on the customer hub. |
| Context visibility | Brand, audience, channel, and account status are visible and correctable before review. |
| Trust in AI output | The draft is labeled draft. The user can compare versions. Lucy names missing or unverified data. |
| Control and recovery | Save, discard, cancel, retry, and version restore are available. A failed generation keeps the previous version. |
| Progress feedback | A Reel or email generation shows generating, failed, or ready after the user leaves the page. |
| Predictable switching | Opening an editor keeps the artifact id. Returning does not drop unsaved work without a choice. |
| Novice and expert | A novice can start from Lucy. An expert can open Journeys or Customers directly. |
| Operational density | Customer and journey lists can be denser than Lucy Home. Consent and status stay visible in those lists. |

## 4. Approval policies

Both policies are consistent with the approved vision. They are not yet founder-confirmed as detailed rules. Final authorization design remains later.

**Material edit returns approved work to review.** Recommended. A material edit changes what a customer would receive or who would receive it: message content, creative, audience or segment, channel, sending account, schedule or timing, and journey structure or activation conditions. A non-material edit is a label, internal note, or name that does not change delivery. Edge cases: a typo fix is still material if the sent content changes; changing a test recipient is material if it can reach a customer; saving without a content change is not material. If the classification is uncertain, treat the edit as material.

**Draft rights separate from approval, schedule, and execution.** Recommended. An authorized member may create and edit drafts. Approval, scheduling, and execution require separately granted permissions. Current employee UI shows writes the API refuses, so the future UI must match the grant.

Authorized automation remains a future option with scope, limits, audit, pause, and revocation. It stays unavailable until those controls are implemented and verified. A recommendation must not become an external action.

## 5. Research protocol

No participants were contacted. No sessions were run. The questions below are unvalidated.

**When authorized:** 5 to 8 sessions, mixed roles, no customer personal data in notes. Record role and task context only.

**Neutral tasks:**

1. You have unfinished work from yesterday. Find it and continue.
2. Create an email for a product and change one section. Do not send.
3. Prepare an Instagram post and get it ready for someone else to review. Do not publish.
4. Start a Reel, leave, and come back to it.
5. Open the abandoned-cart journey and say whether it is active. Do not activate it.
6. A second task is still running. Continue the first project.
7. Review a proposed send and approve or decline it.
8. Open a customer record without using chat.

**Record:** observed actions separately from statements. Note difficulties and successful completions. Do not score preference from one session.

**Limits:** prototype only, labeled. No live send, publish, or paid generation.

## 6. Design sequence

Keep the 91-capability vision. Immediate design focus:

1. Lucy Home, first use, and return. Depends on persistence hypotheses, not on inbox.
2. Composer, visible context, and clarification.
3. Email draft to editor and back, including unsaved recovery.
4. Direct customers, journeys, and campaigns, including refresh and role match.
5. Review and approval states.
6. Parallel task visibility.
7. Instagram review draft, with publish still blocked.
8. Reel resume as a status and preview task. Timeline editing later.
9. Later: image editor, video editor, inbox, live SMS, pop-ups. Still approved.

## 7. Experience requirements

Timing numbers are hypotheses until tested.

| ID | Requirement | Hypothesis criterion |
|---|---|---|
| UX-01 | First use shows what Lucy can do and what setup is missing. | User can start a draft or open a direct tool without a tour. |
| UX-02 | Return shows unfinished work and items waiting for review. | User can resume without searching chat history. |
| UX-03 | Composer shows editable context. | User can change or remove brand, channel, or project context before treating a draft as ready. |
| UX-04 | Clarification is limited to facts that change the result. | A complete brief is not blocked by optional questions. |
| UX-05 | Editor handoff uses the artifact id. | Refresh reopens the same draft. |
| UX-06 | Unsaved leave asks save or discard. | No silent loss in the prototype task. |
| UX-07 | Parallel tasks stay visible. | Two tasks remain distinct after refresh. |
| UX-08 | Operational records open without chat. | Customer, journey, and campaign tasks can be completed directly. |
| UX-09 | Review shows version, audience or channel, account, and timing. | Approver can say what execution would do. |
| UX-10 | Approval does not execute. | Decline and approve-without-send both leave no external action. |
| UX-11 | Empty, loading, error, blocked, and recovery states name the reason. | Blocked send names permission, consent, approval, connection, or send mode. |
| UX-12 | English is primary. Turkish strings must fit the same states. | No state depends on an untranslated label in the Turkish pass. |
| UX-13 | Status is not color alone. Controls are keyboard reachable. | Review and blocked states remain understandable without color. |

A  hypothesis for later timing tests: a returning user reaches the unfinished item within a short scan. No timing result exists.

## 8. Current versus target

| Need | Current evidence | Target |
|---|---|---|
| Lucy Home | Missing. Customer hub is the landing. | J1 |
| Persistent conversation | Missing | J2, J7 |
| Email project list | Verified, limited | J2 |
| Email generation and handoff | Unverified; handoff fragile | J2 |
| Instagram review | Missing on tenant | J3 |
| Reel resume | Unverified | J4 |
| Multichannel project | Missing | J5 |
| Journey inspect | Open verified; activation unclicked | J6 |
| Parallel tasks | Missing | J7 |
| Approval of a Lucy proposal | Missing | J8 |
| Direct customer and journey access | Verified for list and open | J9 |
| Inbox reply | Missing | Not a Sprint 03 live journey |

## 9. Assumptions and gaps

- Roles are hypotheses.
- No user session was available or authorized.
- Live providers remain unverified.
- Logged-in competitor behavior remains unverified.
- Mobile product behavior remains unverified.
- Whether a typo is always material is left to authorization design, with the safe default stated above.

## 10. Input for Sprint 04

Sprint 04 should not start until this sprint is reviewed. If accepted, navigation research should test:

- Lucy Home as the return point, with direct access to Customers, Journeys, Campaigns, Templates, and Settings.
- Which operational records are primary for each role hypothesis.
- How review items are reached without making Home a full dashboard.
- English and Turkish labels for the states in Sprint 02.
- No final sidebar, palette, or type decision in the handoff.
