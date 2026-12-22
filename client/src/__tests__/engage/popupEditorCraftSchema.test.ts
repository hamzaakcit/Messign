import { describe, expect, it } from 'vitest';
import {
  CRAFT_ROOT_ID, craftNodesToPopupDocument, popupDocumentToCraftNodes,
  type CraftSerializedNodes,
} from '../../engage/popupEditor/craftSchema.js';
import { parsePopupDesignDocument } from '../../../../sdk/src/popupSchema.js';
import type { PopupDesignDocument, PopupNode } from '../../../../sdk/src/popupSchema.js';
import { validatePopupDesign } from '../../../../server/src/engage/website/popupSchema.js';
import { LIBRARY_ITEMS } from '../../engage/popupEditor/componentLibrary.js';

/**
 * Phase 8D.1: the bidirectional adapter is deterministic and lossless for every PopupNode type the
 * schema currently defines (an 18-type audit, not the "17" figure some prose uses loosely — see the
 * completion report) — a round trip must produce a document the server's own `validatePopupDesign`
 * (same module the admin API calls before every save) still accepts.
 */

function doc(root: PopupNode): PopupDesignDocument {
  return { schemaVersion: 'popup-v1', root };
}

function roundTrip(input: PopupDesignDocument): PopupDesignDocument {
  const craft = popupDocumentToCraftNodes(input);
  return craftNodesToPopupDocument(craft);
}

/** Schema parity (phase8-popups-plan.md §3): the SDK's lightweight parser and the server's strict zod
 * schema are two independently maintained copies of the same contract (8C's deliberate bundle-size
 * tradeoff — see ADR-028). This asserts they still agree, rather than trusting either one alone. */
function assertBothValidatorsAccept(d: PopupDesignDocument): void {
  expect(parsePopupDesignDocument(d), 'SDK parser rejected a document the adapter produced').not.toBeNull();
  expect(validatePopupDesign(d).ok, 'server zod schema rejected a document the adapter produced').toBe(true);
}

describe('PopupNode <-> Craft.js adapter', () => {
  it('round-trips the empty root container', () => {
    const d = doc({ id: 'root', type: 'container', props: {} });
    expect(roundTrip(d)).toEqual(d);
  });

  it('round-trips every leaf component type with representative props', () => {
    const leaves: PopupNode[] = [
      { id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } },
      { id: 't1', type: 'text', props: { text: 'Body copy' } },
      { id: 'i1', type: 'image', props: { src: 'https://example.com/a.jpg', alt: 'x' } },
      { id: 'b1', type: 'button', props: { label: 'Go', action: { type: 'open_url', url: 'https://example.com' } } },
      { id: 'in1', type: 'input_field', props: { name: 'full_name', label: 'Name' } },
      { id: 'e1', type: 'email_field', props: { name: 'email', label: 'Email', required: true } },
      { id: 'p1', type: 'phone_field', props: { name: 'phone', label: 'Phone' } },
      { id: 'c1', type: 'checkbox', props: { name: 'opt', label: 'Opt in' } },
      { id: 'd1', type: 'divider', props: {} },
      { id: 'sp1', type: 'spacer', props: { height: 24 } },
      { id: 'cd1', type: 'countdown', props: { endsAt: '2099-01-01T00:00:00.000Z', expiredBehavior: 'hide' } },
      { id: 'co1', type: 'coupon_code', props: { code: 'SAVE10' } },
      { id: 'cl1', type: 'close_button', props: {} },
      { id: 'cc1', type: 'consent_checkbox', props: { category: 'website_marketing', label: 'I agree' } },
    ];
    const d = doc({ id: 'root', type: 'container', props: {}, children: leaves });
    const out = roundTrip(d);
    expect(out).toEqual(d);
    assertBothValidatorsAccept(out);
  });

  it('round-trips nested containers: columns, form and step', () => {
    const d = doc({
      id: 'root', type: 'container', props: {},
      children: [
        { id: 'cols', type: 'columns', props: { count: 2 }, children: [
          { id: 'ca', type: 'text', props: { text: 'A' } },
          { id: 'cb', type: 'text', props: { text: 'B' } },
        ] },
        { id: 'f1', type: 'form', props: { submitAction: { type: 'submit_form' } }, children: [
          { id: 'fe', type: 'email_field', props: { name: 'email', label: 'Email' } },
        ] },
        { id: 's1', type: 'step', props: { title: 'One' }, children: [
          { id: 'sb', type: 'button', props: { label: 'Next', action: { type: 'next_step' } } },
        ] },
        { id: 's2', type: 'step', props: { title: 'Two' }, children: [
          { id: 'sp2', type: 'button', props: { label: 'Back', action: { type: 'previous_step' } } },
        ] },
      ],
    });
    const out = roundTrip(d);
    expect(out).toEqual(d);
    assertBothValidatorsAccept(out);
  });

  it('preserves responsive overrides through the round trip', () => {
    const d = doc({
      id: 'root', type: 'container', props: {},
      children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 2 }, responsive: { mobile: { fontSize: 18, hidden: false } } }],
    });
    expect(roundTrip(d)).toEqual(d);
  });

  it('keeps the schema id as the Craft.js node key for every non-root node (stable identifiers)', () => {
    const d = doc({ id: 'root', type: 'container', props: {}, children: [{ id: 'my-custom-id-7', type: 'text', props: { text: 'x' } }] });
    const craft = popupDocumentToCraftNodes(d);
    expect(Object.keys(craft).sort()).toEqual([CRAFT_ROOT_ID, 'my-custom-id-7'].sort());
    expect(craft[CRAFT_ROOT_ID]!.nodes).toEqual(['my-custom-id-7']);
  });

  it('preserves a non-conventional root id across the round trip', () => {
    const d = doc({ id: 'not-called-root', type: 'container', props: {} });
    const craft = popupDocumentToCraftNodes(d);
    expect(craft[CRAFT_ROOT_ID]!.custom.msId).toBe('not-called-root');
    expect(roundTrip(d)).toEqual(d);
  });

  it('is deterministic: converting the same document twice produces identical Craft.js trees', () => {
    const d = doc({ id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }] });
    expect(popupDocumentToCraftNodes(d)).toEqual(popupDocumentToCraftNodes(d));
  });

  it('round-trips a type this editor does not have a component for, via custom.msType (forward compatibility)', () => {
    const craft: CraftSerializedNodes = {
      [CRAFT_ROOT_ID]: {
        type: { resolvedName: 'unknown' }, isCanvas: true, props: {}, displayName: 'future_widget',
        custom: { msId: 'root', msType: 'future_widget' }, hidden: false, nodes: [], linkedNodes: {}, parent: null,
      },
    };
    const out = craftNodesToPopupDocument(craft);
    expect(out.root.type).toBe('future_widget');
  });

  it('marks a type outside the resolver map with the unknown resolvedName, never inventing a resolver for it', () => {
    const d = doc({ id: 'root', type: 'container', props: {}, children: [{ id: 'x1', type: 'brand_new_widget', props: {} }] });
    const craft = popupDocumentToCraftNodes(d);
    expect(craft.x1!.type.resolvedName).toBe('unknown');
    expect(craft.x1!.custom.msType).toBe('brand_new_widget');
  });

  it('treats an explicit empty children array and an absent children field as the same state after round-tripping', () => {
    const withEmpty = doc({ id: 'root', type: 'container', props: {}, children: [] });
    const withoutField = doc({ id: 'root', type: 'container', props: {} });
    expect(roundTrip(withEmpty)).toEqual(roundTrip(withoutField));
  });

  it('throws a clear error rather than silently dropping content when a referenced node is missing', () => {
    const broken: CraftSerializedNodes = {
      [CRAFT_ROOT_ID]: { type: { resolvedName: 'container' }, isCanvas: true, props: {}, displayName: 'Container', custom: { msId: 'root', msType: 'container' }, hidden: false, nodes: ['ghost'], linkedNodes: {}, parent: null },
    };
    expect(() => craftNodesToPopupDocument(broken)).toThrow(/ghost/);
  });
});

describe('custom layer name (Phase 8D.4A): round-trips through custom.msName, never through props', () => {
  it('preserves a custom name on a leaf and on a container through the round trip', () => {
    const d = doc({
      id: 'root', type: 'container', props: {}, name: 'My popup',
      children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 }, name: 'Hero headline' }],
    });
    const out = roundTrip(d);
    expect(out).toEqual(d);
    assertBothValidatorsAccept(out);
  });

  it('treats an absent name the same before and after the round trip (no name key appears from nowhere)', () => {
    const d = doc({ id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'text', props: { text: 'x' } }] });
    const out = roundTrip(d);
    expect(out).toEqual(d);
    expect(out.root.children?.[0]).not.toHaveProperty('name');
  });

  it('stores the name in custom.msName, never in props (so it can never leak into a component\'s render props)', () => {
    const d = doc({ id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 }, name: 'Hero headline' }] });
    const craft = popupDocumentToCraftNodes(d);
    expect(craft.h1!.custom.msName).toBe('Hero headline');
    expect(craft.h1!.props).not.toHaveProperty('name');
  });

  it('lets a rename round-trip independent of the node\'s own schema id (renaming never touches structural references)', () => {
    const before = doc({ id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 }, name: 'Old name' }] });
    const craft = popupDocumentToCraftNodes(before);
    craft.h1!.custom.msName = 'New name';
    const after = craftNodesToPopupDocument(craft);
    expect(after.root.children?.[0]).toMatchObject({ id: 'h1', name: 'New name' });
  });
});

describe('schema parity: the SDK parser and the server zod schema agree', () => {
  const valid = doc({ id: 'root', type: 'container', props: {}, children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }] });
  const invalidCases: Array<[string, unknown]> = [
    ['a javascript: URL on a button action', doc({ id: 'root', type: 'container', props: {}, children: [{ id: 'b1', type: 'button', props: { label: 'Go', action: { type: 'open_url', url: 'javascript:alert(1)' } } }] })],
    ['an unknown node type at the root', { schemaVersion: 'popup-v1', root: { id: 'root', type: 'html', props: {} } }],
    ['a wrong schema version', { schemaVersion: 'popup-v2', root: { id: 'root', type: 'container', props: {} } }],
  ];

  it('both accept the same valid document', () => {
    expect(parsePopupDesignDocument(valid)).not.toBeNull();
    expect(validatePopupDesign(valid).ok).toBe(true);
  });

  it.each(invalidCases)('both reject: %s', (_label, bad) => {
    expect(parsePopupDesignDocument(bad)).toBeNull();
    expect(validatePopupDesign(bad).ok).toBe(false);
  });
});

/**
 * 8D.6C regression: clicking a leaf type's toolbox entry (`ComponentLibraryPanel`'s `insertComponent`,
 * `componentLibrary.ts`'s own `LIBRARY_ITEMS[].defaultProps`) must produce a node the server's own schema
 * already accepts, with no edit required first — real-browser verification of the asset picker caught
 * exactly this failing for `image` (`defaultProps: { alt: '' }` had no `src` key at all, and the server's
 * `imageProps` requires one; `insertComponent` then produced a document autosave immediately rejected,
 * every ~2s, until the user picked an asset). Fixed by giving `image` an explicit `src: ''` default (both
 * here and in `craftComponents.tsx`'s `ImageComponent.craft.props`, Craft.js's own mount-time default path)
 * and widening `popupSchema.ts`'s `imageSrc` to accept `''` as "no image chosen yet" — `popupRender.ts`'s
 * `renderImage` already treats an empty/unsafe src as "no `src` attribute", so this was never unsafe to
 * save, only needlessly rejected. This test is the general case: every leaf type's own defaults, alone,
 * must stay schema-valid, so no other entry regresses the same way unnoticed.
 */
describe('component library defaults (Phase 8D.2 + 8D.6C): every leaf type\'s own defaultProps, alone, satisfies the server schema', () => {
  const leaves = LIBRARY_ITEMS.filter((item) => !item.isCanvas);

  it.each(leaves.map((item) => [item.type, item] as const))('%s: defaultProps alone is a schema-valid node', (_type, item) => {
    const d = doc({ id: 'root', type: 'container', props: {}, children: [{ id: 'n1', type: item.type, props: item.defaultProps }] });
    const result = validatePopupDesign(d);
    expect(result.ok, !result.ok ? JSON.stringify(result.errors) : undefined).toBe(true);
  });
});
