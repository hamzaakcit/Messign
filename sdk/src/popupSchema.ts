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
  /** Editor-only custom layer name (Phase 8D.4A, mirrors the server's `editorName`). The public popup
   * endpoint (`popupPublic.ts`) always strips this before a document reaches here in production, so the
   * renderer never reads it — accepted here only so this parser's verdict still matches the server's zod
   * schema on the same input (the schema-parity tests this file's own header mentions), not because
   * anything downstream of `parsePopupDesignDocument` has a use for it. */
  name?: string;
}
export interface PopupDesignDocument { schemaVersion: string; root: PopupNode }

// Kept in sync by hand with server/src/engage/website/popupSchema.ts's discriminated union branches.
// `step` was added in Phase 8C for the multi_step format (server-side ADR-027 extension).
export const LEAF_TYPES = new Set([
  'heading', 'text', 'image', 'button', 'input_field', 'email_field', 'phone_field', 'checkbox',
  'divider', 'spacer', 'countdown', 'coupon_code', 'close_button', 'consent_checkbox', 'email_permission',
  'testimonial', 'icon', 'step_progress', 'corner_badge',
]);
export const CONTAINER_TYPES = new Set(['container', 'columns', 'form', 'step', 'carousel']);
export const MAX_NODES = 300;
export const MAX_DEPTH = 10;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** Shared with popupRender.ts (imported from here, not duplicated) and exercised by the Phase 8D schema-
 * parity tests against the server's zod equivalent — a URL scheme check has exactly one correct answer,
 * so there is no reason for two independent copies to exist, unlike the structural permissiveness above. */
export function isSafeHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 2000) return false;
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}
export function isSafeImageSrc(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 2000 && (value.startsWith('/') || isSafeHttpUrl(value));
}

/** A type-agnostic check for the fields that can carry a URL scheme anywhere in the tree today (`image.src`, the
 * root's picture and video, and any `action.url` with `action.type === 'open_url'`, which both `button` and `form`
 * props can hold) — by field shape rather than by node type, so a future component reusing the same
 * `action`/`src` convention is covered without this function needing to change. */
function hasUnsafeUrl(props: Record<string, unknown>): boolean {
  // No picture chosen yet: the renderer leaves that one image out. It must not hide the rest of the pop-up (PX-19).
  if (['src', 'mediaPicture', 'mediaVideo'].some((key) => key in props && props[key] !== '' && !isSafeImageSrc(props[key]))) return true;
  for (const value of Object.values(props)) {
    if (isPlainObject(value) && value.type === 'open_url' && !isSafeHttpUrl(value.url)) return true;
  }
  return false;
}

/**
 * Deliberately permissive about `type` itself: an unrecognized type does not fail the whole document
 * here, only the structural shape (id/props/responsive/children, and the size caps) does. Rejecting an
 * individual unsupported component "gracefully" (requirement §3) is the renderer's job — it draws a
 * harmless, invisible placeholder for a type it doesn't recognize instead of guessing at content, so one
 * component a future schema version adds can never take down an otherwise-valid campaign on a page still
 * running an older cached runtime. Known types are still checked against LEAF/CONTAINER_TYPES by the
 * renderer, which is what actually decides whether something may carry children. URL schemes, in
 * contrast, are checked regardless of type — found missing by the Phase 8D schema-parity tests, which
 * compare this parser's verdict against the server's zod schema on the same documents.
 */
function isValidNode(value: unknown, depth: number, counter: { n: number }): value is PopupNode {
  counter.n += 1;
  if (depth > MAX_DEPTH || counter.n > MAX_NODES) return false;
  if (!isPlainObject(value)) return false;
  const { id, type, props, children, responsive, name } = value;
  if (typeof id !== 'string' || id.length < 1 || id.length > 64) return false;
  if (typeof type !== 'string' || type.length < 1 || type.length > 64) return false;
  if (!isPlainObject(props)) return false;
  if (hasUnsafeUrl(props)) return false;
  if (responsive !== undefined && !isPlainObject(responsive)) return false;
  // Editor-only custom layer name (Phase 8D.4A) — see the `PopupNode.name` doc comment above.
  if (name !== undefined && (typeof name !== 'string' || name.length > 80)) return false;
  if (children === undefined) return true;
  if (!Array.isArray(children) || children.length > 30) return false;
  return children.every((child) => isValidNode(child, depth + 1, counter));
}

/** Mirrors the server's `stripEditorOnlyFields` (Phase 8D.4A): drops the editor-only `name` field from a
 * node tree. The public popup endpoint already strips this server-side before the SDK ever receives a
 * document, so in normal operation this is a no-op here — kept as the SDK's own defense-in-depth layer
 * (the same "two independent checks" posture `isSafeHttpUrl` already has) rather than trusting the server
 * to have gotten it right on every code path, forever. */
export function stripEditorOnlyFields(node: PopupNode): PopupNode {
  const { name: _name, children, ...rest } = node;
  const stripped: PopupNode = { ...rest };
  if (children) stripped.children = children.map(stripEditorOnlyFields);
  return stripped;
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
