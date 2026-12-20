# Workspace continuity requirements

**Sprint:** 00D
**Status:** Product requirements. No database schema.

## Identities

| Identity | Requirement |
|---|---|
| Conversation | Stable id, tenant, owner, messages |
| Project | Stable id grouping conversations, tasks, and artifacts |
| Task | Stable id, status, cancel, retry |
| Artifact | Stable id independent of the open editor |
| Workspace | Stable id for one user’s current working context |
| Editor instance | Bound to one workspace and one artifact; not a process-wide singleton |
| Version | Immutable snapshot of an artifact |
| Approval | Separate id referring to one version |
| Execution | Separate id referring to an approval and a gate decision |

## Required support

- Multiple conversations.
- Multiple projects.
- Multiple simultaneous tasks.
- Multiple independent editor instances.
- Refresh recovery.
- Logout and login recovery.
- Cross-session continuation.
- Unsaved change protection.
- Task cancellation.
- Retry.
- Version restoration.

## Prohibited sole sources of truth

Important user work must not depend exclusively on browser memory or `sessionStorage`. The current Email Studio export handoff is an example of a prohibited sole source.

## Recovery behavior

Refresh reopens the same workspace, conversation, task, and last saved artifact version. Login does the same. Unsaved changes prompt save or discard before the workspace is closed. A cancelled task stays cancelled. A retry creates a new attempt linked to the same task. Restoring a version creates a new current version and keeps history.

## Not decided

Physical tables, indexes, and migration files.
