# Design system

**Sprint:** 05 — Premium Design System
**Status:** Sprint 05 foundation remains the input. Sprint 06 selected Artifact Desk and its Paper visual treatment on 2026-12-21; final visual baseline pending. Not production CSS.
**Binding constraint:** [planning/DESIGN_QUALITY_CHARTER.md](./planning/DESIGN_QUALITY_CHARTER.md)
**Specimens:** [evidence/sprint-05/](./evidence/sprint-05/)
**Owner report:** [planning/SPRINT_05_EXECUTIVE_REPORT.md](./planning/SPRINT_05_EXECUTIVE_REPORT.md)

Sprint 06 produced three prototype directions for owner review: Artifact Desk, Command Floor, and Open Studio. See [planning/SPRINT_06_EXECUTIVE_REPORT.md](./planning/SPRINT_06_EXECUTIVE_REPORT.md). The later refinement is in [planning/SPRINT_06_REFINEMENT_EXECUTIVE_REPORT.md](./planning/SPRINT_06_REFINEMENT_EXECUTIVE_REPORT.md). Artifact Desk was subsequently selected as the direction and Paper as its visual treatment. Exact production palette, type system, and sidebar remain unapproved.

## 1. Scope

The approved contract is tokens, type, components, and motion limits. Marketing-site layout copy and production implementation are excluded.

Model A is the provisional information architecture for these specimens: Lucy, Projects, Library, Engagement, Social, Insights, with Brand Hub, Connections, and Settings secondary. That approval does not approve a final sidebar.

## 2. Principles

- Premium comes from clear hierarchy and real work content, not decoration.
- Compact spacing must leave controls usable and context visible.
- Lucy is a working partner attached to an artifact. The artifact and its state remain readable when the conversation is hidden.
- Brand, audience, channel, permission, and execution state are visible and correctable.
- Draft, review, approval, schedule, and external action use different words and presentations.
- English first. Turkish uses the same structure and may wrap.
- Keyboard focus, contrast, zoom, reduced motion, and screen-reader names are requirements.

## 3. Observed current systems

These are source findings, not a redesign.

| System | Source | Observation |
|---|---|---|
| Authenticated dark theme | `client/src/styles/globals.css` | Near-black ground, Inter, translucent cards. `--app-text-tertiary` `#6b7280` on `#0a0a0a` measures 4.10:1, below 4.5:1. |
| Authenticated light theme | same file | Exists as a theme switch. Not the audited tenant default. |
| Lucy tokens | `client/src/styles/lucy-tokens.css` | Pulse, shimmer, and entrance motion. Not a workspace system. |
| Dora tokens | `client/src/styles/dora-tokens.css` | Separate DM Sans glass system. |
| Public site | `client/src/site/site.css` | Light paper, navy, one accent, measured text pairs, no marketing hero reuse for the workspace. |
| Engage tabs | `client/src/engage/engageWorkspace.tsx` | Pill tabs, English labels, violet active state. |
| Shared UI | `client/src/components/ui/` | Button, Badge, Input, Tabs, EmptyState, Modal, and related primitives exist. They follow the current app theme. |

The public site and the authenticated tenant UI do not share one visual system. The authenticated workspace should keep brand discipline from the public site and not copy its marketing layout.

## 4. Options and trade-offs

| Topic | Option | Trade-off | Specimen use |
|---|---|---|---|
| Surface | Light operational ground | Closer to the public site and long reading. Differs from the current dark tenant UI. | Used in specimens only |
| Surface | Dark operational ground | Closer to the current tenant UI. Needs a separate contrast pass. Current tertiary text fails 4.5:1. | Recorded, not rendered as a direction |
| Type | Inter | Already used by the authenticated app and the public site. Supports Turkish. | Working specimen face |
| Type | System UI stack | No font load. Less brand continuity. | Alternative for Sprint 06 |
| Type | DM Sans | Used by Dora. A third authenticated face would add inconsistency. | Not used |
| Density | 14px body, 36px controls | Readable for sustained work. Less dense than a 32px issue tracker. | Used in specimens |
| Density | 13px compact | Fits more operational rows. Risk of crowding Turkish labels. | Allowed for tables later |
| Accent | One functional accent | Keeps status colors for state, not decoration. | Used in specimens |
| Motion | Short state change only | Avoids Lucy shimmer and paper-plane motion in operational UI. | Specimens have no decorative motion |

The Sprint 05 specimens above did not select a visual direction; Sprint 06 subsequently selected Artifact Desk as the direction, pending a final visual baseline.

## 5. Working specimen roles

Measured with the WCAG relative-luminance formula. These pairs are specimen checks, not a certified product audit.

| Role | Value | Pair | Ratio |
|---|---|---|---|
| Ink | `#142033` | on `#F3F5F8` | 14.97:1 |
| Body | `#3A4A60` | on `#F3F5F8` | 8.26:1 |
| Muted | `#5A687C` | on `#F3F5F8` | 5.19:1 |
| Accent | `#1A4FBF` | white text | 7.21:1 |
| Draft | `#3D4A5C` | on `#EEF1F5` | 7.95:1 |
| Review | `#7A4B12` | on `#F8EFDC` | 6.46:1 |
| Approved | `#0F6B4C` | on `#E5F6EE` | 5.81:1 |
| Blocked | `#8A2B2B` | on `#F8E8E8` | 7.19:1 |
| Disabled action | `#3A4A60` | on `#EEF1F5` | 7.96:1 |

A state always includes a word. Color is not the only signal.

## 6. Type, spacing, and components

- Working face: Inter, with system fallback.
- Page title 22px. Section title 16px. Body 14px. Meta 12px.
- Turkish labels wrap. Destination names are not truncated in the specimens.
- Spacing uses a 4px base. Panels use 14px padding. Controls are at least 36px high, above the WCAG 2.2 AA 24px target minimum.
- Components specified here: navigation item with readiness tag, primary and secondary action, state label, context chip, composer field, artifact frame, record table, blocked action with a reason.
- Iconography stays secondary to labels. The specimens use text labels. A final icon set is a Sprint 06 decision.

## 7. Interaction and motion

- Focus uses a 2px accent outline with offset.
- One primary action per specimen state.
- A blocked action stays visible and names the reason.
- Motion is limited to short state changes. `prefers-reduced-motion: reduce` removes non-essential motion.
- Lucy pulse, shimmer, and paper-plane motion stay out of the operational workspace.

## 8. Responsive behavior

- Desktop specimens keep a labeled destination list.
- At 768px and below, destinations move behind Menu. Opening Menu shows Customers, Journeys, and Campaigns with readiness tags.
- Mobile keeps the primary action visible.
- 320px wraps the prototype banner and the review label. Content remains readable in the captured specimen.

## 9. Accessibility requirements

Target remains WCAG 2.2 AA. This sprint does not claim that target is met in the product.

Specimen requirements:

- Text contrast at least 4.5:1.
- Visible keyboard focus.
- State names announced with the record.
- Menu and actions reachable by keyboard.
- Layout usable at 200% zoom. Zoom was not separately captured.
- Reduced motion respected.

Sources: [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html), [target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum), [reduced motion](https://www.w3.org/WAI/WCAG22/Techniques/css/C39).

## 10. What this file does not decide

At Sprint 05, light versus dark, final palette, final type, icon style, sidebar form, and the Sprint 06 directions remained open. Sprint 06 later selected Artifact Desk and Paper as the visual treatment; this specimen document does not approve final tokens, type, icons, sidebar, or a production implementation.
