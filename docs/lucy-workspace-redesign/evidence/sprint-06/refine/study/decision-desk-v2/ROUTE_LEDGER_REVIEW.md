# Sprint 06 · Journey sequence refinement

27 December 2026 · Artifact Desk / Paper · Isolated prototype

## Recommendation

Use the sequential ledger as the current journey candidate. The earlier two-column composition remains available at `route=columns` for comparison. The selected Paper direction is unchanged. This is an internal visual recommendation, not founder approval of the final Sprint 06 baseline.

The old desktop map placed steps 01–03 beside steps 04–05. That spatial arrangement could be read as parallel paths. The new map follows one visible vertical spine from cart start through the second reminder, with only the editable wait at step 04 highlighted. On mobile, 01–03 remain compact across one row, then 04 and 05 follow beneath it in number order. No new outcome or performance claim was introduced.

## Evidence and behavior

The same synthetic Still Objects journey, states, copy and execution limits were used for both treatments. `route-ledger-review.cjs` compared 60 EN/TR Home, Edit and Review layouts at 1440, 1024, 768, 390 and 320 px. None overflowed horizontally. The 320 × 844 Home action to inspect the timing choice ended at 782 px in English and 795 px in Turkish, compared with 789 and 802 px in the old composition. The desktop supporting records still fit in the 1440 × 900 first view.

The route now uses an ordered list with five steps. Eight keyboard, navigation, state and Chromium accessibility-tree walkthroughs passed; the list and five list items were exposed, the draft remained distinct from the active journey, and approval and activation stayed disabled with separate reasons. Existing 32 journey captures, 24 email captures, 28 cross-work states, 18 reflow/accessibility-tree checks, and 24 automated axe samples passed after the change.

Source: `journey.js`, `journey.css`, `app.js`, `route-ledger-review.cjs`, `route-ledger-a11y.cjs`. Raw measurements: `captures/route-ledger/metrics.json`.

Selected paired renders in `captures/route-ledger/`:

- `columns-en-home-1440.png` and `ledger-en-home-1440.png`
- `columns-tr-home-320.png` and `ledger-tr-home-320.png`
- `ledger-en-edit-1440.png`, `ledger-tr-edit-390.png`
- `ledger-en-review-1440.png`, `ledger-tr-review-320.png`

## Candid assessment

The one-spine reading is clearer in our visual inspection, but first-time comprehension has not been measured with people. Desktop Lucy remains deliberately sparse below the decision, and the journey is still an illustrative record rather than a production builder. On 320 px the action has limited spare space before the fold; real browser chrome and text scaling may alter that. Chromium accessibility-tree and axe results do not replace a screen-reader, native zoom or physical-device test. Representative sanitized tenant content and the full owner visual decision remain open.

No authenticated product code, backend, data, permissions or execution path changed. Sprint 07, merge and deployment remain paused.
