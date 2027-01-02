import { ROOT_NODE, type Node, type NodeHelpersType, type NodeRules } from '@craftjs/core';

/**
 * Structural compatibility matrix (Phase 8D.4A) — hand-derived from reading
 * `server/src/engage/website/popupSchema.ts` end to end, the one trust boundary for this document shape.
 * This table is a second, UI-side expression of constraints the server already enforces, never a new rule
 * invented client-side (ADR-029/8D.3A precedent — the same posture `propertyRegistry.ts` and
 * `componentLibrary.ts` already take); kept in sync by hand, the same way those two files are — there is
 * no runtime schema-introspection step, by design.
 *
 * ## The matrix
 *
 * Leaf types never carry children, container types do.
 *
 * | Type (craft.rules key)                                                                      | Root-eligible | Has children | Allowed child types |
 * |----------------------------------------------------------------------------------------------|---------------|--------------|----------------------|
 * | `container`                                                                                   | **yes — the only one** | yes | any of the 19 |
 * | `columns`                                                                                      | no            | yes          | any of the 19 |
 * | `step`                                                                                         | no            | yes          | any of the 19 |
 * | `form`                                                                                         | no            | yes          | `input_field`, `email_field`, `phone_field`, `checkbox`, `consent_checkbox`, `email_permission`, `button`, `text`, `heading` only (`FORM_ALLOWED_CHILD_TYPES`) — every other type, containers included, is rejected |
 * | `carousel` (PX-16)                                                                             | no            | yes          | `image` only |
 * | `heading`, `text`, `image`, `button`, `input_field`, `email_field`, `phone_field`, `checkbox`, `divider`, `spacer`, `countdown`, `coupon_code`, `close_button`, `consent_checkbox`, `email_permission`, `testimonial`, `icon`, `step_progress`, `corner_badge` | no | no (not `isCanvas`) | n/a |
 *
 * Global caps, independent of type (`popupSchema.ts`'s own constants): `MAX_NODES` = 300 total nodes in
 * the whole document, `MAX_NODE_DEPTH` = 10 nesting levels (root counts as depth 1, matching
 * `nodeProblems`'s own convention), `MAX_CHILDREN` = 30 direct children of any one parent.
 *
 * Root eligibility is enforced by `validatePopupDesign` at the *document* level ("the root component must
 * be a container") — it is not a per-node zod rule, so there is no `canBeRoot` hook on Craft.js's
 * `NodeRules` to mirror it with. The one Craft.js lever that actually matters for the root is `canDrag`,
 * below: nothing in this editor ever replaces the root node's type, so "is the root always a container"
 * is actually guaranteed structurally (Craft.js's own single `<Frame>` mount always seeds `ROOT` as a
 * `Container`), not by a rule that could be bypassed.
 *
 * ## What Craft.js's own engine already enforces (confirmed by reading `@craftjs/core@0.2.12`'s compiled
 * source directly, not assumed from documentation)
 *
 * - `actions.move` calls `query.node(target).isDroppable(...)` internally and **throws** if `canMoveIn`
 *   (or `canMoveOut`) rejects it — so once these rules are declared, every `actions.move` call this editor
 *   makes (8D.4C's drag-and-drop, any future reorder) is gated by the engine itself, never by a second,
 *   hand-rolled check in this file.
 * - `connectors.create` (drag-from-library — already used today by `ComponentLibraryPanel.tsx`'s
 *   `LibraryCard`) drives Craft.js's own internal drag tracking, which also consults `isDroppable` and
 *   refuses to complete an invalid drop. **These rules take effect immediately for drag-to-create, with no
 *   further wiring needed in this checkpoint.**
 * - `actions.add` (the click-to-insert path `ComponentLibraryPanel.tsx`'s `insertComponent` calls) does
 *   **not** consult rules at all — confirmed by reading the compiled `add` reducer, which only checks that
 *   the node's type exists in the resolver, never `canMoveIn`/`canDrop`. This was a real, pre-existing gap
 *   (before this file existed, a marketer could already click-insert an `image` into a `form` in the
 *   editor, even though the server has always rejected that exact document on save). It is closed here by
 *   `canInsertComponentType` below, which `insertComponent` now calls *before* `actions.add` — the same
 *   type-allow-list and caps the engine enforces for drag, applied by hand at the one call site Craft.js's
 *   own engine does not gate. Both insertion paths now refuse the same way: silently (no node is added),
 *   matching drag-to-create's own existing refusal UX (Craft.js shows a "not-allowed" drop cursor during
 *   the drag, but there is no error toast on release either) — making the click path louder than that is
 *   left to 8D.4G's visual/a11y polish, not a silent scope change here.
 * - Craft.js's own `move` action unconditionally refuses to move the `ROOT` node (its own
 *   `ERROR_MOVE_ROOT_NODE`) and to move a node into its own descendant (`ERROR_MOVE_TO_DESCENDANT`) —
 *   confirmed the same way. Per the architecture doc §5, 8D.4C's job is verifying this behavior with a
 *   test, not building a cycle-detector; nothing here duplicates it.
 *
 * What these rules add on top of that built-in behavior: the form child-type allow-list (nothing in
 * Craft.js itself knows about it) and the three size/depth caps (ditto) — both reproduced here from
 * `popupSchema.ts`'s own constants, plus an explicit `canMoveIn: () => false` on every leaf type (`isCanvas:
 * false` already prevents Craft.js's engine from treating a leaf as a drop target, but declaring the rule
 * too means any future UI that asks `rules.canMoveIn` directly — e.g. the Layers panel's planned drop-
 * affordance highlighting, 8D.4B/C — gets a real answer instead of having to special-case "not a canvas").
 */

// Hand-copied from server/src/engage/website/popupSchema.ts — that file is the actual enforcement; this is
// the UI-side mirror only, kept in sync by hand (same convention as propertyRegistry.ts/componentLibrary.ts).
const MAX_NODES = 300;
const MAX_NODE_DEPTH = 10;
const MAX_CHILDREN = 30;
const CONTAINER_TYPES = new Set(['container', 'columns', 'form', 'step', 'carousel']);
const FORM_ALLOWED_CHILD_TYPES = new Set([
  'input_field', 'email_field', 'phone_field', 'checkbox', 'consent_checkbox', 'email_permission', 'button', 'text', 'heading',
]);

/**
 * The one source of truth for "can a node of `childType` live inside a node of `parentType`" — type-only,
 * with no dependency on either side already existing in the Craft.js tree. Shared by the live-engine
 * `canMoveIn` rule below (existing nodes being dragged) and by `canInsertComponentType` (a brand-new node
 * about to be created via click-to-insert, which has no Craft.js node yet to run `isDroppable` against) —
 * a single table instead of two independently-driftable copies of the same matrix.
 */
function canAcceptChildType(parentType: string, childType: string): boolean {
  if (!CONTAINER_TYPES.has(parentType)) return false;
  if (parentType === 'carousel') return childType === 'image';
  if (parentType === 'form') return FORM_ALLOWED_CHILD_TYPES.has(childType);
  return true;
}

/** The schema's own `type` for a node, never Craft.js's `resolvedName`/`displayName` — same authority rule
 * `craftSchema.ts` uses for everything else this editor writes back out as a `PopupNode`. */
function schemaTypeOf(node: Node): string {
  return String((node.data.custom as { msType?: string } | undefined)?.msType ?? '');
}

/** Every node currently in the document, root included — the cheapest accurate total `NodeHelpers`
 * exposes (the root's own descendant count, plus the root itself). */
function totalNodeCount(helpers: NodeHelpersType): number {
  return helpers(ROOT_NODE).descendants(true).length + 1;
}

/** `nodeId`'s own depth, matching `popupSchema.ts`'s `nodeProblems` convention (the root is depth 1, not
 * 0) — `ancestors(true)` does not include the node itself, so its length is "levels above this node." */
function depthOf(helpers: NodeHelpersType, nodeId: string): number {
  return helpers(nodeId).ancestors(true).length + 1;
}

/** The deepest level reachable inside `nodeId`'s own subtree, relative to `nodeId` itself (0 for a node
 * with no children). Walks the *live* Craft.js tree rather than the schema, since this runs against a node
 * that may already be carrying its own descendants (an existing subtree being dragged elsewhere), not just
 * a freshly created leaf. */
function maxRelativeDepth(helpers: NodeHelpersType, nodeId: string): number {
  const node = helpers(nodeId).get();
  const children = node.data.nodes ?? [];
  if (children.length === 0) return 0;
  return 1 + Math.max(...children.map((childId) => maxRelativeDepth(helpers, childId)));
}

/**
 * The three size/depth caps every container type shares, independent of any type-specific allow-list.
 * Checked against the *target* (`self`) and the nodes about to move in. This backs only `canMoveIn`,
 * which Craft.js calls for an *existing* node's drag/move (never for a brand-new one — `canInsertOneMore`
 * below is the insert-time counterpart with its own, simpler "+1" accounting). That distinction matters
 * for two of the three checks:
 *   - A node already parented under `self` (a same-container reorder — 8D.4B's Up/Down controls, and
 *     8D.4C's future in-panel drag) must not be counted as a *new* child of `self`: `self`'s own child
 *     count does not change when one of its existing children just changes position among its siblings.
 *     Without this, reordering the last slot of a container already at `MAX_CHILDREN` would wrongly be
 *     rejected as "31 children," even though the move adds none.
 *   - No `actions.move` of an existing node ever changes the document's *total* node count — it leaves
 *     one parent's list and joins another's, so the total is the same before and after regardless of
 *     where it moves from or to. Adding `incoming.length` to `totalNodeCount` here (as earlier code did)
 *     double-counted every moved node against its own document, which would reject a legitimate move in a
 *     document already at exactly `MAX_NODES` even though the move keeps the total unchanged.
 * Depth has no equivalent double-count risk: `self`'s own depth and the moved node's relative depth are
 * both read fresh from the live tree, so the check is correct whether or not `self` was already its parent.
 */
function withinSizeAndDepthCaps(incoming: Node[], self: Node, helpers: NodeHelpersType): boolean {
  const joiningSelf = incoming.filter((node) => node.data.parent !== self.id);
  if (helpers(self.id).childNodes().length + joiningSelf.length > MAX_CHILDREN) return false;
  if (totalNodeCount(helpers) > MAX_NODES) return false;
  const selfDepth = depthOf(helpers, self.id);
  return incoming.every((node) => selfDepth + 1 + maxRelativeDepth(helpers, node.id) <= MAX_NODE_DEPTH);
}

/** Protects the document's one root node from being dragged out of its slot. Craft.js's own `move` action
 * already refuses to move `ROOT_NODE` outright (`ERROR_MOVE_ROOT_NODE`), so this is a second, UI-facing
 * layer: a drag affordance should never even start on it, rather than starting and only failing once
 * released. Every other node of a given type may still be dragged freely. */
function canDragUnlessRoot(node: Node): boolean {
  return node.id !== ROOT_NODE;
}

/** Builds the `craft.rules` block every one of the 18 `UserComponent.craft` configs in
 * `craftComponents.tsx` uses, so the matrix above is expressed exactly once (through `canAcceptChildType`,
 * read off the live node's own `custom.msType` via `schemaTypeOf`) rather than 18 hand-written,
 * independently-driftable rule blocks. For a leaf type, `canAcceptChildType` always returns `false` (it is
 * never in `CONTAINER_TYPES`), so `canMoveIn` rejects everything regardless of which component it is
 * attached to — the rule is universal; only the node it runs against varies. */
export function rulesForComponentType(): Partial<NodeRules> {
  return {
    canDrag: canDragUnlessRoot,
    canMoveIn: (incoming, self, helpers) =>
      incoming.every((node) => canAcceptChildType(schemaTypeOf(self), schemaTypeOf(node))) && withinSizeAndDepthCaps(incoming, self, helpers),
  };
}

/** The same two checks `canMoveIn` applies to an existing node being dragged, applied instead to a
 * brand-new node that does not exist in the Craft.js tree yet — `canAcceptChildType`'s type-only check
 * needs no live node at all, and the size/depth caps only need one extra node's worth of headroom (a
 * freshly inserted component never arrives with its own subtree, unlike a dragged one). */
function canInsertOneMore(container: Node, helpers: NodeHelpersType): boolean {
  if (helpers(container.id).childNodes().length + 1 > MAX_CHILDREN) return false;
  if (totalNodeCount(helpers) + 1 > MAX_NODES) return false;
  return depthOf(helpers, container.id) + 1 <= MAX_NODE_DEPTH;
}

/**
 * Click-to-insert's own pre-flight check (Phase 8D.4A): `ComponentLibraryPanel.tsx`'s `insertComponent`
 * calls this *before* `actions.add`, since `actions.add` itself never consults `rules` (see the module doc
 * above) — closing the one insertion path that would otherwise bypass every rule declared in this file.
 */
export function canInsertComponentType(containerId: string, childType: string, helpers: NodeHelpersType): boolean {
  const container = helpers(containerId).get();
  return canAcceptChildType(schemaTypeOf(container), childType) && canInsertOneMore(container, helpers);
}

/**
 * Where a click in the library puts a component (PX-19, C1): into `containerId`, or, when it does not fit there, right
 * after it in the nearest block around it that takes it. An image clicked while a form field is selected lands next to
 * the form. Null: no block around it takes it either, for example because the pop-up is full.
 */
export function placeFor(containerId: string, childType: string, helpers: NodeHelpersType): { containerId: string; index?: number } | null {
  let id = containerId;
  let index: number | undefined;
  while (!canInsertComponentType(id, childType, helpers)) {
    const { parent } = helpers(id).get().data;
    if (!parent) return null;
    index = helpers(parent).childNodes().indexOf(id) + 1;
    id = parent;
  }
  return { containerId: id, index };
}
