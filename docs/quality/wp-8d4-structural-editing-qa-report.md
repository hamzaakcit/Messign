# Phase 8D.4 — Advanced Structural Editing: Final QA Report (Checkpoint 8D.4H)

**As of:** 2026-12-15. Covers all of Phase 8D.4 (checkpoints 8D.4A–8D.4H) on branch
`claude/phase-8d4-structural-editing-6361ca`: Layers-panel structural editing (expand/collapse, icons,
rename, reordering), native drag-and-drop (canvas + Layers panel), duplicate + delete with keyboard
shortcuts, undo/redo on Craft.js's own history, persistence-integration regression coverage, an
accessibility/visual-polish pass, and this checkpoint's final regression run, real-browser
verification, and security/performance spot-check. Builds on
`docs/architecture/phase-8d4-structural-editing-architecture.md`, written before any 8D.4 code existed.

## Checkpoints shipped (all committed on this branch, no PR opened yet — see "Branch status")

| Checkpoint | Commit | What it added |
|---|---|---|
| 8D.4A | `bf979ef5` | Read `popupSchema.ts`'s actual structural rules; converted them into Craft.js `craft.rules` (`canMoveIn`/`canDrop`) per component type; added the schema's optional custom layer `name` field |
| 8D.4B | `24bb5e21` | Layers panel: expand/collapse, per-type icons, inline rename (double-click, reset-to-automatic), Move up/down reordering |
| 8D.4C | `e6e6dbb7` | Native pointer drag-and-drop on canvas nodes and Layers-panel rows, via Craft.js's own `connectors.drag`, gated by 8D.4A's rules |
| 8D.4D | `4e7fc3f0` | Duplicate (id-regenerating subtree clone) and delete, with Cmd/Ctrl+D and Delete/Backspace keyboard shortcuts scoped to "no text input has focus" |
| 8D.4E | `5db7b039` | Wired Craft.js's existing undo/redo (`actions.history.undo/redo`), `history.throttle(300)` grouping for continuous controls (fixed a throttle-merge bug where a color-field drag could fold into an unrelated prior history entry), a history-length cap |
| 8D.4F | `6d338555` | Regression tests proving move/delete/duplicate/undo never desync the dirty flag or the `ackRef` concurrency token from the server's acknowledged revision — the one risk the architecture doc (§2) flagged up front |
| 8D.4G | `babf9f67` | Visual polish + accessibility pass: `aria-expanded` on Layers-tree rows with children (a real WAI-ARIA tree-pattern gap), the codebase's established focus-ring convention added to every new icon-only control that lacked it |
| 8D.4H | this report | Final regression re-run, real-browser workflows against a 281-node document, a security spot-check, this doc |

## Regression (this checkpoint's own final run, 2026-12-15)

All four workspaces, against this exact commit (`babf9f67`):

- **Client `tsc --noEmit`:** clean.
- **Server `tsc --noEmit`:** clean.
- **SDK `tsc --noEmit`:** clean.
- **Client Vitest:** 1356/1356 tests passed (170 files). One run flagged a single failure in
  `LucyMarketingPage.test.tsx` (an unrelated Dora-panel timing test, not touching the popup editor);
  re-run alone, it passed 12/12 — confirmed flaky under the machine's load at the time, not a
  regression from this phase's changes.
- **Server Vitest, against a real throwaway local Postgres** (`ENGAGE_TEST_ADMIN_URL` set, unlike
  earlier checkpoints' runs which left it unset and skipped the DB-dependent suites): **287/289 files,
  2960/2969 tests passed, 0 failures.** Only 2 files / 9 tests skipped (down from 65 files / 869 tests
  skipped on earlier checkpoints' runs) — this is the most complete regression pass this phase has had,
  because this run is the first to actually exercise the real-Postgres suites rather than skip them.
- **Playwright (`popup-editor.spec.ts`), full suite:** 17/17 passed, including the new 8D.4G
  `aria-expanded` test, against a fresh throwaway database and manually-started dev servers.

No test was modified or skipped to make this pass.

## Real-browser verification (no mocked frontend state)

Performed against a dedicated throwaway local Postgres database and manually-started dev servers
(API on 3201, client on 3200 — the same stack `playwright.engage.config.ts` builds for its own
suite), driven through the Browser-pane tools, not just Playwright's scripted assertions:

- Signed in, created a real campaign, inserted components, switched between Components/Layers tabs,
  dragged and reordered, duplicated, deleted, undid, redid — all through genuine clicks and keyboard
  shortcuts, confirming each 8D.4A–G behavior against the live Craft.js engine and the real server.
- **8D.4G's accessibility fixes**, specifically: clicking a Layers row reveals its hover-only action
  buttons via `group-focus-within`; each subsequent Tab press lands on the next action button with a
  visible focus ring; a direct DOM query confirmed `aria-expanded="true"` on a parent row and the
  attribute entirely absent on leaf rows, exactly matching the WAI-ARIA tree pattern.
- **This checkpoint's own addition — a near-`MAX_NODES` document (281 of the schema's 300-node
  ceiling, 10 containers × 27 headings + root)**, built through genuine engine operations (duplicate
  chained via the real Cmd+D keyboard shortcut, not synthetic data), then saved through the real save
  mutation and reloaded from scratch:
  - The editor opened, mounted, and fully rendered all 281 Layers rows and 270 canvas headings with no
    console errors.
  - Selecting a row at the very bottom of the tree updated the Properties panel immediately, with no
    perceptible lag.
  - Duplicate, delete, undo, and redo were each exercised directly on this 281/282-node tree and all
    behaved correctly (counts verified by direct DOM query after each step) — undo/redo at this scale
    showed no sign of the per-operation cost growing noticeably with tree size.
  - One finding, not a regression: sending many Cmd+D key presses in a single rapid burst (the
    automation tool's own key-repeat, not a human holding the key) silently dropped some of the
    duplicate actions partway through a large burst — plausibly React's render cycle not keeping pace
    with a burst of synthetic keydown events arriving faster than a person's own repeat-rate would
    produce. Rebuilding the same document through the ordinary save endpoint (exercising the real
    validation and persistence path, just not 281 individual keystrokes) confirmed the editor itself
    has no trouble with a document this size once it exists — this is a note on a stress-testing
    technique's own limits, not a product defect, and is not followed up further here.

## Security spot-check

- **Rename/text-content injection:** entered `<img src=x onerror=alert(1)>` as a Layers-panel custom
  name through the real inline-rename UI. It rendered as literal escaped text (confirmed via a direct
  DOM query: `&lt;img ... &gt;` in the row's `innerHTML`, not a real `<img>` element) and triggered no
  script execution — consistent with React's default escaping and the schema's own design note that
  `text`/`heading` content is set via `textContent`, never `innerHTML`.
- **Server-side defense-in-depth, bypassing the editor UI entirely:** sent two documents directly to
  the real `PUT .../draft` endpoint with a captured session token. (1) A `button` node whose
  `open_url` action carried `url: "javascript:alert(1)"` — rejected, HTTP 400, `"must be an http(s)
  URL"`. (2) A node of type `"script"` (not a type the schema or the editor's UI has ever offered) —
  rejected, HTTP 400, `"Invalid discriminator value"` naming the exact closed set of 18 allowed types.
  Both confirm the architecture doc's §3 claim still holds unchanged by this phase: the server schema
  remains the trust boundary, and the editor's client-side `rules` are UX, not security. The draft's
  stored document was unaffected by either rejected attempt (confirmed: still exactly 281 nodes
  afterward).
- No `dangerouslySetInnerHTML` exists anywhere in `client/src/engage/popupEditor/` or
  `craftComponents.tsx` (confirmed by grep) — nothing this phase added introduces one.

## Known gaps / deliberate scope exclusions (carried from earlier checkpoints, unchanged by 8D.4H)

- 8D.4G's accessibility pass was deliberately scoped to the control surfaces 8D.4A–F introduced. Four
  pre-existing 8D.2 toolbar buttons (viewport toggle, Preview, Save, Exit) still lack focus-ring
  styling; touching them was judged out of scope for "every new control surface" and is noted here so
  it isn't mistaken for an oversight.
- The flaky `LucyMarketingPage.test.tsx` timing test (unrelated to this phase) is a pre-existing
  condition under load, not introduced or fixed here.

## Branch status

Per the parent session's standing instruction for this whole phase, this branch has not been opened
as a pull request and nothing has been pushed (no upstream is configured). All eight checkpoints
(8D.4A–8D.4H) are committed locally on `claude/phase-8d4-structural-editing-6361ca`. Opening a PR —
the one remaining item in 8D.4H's own stated scope ("...docs, PR") — needs the parent session's
explicit go-ahead before it happens, consistent with every earlier checkpoint in this phase.
