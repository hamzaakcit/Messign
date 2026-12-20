# Critical path analysis

**Sprint:** 00C
**Status:** Planning analysis. Not an implementation schedule.

## Critical path

1. Owner accepts or replaces the development baseline (`main` @ `a14b8875` recommended).
2. Tenant-safe Lucy boundary stays on engage auth (`FOUNDATION-001`). Marketing Lucy and Dora stay closed to tenants.
3. Permission and approval prerequisites (`SECURITY-001` through `SECURITY-004`, `SECURITY-002` Instagram gap, push and legacy email decisions).
4. Durable conversation, artifact, and recovery model (`LUCY-005`, `PROJECT-003`, `FOUNDATION-008`).
5. Workspace isolation, including Email Studio state (`FOUNDATION-009`).
6. Adaptive shell (`FOUNDATION-010`).
7. Lucy homepage and composer (`LUCY-007`, `LUCY-006`).
8. Integration of verified existing panels and editors.
9. Only then missing editors, inbox, live SMS, billing, and autonomy.

Steps 3, 4, and 5 are the foundational bottleneck. Frontend redesign before those steps would recreate the current refresh-loss and permission mismatch.

## Parallel workstreams

These can proceed in parallel after the owner approves later sprints. They are not authorized now.

| Workstream | Can start after | Independent of |
|---|---|---|
| Permission and approval closure | Owner security decisions | Visual design |
| Conversation and artifact persistence design | Baseline decision | Inbox and editors |
| Editor isolation design | Persistence identity | Channel expansion |
| Operational panel retention | Nothing; current panels already work | Lucy shell |
| Brand Hub access for tenants | Surface decision | Image editor |
| P3 expansion research | Scope approval | Foundation build |

## Foundational bottlenecks

- No tenant-safe persistent conversation.
- No Lucy permission model.
- Email Studio cannot yet host two independent instances.
- Tenant surface hides library, calendar, brand, and Unlayer.
- `db:seed` still breaks fresh Company-OS local setup.

## High-risk dependencies

- Exposing Lucy tools before approval and send-mode gaps are closed.
- Treating marketing Lucy as the tenant foundation.
- Embedding Email Studio without scoping its store.
- Starting implementation on the feature branch and missing the reel library on `main`.

## What 00C does not unblock

00C does not authorize implementation. Sprint 00D still has to turn this inventory into final scope. Unverified provider paths stay unverified.
