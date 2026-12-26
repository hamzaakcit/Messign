# Sprint 06 · Home, edit and review quality pass · 2026-12-26

**Status:** Artifact Desk / Paper remains selected. This is a source-matched, isolated visual prototype review, **not final visual baseline approval**. Sprint 07, production UI, merge and deployment remain paused.

## What changed

The prior journey Home placed a blue `48 hours` possibility *inside* the highlighted 24-hour step. That could imply 48 hours had already been chosen. The 48-hour possibility is now a separate, neutral, dashed-line row below the route, explicitly labeled `NOT SELECTED · POSSIBLE DRAFT WAIT` / `SEÇİLMEDİ · OLASI TASLAK BEKLEME`. Only the current 24-hour step retains the cobalt selected treatment. The optional row remains desktop-only; on mobile Lucy states the alternative in prose to preserve the first-screen task hierarchy. A saved 48-hour v2 does not show an additional possible option.

The edit state now has a localized, visually hidden status message for assistive technology. It describes an unchanged 24-hour draft and disabled Save, a selected but unsaved 48-hour draft with active v1 still at 24 hours, and the reversion to the original state. Native radio controls, visible draft status and preview remain the same. This is implementation support for an accessible prototype, not proof of a screen-reader experience.

## Cross-work assessment

| Stage | Email | Journey | Judgment |
| --- | --- | --- | --- |
| Home | Selected first line, Lucy's evidence limit, exact proposed wording | Selected second wait, separately labeled possible timing, Lucy's immature-results limit | Both are artifact-first. Email remains visually more expressive. |
| Edit | Selected copy and editable email together; version save boundary | Native timing choice, live draft map and unsaved announcement | Both keep an editable object beside context. Journey's map is still schematic. |
| Review | Saved email difference before execution controls | Active v1 24 hours versus saved v2 48 hours; disabled Approve and Activate with reasons | The draft-to-execution boundary is clear, but these are simulated controls, not permission enforcement. |

English 1440 × 900 and Turkish 320 × 844 source-matched frames for each stage and both work types are in [`captures/holistic/`](captures/holistic/). The email source was not changed in this pass; it was re-rendered to compare from the same environment.

## Evidence and verification

- Journey: 32 EN/TR state captures at 1440, 768, 390 and 320, plus short reflow; direct URL guards, 24 → 48 → 24 → 48, Save, Review, disabled external actions, return, and cross-work links passed. Desktop supporting records end at 839 px; the Turkish 320 px question ends at 730 px.
- Email: 24 EN/TR Home, Edit and Review captures passed its existing source-matched walkthrough.
- Automated axe: 12 journey and 12 email EN/TR samples at desktop and 320 px reported no WCAG 2.0/2.1 A/AA violations. This does not establish screen-reader comprehension.
- Source blobs: journey JS `df6a4c922402d81b6a9c748f9983e94feb1234d1`, CSS `a5b5ba056214d48877a582386c75465f8b9595b3`, capture script `e2bc86b3e291cdc43a9d16d69b415711b03d0c63`; email JS `1101ed0a283368c1f19e51826b761aa93ca8c86a`, CSS `09a3365351d730936345f8006166ba137317ccca`.

## Open quality gate

The temporal possibility is now distinguishable from the selected step by location, color and explicit words. That is a design correction, **not evidence that a first-time user understands it**. The journey's broad route map is a plausible design study but not a verified production surface. The same Paper grammar is coherent in Home, Edit and Review, yet distinctive Messign recognition without wordmark or photography remains unvalidated. The study uses fictional Still Objects data and session storage; tenant-safe persistence, permissions, live execution and provider behavior are not demonstrated.

Native 200% zoom, physical touch and keyboard, real screen reader, cross-browser and independent comprehension checks remain open. Final Sprint 06 acceptance should examine the complete email and journey flows and these limits rather than a single attractive screenshot.
