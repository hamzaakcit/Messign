# Sprint 07 · Lucy Home Experience · design review candidate

**Status:** Design prototype ready for owner critique. No owner acceptance is recorded. Sprint 08, production integration, PR merge, and release remain separate gates.

## Design decision

Lucy Home is a working desk, not a metrics dashboard. A user can enter a new goal, inspect and correct the brief context, resume the most relevant unfinished artifact, see a small number of other tasks, or open a record directly. The selected Sprint 06 Paper material, typography, cobalt selection, and Lucy evidence note carry into the Home. The task object and its state remain the visual anchor.

The first screen prioritizes two competing intents: **start** from Lucy and **resume** the visible artifact. A returning marketing manager sees both actions within a 390 × 844 viewport. The desktop Home gives the artifact more room, while the compact navigation keeps operational access without a sidebar.

### Refinement after the first review package

At narrow widths, Projects was hidden in the header and had no other route. A small **All projects / Tüm projeler** link now sits beside the returning user's desk heading. The list follows the previewed role and state: first use and loading invent no saved project; social shows an unconnected planning brief; CRM shows the journey; marketing and creator show the draft and journey; owner and administrator see a review item and journey. The list remains synthetic, with no persistence claim.

When the campaign photograph is unavailable, the artifact uses a typographic Still Objects proof with an explicit unavailable-image label. It preserves the draft identity and task decision without implying a generated or found image. The English and Turkish 390 px fallback keeps Resume in the first viewport. Locale and Projects navigation preserve this fallback state in the prototype URL.

A second narrow-screen pass reduced the email artwork strip at 320 px and removed the introductory sentence only from that compact email card. The selected line, its draft/review state, Lucy's evidence note, next step, and action stay visible. The sentence remains in the detail view and at wider widths. In browser emulation, the English email action ends at 782 px and Turkish at 761 px of an 844 px viewport; each leaves at least 50 px below the control. CRM, social, and setup cards keep their descriptions because those explain different work.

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

Original candidate captures include `captures/first-en-390.png`, `captures/home-en-owner-390.png`, `captures/home-tr-social-390.png`, `captures/loading-en-390.png`, and `captures/keyboard-context-en-720.png`. The corresponding current source can regenerate the full matrix with `npm run qa`. `captures/results.json` records the current raw layout measurements.

The twelve EN/TR captures in `captures/refinement/` show the previous pass: Home at 1440, 390, and 320, no-photo Home at 1440 and 390, and mobile Projects at 390. The compact 320 pass adds `captures/compact/` for EN/TR marketing, owner, CRM, social, administrator, and no-photo states. The final QA also checked the mobile Projects route, its role and first-use states, fallback overflow at 1440/390/320 in both languages, fallback state through project and locale navigation, and a 50 px action margin at 320 for all six roles. Earlier captures at the `captures/` root are the original candidate history, not current visual evidence for the changed Home.

## Critical assessment

The first-use state is clear and compact. The returning Home makes the unfinished artifact legible and Lucy's evidence limitation specific. The owner and social states do not present execution as available. The photo and email are still a synthetic campaign, so this does not establish how the interface handles varied real tenant content. The 320 px email action is now clearer of the lower edge; other roles still use most of the first viewport. Desktop record links sit below the first viewport but remain in navigation. The preview selector adds a bar that production would omit.

The no-photo proof is honest and legible, but its large initials are a restrained placeholder, not a tested system for diverse real artifacts. On 390 px Turkish it extends the page and still places the primary resume action near the lower edge. The 320 px administrator artwork needed its repeated paragraph removed from the visual strip to avoid clipping; the same caveat remains readable in the selected content. Projects is reachable from Home, yet the first-use and loading paths deliberately omit the mobile shortcut because those states have no work. The distinction between project, artifact, and task will need comprehension testing.

The static prototype does **not** prove persistent conversation, task continuity, role authorization, provider readiness, native screen-reader behavior, physical keyboard behavior, actual browser zoom, real mobile devices, or first-time user comprehension. A 720 px CSS viewport is a responsive proxy, not 200% browser zoom. Axe and tab checks cannot replace assisted testing. No AI or external channel call was made.

## Production prerequisites and next gate

Production integration depends on tenant-safe work and conversation persistence, role-aware authorization, scoped editor state, verified send/approval controls, and a data-backed task ranking. Brand facts, channel availability, and recommendations need separate provenance and correction controls. The current routes and operational interfaces must stay reachable until equivalent flows are verified. Those prerequisites are part of later Track B and sprint work; this prototype does not resolve them.

Owner review should judge whether **new task / resume / direct record** feels like one coherent Lucy desk and whether the role variations remain clear without overcrowding. Acceptance of this design would close the Sprint 07 design gate only; it would not authorize Sprint 08 or production implementation by itself.
