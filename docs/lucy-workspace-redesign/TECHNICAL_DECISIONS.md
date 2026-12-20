# Technical decisions

**Status:** No redesign implementation decision has been approved.
**Current system decisions:** `docs/architecture/decisions/` (ADR-001 through ADR-026).

Sprint 00B recorded feasibility and risks. Sprint 00B.1 adds investigation recommendations. Sprint 00C adds planning recommendations. Sprint 00D records delegated leadership decisions OD-020 through OD-028. Sprint 00E accepts those decisions as master specification planning direction. They remained delegated until Sprint 00F. On 2026-12-20 the founder approved OD-020 through OD-028, with OD-026 retirement-versus-gating deferred. The approval does not authorize implementation.

## Investigation recommendations, not approved

- Future development baseline: `main` @ `a14b8875`, if the owner accepts [audit/BASELINE_BRANCH_ASSESSMENT.md](./audit/BASELINE_BRANCH_ASSESSMENT.md).
- Architecture direction: Option C, incremental workspace architecture, with a later unified orchestrator. See [audit/ARCHITECTURE_OPTIONS.md](./audit/ARCHITECTURE_OPTIONS.md).
- Tenant Lucy foundation: engage auth and tenant database boundary, not `/api/marketing` and not current Dora history.

## Sprint 00C planning recommendations, not approved

- Use the capability registry as the scope input for Sprint 00D.
- Keep tenant Lucy on the engage auth and database boundary.
- Persist conversations, artifacts, tasks, and workspace recovery on the server.
- Scope Email Studio state per workspace before embedding it.
- Keep external execution blocked for Lucy until permission, approval, and send-mode prerequisites exist.
- Prefer fullscreen Unlayer reuse over a narrow split view.
- Keep operational panels independently accessible.

These recommendations are recorded in [planning/](./planning/). They do not change current authorization policies or schemas.

## Sprint 00D planning direction

- OD-020: `main` @ `a14b8875` is the recommended historical baseline. Verify the latest appropriate `main` before implementation and reconcile feature-branch work.
- OD-022: Option C, incremental workspace architecture. One Lucy experience does not require one backend rewrite.
- OD-023: Web push must join centralized execution controls before Lucy can execute push. Technical semantics come later. Current code is unchanged.
- OD-024: Email Studio uses operation-specific authorization. Ordinary content creation does not require admin.
- OD-025: Lucy Instagram publishing stays blocked until approval matches calendar publishing.
- OD-026: Legacy marketing email send-state stays out of Lucy execution until retirement or gating. Existing functionality is preserved.

## Sprint 00E guardrails

Technical guardrails are consolidated in [planning/MASTER_EXECUTION_BLUEPRINT.md](./planning/MASTER_EXECUTION_BLUEPRINT.md). Open blockers are in [planning/TECHNICAL_BLOCKER_REGISTER.md](./planning/TECHNICAL_BLOCKER_REGISTER.md). Physical schemas and API endpoints remain undesigned.

## Pending

Still not physically designed:

- Conversation persistence model
- Hybrid project and conversation organization
- Adaptive workspace state model
- Editor embedding strategy
- Permission model for Lucy-initiated actions
- Job and progress model for parallel tasks
- Exact push send-mode semantics

Each future decision needs owner approval when it changes product scope, security boundaries, or data architecture.
