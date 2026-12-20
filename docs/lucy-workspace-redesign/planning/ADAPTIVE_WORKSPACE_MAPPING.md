# Adaptive workspace mapping

**Sprint:** 00C
**Status:** Conceptual mode mapping. Not a screen layout.

## Modes

| Mode | Primary objective | Artifacts | Reusable components | Required capabilities | Data context | Isolation | Persistence | Permissions | Actions | Transitions |
|---|---|---|---|---|---|---|---|---|---|---|
| Conversation | Ask, clarify, and decide | Messages, briefs | Lucy composers, choices, dictation | LUCY-005, LUCY-006, LUCY-008 | Conversation, brand summary | One thread per workspace | Durable messages | Lucy user | Read, generate draft, request clarification | Open editor, project, or library |
| Creative Canvas | Create and compare stills | Images | Content media preview | CREATE-001 | Brand, selected artifact | One canvas state | Artifact versions | Draft permission | Generate, compare, save | To content editor or library |
| Content Editor | Edit email, caption, or design | Email, copy, Unlayer design | Email Studio, Unlayer, content detail | CREATE-005, CREATE-006, CREATE-010, FOUNDATION-009 | Artifact id, brand | One editor instance per workspace | Save and versions | Edit permission | Edit, save, request approval | Fullscreen, library, campaign |
| Video Workspace | Preview a reel package | Reel job, MP4, storyboard | `ReelVideoPanel` | CREATE-003, CREATE-009 | Content id, profile | One job view | Job and media | Admin generate today | Generate, preview, save | To library or conversation |
| Campaign Workspace | Prepare a send | Campaign, template, segment | Campaign wizard and detail | ENGAGE-001, AUTOMATE-002, FOUNDATION-004 | Segment, template, readiness | One campaign draft | Draft separate from start | Admin to send | Prepare, review, request send | To templates, segments, results |
| Automation Builder | Build a journey | Journey version | `JourneyEditor` | AUTOMATE-001, AUTOMATE-007 | Templates, triggers | One journey editor | Draft version | Admin write; separate approve | Save draft, request approval | To templates, results |
| Intelligence Workspace | Read results | Metrics, analysis | Journey results, website analytics | UNDERSTAND-002, UNDERSTAND-008 | Object id, window | Read-only view | Optional saved note later | Engage reader | Read, summarize | To campaign or conversation |
| Operational Management | Run customers, templates, settings, website | Records | Engage panels | MANAGE-001, MANAGE-009, PLATFORM-002 | Tenant lists | Panel state independent of Lucy chat | Server records | Role-specific | Create, edit, approve | Remain independently accessible |

## Capability to mode

| Capability family | Modes |
|---|---|
| LUCY conversation and composer | Conversation |
| CREATE image | Creative Canvas |
| CREATE email and Unlayer | Content Editor |
| CREATE reel | Video Workspace |
| ENGAGE campaigns and push | Campaign Workspace |
| AUTOMATE journeys | Automation Builder |
| UNDERSTAND | Intelligence Workspace |
| MANAGE customers, templates, settings, website | Operational Management |
| MANAGE library and calendar | Operational Management, with later Lucy context |
| BRAND | Operational Management, readable from Conversation |

## Transitions

- Conversation may open Content Editor, Creative Canvas, Video Workspace, Campaign Workspace, or Automation Builder with an artifact id.
- An editor may return to Conversation without discarding the saved artifact.
- Campaign Workspace may open Operational Management for templates or segments.
- Intelligence Workspace may open the related campaign or journey.
- Operational Management stays reachable without opening Lucy.
- Closing a workspace must not change another workspace’s editor state.

## Not decided

Final layout, sidebar, and which mode is default after login. The approved direction is a Lucy homepage, which is a Conversation-first entry, not a removal of operational panels.
