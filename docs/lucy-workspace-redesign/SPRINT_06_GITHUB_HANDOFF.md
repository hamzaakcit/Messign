# Sprint 06 GitHub handoff

**Repository:** [hamzaakcit/Messign](https://github.com/hamzaakcit/Messign)
**Branch:** `feat/email-studio-persist-send`
**Date:** 2026-12-20
**Status:** Sprint 06 visual refinement is ready for owner visual review.

No visual direction has been selected. Sprint 07 has not started. This handoff publishes the existing Cursor documentation and prototype sources. It does not approve a direction, change production application code, or treat prototype behavior as live product behavior.

The separate ChatGPT package `Messign_Sprint_06_Final_Refinement_Prototype.zip` is not part of this handoff and was not copied into the repository.

## What is awaiting owner approval

The owner reviewed the first Sprint 06 visual package and asked for a refinement stage. A, B, and C first screens were redesigned. After that comparison, A and C were developed through composer, editing, customers, and review. That working choice is not a founder selection.

The owner still needs to review the refinement package and choose a direction only if the visual evidence is sufficient.

## Authoritative documents

| Role | Path |
|---|---|
| Master specification | [MASTER_SPEC.md](./MASTER_SPEC.md) |
| Owner decisions | [OWNER_DECISIONS.md](./OWNER_DECISIONS.md) |
| Progress log | [PROGRESS.md](./PROGRESS.md) |
| Roadmap | [MASTER_ROADMAP.md](./MASTER_ROADMAP.md) |
| Acceptance criteria | [ACCEPTANCE_CRITERIA.md](./ACCEPTANCE_CRITERIA.md) |
| Design system | [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) |
| Visual review log | [VISUAL_REVIEW_LOG.md](./VISUAL_REVIEW_LOG.md) |
| Sprint 06 original report | [planning/SPRINT_06_EXECUTIVE_REPORT.md](./planning/SPRINT_06_EXECUTIVE_REPORT.md) |
| Sprint 06 refinement report | [planning/SPRINT_06_REFINEMENT_EXECUTIVE_REPORT.md](./planning/SPRINT_06_REFINEMENT_EXECUTIVE_REPORT.md) |
| Sprint 06 refinement comparison | [planning/SPRINT_06_REFINEMENT_COMPARISON.md](./planning/SPRINT_06_REFINEMENT_COMPARISON.md) |
| Sprint 06 refinement provenance | [planning/SPRINT_06_REFINEMENT_PROVENANCE.md](./planning/SPRINT_06_REFINEMENT_PROVENANCE.md) |
| Sprint 06 refinement prototype limits | [planning/SPRINT_06_REFINEMENT_PROTOTYPE_LIMITS.md](./planning/SPRINT_06_REFINEMENT_PROTOTYPE_LIMITS.md) |

Sprint 00–05 planning and audit documents remain under [planning/](./planning/), [audit/](./audit/), and [evidence/](./evidence/).

## Latest Sprint 06 prototype source

The current inspectable prototype is the refinement source:

- [evidence/sprint-06/refine/prototype.html](./evidence/sprint-06/refine/prototype.html)
- [evidence/sprint-06/refine/prototype.css](./evidence/sprint-06/refine/prototype.css)
- [evidence/sprint-06/refine/assets/lilyana-winter-hero.jpg](./evidence/sprint-06/refine/assets/lilyana-winter-hero.jpg)
- [evidence/sprint-06/refine/assets/lilyana-weekend-hero.jpg](./evidence/sprint-06/refine/assets/lilyana-weekend-hero.jpg)
- [evidence/sprint-06/refine/assets/lilyana-stems-detail.jpg](./evidence/sprint-06/refine/assets/lilyana-stems-detail.jpg)
- [evidence/sprint-06/refine/README.md](./evidence/sprint-06/refine/README.md)

Open `prototype.html?dir=a|b|c&state=home|composer|work|copy|image|preview|saved|customers|review&lang=en|tr`.

The earlier Sprint 06 prototype remains as history:

- [evidence/sprint-06/prototype.html](./evidence/sprint-06/prototype.html)
- [evidence/sprint-06/prototype.css](./evidence/sprint-06/prototype.css)

## Visual evidence

- Refinement captures: [evidence/sprint-06/refine/captures/](./evidence/sprint-06/refine/captures/)
- Refinement comparisons: [evidence/sprint-06/refine/handoff/comparisons/](./evidence/sprint-06/refine/handoff/comparisons/)
- Refinement review PDF: [evidence/sprint-06/refine/handoff/Sprint-06-refinement-visual-review.pdf](./evidence/sprint-06/refine/handoff/Sprint-06-refinement-visual-review.pdf)
- Refinement original-renders ZIP: [evidence/sprint-06/refine/handoff/Sprint-06-refinement-original-renders.zip](./evidence/sprint-06/refine/handoff/Sprint-06-refinement-original-renders.zip)
- Original Sprint 06 captures: [evidence/sprint-06/](./evidence/sprint-06/)
- Original Sprint 06 review PDF: [evidence/sprint-06/handoff/Sprint-06-visual-review.pdf](./evidence/sprint-06/handoff/Sprint-06-visual-review.pdf)

## Synthetic or illustrative assets

- Lilyana, Ayşe K., Deniz M., EM-204, JN-118, and CP-044 are fictional.
- The refinement campaign photographs are original fictional artwork generated for the prototype.
- The earlier Sprint 06 email hero was a CSS color-band illustration.
- Customer consent and activity rows are synthetic.
- Prototype banners label the work as simulated and not the live product.

## Tested and unverified

Tested:

- Isolated HTML prototypes were opened and captured in headless Chrome.
- English and Turkish desktop and mobile renders were inspected for first-viewport artifact, state, primary action, Lucy’s specific note, and review controls.
- Contrast measurements for prototype tokens were recorded in the Sprint 06 comparison notes.

Unverified:

- Keyboard, screen-reader, zoom, and reduced-motion sessions
- Participant research
- Production persistence, approval, scheduling, or sending
- Live tenant data, consent enforcement, and the send gate
- Any claim that a prototype control exists in the current application

## Files not committed

These local files are outside the repository handoff and are not required to inspect or run the prototype, because the same review packages already live under `docs/lucy-workspace-redesign/`:

| File | Local location | Why excluded |
|---|---|---|
| `Sprint-06-refinement-visual-review.pdf` | `/workspace/Sprint-06-refinement-visual-review.pdf` | Duplicate of the copy under `evidence/sprint-06/refine/handoff/` |
| `Sprint-06-refinement-original-renders.zip` | `/workspace/Sprint-06-refinement-original-renders.zip` | Duplicate of the copy under `evidence/sprint-06/refine/handoff/` |
| `Sprint-06-visual-review.pdf` | `/workspace/Sprint-06-visual-review.pdf` | Duplicate of the copy under `evidence/sprint-06/handoff/` |
| `dump.rdb` | `/workspace/dump.rdb` | Unrelated Redis dump, not Lucy documentation |
| `Messign_Sprint_06_Final_Refinement_Prototype.zip` | Not present in this workspace | Separate ChatGPT candidate; not the Cursor source of truth |

## Cursor rule

The Lucy Workspace redesign rule is included at [`.cursor/rules/03-lucy-workspace-redesign.mdc`](../../.cursor/rules/03-lucy-workspace-redesign.mdc).
