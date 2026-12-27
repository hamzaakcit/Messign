# Sprint 06 · Home → Edit → Review density pass

27 December 2026 · Isolated Artifact Desk / Paper prototype · EN/TR

## Decision

Keep the concise copy as the default. This pass removes three repeated explanations across the work, rather than shortening safety language. The previous composition remains accessible through `copy=full` for comparison. This is a candidate, not final visual baseline approval.

| Surface | Previous default | Current default |
| --- | --- | --- |
| Email Edit | Lucy's explanation appeared again beneath the artifact preview. | Current line, exact suggestion, editable field, and live email preview share the desk. The redundant Lucy card is omitted. |
| Email Review | The unchanged journey map expanded before approval, scheduling, and send reasons. | The map is a keyboard-operable disclosure after the version comparison. All three blocked actions retain distinct reasons adjacent to their controls. |
| Journey Edit | Lucy's timing caution repeated under the map. | One caution stays beside the editable timing choice; the map remains the artifact. |

The email textarea now has one label, “Editable line” / “Düzenlenebilir satır.” The displayed current line is no longer a second label for that same field.

## Measured result

At 1440 × 900, the email Review send reason ends at 850 px in both languages, versus 933 px in `copy=full`. The compact desktop Edit keeps the edited artifact preview in the first viewport. EN/TR Home, Edit and Review were checked at 1440, 768, 390 and 320 px; compact and full Edit/Review were compared in 48 additional browser states. The journey disclosure opens and closes with Enter. No tested state had horizontal overflow.

The complete browser check set passed: 24 email captures, 32 journey captures, 28 cross-work states, 18 reflow/accessibility-tree checks, 24 automated axe samples, and the 48 comparison states. `copy=full` still renders its explanatory cards. These checks do not prove screen-reader or physical-device use.

## Evidence

Source: `app.js`, `journey.js`, `style.css`, `capture-spread.cjs`, `flow-density.cjs`. Full measurements: `captures/flow-density/metrics.json`.

Selected source-matched renders in `captures/flow-density/`:

- `email-edit-en-1440-compact.png` and `email-edit-en-1440-full.png`
- `email-review-en-1440-compact.png` and `email-review-en-1440-full.png`
- `email-review-tr-320-compact.png`
- `journey-edit-en-1440-compact.png` and `journey-edit-en-1440-full.png`
- `journey-edit-tr-320-compact.png`

## Candid assessment

The version comparison, execution limits and editable artifact are easier to locate. The desktop email editor still has unused paper below the preview; the Review side rail still repeats a link to journey work, but provides direct record access. On narrow mobile, the disabled actions remain below the comparison in natural scroll. The journey's two-column reading order, real tenant content, independent first-time comprehension, native zoom, screen reader and physical keyboard/device checks remain open.

No production UI, persistence, permissions, send or activation path changed. Sprint 06 final visual baseline remains open; Sprint 07, merge and deployment remain paused.
