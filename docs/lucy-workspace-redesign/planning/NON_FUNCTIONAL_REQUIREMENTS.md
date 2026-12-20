# Non-functional requirements

**Sprint:** 00D
**Status:** Future acceptance targets. None of these targets is claimed as already achieved.

## Targets

| Area | Future acceptance target |
|---|---|
| Accessibility | WCAG 2.2 AA for authenticated Lucy and operational interfaces |
| Responsive behavior | Usable at 320, 390, 768, 1280, and 1440 CSS pixels; editors may require fullscreen on narrow widths |
| Performance | Lucy home interactive within 2.5 seconds on the local production build target to be measured later; editor open within 3 seconds after artifact load |
| Reliability | Failed background tasks remain visible and retryable; no silent loss of a saved artifact |
| Data durability | Saved conversations, artifacts, approvals, and executions survive refresh and re-login |
| Security | Tenant isolation, least privilege, secret non-disclosure, approval before external effect |
| Error recovery | User sees the failure, the last saved version, and a retry or cancel action |
| Localization | English first; Turkish second; architecture remains able to add languages |
| Browser compatibility | Current Chrome, Firefox, Safari, and Edge |
| Workspace isolation | Two open workspaces do not share mutable editor state |
| AI responsiveness | First status visible within 1 second of submit; long jobs show progress |
| Background task visibility | Running, failed, cancelled, and completed tasks are visible after refresh |

## Measurement rule

These are targets for later implementation and Sprint 14 quality gates. Sprint 00D did not measure them.
