# Product dependency graph

**Sprint:** 00C
**Status:** Planning graph. Solid edges below are conceptual product dependencies unless marked as source-confirmed.

Source-confirmed dependencies are called out in the notes. The diagram is a planning view, not a runtime call graph.

## Diagram

```mermaid
flowchart TD
  AUTH[FOUNDATION-002 Auth] --> TENANT[FOUNDATION-001 Tenant isolation]
  TENANT --> SURFACE[FOUNDATION-003 Surface routing]
  TENANT --> GATE[FOUNDATION-004 Send gate]
  TENANT --> PERSIST[FOUNDATION-008 Durable recovery]
  TENANT --> PERMS[SECURITY-004 Lucy permissions]
  SEED[FOUNDATION-007 Dev seed] -.-> TENANT
  PERSIST --> CONV[LUCY-005 Conversations]
  PERSIST --> ART[PROJECT-003 Artifacts]
  ISO[FOUNDATION-009 Workspace isolation] --> SHELL[FOUNDATION-010 Adaptive shell]
  CONV --> SHELL
  PERMS --> TOOLS[LUCY-009 Tool orchestration]
  SHELL --> HOME[LUCY-007 Lucy homepage]
  CONV --> COMPOSER[LUCY-006 Composer]
  ART --> EMAIL[CREATE-005 Email Studio]
  ISO --> EMAIL
  ART --> LIBRARY[MANAGE-002 Library]
  GATE --> CAMPAIGN[ENGAGE-001 Email campaigns]
  APPROVE[SECURITY-002 Approvals] --> IG[MANAGE-004 Instagram publish]
  APPROVE --> JOURNEY[AUTOMATE-007 Journey approval]
  GATE --> WA[ENGAGE-003 WhatsApp]
  PUSHDEC[ENGAGE-004 Push send-mode decision] --> PUSH[ENGAGE-004 Web push]
  BRAND[BRAND-001 Brand truth] --> CREATE[CREATE drafts]
  CONV --> PROJECT[PROJECT-001 Lucy projects]
  ART --> PROJECT
  PROJECT --> PARALLEL[PROJECT-002 Parallel tasks]
  ISO --> PARALLEL
  PERMS --> AUTO[AUTOMATE-006 Controlled autonomy]
  GATE --> AUTO
  LIBRARY --> INSIGHTS[UNDERSTAND-002 Analytics]
  INBOX[MANAGE-006 Inbox] --> REPLY[AUTOMATE-004 Auto replies]
```

## Hard dependencies

| From | To | Why | Kind |
|---|---|---|---|
| FOUNDATION-002 | FOUNDATION-001 | Tenant checks need a verified session org | Source-confirmed |
| FOUNDATION-001 | Every tenant Lucy capability | Tenant tokens can call only auth, engage, and health | Source-confirmed and runtime-verified |
| FOUNDATION-001 | LUCY-005 | Conversation rows need tenant ownership | Conceptual, required by ADR-017 |
| LUCY-005 | LUCY-007 | A Lucy home that loses work on refresh is not the approved workspace | Conceptual |
| FOUNDATION-009 | CREATE-005 embedding | Singleton Email Studio state breaks parallel editors | Source-confirmed |
| PROJECT-003 | CREATE-005 recovery | Email versions already exist and should be the reopen path | Source-confirmed |
| SECURITY-002 | MANAGE-004 | Calendar publish requires approval; Instagram publish currently does not | Source-confirmed gap |
| FOUNDATION-004 | ENGAGE-001 send | Campaign messages go through the gate | Source-confirmed |
| Owner push decision | ENGAGE-004 Lucy exposure | Push ignores `SEND_MODE` | Source-confirmed |
| AUTOMATE-007 | Journey activation | Activation is a separate admin action | Source-confirmed |
| BRAND-001 | CREATE quality | Drafts depend on brand and product truth | Conceptual, supported by existing brand APIs |
| MANAGE-009 | AUTOMATE-001 | Journey message steps pin templates | Source-confirmed |
| AUTOMATE-002 | ENGAGE-001 | Campaigns send to a segment | Source-confirmed |
| SECURITY-004 | LUCY-009 | Tools need an explicit permission class | Conceptual |
| LUCY-009 | AUTOMATE-006 | Autonomy cannot precede tool permissions | Conceptual |

## Soft dependencies

| From | To | Why |
|---|---|---|
| LUCY-008 | LUCY-006 | Clarification and dictation improve the composer; they are not required to persist a thread |
| CREATE-012 | CREATE-009 | Saved reel library helps recovery; reel creation can exist without it |
| UNDERSTAND-001 | LUCY-006 | Customer context helps, but prompts must not receive personal data by default |
| PLATFORM-008 | LUCY-007 | Onboarding helps first use; the home can ship without AI onboarding |
| MANAGE-002 | PROJECT-001 | A library makes projects useful; project identity can be designed first |

## Shared infrastructure

- Tenant auth and engage database access
- AI gateway and tenant budget
- Send gate and consent
- Object storage for generated media
- Redis queues for Email Studio
- Engage audit log

## Circular dependencies

No hard cycle is required. A soft cycle exists between LUCY-007 and FOUNDATION-010: the homepage needs a shell, and the shell needs a home entry. The planning resolution is to define shell contracts first, then the homepage.

PROJECT-001 and MANAGE-002 also depend on each other softly. Artifact identity should be defined before the library UI is redesigned.

## Cross-domain dependencies

- CREATE email depends on ENGAGE templates if the artifact is later sent.
- AUTOMATE journeys depend on MANAGE templates and ENGAGE consent.
- UNDERSTAND analytics depend on ENGAGE message events.
- LUCY tools depend on SECURITY permissions and FOUNDATION persistence.

## Prerequisite classes

| Class | Prerequisites |
|---|---|
| Security | FOUNDATION-001, SECURITY-001, SECURITY-002, SECURITY-004, ENGAGE-004 decision, MANAGE-004 approval fix, ENGAGE-009 decision |
| Persistence | LUCY-005, PROJECT-003, FOUNDATION-008, FOUNDATION-009 |
| Integration | PLATFORM-004 for any live channel; live providers remain E4-unverified |
| UI | FOUNDATION-010 before claiming adaptive editing; independent operational panels remain |
| Testing | FOUNDATION-007 for Company-OS seed flows; engage e2e seed already works on a throwaway local DB |

## Blocked capabilities

| Capability | Blocked by |
|---|---|
| Tenant Lucy Studio page | Marketing API is not tenant-safe |
| Lucy send or publish | SECURITY-004 missing; several approval and send-mode gaps |
| Embedded parallel Email Studio | FOUNDATION-009 |
| Tenant library, calendar, Unlayer, brand shop | Surface routing hides platform marketing pages |
| Live SMS | No adapter |
| Inbox replies | Inbox missing |
| Reel library on this checkout | Checkout is not `main` |

## High-risk dependencies

R-02 tenant boundary, R-04 Lucy execution, R-05 push, R-17 Email Studio roles, R-20 Instagram approval, R-22 editor state.
