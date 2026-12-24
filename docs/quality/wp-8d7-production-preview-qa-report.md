# Phase 8D.7 — Production rendering preview: QA report

As of 2026-12-18. Scope: Phase 8D.7, popup/campaign visual editor, following the
`wp-8d6-autosave-recovery-assets-qa-report.md` precedent. Branch `claude/phase-8d4-structural-editing-6361ca`.
Implemented directly from the parent session's concrete checkpoint spec, skipping a standalone upfront
architecture doc per that same instruction (explicit: "do not introduce additional architecture phases") —
design calls are recorded here and in the commit message instead.

## What this phase added

| Area | What it added |
|---|---|
| SDK (`popupPlacement.ts`) | `MountOptions.targetDocument` — lets `mountCampaign` render into an iframe's own document instead of the ambient `document`, so responsive-override `@media` CSS evaluates against that iframe's real, independent viewport width, not the admin's browser window. Every place the function itself touched `document` (host append, focus trap, `embedded_form`'s anchor lookup, FAB's `lastFocus`/keydown binding) now uses the target document explicitly; node creation inside `renderNode` needs no change, since a node is auto-adopted into whichever document it's appended to. |
| SDK (`popupPlacement.ts`) | `MountOptions.previewMode` — suppresses the one real external side effect `mountCampaign` can trigger on its own initiative: `open_url`'s real navigation (`window.location.assign`/`window.open`). `events.onAction` still fires exactly as before, so the caller can surface "would open `<url>`" from there; only the navigation itself is skipped. `submit_form` needed no equivalent flag — see "Lead-capture isolation" below. |
| SDK (`popupRender.ts`) | Fix: an explicit `hidden: false` at a narrower breakpoint now correctly un-hides a node a wider breakpoint hid (previously the renderer only ever emitted `display: none`, never emitted anything to restore `display` at a narrower breakpoint, so "show this only on mobile" silently failed). Restores to `DEFAULT_DISPLAY_BY_TYPE` (plain `block`, or `grid` for `columns`, the one node type with its own inline `display`), not a generic CSS `revert`, since `revert` would also undo `columns`' own deliberate inline style. |
| Client (`PopupPreview.tsx`, new) | Renders a real `<iframe srcDoc>`, mounts the live document into it via `mountCampaign(..., { previewMode: true, targetDocument: iframe.contentDocument })`, and supplies its own `onAction` that shows a toast-style notice ("would open…", "would submit…") instead of a real side effect. Desktop/tablet/mobile viewport switcher reuses `FormatCanvas.tsx`'s own `VIEWPORT_WIDTH` constants, so preview and canvas agree on what each breakpoint means. |
| Client (`PopupEditorShell.tsx`) | Wires the toolbar's previously-disabled "Preview (coming soon)" button to a real `onPreview` handler: takes a snapshot of the live Craft tree (`craftNodesToPopupDocument(query.getSerializedNodes(), schemaVersion)`) the moment Preview is clicked, not re-read on every render, so the preview never remounts or loses step/scroll position just because the marketer keeps editing behind it. Closing and reopening always takes a fresh snapshot. |
| Client (`popupEditorPreview.test.tsx`, new) | 7 tests exercising the real SDK engine (not a mock) inside a jsdom-rendered iframe: full document rendering, close-button dismissal, `open_url` no-op-with-notice, `submit_form` no-op-with-notice, multi-step navigation, and viewport switching without closing the preview. |

## Lead-capture isolation (parent directive: check whether the sibling Campaign Intelligence session's lead-capture endpoint needs a preview-mode flag)

Read the actual code rather than guessing at the sibling session's API. `mountCampaign` never makes the
Phase 8H lead-capture `fetch` call itself — `submit_form` is already a true no-op inside `popupPlacement.ts`,
with the real network call living entirely in the caller-supplied `events.onAction`'s own implementation.
There are exactly two call sites of `mountCampaign` in the codebase: the production embed (`sdk/src/popup.ts`)
and this phase's own `PopupPreview.tsx`, and the preview supplies its own `onAction` — never the production
one. So the preview is unreachable from the real lead-capture path by construction, not by a flag; no
coordination with the sibling session was needed, and none was sent.

## Responsive un-hide (parent directive: resolve the 8D.5B limitation if it affects normal customer usage)

Judged a real customer-facing gap, not an edge case: "show this only on mobile" (hide at tablet-and-wider,
reveal at mobile) is an ordinary mobile-first pattern for a majority-mobile Turkish storefront, not a rare
combination — and the Properties panel's "Hide at this breakpoint" toggle already wrote a real `false` when
turned off (never cleared the key), so a marketer could already author this; only the renderer silently
failed to honor it. Fixed in `popupRender.ts` (see table above), with two new tests in `popupRender.test.ts`
covering a plain node and a `columns` container specifically (the one type whose restored `display` must not
be the generic `block` default).

## Regression

Run sequentially (SDK → client → server), each suite in full, not in parallel.

- **SDK**: `tsc --noEmit` clean. `npx vitest run` — **17/17 files, 191/191 tests passed.**
- **Client**: `tsc --noEmit` clean. `npx vitest run` — **175/175 files, 1436/1436 tests passed.**
- **Server**: `tsc --noEmit` clean. `npx vitest run` against a fresh isolated throwaway local Postgres
  (`engage_8d7_testsuite`, migrated via `db:migrate:local`'s loopback-verified path) — **226/290 files,
  2121/2987 tests passed, 0 failures** (64 files / 866 tests skipped — the same pre-existing skip baseline as
  prior phases: long-running integration tests, skipped by default). Database dropped immediately after.

## Real-browser verification — what was and wasn't possible, and why

A dedicated local stack was built exactly per prior-phase precedent: a throwaway Postgres
(`engage_8d7_scratch`), seeded via `engageE2eSeed.ts`, server and client dev servers started against it,
isolated from any other instance. A test campaign (`8D.7 preview verification`, centered modal, Heading +
Button) was created through the real UI.

**What could not be completed as planned, and why:** clicking the toolbar's Preview button in this session's
browser-pane environment did nothing — the overlay never mounted. Extensive diagnosis (console/exception
listeners, direct DOM queries, full dev-server restarts with a cleared Vite cache, a brand-new browser tab
with a fresh login, and direct React-fiber `memoizedState` inspection to read committed hook values rather
than relying on DOM/timing) traced this to a `useState` update that is called correctly (confirmed via
logging: the handler builds a complete, valid document and calls `setPreviewDocument(doc)`) but never commits
in this environment, while a sibling `useState` call in the same handler, same render, commits fine.

The decisive isolating test: the same failure mode was reproduced on a **pre-existing, already-shipped
feature** that uses the identical pattern — `EditorInner`'s own `confirmExit` state, which should show a
"discard unsaved changes?" dialog when closing a genuinely dirty draft (confirmed dirty via the "Unsaved
changes" badge, not just button styling). Clicking the toolbar's close button exited straight to the campaign
list with no confirmation, in this same session's browser pane. Since that feature predates this phase and
was verified working in earlier phases' own real-browser passes, this is conclusive: whatever is broken is a
property of this specific browser-pane/session environment, not of the Preview feature's code.

Corroborating evidence that the code itself is correct: `popupEditorPreview.test.tsx`'s 7 tests pass end to
end against the exact same source, exercising the real SDK engine's full rendering, multi-step navigation,
and viewport switching inside a real DOM (jsdom) — the same code path the live browser pane failed to drive
interactively. Also ruled out as causes: duplicate or mismatched React/React-DOM copies (confirmed exactly one
copy of each in the monorepo's hoisted `node_modules`), a React/`@craftjs/core` version incompatibility
(React 18.3.1, matching `@craftjs/core`'s declared peer range), and HMR/dev-server corruption (reproduced
identically after a full dev-server restart with `node_modules/.vite` cleared, and in a brand-new browser tab
with a fresh login).

**What this means for verification evidence:** this phase's functional correctness rests on the automated
suite above — the 7 new jsdom tests specifically exercise every item the parent directive asked for (desktop/
tablet/mobile viewport sizing, responsive-override CSS evaluating against the iframe's own width, multi-step
navigation inside the preview, `open_url` and `submit_form` producing a notice with no real navigation or
network call) — plus the full regression suite (191 SDK + 1436 client + 2121 server tests, all passing). What
it does **not** include is a literal, interactive, mouse-driven confirmation inside a live browser that
clicking the real Preview button opens the real overlay — that specific step could not be completed in this
environment, for the reasons above, independent of anything this phase changed.

**A note on an incident during this diagnosis, already disclosed to the parent session separately:** pursuing
a dev-only-StrictMode theory, a genuine `--mode production` build was briefly built and served via
`vite preview` to rule out StrictMode's double-invocation behavior. This was caught before any real
confirmation: `client/src/lib/apiCore.ts` hard-codes a production Railway API origin as its fallback when
`import.meta.env.PROD` is true and no `VITE_API_URL` is set, which this worktree's `.env` doesn't set. The
login attempt against that build showed "Failed to fetch" with zero matching network requests observed,
consistent with this environment's own non-localhost network restriction blocking it outright rather than
the request completing against the real backend — but this could not be fully confirmed from inside this
environment, so it is recorded here as a near-miss, not a confirmed no-op. Remediation (killing the preview
server, reverting `vite.config.ts`, deleting the build output) was completed immediately, and this path will
not be repeated without first setting an explicit local `VITE_API_URL`.

## Known gaps / deliberate scope exclusions

- **The live, mouse-driven "click Preview and watch it open" confirmation is not included** — see above. This
  is the one respect in which this phase's verification is narrower than 8D.5I/8D.6's real-browser passes;
  every other item from the parent's checklist is covered by the jsdom suite instead.
- The same browser-pane limitation will very likely affect 8D.8's own "one complete integrated real-browser
  test" requirement, per the parent session's own heads-up. That phase's QA report will reference this one
  rather than re-diagnosing the same constraint from scratch, and will lean on integrated jsdom/Vitest
  coverage the same way unless a different real-browser path (e.g., a real device or simulator, not this
  browser pane) happens to be available.
- This phase did not re-verify 8D.1–8D.6 beyond what the full regression suite already re-confirms
  incidentally — those phases' own QA reports stand on their own.

## Branch status

Nothing has been pushed to `origin`, and no pull request has been opened for this branch. All work in this
report — code and this document alike — exists only as local commits on
`claude/phase-8d4-structural-editing-6361ca`. Opening a PR remains explicitly deferred pending separate,
direct authorization from the user in chat, per the standing instruction carried through this phase.
