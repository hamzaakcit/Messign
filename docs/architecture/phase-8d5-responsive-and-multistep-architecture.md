# Phase 8D.5 — Responsive Property Overrides & Multi-Step Campaign Management: Implementation Architecture (preparation only)

Design only — no implementation code is part of this document, matching the standard
`docs/architecture/phase-8d4-structural-editing-architecture.md` set for 8D.4: an existing-capability
audit grounded in the actual code (not assumed from memory or documentation), followed by the shape of
each new piece, followed by a checkpoint plan. Written after reviewing the real 8D.4A–H implementation
(`client/src/engage/popupEditor/structuralRules.ts`, `structuralActions.ts`, `LayersPanel.tsx`,
`editorHistory.ts`, `craftSchema.ts`) and the schema/SDK it sits on
(`server/src/engage/website/popupSchema.ts`, `sdk/src/popupSchema.ts`, `sdk/src/popupRender.ts`,
`sdk/src/popupPlacement.ts`).

## 1. Existing-capability audit

Both features this phase covers turn out to be at a different starting point than 8D.4's checkpoints
were — neither is fully greenfield, and neither is a thin UI layer over something already working
end-to-end. Each has a different half already built:

**Responsive property overrides — schema shape exists; nothing reads or writes it yet.**
`popupSchema.ts`'s `styleOverrides` (`hidden`, `align`, `fontSize`, `padding`, `widthPercent` — the same
five-field vocabulary at every breakpoint, `.strict()`) and `responsive: { tablet?, mobile? }` have been
part of the schema since Phase 8B/8C design, present on every one of the 18 node types. But:
- The production SDK renderer (`sdk/src/popupRender.ts`, `sdk/src/popupPlacement.ts`) never reads
  `node.responsive` at all (confirmed by grep — zero matches in either file). A document saved today with
  tablet/mobile overrides renders identically at every viewport width in production; the field is
  validated and stored, never applied.
- The editor's Craft.js adapter (`craftSchema.ts:66,71,100-102`) round-trips `responsive` opaquely —
  copies it onto `props.responsive` on load, strips it back out onto `PopupNode.responsive` on save — so
  a document that already carries overrides (e.g., from a future AI-drafted import) survives an editor
  round-trip without being silently dropped, but nothing in the editor lets a marketer create, see, or
  edit those overrides. `PropertiesPanel.tsx` has no breakpoint-aware UI (confirmed by grep: zero matches
  for "responsive"/"tablet"/"mobile"/"breakpoint").
- `FormatCanvas.tsx`'s own header comment already names this gap: the canvas's format preview is "a real
  and useful approximation that doesn't reach into the schema's `responsive` overrides yet."

So this checkpoint is not "add an editor UI for an existing feature" — it is building the first real
consumer of a schema field that has sat unused since before 8D existed, on both ends (editor authoring
and production rendering) at once.

**Multi-step campaigns — the runtime is done; only editor authoring is missing.**
The opposite shape. `step` is a first-class container type (`CONTAINER_TYPES` in both
`structuralRules.ts` and `sdk/src/popupSchema.ts`), and `next_step`/`previous_step` are real,
schema-validated button actions. The production SDK (`sdk/src/popupPlacement.ts:146-179,212-220`)
already implements: single-step-visible rendering for the `multi_step` format, a `stepIndex` cursor,
`advanceStep(delta)` that refuses to go past either end ("never wraps" — the file's own comment), and a
"Step N of M" nav footer — covered by `sdk/src/popup.test.ts`'s existing
`"a multi_step campaign shows one step at a time and next_step/previous_step navigate without wrapping"`
test. `client/src/engage/popupEditor/actionEditor.tsx` already lets a marketer attach `next_step`/
`previous_step` to a button.

What's missing is entirely on the authoring side:
- **No step is a first-class editor operation.** A step today is created, duplicated, reordered, and
  deleted through exactly the same generic container machinery as a `container` or `columns` node
  (8D.4A's `canAcceptChildType`, 8D.4D's `duplicateNode`/`deleteNode`) — there is no step-specific
  affordance (an "Add step" action, a step-reorder control distinct from the Layers panel's generic
  Up/Down buttons) anywhere in the editor.
- **`LayersPanel.tsx`'s only step-aware code is a label**, not a feature:
  `stepPosition()`/`labelFor()` (lines 48-75) compute and display "Step 2 — Welcome" purely for display;
  nothing consumes that position for navigation.
  - **No editor-side step isolation.** The canvas (`FormatCanvas.tsx`) renders the whole root tree —
  every step's content stacked — unconditionally, even for a `multi_step` campaign; there is no
  "currently editing step 2 of 4, canvas shows only step 2" mode the way the production SDK's
  `renderStepBody()` isolates one step at a time for a real visitor.

## 2. Scope boundary with 8D.4 (reused unchanged)

Both features sit entirely inside the state model 8D.4 already built and verified — nothing here revisits
it:
- The three independent clocks (local Craft.js undo history, the server's acknowledged `ackRef` draft
  revision, the immutable published version — architecture doc §2, verified by 8D.4F's three regression
  tests) are unaffected. A responsive-override edit or a step CRUD operation is just another
  `actions.setProp`/`actions.add`/`actions.move`/`actions.delete` call through the same Craft.js engine,
  so it participates in undo/redo and dirty-checking for free, the same way every 8D.4 structural edit
  already does — this is not something either new feature needs to build.
- The server schema remains the one trust boundary (architecture doc §3's framing, reconfirmed by this
  phase's own 8D.4H security spot-check): editor-side rules for both features below are UI-side mirrors
  of what `popupSchema.ts` already allows or will be extended to allow, never a parallel authority.
- `stripEditorOnlyFields` (8D.4A, `popupSchema.ts`) is the existing precedent for "a field a marketer sets
  in the editor that production rendering should never see" — `name` is the one example today. Nothing in
  responsive overrides needs this treatment (they are meant to reach production, unlike a layer name), but
  it is the right place to double-check nothing new accidentally needs it.

## 3. Responsive property overrides

**Shape.** The schema's existing `responsive: { tablet?: styleOverrides, mobile?: styleOverrides }` is
reused exactly as it already exists — no schema migration, no new field, no changed shape. (If an
implementation checkpoint discovers the five-field vocabulary is too narrow for a real override a
marketer needs, that is itself a scoped, separate schema change to propose then, not something this
design document should pre-approve.)

**Inheritance.** Desktop is the node's own `props` (the existing single source of truth, unchanged).
Tablet and mobile are override-only deltas against it, not independent copies: an unset key at a
breakpoint falls back to the next-wider breakpoint's *resolved* value, cascading desktop → tablet →
mobile (so a mobile override need only carry the one or two keys that actually change at that width, not
restate every property). This needs one resolver function, shared by exactly two call sites: the editor's
live preview (so switching the Properties panel's viewport selector shows the cascade applied) and the
production SDK renderer (`popupRender.ts`, which has never read this field before — see §1). Both must
call the *same* resolver, not two independently-written copies of the cascade rule, the same "one source
of truth, read twice" posture `structuralRules.ts`'s `canAcceptChildType` already established between
`canMoveIn` and `canInsertComponentType`.

**Editor UI.** A breakpoint selector (desktop/tablet/mobile) scoped to the Properties panel for the
currently selected node — not a global canvas-wide toggle, since different nodes may have different
override state simultaneously, and switching breakpoints should narrate "what does this one node look
like here" without losing the rest of the canvas's own editing context. Per the existing `styleOverrides`
vocabulary, each of the five fields needs:
- **An override indicator** — a visual marker (the architecture doc's own established convention would be
  a small dot or changed-input-background, matching how a form library usually marks "this field differs
  from its default") distinguishing "this value is inherited from the next-wider breakpoint" from "this
  value is explicitly set at this breakpoint," so a marketer editing on tablet can tell at a glance which
  of the five fields they have actually touched versus which are still following desktop.
- **A reset control** — clears the override at the *current* breakpoint only (reverting to inherited),
  never cascades a reset to clear mobile when resetting tablet. Symmetric with `LayersPanel.tsx`'s
  existing "Reset to automatic name" button (8D.4A/B precedent for "explicit override vs. computed
  default" as a UI pattern already in this codebase) — the same posture, applied to style instead of a
  layer's display name.

**Undo/redo and persistence.** No new mechanism: setting or resetting an override at a breakpoint is an
`actions.setProp` call on the node's `responsive.tablet`/`responsive.mobile` object, which Craft.js's
existing history already groups and tracks exactly as it does the node's base `props` today (8D.4E) — the
continuous-control throttling 8D.4E already fixed (`history.throttle(300)`) needs no changes, since a
numeric override field (e.g. `fontSize` at tablet) is the same kind of continuous input the base `props`
color field already exercises.

**Security/validation posture.** Unchanged from the existing schema: `styleOverrides` is already
`.strict()` with bounded numeric ranges (`fontSize` 8–96, `padding` 0–200, `widthPercent` 1–100) and a
closed `align` enum — there is no new free-text or URL-shaped field here, so this checkpoint adds no new
attack surface the 8D.4H security spot-check's posture (closed allow-list, server as trust boundary)
doesn't already cover by construction.

## 4. Multi-step campaign management

**Step creation, duplication, reorder, delete.** Reuses 8D.4's existing machinery rather than building a
parallel system — a step is a `container`-family node (`CONTAINER_TYPES` already includes it), so
`structuralRules.ts`'s `canAcceptChildType`/`canInsertComponentType`, `structuralActions.ts`'s
`cloneSubtree`/`duplicateNode`/`deleteNode`, and the generic Layers-panel Up/Down reordering already work
correctly against a `step` node today with zero changes (confirmed: nothing in those three files
special-cases step today, and nothing needs to). What this checkpoint adds on top:
- **"Add step" as its own action**, distinct from the generic Components-panel click-to-insert, scoped to
  only ever insert at the campaign root (a `step` is only ever meaningful as a direct child of the root,
  for a `multi_step`-format campaign — inserting one elsewhere is a structurally valid but meaningless
  document the UI should simply never offer, narrower than what the schema alone would allow).
- **A step-specific reorder control** (previous/next-step buttons in a dedicated step strip, not the
  generic Layers-panel Up/Down a marketer would otherwise have to find among all of a step's sibling
  nodes) — this is a UI discoverability improvement over the generic mechanism, not new underlying logic.
- **Reference integrity on delete**: deleting a `step` that a `next_step`/`previous_step` button
  elsewhere in the *same* step targets implicitly (these actions target by step *order*, not by id — see
  `structuralActions.ts`'s own header comment, re-confirmed still true by this document's own schema
  reread) needs no id-remapping (there is no id to remap), but deleting a step does shift every later
  step's order by one. The production SDK's `advanceStep` already refuses to go past either end rather
  than wrapping or erroring, so a now-out-of-range implicit reference degrades the same way "pressing Next
  on the last step" already does today — this checkpoint should confirm that behavior holds after a
  step-count change mid-campaign (not build new clamping logic, since `advanceStep`'s existing boundary
  check already is that logic), and add the one test that currently doesn't exist to prove it.

**Editor-side step navigation (the canvas-isolation gap from §1).** A step strip/tab UI above the canvas,
visible only when the campaign's format is `multi_step`, mirroring `FormatCanvas.tsx`'s existing
format-keyed rendering branch (`case 'multi_step':`) rather than adding a second, independent
format-detection path. Selecting a step in this strip should isolate the canvas to that step's own
subtree for editing — the direct editor-side analogue of the SDK's existing `renderStepBody()` — while
Layers panel and Properties panel continue to reflect whichever node is actually selected, same as today.
This is new UI, but reuses the Craft.js selection/node-tree primitives 8D.4 already established; it does
not require a new state system, since "which step is being edited" is view state local to the canvas
component, not anything that needs to survive a reload or affect saved document shape.

**Canonical schema compatibility and draft persistence.** No schema change is needed for step CRUD itself
(a `step` is already a valid node type with existing children/caps rules); the "Add step" UI's
root-only-insertion constraint is purely an editor-side UX narrowing of an already-valid shape, the same
kind of narrowing 8D.4A's `FORM_ALLOWED_CHILD_TYPES` already models for a different container type. Draft
save/load (`savePopupDraft`/`expectedRevision`/`expectedDraftId`) and production SDK rendering parity need
no changes on the persistence side — a document with steps added/reordered/deleted through this
checkpoint's new UI is structurally identical to one that happened to be hand-built the same way today
through generic container operations, so the existing save path and the existing, already-shipped
`popupPlacement.ts` runtime already render it correctly with no changes to either.

## 5. Checkpoint plan

Mirrors the 8D.4 pattern: feature-sliced checkpoints, each shippable and tested on its own, final
verification last.

| Checkpoint | Scope | Depends on |
|---|---|---|
| 8D.5A | Responsive-override resolver (desktop→tablet→mobile cascade) as one shared function; wired into the production SDK renderer first (the half with zero prior coverage, and the one a visitor's browser actually depends on) | 8D.4 complete |
| 8D.5B | Properties panel breakpoint selector + per-field override indicator + reset control, wired to the same resolver from 8D.5A for the editor's own live preview | 8D.5A |
| 8D.5C | "Add step" action + step-specific reorder strip, reusing 8D.4's structural-action primitives unchanged | 8D.4 complete |
| 8D.5D | Editor-side step isolation (step strip drives canvas scope), mirroring the SDK's existing `renderStepBody()` | 8D.5C |
| 8D.5E | Reference-integrity test: deleting/reordering steps against `next_step`/`previous_step` targets, confirming the existing `advanceStep` boundary behavior holds; any other targeted regression coverage this phase's two features need | 8D.5A–D |
| 8D.5F | Final verification: regression suite, real-browser workflows, docs, PR (same scope shape as 8D.4H) | All prior checkpoints |

No implementation work begins until this document is reviewed — per this checkpoint's own instruction,
design only.
