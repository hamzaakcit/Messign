import { describe, expect, it, vi } from 'vitest';

process.env.DATABASE_URL ??= 'postgresql://unused@127.0.0.1:1/unused';
const { parseColor, proposeBrandLook } = await import('../../engage/website/brandReader.js');
const { applyBrandLook, asBrandLook } = await import('../../engage/website/brandLook.js');
const { fetchPinned } = await import('../../engage/website/filePin.js');
const { listPopupTemplates } = await import('../../engage/website/popupTemplates.js');
const { validatePopupDesign } = await import('../../engage/website/popupSchema.js');
const { buildDesign, buildPopupPrompt } = await import('../../engage/website/popupAiDraft.js');

const BASE = 'https://www.shop.com/';
const LOOK = asBrandLook({
  background: '#FFF8F0', text: '#222222', accent: '#ff8000', button: '#c8102e', buttonText: '#ffffff', corners: 'round', font: 'elegant',
  logoUrl: 'https://cdn.shop.com/logo.png', iconUrl: null,
})!;

describe('reading a look from a page', () => {
  it('takes colours, font, corners, logo and icon from the page and its styles', () => {
    const r = proposeBrandLook(`<!doctype html><html><head>
      <link rel="icon" href="/fav-32.png" sizes="32x32"><link rel="apple-touch-icon" href="/touch.png"><link rel=icon sizes=192x192 href=/icon-192.png>
      <style>:root{--primary-color: 200 16 46; --page:#fff8f0}</style></head>
      <body><img class="payment" src="/visa-logo.png"><img alt="Shop logo" src="//cdn.shop.com/img/a.png?x=1&amp;y=2"></body></html>`,
    [`@media screen{body{background:var(--page);color:#222;font-family:"Playfair Display",serif}}
      .btn-primary{background-color:rgb(var(--primary-color));color:#fff;border-radius:24px}.btn-primary:hover{background:#00ff00}
      .share-facebook{background:#1877f2}.share-facebook-btn{background:#1877f2}`], BASE);
    expect(r).toEqual({
      look: { background: '#fff8f0', text: '#222222', accent: '#c8102e', button: '#c8102e', buttonText: '#ffffff', corners: 'round', font: 'elegant',
        logoUrl: 'https://cdn.shop.com/img/a.png?x=1&y=2', iconUrl: 'https://www.shop.com/icon-192.png' },
      found: { colors: true, font: true, logo: true },
    });
  });

  it('says so when a page tells nothing, and the look can still be saved', () => {
    const r = proposeBrandLook('<div id="root"></div>', [], BASE);
    expect(r.found).toEqual({ colors: false, font: false, logo: false });
    expect(asBrandLook(r.look)).toEqual(r.look);
  });

  it('does not take the colour of a style library over the shop\'s own', () => {
    const r = proposeBrandLook('', ['.btn-primary{background:#0d6efd}.btn-primary{background:#0d6efd}.add-to-cart{background:#e4002b}'], BASE);
    expect(r.look.button).toBe('#e4002b');
  });

  it('keeps only https pictures', () => {
    const r = proposeBrandLook('<img alt="logo" src="javascript:alert(1)"><img alt=logo src="data:image/png;base64,AA"><link rel=apple-touch-icon href="http://shop.com/a.png">', [], BASE);
    expect(r.look).toMatchObject({ logoUrl: null, iconUrl: null });
  });

  it.each([['#FFF', '#ffffff'], ['#ff800080', null], ['rgb(255 128 0 / 100%)', '#ff8000'], ['rgba(0,0,0,.2)', null], ['hsl(0, 100%, 50%)', '#ff0000'], ['white', '#ffffff'], ['none', null]])('reads the colour %s', (css, hex) => {
    expect(parseColor(css)).toBe(hex);
  });

  it('stays quick with a page made to be slow', () => {
    const start = Date.now();
    proposeBrandLook('<'.repeat(300_000) + '<img '.repeat(100_000) + '<style>'.repeat(50_000), ['{'.repeat(700_000), 'a{b:'.repeat(200_000), '--a:var(--a);'.repeat(50_000) + '}', '}'.repeat(700_000), 'body{color:var(--b)}:root{--b:var(--b)}'], BASE);
    expect(Date.now() - start).toBeLessThan(3000);
  });
});

describe('fetching a page', () => {
  const opts = { maxBytes: 1000, accept: 'text/html' };
  it.each([
    'http://shop.com/', 'https://127.0.0.1/', 'https://[::1]/', 'https://shop.com:8443/', 'https://user:pw@shop.com/', 'file:///etc/passwd', 'nonsense',
  ])('refuses %s without looking it up', async (url) => {
    const resolver = { resolve4: vi.fn(async () => ['93.184.216.34']), resolve6: vi.fn(async () => []) };
    expect(await fetchPinned(url, { ...opts, resolver })).toEqual({ error: 'origin_invalid' });
    expect(resolver.resolve4).not.toHaveBeenCalled();
  });
  it.each([['10.0.0.5'], ['169.254.169.254'], ['127.0.0.1']])('refuses a name that points to %s', async (ip) => {
    const resolver = { resolve4: async () => ['93.184.216.34', ip], resolve6: async () => [] };
    expect(await fetchPinned('https://shop.com/', { ...opts, resolver })).toEqual({ error: 'blocked_address' });
  });
});

describe('using a saved look', () => {
  it('refuses anything that is not a complete look', () => {
    expect(asBrandLook({ ...LOOK, accent: 'red' })).toBeNull();
    expect(asBrandLook({ ...LOOK, logoUrl: 'http://shop.com/a.png' })).toBeNull();
    expect(asBrandLook({ ...LOOK, css: 'body{}' })).toBeNull();
    expect(asBrandLook(null)).toBeNull();
  });

  it('dresses every template, and each stays a valid design', () => {
    for (const template of listPopupTemplates()) {
      const dressed = applyBrandLook(template.document, LOOK);
      expect(validatePopupDesign(dressed).ok, template.id).toBe(true);
      expect(dressed.root.props).toMatchObject({ background: '#fff8f0', color: '#222222', borderRadius: 24, font: 'elegant' });
      expect(JSON.stringify(dressed)).not.toContain('undefined');
    }
    const plain = listPopupTemplates()[0]!.document;
    const before = JSON.stringify(plain);
    applyBrandLook(plain, LOOK);
    expect(JSON.stringify(plain)).toBe(before);
  });

  it('changes main buttons only, and keeps what a component says about itself', () => {
    const button = (id: string, props: object) => ({ id, type: 'button', props: { label: id, action: { type: 'close' }, ...props } });
    const root = applyBrandLook({ schemaVersion: 1, root: { id: 'root', type: 'container', props: { font: 'condensed' }, children: [button('a', {}), button('b', { style: 'link' }), button('c', { background: '#111111' })] } } as never, LOOK).root as unknown as { props: object; children: Array<{ props: Record<string, unknown> }> };
    expect(root.props).toMatchObject({ font: 'condensed', background: '#fff8f0' });
    expect(root.children.map((c) => c.props.background)).toEqual(['#c8102e', undefined, '#111111']);
  });

  const idea = { name: 'x', format: 'centered_modal', trigger: 'delay', heading: 'Merhaba', text: '', button: 'Tamam', fields: [], coupon: '', success: '', look: null } as never;
  it('the AI draft uses it with the logo, unless the brief asked for another look', () => {
    const own = JSON.stringify(buildDesign(idea, 'tr', null, null, LOOK));
    expect(own).toContain('"background":"#fff8f0"');
    expect(own).toContain(LOOK.logoUrl);
    const other = JSON.stringify(buildDesign({ ...(idea as object), look: { background: '#000000', text: '#ffffff', button: '#ffffff', button_text: '#000000', corners: 'square', font: 'modern' } } as never, 'tr', null, null, LOOK));
    expect(other).toContain('"background":"#000000"');
    expect(other).not.toContain(LOOK.logoUrl);
  });

  it('the model is told that there is a look, never what it is', () => {
    const plain = buildPopupPrompt({ language: 'tr', brief: 'Yaz indirimi' });
    const branded = buildPopupPrompt({ language: 'tr', brief: 'Yaz indirimi', hasBrandLook: true });
    expect(plain.system).toContain('choose one that fits');
    expect(branded.system).not.toContain('choose one that fits');
    expect(branded.system).toContain('return "look": null');
  });
});
