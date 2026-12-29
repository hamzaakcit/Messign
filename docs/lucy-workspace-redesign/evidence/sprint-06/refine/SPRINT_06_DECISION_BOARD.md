# Sprint 06 · Artifact Desk / Paper visual decision board

**Owner review · 2026-12-21.** Artifact Desk and Paper are selected directions. This board does not approve the final visual baseline or authorize Sprint 07. All content and interactions are synthetic prototype evidence.

## One task, three refinements

| | Earlier Paper | Folio | Current mobile refinement |
| --- | --- | --- | --- |
| Defining move | Email, Lucy, and unfinished work on a light desk | Shared `01` annotation and one paper surface | Lighter direct-record rail, secondary text action, slightly fuller photograph |
| Strongest quality | Correct draft and review behavior | Desktop artifact and Lucy decision read as one system | Cleaner first-screen controls while exact proposal remains visible |
| Weakest quality | Generic framed controls and spare desktop paper | Dense 320/390 first frame | Still dense; photo-free brand character remains restrained |
| Prototype URL | `?dir=desk&craft=classic` | `?dir=desk&craft=folio` | `?dir=desk` |

The earlier Paper source and captures remain in the PR history. The current-source Folio and mobile comparison is below; desktop editing and review remain visually the Folio treatment.

## Current EN/TR first screen

| English | Türkçe |
| --- | --- |
| ![Current English 390 first screen](captures/air-default/air-home-en-390.png) | ![Current Turkish 390 first screen](captures/air-default/air-home-tr-390.png) |
| [English 320](captures/air-default/air-home-en-320.png) | [Türkçe 320](captures/air-default/air-home-tr-320.png) |

At 390 and 320 × 844, the selected current line, question, exact bouquet sentence, and review action fit in all four localized frames without horizontal overflow. The second decision remains in natural scroll. The primary home action is Resume draft; Start a task is secondary.

## Same-source comparison: Folio before mobile refinement

| Earlier Folio EN 390 | Current EN 390 |
| --- | --- |
| ![Folio English 390](captures/air-default/folio-home-en-390.png) | ![Current English 390](captures/air-default/air-home-en-390.png) |

The current treatment removes the three framed record buttons and outlined secondary task button. It gives the campaign photograph slightly more room, while the shorter Lucy statement keeps the proposed sentence and review action visible. It does not solve the density of the complete first screen.

## Photo and wordmark removed

| English | Türkçe |
| --- | --- |
| ![English without photograph or wordmark](captures/air-default/air-plain-en-390.png) | ![Turkish without photograph or wordmark](captures/air-default/air-plain-tr-390.png) |

The record identity, inspectable context, editorial title, cobalt selected line, shared `01` marker, and Lucy decision survive. The result reads as a precise working desk. Its visual signature remains quiet. Adding decorative marks solely to fill the empty image space would not strengthen the task.

## Desktop and consequential states

- [EN desktop home](captures/folio-default/folio-home-en-1440.png) · [TR desktop home](captures/folio-default/folio-home-tr-1440.png)
- [EN edit](captures/folio-default/folio-edit-en-1440.png) · [TR edit](captures/folio-default/folio-edit-tr-1440.png)
- [EN review](captures/folio-default/folio-review-en-1440.png) · [TR review](captures/folio-default/folio-review-tr-1440.png)

The editor shows the selected content, Lucy's evidence, field, and Save version together. Review leads with the audience expansion and compares version 3 with version 4. Approve, Schedule, and Send are separate; the disabled execution controls explain why beside them. These desktop captures come from the preceding Folio source. The current refinement only changes mobile styling and the compact mobile Lucy statement.

## Quality judgment

**Recommend retaining the current mobile refinement as the review candidate, without final visual baseline approval.** It is a real improvement in control hierarchy, not a new product direction. The first mobile frame is still information-heavy. The photo-free identity is credible but not yet unmistakably Messign. Further work should test whether a new user understands the choice, then strengthen the artifact/decision language using that observation. Avoid adding ornamental panels or compressing type further to chase viewport fit.

Native 200% browser zoom, screen reader, physical keyboard/device, and independent participant comprehension are open. The 720 × 450 DPR2 capture is only a reflow approximation. The interaction is simulated and does not verify persistence, approvals, catalog knowledge, sending, or providers.

## Verification and status

- Current rendered source: `13c366cd72948dff5dc48662231b3ab30c8250f1`.
- Source-matched measurements and ten original PNGs: [`captures/air-default/`](captures/air-default/). Details: [AIR_REVIEW.md](AIR_REVIEW.md).
- Local prototype smoke, CI visual proof, Type-check & test, production build, Marketing smoke, and CodeQL passed. The Security check failed on the inherited expired `xlsx` accepted-risk reviews. Separate draft PR #163 remains unmerged.
- The temporary visual capture workflow was removed from the PR. No production UI, merge, deployment, or Sprint 07 work occurred.
