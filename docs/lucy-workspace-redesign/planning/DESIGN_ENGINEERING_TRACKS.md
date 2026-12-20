# Design and engineering tracks

**Sprint:** 00E
**Status:** Coordination model. Does not replace the Sprint 00–14 roadmap.

## Track A — Product experience and design

Competitive research, user psychology, information architecture, design system, creative directions, visual prototypes, Lucy homepage, composer, conversation experience, adaptive workspaces, creative editors, and operational interfaces.

Primary sprints: 01, 03, 04, 05, 06, 07, 08, 09, and the design portions of 10–12.

## Track B — Technical foundations and integration

Tenant-safe orchestration, authorization, approval controls, persistent conversations, durable task identity, artifact persistence, workspace state isolation, editor integration, background task recovery, existing service adapters, and channel execution safety.

Primary sprints: 02, and the foundation portions of 08–13.

## Synchronization gates

| Gate | Track A may proceed | Track B must have |
|---|---|---|
| G1 Research | Sprint 01 after 00F authorization | No backend prerequisite |
| G2 Prototype | Isolated prototypes labeled as prototypes | No production integration |
| G3 Lucy home and composer design | Sprint 07–08 design | Persistence and permission contracts defined |
| G4 Production Lucy shell | Not releasable from design alone | Conversations, tasks, artifacts, isolation, and Lucy permissions implemented and tested |
| G5 Editor embedding | Editor design | Workspace-scoped editor state |
| G6 Channel execution | Channel UX design | Approval, consent, send-mode, and provider verification for that channel |
| G7 Autonomy | Recommendation design | Grants, limits, audit, and revocation |

## Rules

- Design exploration may progress without completed backend implementation.
- Production functionality must not be integrated or released before its technical prerequisites are satisfied.
- Prototype functionality must be explicitly identified as prototype functionality.
- A Track A approval does not waive a Track B blocker.
