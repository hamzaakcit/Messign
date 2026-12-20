# Sprint 05 current-component reuse assessment

**Date:** 2026-12-20
**Method:** Source inspection. A component name is not evidence that a tenant flow works.

## Reuse

| Component | Source | Reuse later | Redesign need |
|---|---|---|---|
| Button | `client/src/components/ui/Button.tsx` | Behavior: loading, disabled, variants | Current glow and theme coupling. Disabled state must keep a readable label and a reason. |
| Badge | `client/src/components/ui/Badge.tsx` | Small status chip | Current variants are color names, not draft, review, approved, scheduled, or blocked. |
| Input | `client/src/components/ui/Input.tsx` | Form field | Needs visible label, error, and permission context. |
| Tabs | `client/src/components/ui/Tabs.tsx` | In-page sections | Not a substitute for workspace destinations. |
| EmptyState | `client/src/components/ui/EmptyState.tsx` | Empty lists | Copy must name the next safe action and must not imply a send. |
| Modal, SlideOverPanel | `client/src/components/ui/` | Focused edit or confirm | Need return path and unsaved-work handling. |
| DataTable | `client/src/components/ui/DataTable.tsx` | Operational records | Density and Turkish wrapping need review. |
| Engage tab strip | `client/src/engage/engageWorkspace.tsx` | Current tenant access to records | English pills wrap on small screens. Not the future hierarchy. |
| PageSkeleton | `client/src/components/ui/PageSkeleton.tsx` | Loading | Keep a quiet loading state. |
| MessignLogo | `client/src/components/ui/MessignLogo.tsx` | Brand mark | Animated logo variants are not operational UI. |

## Do not carry into the workspace foundation

- Public-site hero, cinematic layout, and marketing navigation.
- Login paper-plane art.
- Lucy shimmer and pulse as default workspace motion.
- Dora glass system as the Lucy workspace system.
- Company-OS dashboard widgets as the home model.
- Legacy marketing email send and current Instagram publish as approval-safe actions.

## Exists, behavior not re-verified in this sprint

Email Studio, customer list, journeys, campaigns, templates, settings, and connections remain at their earlier evidence levels. This sprint did not re-run the tenant UI.
