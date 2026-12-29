# Sprint 07 · Lucy Home Experience · owner review

**Decision requested:** Accept the isolated Lucy Home design as the Sprint 07 design baseline, or identify what to refine. No production UI or Sprint 08 authorization is included in this review.

The selected Artifact Desk / Paper direction now has a Lucy-first Home in English and Turkish. The same desk handles six provisional roles. Returning users can start a brief or inspect the current work; first-use has an honest empty state; loading does not invent tasks; blocked social and setup work does not imply a live connection. Projects and Customers, Journeys, and Campaigns have distinct direct paths. The brief context can be corrected before a task starts.

The representative screenshots and the precise role/state contract are in [SPRINT_07_DESIGN_REVIEW.md](../evidence/sprint-07/home/SPRINT_07_DESIGN_REVIEW.md). The prototype is in `evidence/sprint-07/home/` and opens locally with `index.html?lang=en&role=marketing&case=return`.

**Refinement:** Mobile now exposes Projects from the returning desk. Its synthetic list reflects the previewed role; first-use and loading show no invented work. An unavailable campaign image becomes a labeled typographic proof. Twelve fresh EN/TR review captures are in `captures/refinement/`; the fallback and project route retain their state when switching language. The first mobile screen remains dense, so this is a review candidate rather than a final visual approval.

**320 px quality pass:** The compact email card keeps the selected sentence and Lucy's explanation while removing one redundant introductory line and shortening the artwork strip. The other roles keep their descriptions; the English CRM evidence sentence is shorter without claiming an outcome. In the 844 px emulated viewport, every role's first work action leaves at least 50 px below it. EN/TR marketing, owner, CRM, social, administrator, and no-photo screenshots are in `captures/compact/`. The administrator artwork's repeated paragraph was removed at 320 to avoid clipping, while its caveat remains in the content. This is a layout improvement, not evidence of native device behavior.

**Verification:** 60 returning-role layouts, six first-use brief paths, six loading previews, focused keyboard order, local font loading, and axe WCAG A/AA checks on 16 representative EN/TR views. A low-contrast journey label found by the expanded pass was corrected. The raw layout measurements are `captures/results.json`. Browser emulation is evidence for this prototype, not production behavior.

**Known limits:** The asset and records are fictional. Brief and context survive only in the browser tab. The detail view stops at an editor handoff; it neither edits nor saves a real artifact. Tenant permissions, AI, persistence, native screen reader, physical device, actual browser zoom, independent comprehension, and provider actions remain unverified. Production readiness depends on later foundation and integration gates.

**Change boundary:** Documentation, isolated static prototype, licensed local fonts, synthetic images, test script, and selected captures only. No authenticated production component, backend, schema, route, public website, send, publish, merge, or deploy is changed.
