# Phase 8D.4 — Advanced Structural Editing: Implementation Architecture (preparation only)

**Status: planning document. No 8D.4 feature code has been written.** This is the architecture and
checkpoint plan requested before Phase 8D.4 implementation begins; it does not start that
implementation, per the explicit instruction to prepare only and stop for approval first.

Builds directly on `phase-8d3a-architecture-audit.md` (the property-inspector audit) and the
codebase as it stands on `feat/wp-8d3-property-inspector` (PR #156) — read, not assumed, for every
claim below about what Craft.js or the existing editor already does.

## 1. Existing-capability audit (what 8D.4 reuses vs. builds)

**Craft.js (`@craftjs/core@0.2.12`) is the real engine already mounted** (`PopupEditorShell.tsx`'s
`<Frame>`/`<Editor>`), not a thin wrapper — so 8D.4's job is largely to *expose* and *constrain*
capability the engine already has, not invent it:

| Capability | Craft.js native support | Current editor usage | 8D.4 needs to add |
|---|---|---|---|
| Add a node | `actions.add(node, parentId, index?)` | Used today (`ComponentLibraryPanel.tsx`) | Nothing new — already the right primitive |
| Delete a node | `actions.delete(nodeId)` | **Not used anywhere** (confirmed: `grep -rln "actions.delete" client/src/engage/popupEditor` → no matches) | Wire it up — this is 8D.4D, not new engine capability |
| Move/reorder a node | `actions.move(nodeId, newParentId, index)` | Not used | Wire it up with the structural-validity gate below (8D.4C) |
| Select a node | `actions.selectNode(nodeId)` | Used (`useEditor` selection hook-up in `PropertiesPanel.tsx`) | Reuse directly |
| Serialize the tree | `query.getSerializedNodes()` | Used (the dirty-check in `PopupEditorShell.tsx`) | Reuse directly |
| Undo/redo | Built-in `actions.history.undo()`/`redo()`, `query.history.canUndo()`/`canRedo()`; every `actions.*` call is automatically tracked in one linear history unless wrapped in `actions.history.ignore(...)` | **Deliberately not wired up** — the toolbar's Undo/Redo buttons exist today, `disabled`, labeled "(coming soon)" (8D.2's own placeholder, left untouched through 8D.3 per that phase's own spec) | Wire up the existing engine history, with throttling/grouping for continuous controls (8D.4E) — **not a new history system** |
| Drag-and-drop | `@craftjs/core`'s built-in `useNode().connectors.drag`/`connectors.create`, which already call `actions.move`/`actions.add` under the hood | Only used one-directionally today (palette → canvas insertion via `connectors.create`); canvas-internal reordering and cross-container moves are not wired | Wire up `connectors.drag` on existing canvas nodes and the Layers panel (8D.4C) |
| Structural validation | Craft.js supports a `rules.canMoveIn`/`canMoveOut`/`canDrag`/`canDrop` hook per component's `craft` config, enforced by the engine itself before an `actions.move`/`add` is even allowed to complete | **Not configured on any of the 18 `craft.rules` definitions in `craftComponents.tsx`** — every component currently accepts any move/drop the UI permits | Add `rules` per type, generated from the compatibility matrix (§3) — this is the correct, engine-native place for this logic, not a parallel validator |

**Conclusion: 8D.4 is overwhelmingly a matter of exposing and constraining Craft.js's own existing
API surface** (`move`, `delete`, `rules`, `history`) through new UI (Layers panel, drag handles,
keyboard shortcuts) and a hand-written compatibility table — not building parallel machinery. The
canonical `PopupNode`/`PopupDesignDocument` document (ADR-029) remains the single persisted
representation throughout; Craft.js's own internal node tree is still a disposable adapter view of
it, exactly as today.

## 2. The three state systems (§18 of the governing instruction) — how they already relate, and the one risk

| System | Lives where today | Current correctness |
|---|---|---|
| 1. Local editing history | Not implemented yet (Undo/Redo disabled) | N/A |
| 2. Acknowledged server draft revision | `ackRef` in `PopupEditorShell.tsx` (WP-8D.3 finalization fix, this PR) | Correct: advances only from this editor's own successful save response |
| 3. Immutable published version | `engage.website_popup_campaign_versions` rows with `published_at` set, enforced by a DB trigger (ADR-027) | Correct, untouched by 8D.4 |

**The one real risk 8D.4 introduces**: wiring up Craft.js's native history makes it trivial to
accidentally couple undo/redo to save state, because both are driven by the same underlying node
tree. Concretely: `actions.history.undo()` mutates the live Craft tree the same way a user edit
does — nothing about it is special-cased relative to `setProp`/`add`/`move`. The save mutation
reads the live tree via `query.getSerializedNodes()` regardless of whether the last change came
from a user edit or an undo, so **a save after an undo is already safe by construction** — it
persists whatever the live tree now says, which is exactly the contract a save has always had, no
different from a save after a manual edit. The actual new discipline 8D.4 must hold is the reverse
direction: a successful save's `onSuccess` must **not** call anything that clears or rewrites
Craft's history stack (there is no such call today, and 8D.4 must not add one just because a save
"feels like" a checkpoint) — the server's acknowledged revision and the client's undo stack are
independent clocks, and nothing requires them to agree. A background refetch (the `pinnedCampaign`
path) already does not touch the live Craft tree at all today (confirmed in the WP-8D.3 finalization
fix's own analysis) — 8D.4 must preserve that, since replacing the tree out from under Craft's own
history would desync undo from what's actually on screen.

## 3. Structural compatibility matrix — shape, not yet the full 18×18 table

The full per-type parent/child matrix is **8D.4A's own first implementation step**, not something
to freeze in a planning document (the exact rules are better derived by reading `popupSchema.ts`'s
`FORM_ALLOWED_CHILD_TYPES`-style checks and `nodeProblems()` directly when that checkpoint starts,
not transcribed by hand here and risked going stale). What this document fixes is the **shape** the
matrix must take, so 8D.4A can be scoped precisely:

- **Source of truth stays the server schema** (`popupSchema.ts`), exactly as the property registry
  already does (ADR-029/8D.3A precedent) — the editor's compatibility table is a second, UI-side
  expression of constraints the server already enforces, never a new rule invented client-side.
  Today that file has exactly **one** structural rule (`FORM_ALLOWED_CHILD_TYPES`, forbidding
  `countdown`/`coupon_code`/etc. inside a `form`) plus `MAX_NODES`/`MAX_NODE_DEPTH`. 8D.4A's job is
  to **read what's actually there**, not assume a richer rule set exists — if root-level,
  container-child, column-child, and step-child constraints turn out to be looser in the schema
  than product intent wants, that is itself a finding for 8D.4A to report, possibly requiring a
  schema change (its own migration-free, additive discriminated-union extension, per ADR-028/029
  precedent) before the editor can enforce something the server doesn't.
- **Expressed as Craft.js `rules`** (`canMoveIn`/`canDrop`), one block per type in
  `craftComponents.tsx`, generated by hand from the schema exactly as `propertyRegistry.ts` already
  is from the zod shapes — not a second parallel schema, not runtime introspection (same
  justification as 8D.3A §3's registry design).
- **Client-side rejection is UX, not the trust boundary.** The server remains authoritative (already
  true: `nodeProblems()` runs over the final `PUT .../draft` body independent of what the client UI
  allowed). 8D.4's drag-and-drop UI must reject an invalid move *before* the user completes the
  gesture (insertion-indicator feedback), but a defense-in-depth server rejection of a structurally
  invalid document is not new work — it already exists and does not change.

## 4. Advanced Layers panel

**Existing component**: `LayersPanel.tsx` already renders a tree with selection sync (confirmed in
the Section 10-11 browser-workflow note: "Layers panel confirms the two Step nodes and their
children persisted correctly"). 8D.4B's job is expand/collapse state, per-type icons, drag handles
reusing the same `connectors.drag` as the canvas (not a second drag implementation), and
canvas↔layer bidirectional selection sync via the existing `useEditor().actions.selectNode` +
`query.getEvent('selected')` pair Craft.js already exposes. **No second persisted layer tree** — the
panel is a view over the same Craft/`PopupNode` tree everything else reads, consistent with "the
canonical document remains the single persisted representation" (§12 of the governing instruction).
Custom layer names, if wanted, would need a new optional `name` field in `styleOverrides`'s sibling
or a new shared prop — **a real, if small, schema question**, not a free client-side-only feature;
flagged for 8D.4A to decide, not decided here.

## 5. Advanced drag-and-drop

Built on `connectors.drag`/`connectors.create` (already used one-directionally) plus the `rules`
gate from §3. Concretely new work: wiring `connectors.drag` onto canvas nodes and Layers-panel rows
(today only the palette uses `connectors.create`); insertion-indicator rendering during a drag
(Craft.js exposes drag-over state via its own `useEventHandler`/indicator primitives — this is a UI
layer on top of the engine's own drag tracking, not a new gesture system); auto-scroll near canvas
edges during a drag (new, small, self-contained); a keyboard-driven move alternative (new UI, same
underlying `actions.move` call a pointer drag would make). **Craft.js's own `rules.canMoveIn`
already prevents moving a parent into its own descendant** (this is standard behavior in the
library, not something 8D.4 must implement itself) — 8D.4C's job is confirming this behavior with a
test, not building a cycle-detector. Horizontally-scrolled canvases and all three viewport modes
(now fixed at 1100/768/375 per this PR's own viewport fix) need drag auto-scroll to account for the
canvas's own scroll container, not the window — a detail for 8D.4C's implementation, flagged here
so it isn't missed.

## 6. Duplication and deletion

**Duplication**: Craft.js has no built-in "duplicate" action — this is the one piece of genuinely
new logic 8D.4D adds: a tree-clone that generates new ids for the cloned root and every descendant,
then calls `actions.add` with the cloned subtree. **Reference remapping is the hard part and must be
enumerated before implementation, not discovered mid-way**: a cloned `step`'s `next_step`/
`previous_step` button actions reference *step order*, not an id directly (confirmed by rereading
`popupSchema.ts`'s `buttonAction` union — `next_step`/`previous_step` carry no target id at all, they
mean "the step after/before this one in document order"), so duplicating a step subtree is actually
simpler than duplicating, say, a `form` with a `submit_form` button — the button's `action.type` has
no id to remap either, since the schema's `submit_form` action also carries no target reference.
**Net finding: nothing in the current schema's action/reference shapes actually carries a node id
that duplication would need to remap** — every reference in scope today (`next_step`,
`previous_step`, `submit_form`, `open_url`, `close`) is either order-relative or carries no node
reference at all. This significantly simplifies 8D.4D relative to the governing instruction's
framing (which anticipated "form identifiers, nested children, external references" needing
remapping) — confirm this holds as new component types are added, but as of this schema, duplication
needs new-id generation only, no reference graph to rewrite.

**Deletion**: `actions.delete(nodeId)` already exists in Craft.js and is simply unused. Root
protection (the implicit top-level container) and "required nodes" (none exist today — no component
type is schema-mandated to be present) are a thin wrapper around the existing call. **Undo of a
delete is Craft.js's own history doing its job** — restoring the exact prior tree, ids included, is
what `actions.history.undo()` already guarantees for any action, delete included; this is why §17
says to evaluate history before building more machinery: deletion's "undo restores original
identifiers" requirement (§16) is satisfied for free once 8D.4E wires up the existing history, not a
separate recovery system to design.

## 7. Transaction-based undo/redo

Per §2 above: **Craft.js's own history is the one history architecture** (confirmed: it ships
`actions.history.throttle(ms)` for grouping rapid-fire changes like a slider drag into one undo
step, and `actions.history.ignore()` to wrap a sequence of calls as one atomic entry) — 8D.4E's job
is calling these correctly, not inventing a transaction log. Concretely:
- Continuous controls (color slider, numeric drag, spacing linked-fields) wrap their `setProp`
  calls in `actions.history.throttle(300)` or similar, so one undo reverses one adjustment, not one
  keystroke — directly addressing the governing instruction's "must not need to press Undo
  repeatedly" requirement with the engine's own designed-for-this primitive.
- Multi-step operations (duplicate-with-descendants, a move that also triggers a validity-driven
  side effect) wrap in `actions.history.ignore()` around the whole sequence so they undo as one step.
- Memory bounds: Craft.js's history is an in-memory array with no built-in cap; 8D.4E should decide
  a cap (e.g. 100 entries) appropriate to `MAX_NODES`'s existing document-size ceiling, trimming the
  oldest entries — a small, contained addition, not new infrastructure.
- Performance against a large nested document: not measured (flagged as not-yet-verified, consistent
  with this PR's own "not verified" performance items) — 8D.4E's acceptance criteria should include
  a measurement against a document near `MAX_NODES`, not an assumption that Craft.js's own
  serialization/diffing scales linearly without checking.

## 8. Keyboard interaction

New UI work, not an engine question: platform-appropriate Cmd/Ctrl+Z (undo), Shift+Cmd/Ctrl+Z or
Ctrl+Y (redo), Cmd/Ctrl+D (duplicate), Delete/Backspace (delete selected node — **must be scoped to
"no text input has focus"**, checked via `document.activeElement`, so it never fights a text field's
own native Backspace/Delete, which is the one correctness-critical detail here), Escape (deselect),
arrow keys for Layers-panel navigation. All dispatch to the same `actions.*` calls a pointer
interaction would use — no second code path per input modality.

## 9. Checkpoint plan

| Checkpoint | Scope | Primary files (expected) | Depends on |
|---|---|---|---|
| **8D.4A** | Read `popupSchema.ts`'s actual structural rules; write the full compatibility matrix; decide the Layers-panel custom-name schema question (§4); convert the matrix into `craft.rules` entries | `craftComponents.tsx` (rules only, no behavior change yet), a new architecture-audit doc (this checkpoint's own required output, per the governing instruction's §12 framing) | None — pure audit + schema-rules wiring |
| **8D.4B** | Layers panel: expand/collapse, icons, drag handles, bidirectional selection sync, empty-container state | `LayersPanel.tsx` | 8D.4A's `rules` (so the panel can show valid-drop feedback) |
| **8D.4C** | Drag-and-drop: canvas + Layers-panel `connectors.drag`, insertion indicators, auto-scroll, keyboard-move alternative | `FormatCanvas.tsx`, `LayersPanel.tsx`, `craftComponents.tsx` | 8D.4A (rules enforce validity), 8D.4B (Layers rows need drag handles) |
| **8D.4D** | Duplicate + delete: id-regeneration clone, wired `actions.delete`, selection-after-delete behavior | New `structuralActions.ts` (clone helper) or similar; `PropertiesPanel.tsx`/`LayersPanel.tsx` for the triggering UI | 8D.4A (root/required-node rules, if any) |
| **8D.4E** | Undo/redo: wire existing Craft.js history, `history.throttle`/`ignore` grouping, memory cap, keyboard shortcuts | `PopupEditorShell.tsx` (enable the existing disabled toolbar buttons), new keyboard-handler module | 8D.4D (duplicate/delete must already use the right action calls for undo to restore them correctly) |
| **8D.4F** | Persistence integration: confirm dirty-state accuracy and `ackRef` concurrency behavior are unaffected by move/delete/duplicate/undo — regression tests, not new persistence code | `PopupEditorShell.tsx` tests | 8D.4A-E (needs the real operations to test against) |
| **8D.4G** | Visual polish, interaction feedback, accessibility pass for every new control surface (drag handles, Layers tree, keyboard shortcuts) | Across all of the above | 8D.4A-F |
| **8D.4H** | Final verification: regression suite, real-browser workflows (no mocked frontend state, matching this PR's own precedent), security/performance spot-check, docs, PR | — | All prior checkpoints |

**Risks carried forward, not resolved by this document:**
- The compatibility matrix's actual content (8D.4A) may surface that the schema's current structural
  rules are thinner than product intent wants (§3) — this could turn into a schema-change work
  package of its own, discovered only once 8D.4A actually reads `popupSchema.ts` end to end with
  this question in mind.
- Drag-and-drop performance against `MAX_NODES`-sized documents is unmeasured; 8D.4C/G should budget
  time to profile this rather than assume Craft.js's reconciliation scales for free.
- The Layers-panel custom-name question (§4) is a real, if small, schema decision that needs
  Hamza's sign-off before 8D.4A can close its own matrix work, since it is the one place this phase
  might need a migration.

**Decisions requiring approval before 8D.4A starts:** (1) the custom layer-name schema question
above; (2) whether 8D.4 is one PR or one PR per checkpoint (this document assumes checkpoint-sized
PRs, consistent with how 8D.3 itself landed as several checkpoints before this finalization pass,
but that was not decided here). No 8D.4 implementation has begun; this document is the complete
scope of what was authorized — preparation.
