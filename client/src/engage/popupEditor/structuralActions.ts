import { ROOT_NODE, type Node, type NodeHelpersType, type NodeTree, type useEditor } from '@craftjs/core';
import { CRAFT_RESOLVER } from './craftComponents.js';
import { generateNodeId } from './componentLibrary.js';
import { freeFieldName } from './insertDefaults.js';

type EditorQuery = ReturnType<typeof useEditor>['query'];
type EditorActions = ReturnType<typeof useEditor>['actions'];

/**
 * Duplicate + delete (Phase 8D.4D). Per the architecture doc §6: Craft.js has no built-in "duplicate"
 * action — this file's `cloneSubtree` is the one piece of genuinely new logic this checkpoint adds.
 * Deletion needs none: `actions.delete(nodeId)` and `query.node(id).isDeletable()` (root protection —
 * `isDeletable()` is `!isRoot() && !isLinkedNode()`, confirmed by reading the compiled reducer, and this
 * editor has no linked nodes) already exist and are simply unused before this checkpoint; there is nothing
 * here to wrap beyond the caller using them directly (`LayersPanel.tsx`/`PropertiesPanel.tsx`).
 *
 * Reference remapping (the part the architecture doc flagged as needing enumeration before implementation):
 * confirmed by rereading `popupSchema.ts`'s `buttonAction` union — `next_step`/`previous_step` reference
 * step *order*, not an id; `submit_form`/`open_url`/`close` carry no node reference at all. Nothing in the
 * current schema's action shapes carries a node id that a clone would need to rewrite, so `cloneSubtree`
 * only needs new-id generation, not a reference graph pass. Re-verify this note if a new action type or
 * component ever adds an id-shaped reference.
 */

/** The schema type Craft doesn't track directly as a first-class field — same accessor convention as
 * `structuralRules.ts`'s `schemaTypeOf`, kept here rather than imported since a circular import between the
 * two rules/actions modules isn't worth it for one three-line accessor. */
function schemaTypeOf(node: Node): string {
  return String((node.data.custom as { msType?: string } | undefined)?.msType ?? '');
}

function ownName(props: Record<string, unknown>, taken: Set<string>): Record<string, unknown> {
  if (typeof props.name !== 'string') return props;
  const name = freeFieldName(props.name, taken);
  taken.add(name);
  return { ...props, name };
}

/**
 * Deep-clones `rootId`'s own subtree (the node itself and every descendant) into a fresh `NodeTree`, ready
 * to pass to `actions.addNodeTree(tree, parentId, index)`. Every node in the clone gets a brand-new id
 * (`generateNodeId`, the same generator `ComponentLibraryPanel.tsx` uses for a freshly inserted component) —
 * `custom.msId` is kept equal to the Craft.js key for every clone, matching this editor's one invariant
 * (`craftSchema.ts`'s header doc: "the schema's id IS the Craft.js node id"). Props, `isCanvas`, and any
 * custom layer name (`custom.msName`) are copied as-is: an exact duplicate, not a renamed one.
 *
 * `data.parent` is set for completeness but Craft's own `addNodeTree` reducer recomputes every node's
 * `parent` from the tree's own nesting during insertion (confirmed by reading the compiled `add`/
 * `addNodeTree` reducer) — the field that actually matters here, and that Craft does *not* recompute, is
 * each clone's `data.nodes` (its children's *new* ids), which is what makes the cloned tree's shape match
 * the original one node-for-node.
 */
export function cloneSubtree(helpers: NodeHelpersType, rootId: string): NodeTree {
  const idMap = new Map<string, string>();
  const originals = new Map<string, Node>();

  const collect = (id: string): void => {
    const node = helpers(id).get();
    originals.set(id, node);
    idMap.set(id, generateNodeId(schemaTypeOf(node)));
    for (const childId of node.data.nodes) collect(childId);
  };
  collect(rootId);

  // A copied field gets a name of its own, or its answer would replace that of the original.
  const taken = new Set([ROOT_NODE, ...helpers(ROOT_NODE).descendants(true)].map((id) => helpers(id).get().data.props.name as unknown).filter((n): n is string => typeof n === 'string'));
  const nodes: NodeTree['nodes'] = {};
  for (const [oldId, original] of originals) {
    const newId = idMap.get(oldId)!;
    const msType = schemaTypeOf(original);
    const component = CRAFT_RESOLVER[msType];
    if (!component) throw new Error(`cloneSubtree: no resolver for "${msType}"`);
    const originalCustom = (original.data.custom ?? {}) as { msId?: string; msType?: string; msName?: string };
    const newParentId = original.data.parent ? (idMap.get(original.data.parent) ?? original.data.parent) : null;
    nodes[newId] = {
      ...original,
      id: newId,
      data: {
        ...original.data,
        type: component,
        props: ownName(original.data.props, taken),
        custom: { ...originalCustom, msId: newId, msType },
        parent: newParentId,
        nodes: original.data.nodes.map((childId) => idMap.get(childId)!),
        linkedNodes: {},
      },
    };
  }
  return { rootNodeId: idMap.get(rootId)!, nodes };
}

const MAX_NODES = 300;
const MAX_CHILDREN = 30;

/**
 * Duplication's own pre-flight check, the same posture as `structuralRules.ts`'s `canInsertComponentType`:
 * `actions.addNodeTree` never consults caps any more than `actions.add` does (same reducer family), so this
 * runs by hand before it's called. No type-allow-list check is needed here, unlike insertion — the clone is
 * the exact same type as the original, which is already validly parented where it sits, so the parent's own
 * `FORM_ALLOWED_CHILD_TYPES`/container-type rules can't newly reject it. Depth is likewise unaffected: the
 * clone lands as a new sibling at the *same* level as the original, so its internal relative depths (already
 * valid for the original subtree) don't change — only the two size caps can newly fail: the parent's
 * `MAX_CHILDREN` (the clone is one more direct child) and the document's `MAX_NODES` (the clone adds its
 * whole subtree's worth of nodes, not just one).
 */
export function canDuplicateNode(helpers: NodeHelpersType, nodeId: string): boolean {
  if (nodeId === ROOT_NODE) return false;
  const node = helpers(nodeId).get();
  const parentId = node.data.parent;
  if (!parentId) return false;
  if (helpers(parentId).childNodes().length + 1 > MAX_CHILDREN) return false;
  const totalNodes = helpers(ROOT_NODE).descendants(true).length + 1;
  const subtreeSize = helpers(nodeId).descendants(true).length + 1;
  return totalNodes + subtreeSize <= MAX_NODES;
}

/**
 * Clones `nodeId` as a new sibling directly after itself and selects the clone — the one orchestration
 * point `LayersPanel.tsx`, `PropertiesPanel.tsx` and the Cmd/Ctrl+D keyboard shortcut (`PopupEditorShell.tsx`)
 * all call, so "where the duplicate lands" and "what gets selected afterward" are decided once, not per
 * trigger. Returns `null` (adding nothing) when `canDuplicateNode` refuses — the same silent-refusal UX
 * `insertComponent` already established for a rejected click-to-insert (structuralRules.ts's module doc).
 */
export function duplicateNode(actions: EditorActions, query: EditorQuery, nodeId: string): string | null {
  if (!canDuplicateNode(query.node, nodeId)) return null;
  const node = query.node(nodeId).get();
  const parentId = node.data.parent;
  if (!parentId) return null;
  const siblings = query.node(parentId).childNodes();
  const index = siblings.indexOf(nodeId);
  const tree = cloneSubtree(query.node, nodeId);
  actions.addNodeTree(tree, parentId, index + 1);
  actions.selectNode(tree.rootNodeId);
  return tree.rootNodeId;
}

/**
 * Deletes `nodeId` (and, via Craft's own `actions.delete`, every descendant with it). Selection-after-
 * delete: if the node being removed was the current selection, or an ancestor of it (deleting a container
 * takes its selected child down with it), falls back to selecting the parent, so the Properties/Layers
 * panels never point at a node that no longer exists; if an unrelated node was selected, its selection is
 * left alone — deleting a different row from the Layers panel shouldn't steal focus away from what the
 * marketer is actually looking at.
 */
/** The step strip asks before a whole step goes (PX-19, C8). It is told here, because a step can be deleted in four places:
 * the strip, the layers, the settings and with the keyboard. There is one editor at a time. */
let askFirst: ((nodeId: string) => boolean) | null = null;
export function askBeforeDeleting(ask: (nodeId: string) => boolean): () => void {
  askFirst = ask;
  return () => { if (askFirst === ask) askFirst = null; };
}

export function deleteNode(actions: EditorActions, query: EditorQuery, nodeId: string, agreed = false): void {
  if (nodeId === ROOT_NODE) return;
  if (!agreed && askFirst?.(nodeId)) return;
  const parentId = query.node(nodeId).get().data.parent;
  const selectedId = query.getEvent('selected').first() as string | undefined;
  const selectionAffected = selectedId !== undefined
    && (selectedId === nodeId || query.node(nodeId).descendants(true).includes(selectedId));
  actions.delete(nodeId);
  if (selectionAffected && parentId) actions.selectNode(parentId);
}
