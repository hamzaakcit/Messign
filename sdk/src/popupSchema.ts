/**
 * SDK-side mirror of the allow-list in server/src/engage/website/popupSchema.ts (Phase 8C). Hand-rolled,
 * not zod, deliberately — the server already validated this exact document before it was ever published
 * (ADR-027), so this is a defense-in-depth shape check against a malformed/corrupted response, not the
 * trust boundary, and a zod-sized dependency has no place in the public, per-page runtime bundle. The
 * real safety boundary for URLs and content is enforced again, independently, at render time
 * (popupRender.ts) — this module only decides "is this safe enough to hand to the renderer at all."
 */

export const POPUP_SCHEMA_VERSION = 'popup-v1';

export interface PopupNode {
  id: string;
  type: string;
  props: Record<string, unknown>;
  responsive?: { tablet?: Record<string, unknown>; mobile?: Record<string, unknown> };
  children?: PopupNode[];
}
export interface PopupDesignDocument { schemaVersion: string; root: PopupNode }

// Kept in sync by hand with server/src/engage/website/popupSchema.ts's discriminated union branches.
// `step` was added in Phase 8C for the multi_step format (server-side ADR-027 extension).
export const LEAF_TYPES = new Set([
  'heading', 'text', 'image', 'button', 'input_field', 'email_field', 'phone_field', 'checkbox',
  'divider', 'spacer', 'countdown', 'coupon_code', 'close_button', 'consent_checkbox',
]);
export const CONTAINER_TYPES = new Set(['container', 'columns', 'form', 'step']);
const MAX_NODES = 300;
const MAX_DEPTH = 10;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Deliberately permissive about `type` itself: an unrecognized type does not fail the whole document
 * here, only the structural shape (id/props/responsive/children, and the size caps) does. Rejecting an
 * individual unsupported component "gracefully" (requirement §3) is the renderer's job — it draws a
 * harmless, invisible placeholder for a type it doesn't recognize instead of guessing at content, so one
 * component a future schema version adds can never take down an otherwise-valid campaign on a page still
 * running an older cached runtime. Known types are still checked against LEAF/CONTAINER_TYPES by the
 * renderer, which is what actually decides whether something may carry children.
 */
function isValidNode(value: unknown, depth: number, counter: { n: number }): value is PopupNode {
  counter.n += 1;
  if (depth > MAX_DEPTH || counter.n > MAX_NODES) return false;
  if (!isPlainObject(value)) return false;
  const { id, type, props, children, responsive } = value;
  if (typeof id !== 'string' || id.length < 1 || id.length > 64) return false;
  if (typeof type !== 'string' || type.length < 1 || type.length > 64) return false;
  if (!isPlainObject(props)) return false;
  if (responsive !== undefined && !isPlainObject(responsive)) return false;
  if (children === undefined) return true;
  if (!Array.isArray(children) || children.length > 30) return false;
  return children.every((child) => isValidNode(child, depth + 1, counter));
}

/** Returns the document when its shape and size are sound (leaving the exact per-type allow-list check
 * to the renderer, see `isValidNode`'s comment); otherwise null. */
export function parsePopupDesignDocument(value: unknown): PopupDesignDocument | null {
  if (!isPlainObject(value)) return null;
  if (value.schemaVersion !== POPUP_SCHEMA_VERSION) return null;
  const counter = { n: 0 };
  const root = value.root;
  if (!isPlainObject(root) || root.type !== 'container') return null;
  if (!isValidNode(root, 1, counter)) return null;
  return { schemaVersion: value.schemaVersion, root: root as unknown as PopupNode };
}
