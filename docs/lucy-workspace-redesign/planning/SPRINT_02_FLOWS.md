# Sprint 02 end-to-end flows

**Date:** 2026-12-20
**Status:** Target flows with current evidence marked. Not live product behavior.
**Architecture:** [SPRINT_02_EXPERIENCE_ARCHITECTURE.md](./SPRINT_02_EXPERIENCE_ARCHITECTURE.md)

Labels: **Verified** means the audit observed that limited behavior. **Partial** or **unverified** means code or UI exists without the claimed runtime proof. **Future** means missing or proposed.

## 1. Create, edit, and save a branded email

```mermaid
flowchart TD
  Start[Lucy or Email Studio] --> Context[Show brand and project context]
  Context --> Draft[Prepare email draft]
  Draft --> Editor[Open Email Studio on artifact id]
  Editor --> Edit[Manual or conversational edit]
  Edit --> Save[Save version]
  Save --> Resume[Reopen from project]
```

| Step | Class | Notes |
|---|---|---|
| Open Email Studio project list | Verified, limited | Empty studio and project list observed. Generation not invoked. |
| Tenant Brand Hub | Future for tenants | Platform shop exists. Tenant shop URL shows the hub. |
| Lucy conversation persistence | Future | LUCY-005 missing. |
| Editor handoff | Partial | Singleton store and sessionStorage. B-08, B-09. |
| Versions | Partial | Email generations exist. |
| Send | Not this flow | Save is not send. Gate unverified for live send. |

Prerequisites: persisted draft, visible brand context, artifact-id handoff, save before leave.

## 2. Create an Instagram post and submit it for review

```mermaid
flowchart TD
  Brief[Brief in Lucy or direct create] --> Draft[Post draft]
  Draft --> Edit[Edit caption and image]
  Edit --> Review[Submit saved version for review]
  Review --> Decision[Approve or reject]
  Decision --> Hold[Publish stays blocked until approval policy is fixed]
```

| Step | Class | Notes |
|---|---|---|
| Platform Studio draft | Unverified | Implemented, not generated in the audit. Not tenant-reachable. |
| Tenant library | Future | MANAGE-002 partial, absent for tenants. |
| Image editor | Future | CREATE-002 missing. Regeneration is not editing. |
| Submit for review | Future as a Lucy flow | Content approval exists in parts. SECURITY-002 partial. |
| Publish | Unverified and unsafe to expose | MANAGE-004 skips approved status. B-05. OD-025. |

The flow ends at review. Publish is not a current success state.

## 3. Prepare a Reel, leave, and resume

```mermaid
flowchart TD
  Start[Lucy or reel panel] --> Package[Prepare reel package]
  Package --> Job[Processing task]
  Job --> Preview[Preview when ready]
  Preview --> Leave[Leave workspace]
  Leave --> Resume[Resume job and last version]
```

| Step | Class | Notes |
|---|---|---|
| Reel package and preview | Partial / unverified | CREATE-009 partial. CREATE-003 implemented-unverified. Not opened. Paid. |
| Timeline editor | Future | CREATE-004 missing. |
| Reel library | Unverified | Present on `main` only. Not on this checkout. B-13. |
| Resume after leave | Future for Lucy tasks | PROJECT-002 missing. |

Leaving the workspace must not cancel the job unless the user cancels it. That recovery is future behavior.

## 4. Multichannel campaign from one brief

```mermaid
flowchart TD
  Brief[One brief] --> Project[Project with channel artifacts]
  Project --> Email[Email draft]
  Project --> Post[Instagram draft]
  Project --> Other[Other channel drafts if available]
  Email --> Review[Per-channel review]
  Post --> Review
  Other --> Review
```

| Step | Class | Notes |
|---|---|---|
| Lucy project | Future | PROJECT-001 missing. |
| Parent and child content | Partial | CREATE-011 partial. Platform offers, not Lucy projects. |
| Pop-up | Future for tenants | ENGAGE-005 partial. |
| Per-channel execution | Future for Lucy | Each channel keeps its own approval and gate. |

Unavailable channels are named. Lucy does not mark them drafted.

## 5. Inspect or prepare an abandoned-cart journey

```mermaid
flowchart TD
  Open[Open Journeys or ask Lucy] --> Inspect[Inspect existing journey]
  Inspect --> Draft[Prepare or edit a draft version]
  Draft --> Review[Request approval]
  Review --> Activate[Activate only after approval and gate]
```

| Step | Class | Notes |
|---|---|---|
| Open fixture journey | Verified | AUTOMATE-001 verified for open. |
| Approve and activate | Unverified | Buttons seen, not clicked. AUTOMATE-007. |
| Trigger runtime | Unverified | AUTOMATE-003. |
| Lucy prepares a journey | Future | No tenant Lucy tool loop. |
| Direct journey form | Target independent access | Keep save, approve, and activate separate. |

Inspect does not activate. A recommendation to create the journey is not activation.

## 6. Review a customer message and draft a reply

```mermaid
flowchart TD
  Customer[Open customer record] --> Trail[Read message trail]
  Trail --> Draft[Draft a reply]
  Draft --> Save[Save reply draft]
  Save --> Send[Send only if inbox, permission, and gate exist]
```

| Step | Class | Notes |
|---|---|---|
| Customer list and trail | Verified | MANAGE-001, consent history. |
| Inbox, DMs, comments | Future | MANAGE-006, MANAGE-007, MANAGE-008 missing. |
| Reply send | Future | Do not present an inbox as live. |

Until an inbox exists, the safe current path is the customer trail. A reply draft is a future artifact.

## 7. Continue one project while a second task runs

```mermaid
flowchart TD
  TaskA[Task A running] --> StartB[Start task B]
  StartB --> Both[Both statuses visible]
  Both --> Switch[Open either artifact]
  Switch --> Refresh[Refresh]
  Refresh --> Both
```

| Step | Class | Notes |
|---|---|---|
| Email or reel job internals | Partial | Queues exist. No user task list. |
| Parallel Lucy tasks | Future | PROJECT-002 missing. |
| Independent editors | Future | FOUNDATION-009 proposed. Email Studio singleton. |
| Refresh recovery | Future for Lucy | FOUNDATION-008 proposed. |

The user can leave task A. Task A remains visible as generating, failed, or ready.

## 8. Review a Lucy recommendation and approve or decline

```mermaid
flowchart TD
  Rec[Recommendation with evidence] --> Inspect[User inspects draft and limits]
  Inspect --> Decline[Decline]
  Inspect --> Approve[Approve the saved version]
  Approve --> Action[Separate authorized action]
  Decline --> Stop[No external action]
```

| Step | Class | Notes |
|---|---|---|
| Tenant recommendation | Future | UNDERSTAND-006 missing. UNDERSTAND-007 not tenant-safe. |
| Approval record | Partial | Existing approval routes. Lucy proposal identity missing. |
| Execution | Unverified | Requires permission, consent, gate, and audit. |

Opening the recommendation does not send. Decline is a recorded decision. Approve does not by itself send, publish, or activate.

## Shared failure rules

- A failed generation leaves the previous version in place.
- A failed save says the work is unsaved.
- A blocked action names the missing control.
- Retry does not duplicate an external action.
- Refresh restores server records when those records exist. Today that is true for some email projects and engage records, and false for Lucy conversations and the open customer panel.
