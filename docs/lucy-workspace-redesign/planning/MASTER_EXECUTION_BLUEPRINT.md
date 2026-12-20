# Master execution blueprint

**Sprint:** 00E
**Status:** Execution blueprint for later authorized sprints. Not an implementation authorization.

## Purpose

This blueprint tells later sprints how to execute [MASTER_SPEC.md](../MASTER_SPEC.md) without restarting discovery or expanding scope.

## Tracks

Track A is product experience and design. Track B is technical foundations and integration. See [DESIGN_ENGINEERING_TRACKS.md](./DESIGN_ENGINEERING_TRACKS.md).

## Architecture guardrails

- Tenant-safe Lucy access on the engage boundary.
- Organization isolation.
- Operation-specific authorization.
- Connected-account ownership. Secrets stay write-only.
- Persistent conversations.
- Durable task identity.
- Artifact ownership and version management.
- Workspace-scoped state and independent editor instances.
- Centralized approval controls.
- Applicable send-mode controls, including push under OD-023.
- Idempotent execution.
- Audit logging.
- Recovery.
- Safe integration adapters.

Do not finalize physical schemas, implement API endpoints, or introduce speculative infrastructure in documentation sprints.

## Before implementation

1. Verify the latest appropriate `main` commit.
2. Reconcile relevant feature-branch work.
3. Preserve Email Studio functionality.
4. Preserve the reel library and other existing functionality.
5. Establish a reproducible development baseline, including the `db:seed` failure.

Sprint 00E does not perform branch operations.

## Release rule

Design exploration and isolated prototypes may progress without completed backend implementation. Prototype functionality must be labeled as prototype. Production functionality must not be integrated or released before its technical prerequisites are satisfied.

## Commercial rule

Usage accounting and quota foundations come before unrestricted costly AI generation or channel execution. Billing does not block research, design, or internal development.

## Governing documents

- Sprint contracts: [SPRINT_DELIVERY_CONTRACTS.md](./SPRINT_DELIVERY_CONTRACTS.md)
- Blockers: [TECHNICAL_BLOCKER_REGISTER.md](./TECHNICAL_BLOCKER_REGISTER.md)
- Quality: [QUALITY_ENGINEERING_STRATEGY.md](./QUALITY_ENGINEERING_STRATEGY.md)
- Governance: [PROJECT_GOVERNANCE.md](./PROJECT_GOVERNANCE.md)
- Change control: [CHANGE_CONTROL_PROTOCOL.md](./CHANGE_CONTROL_PROTOCOL.md)
