import { describe, expect, it } from 'vitest';
import { emptyPopupDesignDocument, POPUP_ICON_NAMES, stripEditorOnlyFields, validatePopupDesign, type PopupNode } from '../../engage/website/popupSchema.js';

/** Pure unit coverage for the Phase 8B component schema — no database needed. The integration test
 * (engageWebsitePopupCampaigns.integration.test.ts) covers what happens once a document is accepted. */

function withRoot(children: PopupNode[]) {
  return { schemaVersion: 'popup-v1' as const, root: { id: 'root', type: 'container', props: {}, children } };
}
function withRootNode(root: PopupNode) {
  return { schemaVersion: 'popup-v1' as const, root };
}

describe('popup design schema', () => {
  it('accepts the empty default skeleton', () => {
    const result = validatePopupDesign(emptyPopupDesignDocument());
    expect(result.ok).toBe(true);
  });

  it('accepts the empty default skeleton with no `children` key at all (not even `[]`)', () => {
    // Regression test: the editor's adapter (craftSchema.ts) never serializes an empty container's
    // children as `[]`, only omits the key — so every brand-new, never-edited campaign reaches this
    // validator (via the save route) in exactly this shape. `children` used to be required on every
    // container-type branch, which rejected this with "Invalid designDocument: Required" the first time
    // anyone saved an untouched campaign (found via real-browser verification, Phase 8D.2 Checkpoint G).
    expect(emptyPopupDesignDocument().root).not.toHaveProperty('children');
    const result = validatePopupDesign(emptyPopupDesignDocument());
    expect(result.ok).toBe(true);
  });

  it('accepts a container, columns, form and step each with `children` omitted', () => {
    const doc = withRootNode({
      id: 'root', type: 'container', props: {},
      children: [
        { id: 'cols', type: 'columns', props: { count: 2 } } as unknown as PopupNode,
        { id: 'form', type: 'form', props: { submitAction: { type: 'submit_form' } } } as unknown as PopupNode,
        { id: 'step', type: 'step', props: { title: 'Step one' } } as unknown as PopupNode,
      ],
    });
    const result = validatePopupDesign(doc);
    expect(result.ok).toBe(true);
  });

  it('accepts a realistic small document with a heading, text, image, button and form', () => {
    const doc = withRoot([
      { id: 'h1', type: 'heading', props: { text: 'Get 15% off', level: 1 } },
      { id: 't1', type: 'text', props: { text: 'For first-time visitors only.' } },
      { id: 'i1', type: 'image', props: { src: 'https://example.com/cover.jpg', alt: 'Cover' } },
      {
        id: 'f1', type: 'form', props: { submitAction: { type: 'submit_form' } },
        children: [
          { id: 'e1', type: 'email_field', props: { name: 'email', label: 'Email' } },
          { id: 'c1', type: 'consent_checkbox', props: { category: 'website_marketing', label: 'I agree to receive marketing emails' } },
          { id: 'b1', type: 'button', props: { label: 'Claim', action: { type: 'submit_form' } } },
        ],
      },
      { id: 'close1', type: 'close_button', props: {} },
    ]);
    const result = validatePopupDesign(doc);
    expect(result.ok).toBe(true);
  });

  it('rejects an unrecognized component type (closed allow-list, not a sanitizer)', () => {
    const result = validatePopupDesign(withRoot([{ id: 'x', type: 'html', props: { html: '<script>alert(1)</script>' } } as unknown as PopupNode]));
    expect(result.ok).toBe(false);
  });

  it('rejects an unknown prop on an otherwise-valid node (.strict() catches smuggled fields)', () => {
    const doc = withRoot([{ id: 'h1', type: 'heading', props: { text: 'hi', level: 1, onClick: 'alert(1)' } } as unknown as PopupNode]);
    expect(validatePopupDesign(doc).ok).toBe(false);
  });

  it('rejects a javascript: URL on a button action', () => {
    const doc = withRoot([{ id: 'b1', type: 'button', props: { label: 'Go', action: { type: 'open_url', url: 'javascript:alert(1)' } } }]);
    expect(validatePopupDesign(doc).ok).toBe(false);
  });

  it('rejects a data: URL image src', () => {
    const doc = withRoot([{ id: 'i1', type: 'image', props: { src: 'data:text/html,<script>1</script>', alt: 'x' } }]);
    expect(validatePopupDesign(doc).ok).toBe(false);
  });

  it('accepts a site-relative asset path image src', () => {
    const doc = withRoot([{ id: 'i1', type: 'image', props: { src: '/assets/cover.jpg', alt: 'x' } }]);
    expect(validatePopupDesign(doc).ok).toBe(true);
  });

  it('accepts an empty image src (the editor\'s own fresh-Image-block default, before the asset picker commits one — 8D.6C)', () => {
    const doc = withRoot([{ id: 'i1', type: 'image', props: { src: '', alt: '' } }]);
    expect(validatePopupDesign(doc).ok).toBe(true);
  });

  it('rejects an image node with no src key at all (the key must still be present, just not necessarily non-empty)', () => {
    const doc = withRoot([{ id: 'i1', type: 'image', props: { alt: '' } } as unknown as PopupNode]);
    expect(validatePopupDesign(doc).ok).toBe(false);
  });

  it('rejects when the root is not a container', () => {
    const result = validatePopupDesign({ schemaVersion: 'popup-v1', root: { id: 'root', type: 'text', props: { text: 'hi' } } });
    expect(result.ok).toBe(false);
  });

  it('rejects a document declaring an unknown or future schema version', () => {
    const result = validatePopupDesign({ schemaVersion: 'popup-v2', root: emptyPopupDesignDocument().root });
    expect(result.ok).toBe(false);
  });

  it('rejects nesting deeper than the cap', () => {
    let node: PopupNode = { id: 'leaf', type: 'text', props: { text: 'x' } };
    for (let i = 0; i < 12; i++) node = { id: `c${i}`, type: 'container', props: {}, children: [node] };
    const result = validatePopupDesign(withRoot([node]));
    expect(result.ok).toBe(false);
  });

  it('rejects more components than the cap', () => {
    const many: PopupNode[] = Array.from({ length: 310 }, (_, i) => ({ id: `t${i}`, type: 'text', props: { text: 'x' } }));
    const result = validatePopupDesign(withRoot(many));
    expect(result.ok).toBe(false);
  });

  it('rejects a form containing a component that is not form-appropriate', () => {
    const doc = withRoot([{
      id: 'f1', type: 'form', props: { submitAction: { type: 'submit_form' } },
      children: [{ id: 'cd1', type: 'countdown', props: { endsAt: new Date().toISOString(), expiredBehavior: 'hide' } }],
    }]);
    expect(validatePopupDesign(doc).ok).toBe(false);
  });

  it('rejects a consent checkbox naming a category outside the four real ones', () => {
    const doc = withRoot([{ id: 'c1', type: 'consent_checkbox', props: { category: 'marketing_email', label: 'x' } }]);
    expect(validatePopupDesign(doc).ok).toBe(false);
  });

  it('rejects a duplicate-looking but malformed node id', () => {
    const doc = withRoot([{ id: 'Not Valid!', type: 'text', props: { text: 'x' } }]);
    expect(validatePopupDesign(doc).ok).toBe(false);
  });

  it('accepts a multi-step document: step nodes with next_step/previous_step navigation (8C schema extension)', () => {
    const doc = withRoot([
      { id: 's1', type: 'step', props: { title: 'Step 1' }, children: [{ id: 'b1', type: 'button', props: { label: 'Next', action: { type: 'next_step' } } }] },
      { id: 's2', type: 'step', props: { title: 'Step 2' }, children: [{ id: 'b2', type: 'button', props: { label: 'Back', action: { type: 'previous_step' } } }] },
    ]);
    expect(validatePopupDesign(doc).ok).toBe(true);
  });

  it('rejects a step node with an unknown prop', () => {
    const doc = withRoot([{ id: 's1', type: 'step', props: { title: 'x', html: '<b>x</b>' }, children: [] } as unknown as PopupNode]);
    expect(validatePopupDesign(doc).ok).toBe(false);
  });

  it('accepts responsive overrides within the shared style vocabulary', () => {
    const doc = withRoot([{ id: 'h1', type: 'heading', props: { text: 'hi', level: 2 }, responsive: { mobile: { fontSize: 20, hidden: false } } }]);
    expect(validatePopupDesign(doc).ok).toBe(true);
  });

  it('rejects a responsive override carrying an unknown field', () => {
    const doc = withRoot([{ id: 'h1', type: 'heading', props: { text: 'hi', level: 2 }, responsive: { mobile: { html: '<b>x</b>' } } } as unknown as PopupNode]);
    expect(validatePopupDesign(doc).ok).toBe(false);
  });
});

describe('custom layer name (Phase 8D.4A)', () => {
  it('accepts a bounded custom name on both a container and a leaf type', () => {
    const doc = withRoot([
      { id: 'h1', type: 'heading', props: { text: 'Sale', level: 1 }, name: 'Hero headline' },
      {
        id: 'f1', type: 'form', props: { submitAction: { type: 'submit_form' } }, name: 'Lead capture form',
        children: [{ id: 'e1', type: 'email_field', props: { name: 'email', label: 'Email' }, name: 'Email input' }],
      },
    ]);
    expect(validatePopupDesign(doc).ok).toBe(true);
  });

  it('accepts a document with no name fields at all (backward compatible, no migration)', () => {
    const doc = withRoot([{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 } }]);
    expect(validatePopupDesign(doc).ok).toBe(true);
  });

  it('rejects a name longer than 80 characters', () => {
    const doc = withRoot([{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 }, name: 'x'.repeat(81) }]);
    expect(validatePopupDesign(doc).ok).toBe(false);
  });

  it('rejects a name that is not a plain string (never markup, never an object)', () => {
    const doc = withRoot([{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 }, name: { html: '<b>x</b>' } as unknown as string }]);
    expect(validatePopupDesign(doc).ok).toBe(false);
  });

  it('stripEditorOnlyFields removes `name` from a node and every descendant, changing nothing else', () => {
    const node: PopupNode = {
      id: 'root', type: 'container', props: {}, name: 'My popup',
      children: [{ id: 'h1', type: 'heading', props: { text: 'Hi', level: 1 }, name: 'Headline' }],
    };
    const stripped = stripEditorOnlyFields(node);
    expect(stripped).not.toHaveProperty('name');
    expect(stripped.children?.[0]).not.toHaveProperty('name');
    expect(stripped.children?.[0]?.props).toEqual({ text: 'Hi', level: 1 });
    // Stripping must not mutate the input — the caller (publishPopupDraft) still needs the original,
    // unstripped document for the cloned draft row.
    expect(node).toHaveProperty('name', 'My popup');
  });

  it('stripEditorOnlyFields is a no-op (content-wise) on a document that never had a name', () => {
    const node = emptyPopupDesignDocument().root;
    expect(stripEditorOnlyFields(node)).toEqual(node);
  });
});

describe('new components, picture tools and backgrounds (PX-16, ADR-061)', () => {
  const ok = (node: Omit<PopupNode, 'id'>): boolean => validatePopupDesign(withRoot([{ id: 'n1', ...node }])).ok;
  const root = (props: Record<string, unknown>): boolean => validatePopupDesign(withRootNode({ id: 'root', type: 'container', props, children: [] })).ok;

  it('accepts each part filled in, and a rating and a carousel with nothing in them yet', () => {
    expect(ok({ type: 'testimonial', props: {} })).toBe(true);
    expect(ok({ type: 'testimonial', props: { stars: 4.8, quote: 'Hızlı kargo', author: 'A.', source: 'Google', starColor: '#ffaa00', align: 'center' } })).toBe(true);
    expect(ok({ type: 'carousel', props: {} })).toBe(true);
    expect(ok({ type: 'carousel', props: { height: 200, borderRadius: 8 }, children: [{ id: 'p', type: 'image', props: { src: '', alt: '' } }] })).toBe(true);
    expect(ok({ type: 'step_progress', props: { look: 'dots', barColor: '#111111' } })).toBe(true);
    expect(ok({ type: 'corner_badge', props: { text: '%50 indirim', corner: 'right', background: '#111111', color: '#ffffff' } })).toBe(true);
    for (const icon of POPUP_ICON_NAMES) expect(ok({ type: 'icon', props: { icon } })).toBe(true);
    expect(ok({ type: 'image', props: { src: '/a.png', alt: '', shape: 'wide', zoom: 150, focusX: 0, focusY: 100, effect: 'gradient', effectColor: '#000000', effectColorEnd: '#ffffff', effectStrength: 50 } })).toBe(true);
    expect(root({ mediaPicture: 'https://shop.example/a.jpg', mediaVideo: 'https://shop.example/a.mp4', mediaVeil: 40 })).toBe(true);
  });

  it.each([
    ['more than five stars', { type: 'testimonial', props: { stars: 6 } }],
    ['an icon from outside the set', { type: 'icon', props: { icon: 'skull' } }],
    ['a drawing instead of an icon name', { type: 'icon', props: { icon: 'check', path: 'M0 0' } }],
    ['CSS in a picture effect', { type: 'image', props: { src: '/a.png', alt: '', effect: 'blur(4px)' } }],
    ['a zoom that makes the picture smaller', { type: 'image', props: { src: '/a.png', alt: '', zoom: 50 } }],
    ['a badge as long as a sentence', { type: 'corner_badge', props: { text: 'x'.repeat(25) } }],
    ['a carousel that moves by itself', { type: 'carousel', props: { autoplay: true } }],
  ] as Array<[string, Omit<PopupNode, 'id'>]>)('refuses %s', (_name, node) => { expect(ok(node)).toBe(false); });

  it('a carousel holds pictures only', () => {
    const result = validatePopupDesign(withRoot([{ id: 'c', type: 'carousel', props: {}, children: [{ id: 'b', type: 'button', props: { label: 'Go', action: { type: 'close' } } }] }]));
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).toContain('a carousel holds pictures only');
    expect(ok({ type: 'form', props: { submitAction: { type: 'submit_form' } }, children: [{ id: 'c', type: 'carousel', props: {} }] })).toBe(false);
  });

  it.each(['javascript:alert(1)', 'data:text/html,x', 'blob:https://x/1'])('refuses %s behind the pop-up', (address) => {
    expect(root({ mediaVideo: address })).toBe(false);
    expect(root({ mediaPicture: address })).toBe(false);
  });
});
