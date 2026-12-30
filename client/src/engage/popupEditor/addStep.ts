import { ROOT_NODE, type useEditor } from '@craftjs/core';
import { MAX_DEPTH, MAX_NODES, type PopupDesignDocument, type PopupNode } from '../../../../sdk/src/popupSchema.js';
import { LIBRARY_ITEMS, generateNodeId } from './componentLibrary';
import { insertComponent } from './ComponentLibraryPanel';
import { craftNodesToPopupDocument, popupDocumentToCraftNodes } from './craftSchema';

type Query = ReturnType<typeof useEditor>['query'];
type Actions = ReturnType<typeof useEditor>['actions'];

const STEP = LIBRARY_ITEMS.find((item) => item.type === 'step')!;
const newStep = (children?: PopupNode[]): PopupNode => ({ id: generateNodeId('step'), type: 'step', props: { ...STEP.defaultProps }, ...(children ? { children } : {}) });
const depth = (node: PopupNode): number => 1 + Math.max(0, ...(node.children ?? []).map(depth));
const count = (node: PopupNode): number => 1 + (node.children ?? []).reduce((sum, child) => sum + count(child), 0);

/**
 * The website script shows a multi-step pop-up step by step and leaves out whatever is in no step (PX-19, A4). So the
 * first "Add step" makes what is already there Step 1, and the new one Step 2. Null: there is nothing to take along, or
 * it does not fit.
 */
export function withFirstStep(document: PopupDesignDocument): { document: PopupDesignDocument; added: string } | null {
  const children = document.root.children ?? [];
  // A step progress stands next to the steps and belongs to all of them (PX-16).
  const progress = children.filter((node) => node.type === 'step_progress');
  const loose = children.filter((node) => node.type !== 'step_progress');
  if (loose.length === 0 || loose.some((node) => node.type === 'step')) return null;
  const added = newStep();
  const root: PopupNode = { ...document.root, children: [...progress, newStep(loose), added] };
  if (depth(root) > MAX_DEPTH || count(root) > MAX_NODES) return null;
  return { document: { ...document, root }, added: added.id };
}

/** Always a step of the pop-up itself, whatever is selected. Answers with the id of the new, empty step. */
export function addStep(query: Query, actions: Actions, schemaVersion?: string): string | null {
  const taken = withFirstStep(craftNodesToPopupDocument(query.getSerializedNodes(), schemaVersion));
  if (!taken) return insertComponent(query, actions, STEP, ROOT_NODE);
  actions.deserialize(popupDocumentToCraftNodes(taken.document)); // one change, so one undo
  return taken.added;
}
