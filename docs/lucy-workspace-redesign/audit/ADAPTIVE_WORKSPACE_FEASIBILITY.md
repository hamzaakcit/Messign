# Adaptive workspace feasibility

**Sprint:** 00B
**Status:** Feasibility only. No workspace architecture was implemented.

## Shared requirements

Every mode needs a conversation or task identity that survives refresh. That identity does not exist for Lucy Studio today. Mode transitions can reuse existing editors only after the shell can restore the active task, the selected artifact, and the user's organization.

Authorization must stay on the server. A mode change must not grant send, publish, or credential access.

## Conversation mode

| Topic | Assessment |
|---|---|
| Reuse | Lucy Studio composer, choice chips, dictation, engage message studio clarification |
| New | Persistent thread, conversation list, streaming or staged progress, attachment model |
| Backend | New persistence, or an extension of an existing session store. Dora sessions are not a safe reuse without fixing tenant writes. |
| Complexity | High, because three Lucy backends exist |
| Risk | Building the shell on `/api/marketing` would exclude tenants |

## Creative canvas

| Topic | Assessment |
|---|---|
| Reuse | Image generation pipeline, content stills, regenerate actions |
| New | Image editor, canvas state, non-destructive edits |
| Complexity | High. No image editor exists. |
| Risk | Paid generation and storage URLs |

## Content editor

| Topic | Assessment |
|---|---|
| Reuse | Email Studio, Unlayer, content detail, template versions |
| New | Split view with conversation, shared document identity |
| Complexity | Medium to high. Editors exist; embedding and state handoff do not. |
| Risk | Two email formats: Unlayer JSON and React Email HTML |

## Video workspace

| Topic | Assessment |
|---|---|
| Reuse | Reel storyboard, cover, MP4 job, preview panel |
| New | Timeline, trim, scene editing |
| Complexity | High for editing; medium for preview-only |
| Risk | Provider cost, one in-flight reel per organization |

## Automation builder

| Topic | Assessment |
|---|---|
| Reuse | `JourneyEditor`, validation, approval, results |
| New | Visual canvas if required; Lucy-driven journey drafting |
| Complexity | Medium. Execution engine exists. Canvas does not. |
| Risk | Activation and send must remain admin and gate controlled |

## Intelligence workspace

| Topic | Assessment |
|---|---|
| Reuse | Journey results, website analytics, customer list, message ledger |
| New | Unified performance view, proactive recommendations, revenue attribution |
| Complexity | High for attribution; medium for a read-only dashboard over existing engage analytics |
| Risk | Personal data in prompts is forbidden by ADR-009 |

## Transitions

A practical transition model is: conversation remains the parent context; opening an editor pushes a workspace mode and stores the artifact id; closing the editor returns to the same conversation. Today, Ask Lucy leaves the hub, Studio approval creates content, and Email Studio is a separate route. Refresh breaks the conversation even when the artifact survives.

## Responsive

Engage hub already stacks the bento columns below the large breakpoint. Unlayer needs a wide canvas. Mobile editing should be treated as a separate layout problem in a later sprint. This audit did not capture mobile screenshots unless [UX_AUDIT.md](./UX_AUDIT.md) records them.
