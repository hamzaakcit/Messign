import { isSafeHttpUrl, isSafeImageSrc, parsePopupDesignDocument, stripEditorOnlyFields, type PopupNode } from './popupSchema.js';

/**
 * Direct unit coverage for the SDK's own parser — previously only exercised indirectly through
 * `popup.test.ts`'s valid-document fixtures, which is how a missing URL-scheme check (found by the
 * Phase 8D client-side schema-parity tests against the server's zod schema) went unnoticed: nothing here
 * had ever fed it a document designed to be rejected.
 */

function withRoot(children: PopupNode[]) {
  return { schemaVersion: 'popup-v1' as const, root: { id: 'root', type: 'container', props: {}, children } };
}

describe('isSafeHttpUrl / isSafeImageSrc', () => {
  it('accepts http and https', () => {
    expect(isSafeHttpUrl('https://example.com')).toBe(true);
    expect(isSafeHttpUrl('http://example.com')).toBe(true);
  });
  it('rejects javascript:, data: and malformed URLs', () => {
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,x')).toBe(false);
    expect(isSafeHttpUrl('not a url')).toBe(false);
  });
  it('image src also accepts a site-relative path', () => {
    expect(isSafeImageSrc('/assets/x.png')).toBe(true);
    expect(isSafeImageSrc('data:image/png;base64,x')).toBe(false);
  });
});

describe('parsePopupDesignDocument', () => {
  it('accepts a well-formed document', () => {
    expect(parsePopupDesignDocument(withRoot([{ id: 'h1', type: 'heading', props: { text: 'hi' } }]))).not.toBeNull();
  });

  it('rejects a javascript: URL on an open_url button action', () => {
    const doc = withRoot([{ id: 'b1', type: 'button', props: { label: 'Go', action: { type: 'open_url', url: 'javascript:alert(1)' } } }]);
    expect(parsePopupDesignDocument(doc)).toBeNull();
  });

  it('rejects a javascript: URL on a form\'s submitAction, the same field shape reused by a different node type', () => {
    const doc = withRoot([{ id: 'f1', type: 'form', props: { submitAction: { type: 'open_url', url: 'javascript:alert(1)' } } }]);
    expect(parsePopupDesignDocument(doc)).toBeNull();
  });

  it('rejects an unsafe image src', () => {
    expect(parsePopupDesignDocument(withRoot([{ id: 'i1', type: 'image', props: { src: 'data:text/html,x', alt: 'x' } }]))).toBeNull();
  });

  it('accepts an image without a picture, so that it does not hide the rest of the pop-up (PX-19)', () => {
    expect(parsePopupDesignDocument(withRoot([{ id: 'i1', type: 'image', props: { src: '', alt: '' } }]))).not.toBeNull();
    expect(parsePopupDesignDocument(withRoot([{ id: 'i1', type: 'image', props: { src: ' ', alt: '' } }]))).toBeNull();
  });

  it('accepts a non-open_url action untouched (close, next_step, previous_step, submit_form)', () => {
    for (const type of ['close', 'next_step', 'previous_step', 'submit_form']) {
      const doc = withRoot([{ id: 'b1', type: 'button', props: { label: 'Go', action: { type } } }]);
      expect(parsePopupDesignDocument(doc), type).not.toBeNull();
    }
  });

  it('rejects the wrong schema version', () => {
    expect(parsePopupDesignDocument({ schemaVersion: 'popup-v2', root: { id: 'root', type: 'container', props: {} } })).toBeNull();
  });

  it('rejects a non-container root', () => {
    expect(parsePopupDesignDocument({ schemaVersion: 'popup-v1', root: { id: 'root', type: 'text', props: {} } })).toBeNull();
  });

  it('rejects a tree deeper than the cap', () => {
    let node: PopupNode = { id: 'leaf', type: 'text', props: {} };
    for (let i = 0; i < 12; i++) node = { id: `c${i}`, type: 'container', props: {}, children: [node] };
    expect(parsePopupDesignDocument(withRoot([node]))).toBeNull();
  });

  it('rejects more nodes than the cap', () => {
    const many: PopupNode[] = Array.from({ length: 310 }, (_, i) => ({ id: `t${i}`, type: 'text', props: {} }));
    expect(parsePopupDesignDocument(withRoot(many))).toBeNull();
  });
});

describe('custom layer name (Phase 8D.4A, SDK-side parity)', () => {
  it('accepts a bounded custom name — schema parity with the server, even though the public endpoint already strips it before this ever runs in production', () => {
    const doc = withRoot([{ id: 'h1', type: 'heading', props: { text: 'hi' }, name: 'Hero headline' }]);
    expect(parsePopupDesignDocument(doc)).not.toBeNull();
  });

  it('rejects a name over 80 characters, matching the server bound', () => {
    const doc = withRoot([{ id: 'h1', type: 'heading', props: { text: 'hi' }, name: 'x'.repeat(81) }]);
    expect(parsePopupDesignDocument(doc)).toBeNull();
  });

  it('rejects a non-string name', () => {
    const doc = withRoot([{ id: 'h1', type: 'heading', props: { text: 'hi' }, name: { html: '<b>x</b>' } as unknown as string }]);
    expect(parsePopupDesignDocument(doc)).toBeNull();
  });

  it('stripEditorOnlyFields removes `name` from a node and its descendants without touching props', () => {
    const node: PopupNode = {
      id: 'root', type: 'container', props: {}, name: 'My popup',
      children: [{ id: 'h1', type: 'heading', props: { text: 'hi' }, name: 'Headline' }],
    };
    const stripped = stripEditorOnlyFields(node);
    expect(stripped).not.toHaveProperty('name');
    expect(stripped.children?.[0]).not.toHaveProperty('name');
    expect(stripped.children?.[0]?.props).toEqual({ text: 'hi' });
  });
});
