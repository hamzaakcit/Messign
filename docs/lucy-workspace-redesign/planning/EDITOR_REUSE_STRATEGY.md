# Editor reuse strategy

**Sprint:** 00C
**Status:** Reuse recommendation only. No component refactor.

## Summary

| Component | Reuse boundary | Dependency before embedding |
|---|---|---|
| Email Studio | Adapter. Keep the page usable independently | Scoped store, artifact id init, replace sessionStorage handoff |
| Unlayer | Moderate refactor. Prefer fullscreen, not a narrow split | Tenant route, minimum width, serialized design save |
| Journey form | Direct reuse inside Automation Builder | Keep admin save, approve, and activate separate |
| Campaign form | Adapter. Today it starts a send | Draft persistence before Lucy prepare |
| Reel preview | Adapter | Job id, admin generate rule, storage |
| Content library | Direct reuse after tenant access exists | Tenant-safe content API |
| Media preview | Direct reuse | Artifact and storage URLs |
| Analytics | Direct reuse as read-only panels | Existing engage analytics APIs |

## Email Studio

Source-confirmed limits:

- `useEmailStudioStore` is a module singleton.
- Export handoff writes `sessionStorage` key `messign:email-studio-export`.
- HTML sync updates `marketing_content` in place.
- Generate and publish-template require an engage user, not an admin.

Recommended boundary:

- One Email Studio instance may be open per workspace only after the store is scoped to that workspace.
- Two workspaces must not share the singleton.
- Initialization should use project or artifact id, not sessionStorage.
- Unsaved changes need an explicit dirty flag and a save or discard decision before workspace switch.
- Versions should continue to use existing generations.
- Refresh recovery should reload the project by id. The current project list already supports reopen; the Lucy handoff does not.
- Independent `/marketing/email-studio` access should remain until the embedded path is verified.

## Unlayer

- Not available on the tenant surface. A tenant `/marketing/builder` URL showed the customers hub.
- The editor is an iframe and needs a usable width. Split view is a poor default.
- Fullscreen editing is the safer reuse mode.
- Document serialization already exists as design JSON plus HTML. Save must be artifact-based.
- Recovery must reload the saved design, not iframe memory.
- Unlayer remains a visual editor for designs. Email Studio remains the AI HTML path until an owner decision unifies them.

## Other editors

- Journey forms can be reused directly if Lucy only prepares a draft and the existing approve and activate actions stay separate.
- Campaign forms should not be embedded as a Lucy send button. The current wizard starts a campaign.
- Reel preview can be reused for playback. It is not a video editor.
- Content library, media, and analytics can be reused as independent panels once tenant access exists.

## Not done

No component was refactored. No editor was embedded.
