# Sprint 10 — Creative Studios & Editors: design architecture

**Status:** Isolated design candidate for owner visual review, 2026-12-29. The owner's continuation after Sprint 09 is treated as design progression, not production or final Sprint 10 approval. Sprint 11 has not started.

## Product contract

A project contains independently addressable creative artifacts. Lucy and a focused studio point to the same artifact identity; switching work must preserve its working copy and saved versions. Context remains inspectable. A local save is distinct from approval and external execution. A capability that does not exist is presented as unavailable, with a concrete dependency, never as a functioning editor.

| Surface | Target interaction in this study | Current code-grounded status | Production dependency |
|---|---|---|---|
| Email EM-204 | First-line editing, preview, version history, restore to unsaved working copy, Lucy return | Email Studio project/versions exist, but generation and export need tenant runtime verification; `useEmailStudioStore` is a module singleton and export handoff uses `sessionStorage` | Artifact-scoped editor state, durable tenant versions, identity-safe handoff, builder width and permissions |
| Image IM-105 | Framed reference and temporary crop comparison, explicitly no saved image | True image editing missing | Image artifact schema and storage, region/object selection, generation/edit provider, version/restore, cost and permission controls |
| Reel RL-042 | Static 9:16 cover and shot package; no playback or timeline | Reel preview/job surfaces exist; timeline editing absent | Persistent media artifacts, cover alignment, timeline editor, render job states, provider and rights verification |
| Social SO-087 | Caption-only local edit, preview, independent versions | Marketing/social post and caption paths partially implemented; tenant publish and permissions unverified | Tenant scoped post artifact, connection/status verification, approval-safe publishing, media and caption versioning |

Source audit: `audit/COMPONENT_EMBEDDABILITY_MATRIX.md`, `audit/FEATURE_MATRIX.md`, `audit/EDITOR_AUDIT.md`, `planning/EDITOR_REUSE_STRATEGY.md`, and inspected `EmailStudioPage.tsx`, `ReelVideoPanel.tsx`, `UnlayerEditor.tsx` on the Sprint 09 branch. No provider call or tenant session was exercised in Sprint 10.

## Identity and state boundary

Target record model: `projectId`, `artifactId`, `artifactType`, `versionId`, `workingCopyId`, `threadId`, `editorMode`, `contextSnapshot`, `reviewState`, and `permissions`. A change to one artifact cannot mutate another. An older saved version loads into a new unsaved working copy; Save creates a new version rather than rewriting history. A dirty switch, Lucy return or navigation prompts Save, Discard or Stay. Production must make this durable and tenant scoped; the prototype uses only browser-local storage and fixed IDs.

Editor adapters should take artifact identity and version as explicit props rather than module-level singleton state. The existing Email Studio should be reused after its state is scoped; Unlayer remains a full-width iframe requiring space and lifecycle management, not a small chat card. Conversation remains available beside or after editing. The thread can request changes, but the artifact and its version are the authoritative work. A persistent return route must recover both thread and artifact after refresh and across devices.

## Interface hierarchy

1. Campaign identity and four artifact records are visible together. Status labels distinguish local text drafts from absent editors.
2. The artifact has the primary stage; contextual controls carry Lucy's explicit evidence limit and only the fields relevant to that artifact.
3. On mobile, the preview precedes tools in reading order. Text artifacts provide a direct “Edit selected content” jump with focus transfer. This reduces scrolling but the complete preview still exceeds one viewport.
4. Project context exposes audience, offer uncertainty or connection uncertainty. No inferred catalog fact is presented as confirmed.
5. No approval, send, schedule or publish action appears as enabled in this design study.

## Implementation prerequisites and acceptance for later integration

- Verify latest `main` and reconcile feature branch before application work; preserve the existing backend, tenant data and public site.
- Build tenant-scoped project/artifact/version contracts, per-instance editor state, permission checks, audit and task persistence. Prove two concurrent editor instances cannot share buffers.
- Verify Email Studio generation/persistence/export and Unlayer embedding in an Engage tenant at desktop/mobile widths, including controlled failure and refresh.
- Treat image and video editors as separate future builds. A crop CSS change and static shot list do not meet editor acceptance.
- Social and channel execution require connection status, approval, send gate, consent, quotas, audit and revocation as applicable. Current Instagram direct publish approval inconsistency remains a blocker.
- Test unsaved exit, version restore, simultaneous tasks, screen reader, keyboard, 200% zoom, reduced motion, physical touch/keyboard, EN/TR text expansion and real tenant content before production acceptance.

## Release boundary

This artifact is design evidence for Sprint 10. It authorizes no provider usage, tenant persistence claim, production integration, merge, deployment, or Sprint 11. Independent operational records remain available in the approved architecture; inactive prototype nav labels are not a proposed deletion.
