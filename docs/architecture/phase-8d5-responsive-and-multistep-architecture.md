# Phase 8D.5 — Responsive Property Overrides & Multi-Step Campaign Management: Implementation Architecture (preparation only)

Design only — no implementation code is part of this document, matching the standard
`docs/architecture/phase-8d4-structural-editing-architecture.md` set for 8D.4: an existing-capability
audit grounded in the actual code (not assumed from memory or documentation), followed by the shape of
each new piece, followed by a checkpoint plan. Written after reviewing the real 8D.4A–H implementation
(`client/src/engage/popupEditor/structuralRules.ts`, `structuralActions.ts`, `LayersPanel.tsx`,
`editorHistory.ts`, `craftSchema.ts`, `documentEquality.ts`, `layerNaming.ts`) and the schema/SDK it sits
on (`server/src/engage/website/popupSchema.ts`, `sdk/src/popupSchema.ts`, `sdk/src/popupRender.ts`,
`sdk/src/popupPlacement.ts`).

## 1. Existing-capability audit

Both features this phase covers start from a different point than 8D.4's checkpoints did — neither is
greenfield, and neither is a thin UI layer over something already working end-to-end. Each has a
different half already built, and the other half genuinely missing:

**Responsive property overrides — schema shape exists; nothing reads or writes it yet, on either end.**
`popupSchema.ts`'s `styleOverrides` (`hidden`, `align`, `fontSize`, `padding`, `widthPercent` — one fixed
vocabulary shared by every node type, `.strict()`) and `responsive: { tablet?, mobile? }` have been part
of the schema since Phase 8B/8C design, present on all 18 node types. But:
- The production SDK renderer (`sdk/src/popupRender.ts`, `sdk/src/popupPlacement.ts`) never reads
  `node.responsive` at all — zero matches on grep in either file. A document saved today with tablet/
  mobile overrides renders identically at every viewport width in production; the field is validated and
  stored, never applied.
- The editor's Craft.js adapter (`craftSchema.ts:66,71,100-102`) round-trips `responsive` opaquely — onto
  `props.responsive` on load, back off onto `PopupNode.responsive` on save — so a document that already
  carries overrides survives an editor round-trip without being dropped, but nothing lets a marketer
  create, see, or edit one. `PropertiesPanel.tsx` has no breakpoint-aware UI at all (zero grep matches for
  "responsive"/"tablet"/"mobile"/"breakpoint").
- `FormatCanvas.tsx`'s own header comment already names this exact gap: its format preview is "a real and
  useful approximation that doesn't reach into the schema's `responsive` overrides yet."
- `documentEquality.ts`'s dirty-check (`structurallyEqual`, a structural diff of the exported `PopupNode`
  tree against the last-saved baseline) is the mechanism every future override edit's dirty-tracking and
  every future "switching viewport alone must not dirty the doc" requirement will ride on, unmodified —
  see §3.5.

So this checkpoint is not "add an editor UI for an existing feature" — it is building the first real
consumer of a schema field that has sat validated-but-unused since before 8D existed, on both the editor
and production-rendering sides at once.

**Multi-step campaigns — the runtime and naming are both further along than they look; only step-specific
authoring operations and step-isolated editing are missing.**
`step` is a first-class container type (`CONTAINER_TYPES` in both `structuralRules.ts` and
`sdk/src/popupSchema.ts`), and `next_step`/`previous_step` are real, schema-validated button actions with
**no target field at all** — confirmed by rereading `popupSchema.ts`: `z.object({ type:
z.literal('next_step') }).strict()`, same for `previous_step`. They are *order-relative* nudges ("go one
step forward/back from wherever the visitor currently is"), not id-addressed jumps to a named step. The
production SDK (`sdk/src/popupPlacement.ts:146-179,212-220`) already implements the full runtime contract
on this model: single-step-visible rendering for `multi_step` format, a `stepIndex` cursor, `advanceStep`
that refuses to move past either end rather than wrapping or erroring, and a "Step N of M" nav footer —
covered by `sdk/src/popup.test.ts`'s existing navigation test. `client/src/engage/popupEditor/
actionEditor.tsx` already lets a marketer attach `next_step`/`previous_step` to a button.

Naming is also further along than it first appears: `layerNaming.ts`'s `CONTENT_PROP_BY_TYPE` already maps
`step` to its own `title` prop for an auto-generated name, and `LayersPanel.tsx`'s `stepPosition()`/
`labelFor()` (lines 48-75) already compose a step's structural position with whichever name applies —
`custom.msName` (the Phase 8D.4A generic rename field, shared by every node type) if set, else the
content-derived auto name — into one label: `"Step 2 — Welcome"`. **There is already exactly one naming
system, not two**: a step's name is the same `name`/`custom.msName` field every other node already has;
nothing here should introduce a second, step-specific name field. §4.2 makes this the explicit
recommendation, not a new design.

What's genuinely missing is narrower than it first looks:
- **No step-specific authoring action.** Creation, duplication, reorder, and delete all go through the
  exact same generic container machinery as a `container`/`columns` node today (8D.4A's
  `canAcceptChildType`, 8D.4D's `duplicateNode`/`deleteNode`) — there is no "Add step" affordance, and no
  reorder control narrower than the Layers panel's generic Up/Down among *all* of a step's siblings (which
  for a `multi_step` root's direct children are, in practice, only other steps — but the UI doesn't know
  that, or present it that way).
- **No editor-side step isolation.** `FormatCanvas.tsx` renders the whole root tree — every step's content
  stacked — unconditionally, even for a `multi_step` campaign; there is no "currently editing step 2 of
  4, canvas shows only step 2" mode, the direct editor-side analogue of the SDK's own `renderStepBody()`.
- **No regression coverage proving the order-based reference model survives a structural edit.** The
  model itself (see §4.3) is already robust to reorder/duplicate/delete by construction — but nothing
  proves that today, and `advanceStep`'s existing boundary clamp needs a test confirming it still behaves
  correctly after a step count changes mid-campaign, not just at a fixed count.

## 2. Scope boundary with 8D.4 (reused unchanged)

Both features sit entirely inside the state model 8D.4 already built and verified — nothing here revisits
it:
- The three independent clocks (local Craft.js undo history, the server's acknowledged `ackRef` draft
  revision, the immutable published version — architecture doc §2, verified by 8D.4F's three regression
  tests) are unaffected. A responsive-override edit or a step CRUD operation is just another
  `actions.setProp`/`actions.add`/`actions.move`/`actions.delete` call through the same Craft.js engine,
  so it participates in undo/redo and dirty-checking for free — this is not something either feature
  needs to build.
- The server schema remains the one trust boundary (8D.4H's security spot-check reconfirmed this):
  editor-side rules for both features are UI-side mirrors of what `popupSchema.ts` already allows or will
  be extended to allow, never a parallel authority.
- `stripEditorOnlyFields` (8D.4A) is the existing precedent for "a field a marketer sets that production
  rendering should never see" (`name` is the one example today). Responsive overrides are the opposite —
  they're meant to reach production — so nothing here needs that treatment, but it's the right existing
  mechanism to reuse if a future editor-only annotation is ever needed.

## 3. Responsive property overrides

### 3.1 Inheritance model: desktop-first cascading override (recommended — keep what the schema already encodes, do not change it)

Three models were considered, evaluated against what already exists:

- **Desktop-first cascading override (recommended).** Desktop is the node's own `props` (the existing
  single source of truth — unchanged). Tablet and mobile are override-only deltas against it: an unset key
  at a breakpoint falls back to the next-wider breakpoint's *resolved* value, cascading desktop → tablet →
  mobile. This is exactly the shape `responsive: { tablet?: styleOverrides, mobile?: styleOverrides }`
  already encodes — not a new design, a recognition that the schema was already built this way. It needs
  zero schema migration, matches how every popup-builder tool in this space (the Kitapyurdu/Lilyana design
  partners will recognize this from Mailchimp/Klaviyo-style editors) already asks a marketer to think —
  design the default layout, then adjust down for smaller screens — and a mobile override need only carry
  the one or two keys that actually differ, not restate every property.
- **Mobile-first cascading override (rejected).** Base `props` would mean "mobile," with tablet/desktop as
  upward overrides. Rejected: it inverts the schema's own existing field names (`responsive.tablet`/
  `responsive.mobile` are named as the things being overridden *from* desktop, not the other way around)
  and would be a breaking schema change for every document that exists today, for no behavioral gain this
  phase's scope needs.
- **Explicit full specification per breakpoint (rejected).** No inheritance at all — every breakpoint
  fully restates every property. Rejected outright: this is the "duplicating the whole document per
  viewport" the brief explicitly rules out, and it breaks backward compatibility immediately (every
  existing document would need all three breakpoints filled in to mean anything).

**Resolver.** One shared function, `resolveResponsiveProps(node, breakpoint)`, implementing the cascade
above. Exactly two call sites must share it, never two independently-written copies of the same cascade
rule (the same "one source of truth, read twice" posture `structuralRules.ts`'s `canAcceptChildType`
already established between `canMoveIn` and `canInsertComponentType`, §4.5 extends this same posture to
runtime parity): the editor's live preview, and the production SDK renderer (which has never read this
field before — see §1).

### 3.2 Canonical schema representation

No schema migration. `responsive: { tablet?: styleOverrides, mobile?: styleOverrides }` is reused exactly
as it exists today, unchanged — this is already the smallest possible representation: one small,
`.strict()` object per breakpoint, carrying only the deltas a marketer actually set, with the base `props`
object (unmodified) still the single record of a node's default/desktop appearance. Component IDs,
hierarchy, and every other node field are completely untouched by this feature; a published version's
immutability is unaffected since `responsive` is not stripped like `name` is — it's meant to ship to
production (§1, §4.5). No new top-level document field, no per-viewport document duplication, no change to
`PopupDesignDocument`'s own shape.

### 3.3 Property compatibility matrix

Checked against what each node type's *base* `props` schema actually contains today (not an assumption):
container's own `background`/`borderRadius`/`padding` are base props, not in `styleOverrides`; `columns`'s
`count` is a base prop; `image`'s `objectFit` is a base prop. The existing `styleOverrides` vocabulary
(`hidden`, `align`, `fontSize`, `padding`, `widthPercent`) is deliberately *generic* — one shared shape
across all 18 types — not a per-type mirror of every base prop. This matters: shipping the resolver against
the existing five fields needs no schema change at all; broadening which properties can vary by breakpoint
is a separate, larger schema change with its own back-compat considerations.

| Requested property | Exists today as a base prop? | In current `styleOverrides`? | 8D.5 recommendation |
|---|---|---|---|
| Alignment (`align`) | Yes (heading/text) | **Yes** | Ship as responsive now — already in schema |
| Font size (`fontSize`) | No (heading has no size prop; only `level`) | **Yes** | Ship as responsive now — already in schema |
| Padding | Yes (container) | **Yes** | Ship as responsive now — already in schema |
| Visibility (`hidden`) | No | **Yes** | Ship as responsive now — already in schema |
| Width (`widthPercent`) | No | **Yes** | Ship as responsive now — already in schema |
| Height | No (only `spacer.height`, type-specific) | No | Out of scope this phase — would need a new type-specific override field, not the generic vocabulary |
| Margin | No | No | Out of scope — doesn't exist as a concept anywhere in the schema today; adding it is a new base-prop change, not a responsive-overrides change |
| Gap | No | No | Out of scope — same reasoning as margin |
| Layout direction | No | No | Out of scope — no node type has this concept today |
| Columns (`count`) | Yes (`columns` only) | No | Deferred, not rejected: a real candidate for a *type-specific* override vocabulary extension, but that's a schema change beyond "smallest addition" — flag for a future checkpoint, don't build it in 8D.5 |
| Typography beyond size (weight, family) | No | No | Out of scope — no typography props beyond `fontSize`/`color`/`level` exist anywhere today |
| Border radius | Yes (container only) | No | Deferred, same reasoning as columns |
| Image sizing (`objectFit`) | Yes (image only) | No | Deferred, same reasoning as columns |
| Placement | N/A — this is a campaign-level/format concept (`FormatCanvas.tsx`), not a per-node prop | No | Out of scope — doesn't belong in per-node `responsive` at all |

**Recommendation: ship the existing five-field vocabulary exactly as-is for 8D.5.** It is real, already
schema-validated, needs no migration, and covers the cases most likely to matter first (hide a section on
mobile, shrink heading text, tighten padding, narrow a column's width, re-align text). Type-specific
properties (container background/border-radius, columns count, image sizing) are real, legitimate future
candidates, explicitly deferred rather than silently dropped — expanding the vocabulary is its own scoped
schema change for a later phase to propose on its own merits, not something to fold into this one under
scope creep. Content, actions, consent category, and node identity are never part of `styleOverrides` and
stay fully shared across breakpoints, as the schema already enforces (`.strict()` on `styleOverrides`
means an attempt to put e.g. a `label` or `action` inside a breakpoint override fails validation today,
with no new code needed to keep it that way).

### 3.4 Inspector UX

A breakpoint selector (desktop/tablet/mobile) scoped to the Properties panel for the currently selected
node — not a global canvas-wide toggle, since different nodes may have different override state
simultaneously, and switching breakpoints should narrate "what does this one node look like here" without
losing the rest of the canvas's own editing context. For each of the five fields:
- **Override indicator** — a visual marker distinguishing "this value is inherited from the next-wider
  breakpoint" from "this value is explicitly set at this breakpoint" (the established pattern: a small
  dot or changed-input treatment, the same visual language a form library uses for "this field differs
  from its default"), so a marketer editing on tablet can tell at a glance which of the five fields they
  have actually touched.
- **Per-property, per-breakpoint reset** — clears the override at the *current* breakpoint only, never
  cascades a reset to clear mobile when resetting tablet. Symmetric with `LayersPanel.tsx`'s existing
  "Reset to automatic name" button (8D.4A/B precedent for "explicit override vs. computed default" as a
  UI pattern already in this codebase) — the same posture, applied to style instead of a layer's display
  name.
- **Clear effective-value display** — the input shown for each field at tablet/mobile is always the
  *resolved* value (desktop's value, if tablet/mobile hasn't overridden it; the override, if it has), not
  a blank field a marketer has to mentally cascade themselves. This is what `resolveResponsiveProps`
  (§3.1) is actually for: the inspector calls the same resolver the renderer does, rather than inventing
  its own "what does this show" logic.

### 3.5 History integration

**Switching viewport must not dirty the doc or create a history entry.** This falls out of the existing
mechanism with zero new code, *provided* the breakpoint selector is implemented as pure, component-local
view state (plain React state in the Properties panel) and never written into the document anywhere.
`documentEquality.ts`'s `structurallyEqual` diffs the actual exported `PopupNode` tree — if "which
breakpoint the inspector is currently showing" is never part of that tree, switching it cannot possibly
register as a structural difference, and Craft.js's own history has nothing to record because no
`actions.setProp` call happens on a mere viewport switch. This needs to be an explicit acceptance
criterion precisely because it would be easy to get wrong by storing the selector's state as, say, a
transient prop on the root node instead of component-local state — the design intent must be stated so an
implementation checkpoint doesn't take the easier-looking wrong path.

**Creating, editing, or removing an override must undo/redo correctly.** No new mechanism needed: setting
or resetting `responsive.tablet.fontSize` (etc.) is an `actions.setProp` call on the node, which Craft's
existing history already groups and tracks exactly as it does the node's base `props` today (8D.4E) — the
continuous-control throttling 8D.4E already built and fixed (`history.throttle(300)`) needs no changes,
since a numeric override field (e.g. `fontSize` at tablet) is the same kind of continuous input the base
`props` color field already exercises.

## 4. Multi-step campaign management

### 4.1 Step creation, duplication, reorder, delete

Reuses 8D.4's existing machinery rather than building a parallel system — a step is a `container`-family
node (`CONTAINER_TYPES` already includes it), so `structuralRules.ts`'s `canAcceptChildType`/
`canInsertComponentType` and `structuralActions.ts`'s `cloneSubtree`/`duplicateNode`/`deleteNode` already
work correctly against a `step` node today with zero changes needed (confirmed: nothing in those files
special-cases `step`, and nothing needs to). What this checkpoint adds on top is narrower UX, not new
underlying logic:
- **"Add step"** as its own action, distinct from the generic Components-panel click-to-insert, scoped to
  only ever insert at the campaign root (a `step` is only meaningful as a direct child of the root for a
  `multi_step`-format campaign; inserting one elsewhere is structurally valid per the schema but a
  meaningless document the UI should simply never offer — narrower than what the schema alone allows, the
  same kind of editor-side narrowing `FORM_ALLOWED_CHILD_TYPES` already models for a different container).
- **A step-specific reorder control** in the step-strip UI (§4.4), not the generic Layers-panel Up/Down —
  a UI discoverability improvement over the existing generic mechanism, which keeps working underneath.

### 4.2 Naming: one system, not two

**Recommendation: do not add a second naming system for steps.** `custom.msName` (8D.4A's generic layer
rename) already applies uniformly to every node type, `step` included, and `layerNaming.ts` already has a
`step`-specific auto-name fallback (its `title` prop) exactly the way `heading` falls back to its own
`text` prop. `LayersPanel.tsx`'s existing `labelFor()` already composes the two correctly: a step's
structural position (computed, never stored — `stepPosition()` derives "Step 2" fresh from sibling order
every time) prefixed onto whichever name applies, custom or auto. 8D.5's step-strip UI (§4.4) should
reuse this exact same composed label, not introduce a parallel "step name" field that could drift out of
sync with what the Layers panel already shows for the same node.

### 4.3 The `next_step`/`previous_step` contract, and what reorder/duplicate/delete actually do to it

The schema already makes these actions reference by **order, not id** — confirmed by rereading
`popupSchema.ts`: neither action carries a target field of any kind. This is the single most important
fact for reasoning about reference integrity, and it means most of what would otherwise be hard problems
are already solved by the existing design, not things 8D.5 needs to build:

- **Reorder.** Changes which step is positionally "next"/"previous" relative to a given step — which is
  exactly the semantics a sequential, order-based action wants. There is no stale reference to detect or
  fix, because there was never an address pointing at a specific step to begin with.
- **Duplicate.** The clone becomes a new step at a new position (per `duplicateNode`'s existing "insert as
  the next sibling" behavior). Any `next_step`/`previous_step` button inside the duplicated subtree still
  means exactly the same thing — "move one position from here" — in its new position. `structuralActions.
  ts`'s own header comment ("nothing in the current schema's action shapes carries a node id that a clone
  would need to rewrite") already covers this case too; this document re-confirms it's still true
  specifically for steps, not just generically.
- **Delete.** Removes one position from the sequence. The step before the deleted one and the step after
  it now sit one position closer together; their `next_step`/`previous_step` buttons still just mean "go
  one position from here" and are automatically correct with no reference to clean up. The one thing that
  *does* need checking is the production SDK's existing `advanceStep` boundary clamp (refuses to move past
  either end) under a **changed** step count mid-campaign, not just a fixed one — e.g., confirm a visitor
  sitting on what was step 3 of 4, after an editor deletes step 4, doesn't end up somewhere wrong. This is
  a test-coverage gap against existing, correct clamping logic, not a new mechanism to design.
- **"Stable step identifiers."** Every step already has one — the same `id: nodeId` every node has
  (`popupSchema.ts`'s `nodeId` regex, confirmed via `sdk/src/popup.test.ts`'s own fixtures using ids like
  `s1`/`s2`). What's notable is that the *action model deliberately doesn't address by that id* — and
  that's exactly why reorder/duplicate/delete don't require reference remapping today. 8D.5 should
  preserve this design rather than "fixing" it into an id-addressed jump-to-step model, which would
  reintroduce exactly the reference-integrity problem the current order-based model avoids.
- **Undo restoration.** Falls out of Craft.js's existing history mechanism with no new logic: undoing a
  step delete/duplicate/reorder is the same `actions.delete`/`addNodeTree`/`move` call Craft already
  tracks, the same way every other 8D.4D/E structural undo already works.

### 4.4 Step-specific editing UX, without overloading the Layers panel

A step strip/tab UI above the canvas, visible only when the campaign's format is `multi_step`, mirroring
`FormatCanvas.tsx`'s existing format-keyed rendering branch (`case 'multi_step':`) rather than adding a
second, independent format-detection path. This is deliberately a *separate* surface from the Layers
panel, not an extension of it — the Layers panel's job stays "show me the whole tree, generic reordering
included" (unchanged, still works on steps today via the generic Up/Down), while the step strip's job is
narrower and step-specific: add, duplicate, reorder, delete steps, and — the part that actually closes the
missing-capability gap from §1 — select a step to isolate the canvas to that step's own subtree for
editing, the direct analogue of the SDK's own `renderStepBody()`. "Which step is being edited" is local
view state in the canvas component (not a document field — same reasoning as §3.5's breakpoint selector),
so it needs no new persistence and cannot itself dirty the document.

### 4.5 SDK rendering parity

**No second, independent rendering contract.** The production SDK's `advanceStep`/`renderStepBody`
(`popupPlacement.ts`) and the editor's new step-isolation view (§4.4) must agree on the same step
ordering and the same "which step is this" logic — in practice this means the editor's step strip reads
step order directly off the live document's child order (the same order `advanceStep`'s `steps` array
already derives from `campaign.designDocument.root.children`), not a second index the editor computes its
own way. Likewise for responsive overrides (§3.1): the editor's inspector and the SDK's renderer call the
*same* `resolveResponsiveProps` function, so "what a marketer sees while editing on tablet" and "what a
real visitor's tablet actually renders" can never drift apart into two independently-maintained
interpretations of the same `responsive` data. Draft save/load (`savePopupDraft`/`expectedRevision`/
`expectedDraftId`) needs no changes for either feature — a document with steps or overrides
added/edited/reordered through 8D.5's new UI is structurally identical to one built the same way through
generic operations today, so the existing save path already persists it correctly with no changes.

## 5. Checkpoint plan (8D.5A–8D.5I)

Mirrors the 8D.4 pattern: feature-sliced, each checkpoint shippable and tested on its own, final
verification last. The responsive-overrides track is sequenced resolver-and-runtime-first (closing the
zero-prior-coverage gap in production rendering, §1) before its editor UI; the multi-step track is
sequenced authoring-actions-first, then isolation UX, then the reference-integrity test the current design
already supports but doesn't yet prove.

**8D.5A — Responsive-override schema finalization and resolver**
- *Objective:* lock the exact `styleOverrides` field set for this phase (the five existing fields, §3.3 —
  no schema change), implement `resolveResponsiveProps(node, breakpoint)` as one shared, pure function.
- *Depends on:* 8D.4 complete.
- *Expected files:* a new resolver module (e.g. `client/src/engage/popupEditor/responsiveOverrides.ts` and/
  or an `sdk/src/` equivalent if the SDK and editor can't share one module directly — a build-boundary
  question to settle during implementation, not here); no changes to `popupSchema.ts`.
- *Acceptance criteria:* resolver returns desktop's own value when no override exists at a breakpoint;
  returns tablet's override at tablet; returns tablet's override at mobile when mobile has no override of
  its own (cascade, not independent copies); returns mobile's override at mobile when mobile does have one
  (override wins over cascade).
- *Tests:* pure unit tests against the resolver — no React, no Craft.js, no server — covering every
  combination of "no override / tablet only / mobile only / both" for each of the five fields.
- *Browser workflows:* none — this checkpoint has no UI.
- *Security/accessibility/performance:* none new (no new input surface yet).
- *Deferred:* the production SDK wiring (8D.5B) and the editor UI (8D.5C) both consume this resolver but
  are separate checkpoints.

**8D.5B — Production SDK rendering of responsive overrides**
- *Objective:* `popupRender.ts`/`popupPlacement.ts` call 8D.5A's resolver at render time, applying the
  resolved value for each of the five fields at the visitor's actual viewport width.
- *Depends on:* 8D.5A.
- *Expected files:* `sdk/src/popupRender.ts`, `sdk/src/popupPlacement.ts` (viewport-width detection/
  breakpoint selection — likely a `matchMedia` or resize-listener addition, whichever this SDK's existing
  conventions favor).
- *Acceptance criteria:* a document with a tablet-only `hidden: true` override on a node renders that node
  visible on desktop and mobile, hidden only in the tablet width range; resizing a live preview across
  breakpoints re-resolves without a full re-render of unrelated nodes.
- *Tests:* `sdk/src/popup.test.ts`-style tests (this file already has the multi-step precedent to extend
  from) at each of the three breakpoints, for each of the five override fields independently and in
  combination.
- *Browser workflows:* resize a real preview window across the three breakpoints, confirm the override
  takes effect at the right width with no flash/flicker, confirm a node with no override keeps showing
  desktop's value cleanly cascaded.
- *Security/accessibility/performance:* `hidden` must not use `display: none` in a way that breaks a
  screen reader's existing expectations if the schema's prior accessibility posture for hidden content
  relied on something more specific — confirm against however the renderer already hides content
  elsewhere (e.g., a dismissed/closed state) rather than inventing a new hidden-content convention here.
- *Deferred:* editor UI (8D.5C) — this checkpoint is production-rendering only, deliberately shippable and
  testable before any editor change exists, since real visitors benefit from correct rendering even before
  a marketer can author overrides through the UI.

**8D.5C — Properties panel responsive inspector UX**
- *Objective:* the breakpoint selector, per-field override indicators, per-field reset, and
  effective-value display (§3.4), wired to 8D.5A's resolver for the editor's own live preview.
- *Depends on:* 8D.5A (and ideally 8D.5B shipped, so the editor's preview and production agree from day
  one, though not a hard technical dependency).
- *Expected files:* `client/src/engage/popupEditor/PropertiesPanel.tsx`, `FormatCanvas.tsx` (closing its
  own documented gap).
- *Acceptance criteria:* switching the breakpoint selector shows the correct effective value per §3.1's
  cascade for every field; setting an override at tablet shows the override indicator at tablet only,
  not at mobile; resetting at mobile clears only mobile's override, tablet's (if any) is untouched.
- *Tests:* React Testing Library component tests mirroring `PropertiesPanel`'s existing test conventions.
- *Browser workflows:* set a tablet override on a real node, switch to mobile, confirm the inspector shows
  the cascade (not blank), switch to desktop, confirm the base value is shown as "not an override."
- *Security/accessibility/performance:* the override-indicator and reset controls need the same focus-ring
  convention 8D.4G established for every other icon-only control in this panel — do not reintroduce the
  gap 8D.4G just closed elsewhere.
- *Deferred:* history integration is its own checkpoint (8D.5G) even though the UI exists here, since the
  "must not dirty on mere viewport switch" acceptance criterion (§3.5) is really a dirty-check/history
  property, best verified with its own focused Playwright coverage rather than folded into this
  checkpoint's component tests.

**8D.5D — Step authoring actions: create, duplicate-aware reorder, delete**
- *Objective:* "Add step" (root-only insertion, §4.1), reusing 8D.4's existing `duplicateNode`/
  `deleteNode`/structural rules with zero changes to those files — this checkpoint only adds the
  step-specific entry points that call them.
- *Depends on:* 8D.4 complete (no dependency on the responsive-overrides track).
- *Expected files:* a new step-strip component (`client/src/engage/popupEditor/StepStrip.tsx` or similar),
  no changes expected to `structuralActions.ts`/`structuralRules.ts` themselves.
- *Acceptance criteria:* "Add step" always inserts at campaign root, never elsewhere, even if a non-root
  container node happens to be selected at the time; duplicate/delete/reorder on a step behave exactly as
  they already do for any other container type (reusing, not reimplementing).
- *Tests:* extend `client/src/__tests__/engage/structuralActions.test.tsx`-style coverage with step-
  specific cases.
- *Browser workflows:* add three steps to a `multi_step` campaign, reorder them via the step strip,
  duplicate one, delete one, confirm the Layers panel's existing step-position labels (`labelFor()`,
  already correct) stay accurate throughout with no changes needed to `LayersPanel.tsx` itself.
- *Security/accessibility/performance:* none new — this reuses 8D.4's already-audited operations.
- *Deferred:* step-isolated canvas view is 8D.5E, not this checkpoint — "Add step" here still adds into
  the whole-tree canvas view from §1's gap.

**8D.5E — Editor-side step isolation (canvas scoped to one step)**
- *Objective:* close the §1/§4.4 gap — selecting a step in the strip scopes `FormatCanvas.tsx`'s rendering
  to that step's subtree only, the editor-side analogue of `renderStepBody()`.
- *Depends on:* 8D.5D.
- *Expected files:* `FormatCanvas.tsx`, the step-strip component from 8D.5D.
- *Acceptance criteria:* with a step selected in the strip, the canvas shows only that step's children;
  switching steps in the strip is pure view state (§4.4) — it must not touch the document, must not create
  a history entry, must not affect the Layers panel's own display of the full tree.
- *Tests:* component tests confirming canvas content changes with strip selection but the exported
  document and Craft history are untouched by the switch alone.
- *Browser workflows:* build a 3-step campaign, click through each step in the strip, confirm the canvas
  shows only that step's own components each time, confirm Undo/Redo buttons stay in whatever state they
  were in before switching steps (not reset, not newly enabled).
- *Security/accessibility/performance:* the step strip's own tabs need keyboard navigation (arrow keys or
  Tab, whichever this codebase's existing tab-like UI already uses as precedent) and visible focus
  rings — same 8D.4G convention.
- *Deferred:* none — this closes the isolation gap fully.

**8D.5F — Reference-integrity regression coverage**
- *Objective:* prove, not assume, that §4.3's analysis holds: reorder/duplicate/delete a step and confirm
  `next_step`/`previous_step` behavior stays correct, including the boundary-clamp-after-count-change case
  that doesn't exist as a test today.
- *Depends on:* 8D.5D, 8D.5E.
- *Expected files:* `sdk/src/popup.test.ts` (extending its existing multi-step test), a Playwright test in
  `e2e-engage/popup-editor.spec.ts` for the editor-side authoring + production-rendering round trip.
- *Acceptance criteria:* a visitor on step 3 of 4, where an editor then deletes step 4, lands somewhere
  sane (clamped to the new last step, per `advanceStep`'s existing refusal-to-overrun logic) on their next
  `next_step` press — confirmed, not assumed; duplicating a step with a `next_step` button inside it
  produces a second, independently-working button in the clone, not a shared/aliased one.
- *Tests:* as above.
- *Browser workflows:* build a multi-step campaign, publish it, drive a real multi-step flow in a preview
  tab while editing step count in another, confirming no broken state either side observes.
- *Security/accessibility/performance:* none new.
- *Deferred:* none.

**8D.5G — History and dirty-check integration proof (responsive overrides)**
- *Objective:* the §3.5 acceptance criteria as their own focused, verified checkpoint rather than an
  assumption folded into 8D.5C: viewport switching alone never dirties the document or touches history;
  override set/reset always does, correctly, with undo/redo restoring the exact prior override state.
- *Depends on:* 8D.5C.
- *Expected files:* likely no production code changes if 8D.5A–C were built correctly (view state kept out
  of the document) — primarily a test-writing checkpoint, the same shape 8D.4F was for the generic
  structural-action/history interaction.
- *Acceptance criteria:* exactly §3.5's two bullets, each as a concrete, automated assertion.
- *Tests:* Playwright, mirroring 8D.4F's own three-test pattern and its "prove the clocks stay
  independent" framing.
- *Browser workflows:* switch breakpoints repeatedly with no edits, confirm the dirty indicator never
  appears and Undo stays disabled (or at whatever its prior state was); set an override, confirm Undo
  reverts exactly it; save, then undo past the save point, confirming (per 8D.4F's own established
  behavior) the save doesn't clear history.
- *Security/accessibility/performance:* none new.
- *Deferred:* if 8D.5A-C did leak viewport-selector state into the document somewhere, this checkpoint is
  where that would surface and need fixing — a real possible outcome, not assumed clean in advance.

**8D.5H — Accessibility and visual polish pass (both features)**
- *Objective:* the same kind of pass 8D.4G was for 8D.4A-F — audit every new control surface from 8D.5A-G
  (breakpoint selector, override indicators/resets, step strip tabs) for the focus-ring convention and any
  WAI-ARIA pattern gap (the step strip, in particular, likely wants `role="tablist"`/`role="tab"` with
  `aria-selected`, the same family of pattern 8D.4G's `aria-expanded` work drew from for the Layers tree).
- *Depends on:* 8D.5A–F (G can run in parallel with H if scheduling allows, since they touch different
  surfaces — history tests vs. a11y/visual).
- *Expected files:* whichever of the above components the audit finds gaps in.
- *Acceptance criteria:* every new interactive control has a visible focus ring and the correct ARIA role/
  state for its pattern; no control introduced by 8D.5 is reachable only by mouse.
- *Tests:* Playwright, same keyboard-navigation-plus-DOM-attribute-assertion style as 8D.4G's.
- *Browser workflows:* Tab through every new control, confirm focus visibility; verify with a DOM query
  that ARIA attributes match actual expand/select state, the same verification method 8D.4G/H already
  used.
- *Security/accessibility/performance:* this checkpoint's entire purpose is accessibility; also re-run the
  8D.4H-style security spot-check (an injection attempt against any newly free-text-accepting field, if
  8D.5 introduced one — currently it does not, per §3.3/§4.2, so this may be a confirmation, not a fix).
- *Deferred:* none.

**8D.5I — Final verification: regression suite, real-browser workflows, performance spot-check, docs, PR**
- *Objective:* the same scope shape as 8D.4H: full client/server/SDK regression, real-browser verification
  of both features together (a `multi_step` campaign with responsive overrides on several of its steps,
  built and verified end to end), a security/performance spot-check, a QA report following the
  `wp-8d4-structural-editing-qa-report.md` precedent, and (only once separately authorized) a PR.
- *Depends on:* all prior 8D.5 checkpoints.
- *Expected files:* a new `docs/quality/wp-8d5-*-qa-report.md`; no production code changes expected unless
  this pass surfaces something to fix.
- *Acceptance criteria:* full regression green with real counts reported, not assumed; both features
  verified together in a real browser, not just individually; honest reporting of anything not measured or
  not covered, matching the standard this phase's own 8D.4H report and acceptance report were held to.
- *Tests:* full suite re-run.
- *Browser workflows:* end-to-end, both features combined, at a realistic document size.
- *Security/accessibility/performance:* a scale spot-check analogous to 8D.4H's 281-node test, sized to
  whatever's realistic for a multi-step campaign with several responsive-override-bearing nodes.
- *Deferred:* PR opening itself, pending explicit go-ahead at that time — and, per the repository owner's
  own note, the eventual integration strategy for this branch needs re-checking against whatever PR #149/
  #156/#158's actual merge state (squash vs. merge commit) turns out to be when that time comes, not
  assumed from today's branch ancestry.

No implementation work begins until this document is reviewed — per this checkpoint's own instruction,
architecture document only.
