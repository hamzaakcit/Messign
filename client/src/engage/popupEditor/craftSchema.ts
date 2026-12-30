import type { SerializedNode, SerializedNodes } from '@craftjs/core';
import { CONTAINER_TYPES, POPUP_SCHEMA_VERSION, type PopupDesignDocument, type PopupNode } from '../../../../sdk/src/popupSchema.js';

/**
 * Bidirectional PopupNode <-> Craft.js adapter (Phase 8D.1, phase8-popups-plan.md, ADR-029).
 *
 * Imports the SDK's own schema types directly (`../../../../sdk/src/popupSchema.js`, a relative
 * cross-workspace import — client, server and sdk are npm workspace siblings, so this resolves without
 * any package publishing step) rather than a third, independently-maintained copy of the type shapes.
 * Craft.js's serialized tree is NEVER the persistence format — a campaign version's `design_document`
 * (migration 154) is always a `PopupDesignDocument`; this module only translates one in-memory
 * representation to the other for the duration of an editing session.
 *
 * Design:
 *   - A PopupNode's own `id` becomes the Craft.js node's key directly, except the document's root, which
 *     Craft.js requires to be keyed exactly "ROOT". The original id is preserved in `custom.msId` either
 *     way, so a document whose root id happens not to be the conventional "root" still round-trips
 *     exactly. This is what makes component identifiers stable across edits: Craft.js's own node id *is*
 *     the schema's id, not a second, Craft.js-generated one that would need reconciling back.
 *   - `custom.msType` is the authoritative type on the way back out — never `type.resolvedName` alone —
 *     so a node whose type isn't in this editor's resolver map (a future schema version's component,
 *     the same forward-compatibility case `popupRender.ts`'s "unsupported" placeholder handles) still
 *     converts back to its real type instead of being silently renamed to `unknown`.
 *   - An absent `children` and an empty `children: []` are treated as the same "no children" state in
 *     both directions (a container round-trips to `children: undefined`, never `children: []`) — this
 *     is a normalization, not data loss: the two are semantically identical for every consumer of this
 *     schema (the server's `octet_length` cap, the SDK renderer, this adapter).
 */

export const CRAFT_ROOT_ID = 'ROOT';

export interface CraftSerializedNode {
  type: { resolvedName: string };
  isCanvas: boolean;
  props: Record<string, unknown>;
  displayName: string;
  // `msName` is the editor-only custom layer name (Phase 8D.4A), carried in `custom` alongside `msId`/
  // `msType` rather than in `props` — it is metadata about the node, not something any component's render
  // function reads, so it must never flow into the props a `UserComponent` receives.
  custom: { msId: string; msType: string; msName?: string };
  hidden: boolean;
  nodes: string[];
  linkedNodes: Record<string, string>;
  parent: string | null;
}
export type CraftSerializedNodes = Record<string, CraftSerializedNode>;

/** Every type this editor's resolver can show a real component for, labeled for the layers panel. A type
 * missing from this map is not an error — it serializes under the `unknown` resolvedName and the editor
 * shows a placeholder for it, exactly mirroring the SDK renderer's own graceful-degradation contract. */
export const DISPLAY_NAMES: Record<string, string> = {
  heading: 'Heading', text: 'Text', image: 'Image', button: 'Button',
  input_field: 'Input Field', email_field: 'Email Field', phone_field: 'Phone Field',
  checkbox: 'Checkbox', divider: 'Divider', spacer: 'Spacer', countdown: 'Countdown',
  coupon_code: 'Coupon Code', close_button: 'Close Button', consent_checkbox: 'Consent Checkbox',
  email_permission: 'Email Permission',
  container: 'Container', columns: 'Columns', form: 'Form', step: 'Step',
  carousel: 'Carousel', testimonial: 'Customer Rating', icon: 'Icon', step_progress: 'Step Progress', corner_badge: 'Corner Badge',
};
export const UNKNOWN_RESOLVED_NAME = 'unknown';

export function popupDocumentToCraftNodes(doc: PopupDesignDocument): CraftSerializedNodes {
  const out: CraftSerializedNodes = {};
  const visit = (node: PopupNode, parentKey: string | null, isRoot: boolean): string => {
    const key = isRoot ? CRAFT_ROOT_ID : node.id;
    const childKeys = (node.children ?? []).map((child) => visit(child, key, false));
    const resolvedName = DISPLAY_NAMES[node.type] ? node.type : UNKNOWN_RESOLVED_NAME;
    const responsiveProp = node.responsive ? { responsive: node.responsive } : {};
    const customName = node.name !== undefined ? { msName: node.name } : {};
    out[key] = {
      type: { resolvedName },
      isCanvas: CONTAINER_TYPES.has(node.type),
      props: { ...node.props, ...responsiveProp },
      displayName: DISPLAY_NAMES[node.type] ?? node.type,
      custom: { msId: node.id, msType: node.type, ...customName },
      hidden: false,
      nodes: childKeys,
      linkedNodes: {},
      parent: parentKey,
    };
    return key;
  };
  visit(doc.root, null, true);
  return out;
}

/** `node.type` is a real Craft.js `ReduceCompType`: either a bare display-name string or `{resolvedName}`.
 * This editor always produces the object form (see `popupDocumentToCraftNodes`), but a node Craft.js
 * itself created internally (e.g. via `query.parseReactElement`) may carry the string form, so both are
 * accepted here rather than assuming this module's own output is the only input it will ever see. */
function resolvedNameOf(type: SerializedNode['type']): string {
  return typeof type === 'string' ? type : type.resolvedName;
}

export function craftNodesToPopupDocument(nodes: SerializedNodes, schemaVersion: string = POPUP_SCHEMA_VERSION): PopupDesignDocument {
  const build = (key: string): PopupNode => {
    const n = nodes[key];
    if (!n) throw new Error(`craftNodesToPopupDocument: node "${key}" is referenced but missing`);
    const custom = (n.custom ?? {}) as { msId?: string; msType?: string; msName?: string };
    const type = custom.msType ?? resolvedNameOf(n.type);
    const id = custom.msId ?? key;
    const { responsive, ...props } = n.props as Record<string, unknown> & { responsive?: PopupNode['responsive'] };
    const node: PopupNode = { id, type, props };
    if (responsive !== undefined) node.responsive = responsive;
    if (custom.msName !== undefined) node.name = custom.msName;
    if (n.nodes.length > 0) node.children = n.nodes.map((childKey) => build(childKey));
    return node;
  };
  const root = nodes[CRAFT_ROOT_ID];
  if (!root) throw new Error('craftNodesToPopupDocument: no ROOT node in the serialized tree');
  return { schemaVersion, root: build(CRAFT_ROOT_ID) };
}
