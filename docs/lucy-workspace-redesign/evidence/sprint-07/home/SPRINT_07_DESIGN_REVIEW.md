# Sprint 07 · Lucy Home Experience · design review candidate

**Status:** Design prototype ready for owner critique. No owner acceptance is recorded. Sprint 08, production integration, PR merge, and release remain separate gates.

## Design decision

Lucy Home is a working desk, not a metrics dashboard. A user can enter a new goal, inspect and correct the brief context, resume the most relevant unfinished artifact, see a small number of other tasks, or open a record directly. The selected Sprint 06 Paper material, typography, cobalt selection, and Lucy evidence note carry into the Home. The task object and its state remain the visual anchor.

The first screen prioritizes two competing intents: **start** from Lucy and **resume** the visible artifact. A returning marketing manager sees both actions within a 390 × 844 viewport. At 320 × 844, Resume sits close to the lower edge. The desktop Home gives the artifact more room, while the compact navigation keeps operational access without a sidebar.

## One model, different roles

| Role | Main work | State and action | Explicit boundary |
| --- | --- | --- | --- |
| Marketing manager | Cart reminder email | Draft · Resume draft | Stock claim cannot be inferred from the draft |
| Content creator | Same email artifact | Draft · Resume draft | Copy needs review before a saved version |
| CRM manager | Cart journey v2 | Draft · Inspect work | Active v1 remains unchanged |
| Owner / executive | Cart reminder v2 | Needs review · Review change | Review is shown; approval and send are unavailable |
| Social manager | Winter post planning brief | Not connected · Open brief | No connected account or publishing claim |
| Administrator | Channel readiness | Not connected · Inspect work | No live secrets or controls |

The role selector is a **prototype preview control**, not the planned production role switch. The fixed records and artifacts are synthetic. A production role and work ranking must come from tenant permissions and persisted records; it cannot be inferred from this fixture.

## States and paths

- **Returning:** Lucy composer, one current artifact, relevant other work, and direct Customers/Journeys/Campaigns access. The current artifact is not duplicated in Other work.
- **First use:** no invented saved work. Editable starting examples fill the composer; they do not generate content on click.
- **Loading:** no task or recommendation is fabricated while work is unavailable. Start is disabled with a visible reason. This is a static preview state, not a real network loader.
- **Blocked:** social publishing and channel setup are labeled unconnected. No fake send or approval control is offered.
- **Brief:** user text and selected brand/audience/channel survive within the browser tab. The screen stops before AI generation or record creation.
- **Direct access:** Projects has a distinct synthetic list. Customers, Journeys, and Campaigns open labeled record examples without a Lucy conversation.

Changing brand, audience, or channel changes **brief context**, not a saved Brand Hub fact, channel connection, consent, or permission. A visible note says availability and authority must be checked before an external action.

## Evidence and verification

The browser script checked 60 returning layouts: English and Turkish × six roles × 1440 × 900, 768 × 1024, 720 × 450, 390 × 844, and 320 × 844. Six first-use brief paths and six static loading views were also checked. It verified no horizontal overflow, one featured artifact, visible new-task action, 390 px marketing Resume in the first viewport, blank-brief validation, editable examples and context handoff, distinct project and record routes, supporting work, blocked social/admin identities, and no action on loading. Axe WCAG A/AA checks ran on 16 representative EN/TR views: marketing at 1440 and 320, CRM/owner/social/admin at 390, and first-use/loading at 390. This broader pass caught a 4.36:1 journey label; the label was darkened and all selected views passed. Keyboard order and context focus were exercised at 720 × 450. DM Sans, DM Mono, and Playfair Display loaded locally in both languages; reduced-motion rendering was used.

Representative captures: `captures/home-en-marketing-1440.png`, `captures/home-tr-marketing-390.png`, `captures/home-en-marketing-320.png`, `captures/first-en-390.png`, `captures/home-en-owner-390.png`, `captures/home-tr-social-390.png`, `captures/loading-en-390.png`, and `captures/keyboard-context-en-720.png`. `captures/results.json` has the raw layout measurements. All captures were regenerated from the final prototype source.

## Critical assessment

The first-use state is clear and compact. The returning Home makes the unfinished artifact legible and Lucy's evidence limitation specific. The owner and social states do not present execution as available. The photo and email are still a synthetic campaign, so this does not establish how the interface handles varied real tenant content. The 320 px Resume action is near the fold, and the desktop record links sit below the first viewport but remain in navigation. The preview selector adds a bar that production would omit.

The static prototype does **not** prove persistent conversation, task continuity, role authorization, provider readiness, native screen-reader behavior, physical keyboard behavior, actual browser zoom, real mobile devices, or first-time user comprehension. A 720 px CSS viewport is a responsive proxy, not 200% browser zoom. Axe and tab checks cannot replace assisted testing. No AI or external channel call was made.

## Production prerequisites and next gate

Production integration depends on tenant-safe work and conversation persistence, role-aware authorization, scoped editor state, verified send/approval controls, and a data-backed task ranking. Brand facts, channel availability, and recommendations need separate provenance and correction controls. The current routes and operational interfaces must stay reachable until equivalent flows are verified. Those prerequisites are part of later Track B and sprint work; this prototype does not resolve them.

Owner review should judge whether **new task / resume / direct record** feels like one coherent Lucy desk and whether the role variations remain clear without overcrowding. Acceptance of this design would close the Sprint 07 design gate only; it would not authorize Sprint 08 or production implementation by itself.
