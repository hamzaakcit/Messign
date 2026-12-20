# Editor audit

**Sprint:** 00B
**Evidence:** E1. Editors were not opened in a browser in this source pass.

## Summary

| Editor | Library | Save | Undo / versions | Embeddable in Lucy | Status |
|---|---|---|---|---|---|
| Unlayer email builder | `react-email-editor` | Manual save of HTML and design JSON | No undo found in the wrapper | Yes, as an iframe workspace | Implemented on `/marketing/builder` for the platform Lucy layout |
| AI Email Studio | React Email on the server, iframe preview on the client | Project and generation rows | Generation history, not canvas undo | Already a route; can sit beside a conversation | Implemented |
| Engage template editor | HTML textarea and WhatsApp template form | New template version | Version rows | Yes, as a panel | Implemented |
| Journey editor | Form plus JSON | New journey version | Immutable versions | Yes, as a panel | Implemented. Not a node canvas. |
| Campaign builder | Engage campaign form | Campaign row; send is a separate admin action | No | Yes | Implemented |
| Instagram studio | Content detail / cockpit | Content row updates | Slide regen exists in content studio history | Yes, already a panel | Implemented for posts; reel panel is separate |
| Reel panel | Preview and generate controls | Job row | No timeline editor | Yes | Partial. Generation and preview, not video editing. |
| Image editor | None | — | — | — | Missing. Regeneration exists. |
| Video timeline editor | None | — | — | — | Missing. |
| Automation canvas | None in engage UI | — | — | — | Missing. Legacy marketing automations are Company-OS. |
| Text editor | TipTap is a dependency | Used in knowledge/docs surfaces | — | Possible | Not the Lucy composer |

## Email

Two email systems coexist.

1. Unlayer remains the professional visual editor on `/marketing/builder`. Design assembly code under `client/src/pages/marketing/lib/` is still present. Lucy email creation was cut over to AI Email Studio.
2. AI Email Studio stores `tsx_source` and `compiled_html`, shows the HTML in `EmailLiveCanvas`, and can publish a template or hand off to a campaign.

Lucy drafts whose `body_design.generatorSource` is `ai-email-studio` skip Unlayer (`ContentEmailStudioControls.tsx`).

Obstacles to embedding:

- Unlayer needs a wide canvas and a project id.
- Email Studio is already engage-authenticated and can be opened by tenants. Unlayer builder is not mounted for tenants.
- Neither editor is currently driven by a persistent Lucy conversation.

## Social and video

Instagram editing is a detail panel: caption, still, format, publish. It is not a freeform canvas.

Reel flow produces a cover, a shot list, and optionally an MP4. There is no timeline, trim, or multi-track editor.

## Journeys and campaigns

`JourneyEditor` edits wait, wait-until, branch, message, and exit steps. Message channels in the form are email and WhatsApp. Approval and activation are separate admin actions.

Campaign UI starts a one-off send to a segment through the engage campaign API. Preview is available to engage users; create and resume require admin.

## Operating modes

| Editor | Standalone page | Embedded workspace | Split view | Fullscreen | Lucy-controlled |
|---|---|---|---|---|---|
| Unlayer builder | Yes, today | Feasible | Feasible | Feasible | Not today |
| Email Studio | Yes, today | Feasible | Feasible | Feasible | Partial: Lucy can enqueue a project |
| Journey editor | Panel today | Already embedded | Feasible | Feasible | Not today |
| Reel panel | Panel today | Already embedded | Limited | Preview only | Partial |
| Image editor | No | No | No | No | No |
| Video editor | No | No | No | No | No |

No editor was modified in this sprint.
