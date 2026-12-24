import { describe, expect, it } from 'vitest';
import { stableStringify, structurallyEqual } from '../../engage/popupEditor/documentEquality';
import { craftNodesToPopupDocument, popupDocumentToCraftNodes } from '../../engage/popupEditor/craftSchema';
import type { PopupDesignDocument, PopupNode } from '../../../../sdk/src/popupSchema.js';

/**
 * Phase 8D.3 Section 4: regression fixtures for the canonical normalization contract documented at
 * docs/engagement-platform/popup-document-normalization-contract.md. `popupEditorCraftSchema.test.ts`
 * already covers the adapter's own round-trip rules (empty vs. missing children, stable ids, forward
 * compatibility for unknown types); this file covers the equality/dirty-check rules the contract adds
 * on top (`documentEquality.ts`) that the adapter round-trip suite doesn't exercise.
 */

function doc(root: PopupNode): PopupDesignDocument {
  return { schemaVersion: 'popup-v1', root };
}

describe('popup document normalization contract: structural equality (documentEquality.ts)', () => {
  it('rule 1 — object key order is never meaningful, at every nesting depth', () => {
    const a = { props: { a: 1, b: 2 }, responsive: { mobile: { x: 1, y: 2 } } };
    const b = { responsive: { mobile: { y: 2, x: 1 } }, props: { b: 2, a: 1 } };
    expect(structurallyEqual(a, b)).toBe(true);
  });

  it('rule 1 — this is exactly the Craft.js craft.props-merge reorder that must never read as a real edit', () => {
    // Simulates Craft.js's `{...defaults, ...supplied}` merge reordering a node's own prop keys without
    // changing any value — the Phase 8D.2/8D.3 false-dirty-state bug this module exists to prevent.
    const beforeMerge = { text: 'Hi', level: 2, align: 'left' };
    const afterCraftMerge = { align: 'left', level: 2, text: 'Hi' };
    expect(structurallyEqual(beforeMerge, afterCraftMerge)).toBe(true);
  });

  it('rule 2 — array/child order is always meaningful and is never sorted away', () => {
    const a = doc({ id: 'root', type: 'container', props: {}, children: [
      { id: 'x', type: 'text', props: { text: 'X' } },
      { id: 'y', type: 'text', props: { text: 'Y' } },
    ] });
    const reordered = doc({ id: 'root', type: 'container', props: {}, children: [
      { id: 'y', type: 'text', props: { text: 'Y' } },
      { id: 'x', type: 'text', props: { text: 'X' } },
    ] });
    expect(structurallyEqual(a, reordered)).toBe(false);
  });

  it('rule 2 — a step container reordering its own children is a real difference (step content order is rendering order)', () => {
    const a = doc({ id: 'root', type: 'container', props: {}, children: [
      { id: 's1', type: 'step', props: {}, children: [
        { id: 'h', type: 'heading', props: { text: 'H', level: 1 } },
        { id: 'b', type: 'button', props: { label: 'Next', action: { type: 'next_step' } } },
      ] },
    ] });
    const swapped = doc({ id: 'root', type: 'container', props: {}, children: [
      { id: 's1', type: 'step', props: {}, children: [
        { id: 'b', type: 'button', props: { label: 'Next', action: { type: 'next_step' } } },
        { id: 'h', type: 'heading', props: { text: 'H', level: 1 } },
      ] },
    ] });
    expect(structurallyEqual(a, swapped)).toBe(false);
  });

  it('rule 4 — an unknown property is preserved exactly, never stripped, by stableStringify', () => {
    const withExtra = { text: 'Hi', level: 1, aFutureFieldThisEditorDoesNotKnowAbout: { nested: true } };
    const roundTripped = JSON.parse(stableStringify(withExtra));
    expect(roundTripped.aFutureFieldThisEditorDoesNotKnowAbout).toEqual({ nested: true });
  });

  it('rule 4 — two documents differing only in an unknown property are correctly reported as different, not silently equal', () => {
    const a = { text: 'Hi', aFutureField: 1 };
    const b = { text: 'Hi', aFutureField: 2 };
    expect(structurallyEqual(a, b)).toBe(false);
  });

  it('is a genuine structural diff, not a textual one: whitespace-insensitive, value-sensitive', () => {
    expect(structurallyEqual({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true);
    expect(structurallyEqual({ a: 1, b: 2 }, { a: 1, b: 3 })).toBe(false);
  });
});

describe('popup document normalization contract: schemaVersion is never implicitly upgraded (rule 7)', () => {
  it('craftNodesToPopupDocument defaults to the current POPUP_SCHEMA_VERSION only when no version is given', () => {
    const d = doc({ id: 'root', type: 'container', props: {} });
    const craft = popupDocumentToCraftNodes(d);
    const out = craftNodesToPopupDocument(craft); // no explicit second argument
    expect(out.schemaVersion).toBe('popup-v1');
  });

  it('an explicitly-passed schemaVersion always wins over the default, so an opened document keeps its own version on save', () => {
    const d = doc({ id: 'root', type: 'container', props: {} });
    const craft = popupDocumentToCraftNodes(d);
    // A hypothetical older/different version string, as PopupEditorShell.tsx threads the *opened*
    // document's own schemaVersion through explicitly rather than relying on the default.
    const out = craftNodesToPopupDocument(craft, 'popup-v0-hypothetical-legacy');
    expect(out.schemaVersion).toBe('popup-v0-hypothetical-legacy');
  });
});
