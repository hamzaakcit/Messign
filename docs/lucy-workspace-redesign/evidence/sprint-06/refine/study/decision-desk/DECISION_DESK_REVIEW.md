# Decision Desk composition review · Sprint 06

**Source:** `eab082a0077fc3c89686a8ce68d8b4eeeb79a62d` · **Capture:** [GitHub Actions run 50871096280](https://github.com/hamzaakcit/Messign/actions/runs/50871096280), passed · **Decision:** Dossier is the *working study candidate*, Sequence is rejected. Neither is a founder-approved final visual baseline. Artifact Desk and Paper remain selected; Sprint 07 has not started.

## What changed from the rejected Folio/Ledger/Stage studies

The first screen now relates a concrete task to three distinct objects: a customer consent/cart signal, an active journey v1 reference, and the email draft EM-204. Lucy identifies the draft's unsupported scarcity wording, cites exactly what the fixture supports, says what it cannot infer, and exposes the alternative sentence without applying it. Journey v2 is a proposed second task, never shown as an active capability.

| Composition | First-screen relationship | Internal judgement |
| --- | --- | --- |
| [Dossier](./captures/dossier-en-home-desktop.png) | Lucy's bounded decision follows the two records and journey strip; draft preview remains beside it | **Continue as a study candidate.** It communicates why Lucy is present and remains coherent [without the brand name or artwork](./captures/dossier-en-home-plain-desktop.png). It is not finished visual design. |
| [Sequence](./captures/sequence-en-home-desktop.png) | Journey spans the width above Lucy; small draft beside the decision | **Reject.** The wide Lucy field leaves a large unused lower area and makes the email feel like a thumbnail. |

English and Turkish Dossier: [desktop EN](./captures/dossier-en-home-desktop.png) · [desktop TR](./captures/dossier-tr-home-desktop.png) · [320 EN](./captures/dossier-en-home-narrow.png) · [320 TR](./captures/dossier-tr-home-narrow.png) · [plain TR](./captures/dossier-tr-home-plain-desktop.png).

The editor exposes [current line, exact Lucy proposal and editable field together](./captures/dossier-en-edit-desktop.png); [Turkish editor](./captures/dossier-tr-edit-desktop.png) and [English mobile editor](./captures/dossier-en-edit-mobile.png) are also archived. Review compares [current draft v1 with proposed draft v2](./captures/dossier-en-review-desktop.png), without confusing the email with the active journey v1. See [TR desktop](./captures/dossier-tr-review-desktop.png) and [TR mobile](./captures/dossier-tr-review-mobile.png).

## Truth contract

The tenant audit observed Email Studio's empty state, a synthetic customer consent and sandbox message trail, and one active cart journey version whose results were not mature. It did not observe Lucy generating or persisting this task. Still Objects, EM-204, the proposed copy, the Lucy interaction, and journey v2 are fictional prototype content. The UI labels simulated states. The draft is local to the browser; no tenant API, paid generation, provider, approval, schedule, or send was invoked. Approval, Schedule, and Send are disabled with reasons. The active journey is untouched. An inspected source-note link is only a prototype anchor, not direct record access.

## Verification and critique

- CI generated 44 PNGs across Dossier/Sequence, EN/TR, 1440 × 900, 390 × 844 and 320 × 844 for Home, edit and review, plus no-art/no-wordmark Home in desktop and mobile. The capture script asserted no horizontal overflow and exercised Use suggestion → Save draft version → Review with external-action buttons disabled. The 13 representative originals above are committed; the complete CI artifact is time limited.
- Dossier EN 320: Resume action y=335–390; Lucy decision y=412–795. TR 320: decision y=412–775. The draft preview begins below the first viewport near y=1030. This is a deliberate first-screen priority, but the page remains long.
- The campaign artwork is a CSS ceramic study, not a finished production asset. It is less compelling than the public site's best creative work. The photograph-hidden view is coherent but visually quiet.
- The screen is still text heavy at 320. Customers and Journeys links lead to source notes in the prototype, so direct operational access is **not** proven. The project/task/record continuity is simulated and cannot survive a real session.
- Native 200% zoom, screen reader, physical-device keyboard/touch, participant comprehension, and measured contrast were not run. Do not infer accessibility or usability completion.

## Next quality pass, still within Sprint 06

Keep Dossier's product hierarchy, then produce a finished Messign-specific visual system for the customer signal, journey record and selected email line. Replace the placeholder source-note anchors with a convincing *prototype record inspection* that makes evidence, provenance and return path visible. Art-direct the email preview so its image is an authentic campaign artifact and the no-image state retains character. Then re-evaluate EN/TR Home, edit and review at desktop and mobile, no image/wordmark, keyboard, native zoom, screen reader and physical device as available. Reject it internally if it still reads as a neatly arranged SaaS mockup. Only a strong source-matched package goes to the founder's final Sprint 06 visual gate.

No scope, roadmap, founder decision, production UI, schema, merge or deployment changed. PR #162 remains unmerged. CI's Type-check & test, Production build, Marketing smoke and CodeQL passed on this source; Security checks failed for the two expired `xlsx` accepted-risk reviews inherited from the base branch, handled separately in draft PR #163.
