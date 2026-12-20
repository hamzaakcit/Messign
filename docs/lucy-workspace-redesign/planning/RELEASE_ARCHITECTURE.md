# Release architecture

**Sprint:** 00D
**Status:** Proposed delivery increments. Not permission to remove approved capabilities. Does not replace the Sprint 00–14 roadmap.

## Release Foundation — Safe Workspace

- Included: tenant boundary, authorization, approval controls, persistent conversations, persistent artifacts, task identity, workspace isolation, recovery, execution safety.
- Prerequisites: OD-020 baseline verification before implementation; OD-022 Option C; OD-023 through OD-026 decisions carried into design.
- Excluded: homepage polish, new editors, inbox, live SMS, autonomy.
- User value: work can be saved and unsafe execution stays blocked.
- Security: tenant isolation, least privilege, approval separation, audit.
- Testing: tenant isolation, refresh recovery, permission refusal, gate refusal.
- Acceptance: a saved conversation and artifact reopen after login, and Lucy cannot execute an external action.
- Risks: building UI before persistence.
- Rollback: keep current routes and do not migrate tenant traffic until recovery works.

## Release Core — Lucy Experience

- Included: homepage, composer, persistent conversation, adaptive shell, contextual tools, projects, library integration.
- Prerequisites: Release Foundation.
- Excluded: unverified publish and send, missing editors presented as ready.
- User value: start and resume work in Lucy.
- Security: role-aware home and tools.
- Testing: conversation continuity, workspace isolation, unavailable-capability messaging.
- Acceptance: a tenant can resume a project from Lucy home.
- Risks: presenting current Lucy tabs as the new home.
- Rollback: current `/marketing` hub remains reachable.

## Release Integration — Existing capabilities

- Included: Email Studio, customers, segments, campaigns, journeys, content management, verified integrations only.
- Prerequisites: Foundation and Core contracts; editor isolation for Email Studio; tenant access for library, calendar, and brand where those are integrated.
- Excluded: channels whose live path is unverified, presented as complete.
- User value: current engage work is reachable from Lucy and from independent interfaces.
- Security: OD-024 operation rights; OD-025 publish block; OD-026 legacy email exclusion.
- Testing: existing tenant journeys plus recovery and permission checks.
- Acceptance: verified current operations still work, and unverified providers stay labeled unverified.
- Risks: embedding singleton Email Studio.
- Rollback: independent routes remain.

## Release Expansion — Creative and engagement

- Included: image editing, video editing, inbox, live SMS, pop-ups, expanded social publishing, additional channel capabilities.
- Prerequisites: artifact versions, connections, approval, channel-specific adapters.
- Excluded: autonomy.
- User value: professional editing and missing engagement channels.
- Security: publish and send controls per channel.
- Testing: version restore, consent, approval, failure recovery.
- Acceptance: each added channel meets its stage contract before it is called operational.
- Risks: calling a channel ready after preview alone.
- Rollback: hide the new entry and keep prior channels.

## Release Intelligence — Proactive Lucy

- Included: advanced brand intelligence, opportunities, advanced analytics, controlled autonomy, personalized recommendations.
- Prerequisites: permissions, audit, sufficient data, brand review controls.
- Excluded: execution from a recommendation alone.
- User value: Lucy can recommend and, only with a grant, act within limits.
- Security: autonomy levels, revocation, audit.
- Testing: recommendation evidence, refusal without grant, revocation.
- Acceptance: a recommendation cannot send or publish by itself.
- Risks: unsupported predictions.
- Rollback: disable proactive actions and keep read-only insights.

## Roadmap mapping

| Release | Roadmap |
|---|---|
| Foundation | Sprints 08 and 09 prerequisites, after 00E–00F |
| Core | Sprints 07, 08, 09 |
| Integration | Sprints 10, 11, 12 |
| Expansion | Later Sprint 10 and 11 work |
| Intelligence | Sprints 12 and 13 |
| Hardening | Sprint 14 |

Sprint 00D defines scope. It does not start those implementation sprints.
