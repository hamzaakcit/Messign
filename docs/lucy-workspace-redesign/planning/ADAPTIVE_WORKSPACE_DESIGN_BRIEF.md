# Adaptive workspace design brief

**Sprint:** 00E
**Status:** Future Sprint 09 brief. No workspace layout is selected. Sprint 09 has not started.

## Modes

Conversation, Creative Canvas, Content Editor, Video Workspace, Campaign Workspace, Automation Builder, Intelligence Workspace, and Operational Management.

## Requirements

Define mode entry and exit, context preservation, workspace identity, artifact identity, fullscreen behavior, split-view behavior, responsive behavior, unsaved change protection, parallel workspace behavior, and recovery.

The interface must adapt to the task without unexpectedly disrupting existing work.

## Mode rules

- Enter a mode from a task or artifact, not from a decorative navigation change.
- Exit saves or asks about unsaved changes.
- Context ids travel with the transition.
- Fullscreen is required when an editor needs width.
- Split view is allowed only when the editor remains usable.
- Narrow widths may require fullscreen rather than a cramped split.
- Parallel workspaces keep independent editor state.
- Refresh restores the workspace, mode, and last saved artifact.

## Success criteria

A user can move from conversation to an editor and back without losing the draft, and a second workspace does not change the first.

## Prerequisites

Workspace continuity requirements and editor isolation. Production adaptive workspace requires Track B foundation.
