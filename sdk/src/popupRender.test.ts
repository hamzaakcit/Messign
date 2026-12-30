// @vitest-environment jsdom
import { collectResponsiveCss, renderNode, type RenderContext } from './popupRender.js';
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

describe('form submitAction (migration 162 companion: previously ignored by the renderer)', () => {
  it('dispatches onAction with the form node\'s submitAction on submit, and never performs a real HTTP submission', () => {
    const calls: Array<{ action: Record<string, unknown>; node: PopupNode }> = [];
    const formNode = node({ type: 'form', props: { submitAction: { type: 'open_url', url: 'https://example.com' } } });
    const formCtx: RenderContext = { onAction: (action, n) => calls.push({ action, node: n }) };
    const el = renderNode(formNode, formCtx) as HTMLFormElement;
    const event = new Event('submit', { cancelable: true, bubbles: true });
    el.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true); // this.preventDefault() is unconditional, regardless of submitAction
    expect(calls).toEqual([{ action: { type: 'open_url', url: 'https://example.com' }, node: formNode }]);
  });
  it('for submit_form, passes the form node, action, and nothing else when the form has no fields', () => {
    const calls: Array<{ action: Record<string, unknown>; n: PopupNode; fields: unknown }> = [];
    const formNode = node({ type: 'form', props: { submitAction: { type: 'submit_form' } } });
    const formCtx: RenderContext = { onAction: (action, n, fields) => calls.push({ action, n, fields }) };
    const el = renderNode(formNode, formCtx) as HTMLFormElement;
    el.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(calls).toEqual([{ action: { type: 'submit_form' }, n: formNode, fields: {} }]);
  });
  it('does not call onAction, and does not throw, when submitAction is missing or malformed', () => {
    const calls: unknown[] = [];
    const formCtx: RenderContext = { onAction: () => calls.push(1) };
    const el = renderNode(node({ type: 'form', props: {} }), formCtx) as HTMLFormElement;
    expect(() => el.dispatchEvent(new Event('submit', { cancelable: true }))).not.toThrow();
    expect(calls).toEqual([]);
  });
});

describe('Phase 8H: submit_form collects the real DOM field values (never the design document)', () => {
  it('collects a text/email/phone field by its name, trimmed, only when non-empty, plus a checkbox\'s checked state', () => {
    const formNode = node({
      type: 'form',
      props: { submitAction: { type: 'submit_form' } },
      children: [
        node({ type: 'email_field', props: { name: 'email', label: 'Email' } }),
        node({ type: 'input_field', props: { name: 'first_name', label: 'First name' } }),
        node({ type: 'input_field', props: { name: 'notes', label: 'Notes' } }),
        node({ type: 'checkbox', props: { name: 'subscribe', label: 'Subscribe' } }),
        node({ type: 'consent_checkbox', props: { category: 'website_marketing', label: 'OK' } }),
      ],
    });
    const calls: Array<{ fields?: Record<string, string | boolean> }> = [];
    const formCtx: RenderContext = { onAction: (_a, _n, fields) => calls.push({ fields }) };
    const el = renderNode(formNode, formCtx) as HTMLFormElement;
    (el.querySelector('input[name="email"]') as HTMLInputElement).value = '  shopper@example.com  ';
    (el.querySelector('input[name="first_name"]') as HTMLInputElement).value = 'Ada';
    // "notes" left blank on purpose - an untouched optional field must not become an empty-string answer.
    (el.querySelector('input[name="subscribe"]') as HTMLInputElement).checked = true;
    (el.querySelector('input[name="consent_website_marketing"]') as HTMLInputElement).checked = false;
    el.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(calls).toEqual([{ fields: { email: 'shopper@example.com', first_name: 'Ada', subscribe: true, consent_website_marketing: false } }]);
  });
  it('passes undefined fields for a non-submit_form action, even from inside a form', () => {
    const formNode = node({
      type: 'form',
      props: { submitAction: { type: 'close' } },
      children: [node({ type: 'input_field', props: { name: 'first_name' } })],
    });
    const calls: Array<{ fields?: Record<string, string | boolean> }> = [];
    const formCtx: RenderContext = { onAction: (_a, _n, fields) => calls.push({ fields }) };
    const el = renderNode(formNode, formCtx) as HTMLFormElement;
    el.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(calls).toEqual([{ fields: undefined }]);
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

describe('collectResponsiveCss (Phase 8D.5B: production rendering of responsive overrides)', () => {
  it('emits nothing for a node with no responsive block', () => {
    expect(collectResponsiveCss(node({ type: 'text', props: { text: 'hi' } }))).toBe('');
  });
  it('emits nothing for an empty tablet/mobile override object', () => {
    expect(collectResponsiveCss(node({ type: 'text', props: {}, responsive: { tablet: {}, mobile: {} } }))).toBe('');
  });
  it('targets the node\'s own #ms-n-<id> selector, matching renderNode\'s id convention', () => {
    const css = collectResponsiveCss(node({ id: 'heading-abc123', type: 'heading', props: {}, responsive: { mobile: { hidden: true } } }));
    expect(css).toContain('#ms-n-heading-abc123');
  });
  it('8D.7: un-hides at mobile with an explicit hidden:false, overriding a wider hidden:true (same source-order win as any other field)', () => {
    const css = collectResponsiveCss(node({ type: 'text', props: {}, responsive: { tablet: { hidden: true }, mobile: { hidden: false } } }));
    const tabletIdx = css.indexOf('@media (max-width: 768px)');
    const mobileIdx = css.indexOf('@media (max-width: 480px)');
    expect(css).toContain('display: none !important;'); // tablet's hide, still present (matches 480-768px alone)
    expect(css).toContain('display: block !important;'); // mobile's explicit un-hide, wins at <480px by source order
    expect(mobileIdx).toBeGreaterThan(tabletIdx);
  });
  it('8D.7: un-hiding a columns container restores display:grid, not plain block, so its layout survives', () => {
    const css = collectResponsiveCss(node({ type: 'columns', props: { count: 2 }, responsive: { tablet: { hidden: true }, mobile: { hidden: false } } }));
    expect(css).toContain('display: grid !important;');
  });
  it('wraps tablet overrides in a tablet-width media query, mobile overrides in a narrower one, tablet first', () => {
    const css = collectResponsiveCss(node({ type: 'text', props: {}, responsive: { tablet: { align: 'center' }, mobile: { align: 'left' } } }));
    const tabletIdx = css.indexOf('@media (max-width: 768px)');
    const mobileIdx = css.indexOf('@media (max-width: 480px)');
    expect(tabletIdx).toBeGreaterThanOrEqual(0);
    expect(mobileIdx).toBeGreaterThan(tabletIdx); // source order: mobile declared after tablet, so it wins when both match
    expect(css).toContain('text-align: center !important;');
    expect(css).toContain('text-align: left !important;');
  });
  it('uses !important so the override beats applyBaseStyle\'s own inline align/padding', () => {
    const css = collectResponsiveCss(node({ type: 'container', props: { padding: 20 }, responsive: { mobile: { padding: 4 } } }));
    expect(css).toContain('padding: 4px !important;');
  });
  it('clamps fontSize and widthPercent to sane bounds, mirroring applyBaseStyle\'s own clamping', () => {
    const css = collectResponsiveCss(node({ type: 'heading', props: {}, responsive: { mobile: { fontSize: 9999, widthPercent: 500 } } }));
    expect(css).toContain('font-size: 96px !important;');
    expect(css).toContain('width: 100% !important;');
  });
  it('ignores a malformed override value instead of emitting invalid CSS', () => {
    const css = collectResponsiveCss(node({ type: 'text', props: {}, responsive: { mobile: { align: 'justify', fontSize: 'big' } } as unknown as PopupNode['responsive'] }));
    expect(css).toBe('');
  });
  it('walks the whole subtree, including nodes nested several levels deep', () => {
    const leaf: PopupNode = { id: 'leaf-1', type: 'text', props: {}, responsive: { mobile: { hidden: true } }, children: [] };
    const inner: PopupNode = { id: 'inner-1', type: 'container', props: {}, children: [leaf] };
    const root: PopupNode = { id: 'root-1', type: 'container', props: {}, children: [inner] };
    expect(collectResponsiveCss(root)).toContain('#ms-n-leaf-1');
  });
  it('strips characters outside the schema\'s id charset before building the selector, defensively', () => {
    const css = collectResponsiveCss(node({ id: 'ok-id"}</style><script>', type: 'text', props: {}, responsive: { mobile: { hidden: true } } }));
    expect(css).not.toContain('<script>');
    expect(css).toContain('#ms-n-ok-id');
  });
});

describe('countdown', () => {
  it('counts days in the language of the page', () => {
    const endsAt = new Date(Date.now() + 3 * 86_400_000 + 60_000).toISOString();
    const words = (lang: string): string | null => {
      document.documentElement.lang = lang;
      return renderNode(node({ type: 'countdown', props: { endsAt, expiredBehavior: 'hide' } }), ctx).textContent;
    };
    expect(words('tr-TR')).toMatch(/^3 gün 00:0\d:\d\d$/);
    expect(words('en')).toMatch(/^3d 00:0\d:\d\d$/);
    document.documentElement.lang = '';
  });
});

describe('an image without a picture (PX-19)', () => {
  it('takes no room and shows no broken picture', () => {
    const el = renderNode(node({ type: 'image', props: { src: '', alt: 'Shoes' } }), ctx);
    expect(el.tagName).toBe('SPAN');
    expect(el.style.display).toBe('none');
    expect(renderNode(node({ type: 'image', props: { src: '/a.png', alt: 'Shoes' } }), ctx).tagName).toBe('IMG');
  });
});
