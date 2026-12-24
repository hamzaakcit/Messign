# Phase 8D.5 — Responsive overrides + multi-step: QA report

As of 2026-12-16. Scope: Phase 8D.5 (checkpoints 8D.5A–8D.5I), popup/campaign visual editor, following the
`wp-8d4-structural-editing-qa-report.md` precedent. Branch `claude/phase-8d4-structural-editing-6361ca`.

## Checkpoints

| Checkpoint | Commit | What it added |
|---|---|---|
| Architecture (initial) | `a4ff2a96` | Phase 8D.5 architecture doc — responsive overrides + multi-step (design only) |
| Architecture (expanded) | `08cc61a6` | Expanded to full requested scope (design only) |
| 8D.5A | `f0ab8185` | Responsive-override resolver, desktop-first cascade (schema + resolution logic) |
| 8D.5B | `42a1e9ee` | Responsive overrides rendered in the production SDK |
| 8D.5C | `e17a0ab8` | Responsive overrides in the Properties panel inspector (breakpoint selector, per-field controls) |
| 8D.5D | `5c75aa89` | Step authoring strip — add/duplicate/reorder/delete |
| 8D.5E | `62ae971a` | Editor-side step isolation in the canvas |
| 8D.5F | `f395ac46` | Fix: multi-step nav indicator never updated after step navigation |
| 8D.5G | `70f4d28e` | History/dirty-check integration proof for responsive overrides |
| 8D.5H | `a12434ec` | Focus-ring audit for responsive-override controls (accessibility) |
| 8D.5I | *(this doc)* | Final verification: full regression, real-browser combined-feature test, security/perf spot-check |

No production-code changes were needed for 8D.5I — this pass surfaced nothing to fix, only to confirm, so the
commit for this checkpoint is documentation-only (this report).

## Regression

Run sequentially (client → server → SDK → e2e), deliberately not in parallel, to avoid the resource-contention
pattern documented in earlier phases (concurrent heavy vitest + Playwright runs causing spurious failures in
unrelated files).

- **Client**: `tsc --noEmit` clean. `npx vitest run` (full workspace) — **173 files / 1386 tests, all passed**.
- **Server**: `tsc --noEmit` clean. `npx vitest run` against an isolated throwaway local Postgres database —
  **287/289 files, 2960/2969 tests passed, 0 failures** (2 skipped files / 9 skipped tests, same baseline as
  8D.4H — the 100k-profile-import integration test alone takes ~2.9 min and is skipped by default).
- **SDK**: `tsc --noEmit` clean. `npx vitest run` — **17/17 files, 182/182 tests passed**.
- **e2e (Playwright, full `e2e-engage` suite)**: **25/26 tests pass.** The one failure is the already-documented,
  unrelated `journey-builder.spec.ts` flake (`'send an email to a segment now...'` — a campaign-template
  `<select>`'s options don't load within the test's 60s timeout). Reproduced identically on two separate runs
  this phase (8D.5H's and 8D.5I's own final run); untouched by any 8D.5 change. Not investigated further, per
  standing instruction to flag unrelated issues as follow-ups rather than fix them in-scope.

All throwaway databases used for these runs were dropped immediately after.

## Real-browser verification

Built a `multi_step` popup campaign exercising both features together, end to end, against a dedicated
throwaway local Postgres database and manually-started dev stack (API + client, isolated from any other
instance):

- **6 steps**, 9 components (2 Headings + 1 Text per some steps), **responsive overrides spread across 4 of
  the 6 steps** and all 3 override breakpoint/field combinations the architecture doc calls out:
  - Step 1 (Text): Tablet — Alignment = Center, Font size = 20px. Mobile — Hide = true (confirmed the Mobile
    panel pre-populated Center/20 before any mobile-specific edit, i.e. correctly cascaded from Tablet).
  - Step 2 (Heading): Tablet — Alignment = Right.
  - Step 4 (Heading): Mobile — Width = 80% (confirmed the Mobile panel showed Desktop-inherited values —
    Font size 16, Padding 0, Width 100 — before the edit, since this step has no Tablet override to inherit
    from instead).
  - Step 6 (Text): Tablet — Hide = true.
- **Saved**, then the page was fully reloaded (a genuine browser navigation back to the app's entry point,
  then back into the campaign — not just a client-side re-render) and every one of the above was re-verified
  directly in the reloaded Properties panel: the Layers tree showed the identical 6-step/9-component
  structure, and each override (including the inherited/cascaded values) rendered exactly as set, with the
  reset-to-default icon present on every field that carried an explicit override and absent elsewhere.
- **Destructive structural operation on an override-bearing step**: duplicated step 4 (which carries the
  Mobile width-percent override) via the step strip's duplicate control. Confirmed directly against the raw
  saved document (not just the UI) that the new step got a fresh node id and its own fresh child id, with the
  `responsive.mobile.widthPercent: 80` override correctly copied onto the new id — not shared or referencing
  the original. Then deleted that same duplicate. Confirmed the document returned to exactly the original
  6-step structure (same step ids, same 4 override-bearing steps: steps 1, 2, 4, 6), with no corruption to
  any sibling step's content or overrides from either operation.
- **Incidental finding, not a defect**: mid-session, a direct-API control request (part of the security
  spot-check below) advanced the draft's revision counter without the open editor's knowledge. The next
  in-editor save correctly surfaced a "Someone else saved a newer version of this draft" conflict banner
  rather than silently overwriting — confirming the optimistic-concurrency safeguard works under a genuine
  revision mismatch, not just in the unit tests that already cover it. Resolved by reloading the latest draft
  and redoing the (cheap, not-yet-saved) edit; no data was lost or corrupted.

## Security spot-check

Sent several hand-crafted documents directly to the draft-save endpoint (bypassing the editor UI entirely,
using the real authenticated session's token read out of the client's own auth store), against this same
6-step/16-node combined document, mirroring 8D.4H's precedent sized to what's realistic for this feature
combination rather than repeating its 281-node scale test:

- **`javascript:` URL in a button action** — `{ type: 'button', props: { label: 'Click', action: { type:
  'open_url', url: 'javascript:alert(1)' } } }` appended as a child of step 1 → **rejected, HTTP 400**,
  `"Invalid designDocument: must be an http(s) URL"`. Confirms `safeUrl`'s scheme allow-list
  (`server/src/engage/website/popupSchema.ts`) is enforced for a button inside a `step` node exactly as it is
  at the root level.
- **Unrecognized node type** (`{ type: 'script', props: { code: 'alert(1)' } }`) appended as a child of
  step 1 → **rejected, HTTP 400**, with the zod discriminated-union error listing every one of the schema's
  allowed node types. Confirms the closed allow-list (no `html`/`script` type exists in the schema) holds for
  a node nested inside a `step`, not just at the root.
- **Children-count cap** — pushed 30 extra heading nodes into step 1 (already carrying 2 children, well past
  `MAX_CHILDREN = 30`) → **rejected, HTTP 400**, `"Array must contain at most 30 element(s)"`.
- **No-corruption check**: after all three rejected writes, re-fetched the stored draft directly — revision
  number, step count and the full document body were byte-for-byte unchanged from before the attempts. A
  rejected write leaves no trace.
- A legitimate control write (the unmodified document, no malicious content) to the same endpoint succeeded
  normally (HTTP 200, revision incremented), confirming the 400s above are specific to the malicious content
  and the caps, not an artifact of the request shape.

No code changes resulted from this spot-check — every protection was already in place from the schema design
described in `popupSchema.ts`'s own header comment ("the allow-list is closed by construction... an
unrecognized shape fails validation instead of being cleaned up after the fact").

## Known gaps / deliberate scope exclusions

- The shared `inputClass`/`selectClass` (text/number/select/url/datetime fields) use a CSS-based focus
  indicator (`.input-theme:focus`/`.select-theme:focus` in `globals.css` — a blue border + box-shadow ring)
  rather than the Tailwind-utility `focus:ring-*` convention used elsewhere in the editor. Confirmed visible
  and sufficient (8D.5H); left unchanged as it predates and is orthogonal to the convention.
- The responsive breakpoint selector and the segmented Alignment control both use `role="group"` +
  per-button `aria-pressed`, not `role="tablist"`/`radiogroup`. Confirmed (8D.5H) this is the codebase's
  existing, already-tested convention for mutually-exclusive toggle-button groups (also used by, and tested
  for, `WebsiteAnalytics.test.tsx`) — not a gap, left as-is.
- `e2e-engage/journey-builder.spec.ts`'s `'send an email to a segment now...'` test has a pre-existing,
  unrelated flake (a campaign-template `<select>` not loading its options within 60s). Reproduced twice this
  phase; not caused by, or fixed by, any 8D.5 change. Flagged as a follow-up.
- Starting the dev server against the project's longer-lived `engage_scratch` database (unrelated to this
  phase's own throwaway databases) surfaces background job errors from a frozen Company-OS finance module
  (`doraScheduler`: `null value in column "tenant_id"` on several job types, and an `onboarding-milestone-check`
  syntax error). Noticed incidentally; not investigated or fixed, consistent with instructions to flag
  out-of-scope issues as follow-ups.
- The security spot-check above exercises the schema's existing scheme/type/cap enforcement; it does not
  attempt a broader penetration test (auth bypass, cross-tenant access, etc.) — out of scope for this phase.

## Branch status

Nothing has been pushed to `origin`, and no pull request has been opened for this branch. All work in this
report — code and this document alike — exists only as local commits on
`claude/phase-8d4-structural-editing-6361ca`. Opening a PR remains explicitly deferred pending separate,
direct authorization from the user in chat, per the standing instruction carried through this phase.
