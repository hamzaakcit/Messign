import type { Node, NodeHelpersType } from '@craftjs/core';

/**
 * Sibling reordering (Phase 8D.4B's "reordering" — Up/Down controls in the Layers panel; full pointer
 * drag with insertion indicators and auto-scroll is 8D.4C's job per the architecture doc §5). Both call
 * the same `actions.move` the engine already gates with 8D.4A's `rules`, so a reorder can never produce
 * a document `actions.move` itself wouldn't already allow.
 *
 * Craft.js's own `move(nodeId, parentId, index)` reducer does not use plain "insert at index" semantics
 * for a same-array move: it inserts the node at `index` into the array *before* removing the node's own
 * prior occurrence, then removes that prior occurrence. Confirmed empirically against the real compiled
 * reducer (not assumed): moving index 0 of a 5-element array to index 4 lands it at index 3, not 4 —
 * because inserting at 4 while the original is still sitting at 0 shifts everything after the removal
 * point back by one once that original is deleted. The practical effect: when the node's current index
 * is *less than* the requested target index, the node's real final index is `target - 1`, not `target`;
 * when its current index is *greater than or equal to* the target, the final index matches `target`
 * exactly (removing the old occurrence happens after the insertion point, so it doesn't shift it).
 * `toRealMoveIndex` below is the one place this quirk is compensated for, so every caller can reason in
 * plain "desired final index" terms instead of re-deriving this each time.
 */
function toRealMoveIndex(oldIndex: number, desiredFinalIndex: number): number {
  return desiredFinalIndex > oldIndex ? desiredFinalIndex + 1 : desiredFinalIndex;
}

/** Whether `nodeId` has a previous/next sibling to swap with — drives the Up/Down buttons' disabled state. */
export function siblingReorderBounds(node: Node, helpers: NodeHelpersType): { canMoveUp: boolean; canMoveDown: boolean } {
  const parentId = node.data.parent;
  if (!parentId) return { canMoveUp: false, canMoveDown: false };
  const siblings = helpers(parentId).get()?.data.nodes ?? [];
  const index = siblings.indexOf(node.id);
  return { canMoveUp: index > 0, canMoveDown: index >= 0 && index < siblings.length - 1 };
}

/** Swaps `nodeId` with its previous (`direction: -1`) or next (`direction: 1`) sibling under the same
 * parent. A no-op (no `actions.move` call at all) at either end of the sibling list. */
export function moveSibling(
  nodeId: string,
  direction: -1 | 1,
  query: { node(id: string): { get(): Node | null } },
  actions: { move(nodeId: string, parentId: string, index: number): void },
): void {
  const node = query.node(nodeId).get();
  if (!node) return;
  const parentId = node.data.parent;
  if (!parentId) return;
  const siblings = query.node(parentId).get()?.data.nodes ?? [];
  const oldIndex = siblings.indexOf(nodeId);
  const desiredFinalIndex = oldIndex + direction;
  if (oldIndex < 0 || desiredFinalIndex < 0 || desiredFinalIndex >= siblings.length) return;
  actions.move(nodeId, parentId, toRealMoveIndex(oldIndex, desiredFinalIndex));
}
