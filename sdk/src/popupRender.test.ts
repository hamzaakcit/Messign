// @vitest-environment jsdom
import { renderNode, type RenderContext } from './popupRender.js';
import type { PopupNode } from './popupSchema.js';

/**
 * Direct unit coverage for the renderer's pure DOM-building functions — previously exercised only
 * indirectly through `popup.test.ts`'s full built-runtime fixtures. Added alongside the Phase 8D.3
 * `button.style` fix: that property existed in the server's zod schema (popupSchema.ts) but nothing in
 * the SDK renderer applied it, which is exactly the "editable but invisible in production" gap the
 * editor's property registry must not reproduce.
 */

const ctx: RenderContext = { onAction: () => {} };

function node(partial: Partial<PopupNode> & { type: PopupNode['type']; props: Record<string, unknown> }): PopupNode {
  return { id: 'n1', children: [], ...partial } as PopupNode;
}

describe('renderButton style variants', () => {
  it('adds no modifier class for the default/primary style, so pre-existing campaigns render unchanged', () => {
    const el = renderNode(node({ type: 'button', props: { label: 'Go' } }), ctx);
    expect(el.className.split(' ')).not.toContain('ms-style-secondary');
    expect(el.className.split(' ')).not.toContain('ms-style-link');
  });
  it('adds no modifier class when style is explicitly "primary"', () => {
    const el = renderNode(node({ type: 'button', props: { label: 'Go', style: 'primary' } }), ctx);
    expect(el.className).not.toMatch(/ms-style-/);
  });
  it('adds ms-style-secondary for the secondary variant', () => {
    const el = renderNode(node({ type: 'button', props: { label: 'Go', style: 'secondary' } }), ctx);
    expect(el.classList.contains('ms-style-secondary')).toBe(true);
  });
  it('adds ms-style-link for the link variant', () => {
    const el = renderNode(node({ type: 'button', props: { label: 'Go', style: 'link' } }), ctx);
    expect(el.classList.contains('ms-style-link')).toBe(true);
  });
});

describe('applyBaseStyle (shared align/color/background/borderRadius/padding)', () => {
  it('applies a valid alignment, hex color and background to any node type', () => {
    const el = renderNode(node({ type: 'heading', props: { text: 'Hi', align: 'center', color: '#ff0000', background: '#00ff00' } }), ctx);
    expect(el.style.textAlign).toBe('center');
    expect(el.style.color).toBe('rgb(255, 0, 0)');
    expect(el.style.backgroundColor).toBe('rgb(0, 255, 0)');
  });
  it('ignores an invalid alignment or malformed hex color rather than applying it', () => {
    const el = renderNode(node({ type: 'text', props: { text: 'Hi', align: 'justify', color: 'red' } }), ctx);
    expect(el.style.textAlign).toBe('');
    expect(el.style.color).toBe('');
  });
  it('clamps borderRadius and padding to their schema maximums', () => {
    const el = renderNode(node({ type: 'container', props: { borderRadius: 9999, padding: -5 } }), ctx);
    expect(el.style.borderRadius).toBe('64px');
    expect(el.style.padding).toBe('0px');
  });
});
