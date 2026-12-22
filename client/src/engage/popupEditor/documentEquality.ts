/**
 * Structural-equality half of the Phase 8D.3 canonical normalization contract (spec Section 4; full
 * contract documented at docs/engagement-platform/popup-document-normalization-contract.md). Used by
 * `PopupEditorShell.tsx` to decide whether the live Craft.js tree still matches what was last saved —
 * "is this document dirty?" — without being fooled by the one reorder that is NOT a real edit: Craft.js
 * merging a component's static `craft.props` defaults into a freshly-mounted node as `{...defaults,
 * ...supplied}` (see PopupEditorShell.tsx's dirty-check comment for the full story of that bug).
 *
 * This module decides ONE thing — "same object keys at every level, regardless of the order they were
 * written in, compare equal" — and nothing else. It must never:
 *   - reorder or sort an array (`children`, `responsive.mobile`'s own nested values, anything else) —
 *     array/child order is meaningful (it's rendering order), unlike object-key order, which isn't;
 *   - drop a key it doesn't recognize — an unknown property survives a round trip through this module
 *     exactly as it arrived, so a document from a newer schema version never silently loses data just
 *     because this code doesn't know what the key means yet.
 */

/** A `JSON.stringify` that sorts object keys recursively, so two values that differ only in key order
 * compare equal. Arrays are serialized in their given order, unchanged — reordering an array's elements
 * (e.g. `children`) is a real structural difference, not a formatting one, and must keep comparing
 * unequal. */
export function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, v) => {
    if (v === null || typeof v !== 'object' || Array.isArray(v)) return v;
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)));
  });
}

/** `stableStringify(a) === stableStringify(b)`, named for the call site. */
export function structurallyEqual(a: unknown, b: unknown): boolean {
  return stableStringify(a) === stableStringify(b);
}
