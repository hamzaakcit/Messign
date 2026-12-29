import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WebsiteSection } from '@/engage/WebsiteView';
import { originFrom, siteSnippet, testBrowserLink } from '@/engage/WebsiteSetup';

/** Adding a website and taking it live. The API is a small in-memory stand-in for the admin routes. */

const ID = '6f1c2c2e-7b1a-4e3a-9c2d-1a2b3c4d5e6f';
const KEY = `msk_abcd1234_${'k'.repeat(43)}`;
const BROWSER = `mbt_${'b'.repeat(43)}`;
const CODE = `msv_${'c'.repeat(43)}`;
const future = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString();
const READ_LOOK = { background: '#fff8f0', text: '#222222', accent: '#ff8000', button: '#c8102e', buttonText: '#ffffff', corners: 'round', font: 'elegant', logoUrl: null, iconUrl: 'https://cdn.shop.com/icon.png' };
const original = globalThis.fetch;

interface Site { [k: string]: unknown; status: string; mode: string; browsers: Array<{ id: string; label: string | null; createdAt: string; revokedAt: string | null }>; verificationExpiresAt: string | null; challengeExpiresAt: string | null; keys: unknown[] }
interface Call { path: string; method: string; body: unknown }
let site: Site | null;
let environment: string | null | undefined;
let calls: Call[];
let override: ((path: string, method: string) => Response | undefined) | null;
let look: unknown;

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
function siteOf(over: Partial<Site> = {}): Site {
  return {
    id: ID, label: 'Shop', origin: 'https://www.shop.com', environment: 'production', mode: 'test', status: 'pending',
    verificationStatus: 'unverified', verificationExpiresAt: null, challengeExpiresAt: null, keys: [], browsers: [], ...over,
  };
}
const activeKey = (over: Record<string, unknown> = {}) => ({ id: 'k1', prefix: 'msk_abcd1234', createdAt: future(-1), revokedAt: null, lastUsedAt: null, ...over });

beforeEach(() => {
  site = null; environment = 'production'; calls = []; override = null; look = null;
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input).replace(/^.*\/engage\/website/, '');
    const method = init?.method ?? 'GET';
    calls.push({ path, method, body: init?.body ? JSON.parse(String(init.body)) : undefined });
    const forced = override?.(path, method);
    if (forced) return forced;
    if (path.startsWith('/visitors')) return json({ visitors: [], nextCursor: null });
    if (path === '/installations' && method === 'GET') return json({ installations: site ? [site] : [], environment });
    if (path === '/installations') { site = siteOf(); return json(site, 201); }
    if (!site) return json({ error: 'Installation not found', code: 'not_found' }, 404);
    if (path === `/installations/${ID}`) return json(site);
    if (path.endsWith('/brand-look/read')) return json({ look: READ_LOOK, found: { colors: true, font: true, logo: false } });
    if (path.endsWith('/brand-look')) { if (method === 'PUT') look = (JSON.parse(String(init!.body)) as { look: unknown }).look; return json({ look }); }
    if (path.endsWith('/verification')) {
      site.challengeExpiresAt = future(1);
      return json({ challengeToken: CODE, expiresAt: future(1), dnsName: '_messign-site.www.shop.com', dnsValue: `messign-site-verify=${CODE}`, fileUrl: 'https://www.shop.com/.well-known/messign-site.txt' }, 201);
    }
    if (path.endsWith('/verification/check')) { site.verificationExpiresAt = future(30); return json({ passed: true, code: 'match' }); }
    if (path.endsWith('/keys/rotate')) { site.keys = [activeKey()]; return json({ siteKey: KEY }, 201); }
    if (path.endsWith('/activate')) { site.status = 'active'; return json(site); }
    if (path.endsWith('/disable')) { site.status = 'disabled'; site.mode = 'test'; return json(site); }
    if (path.endsWith('/mode')) { site.mode = (JSON.parse(String(init!.body)) as { mode: string }).mode; return json(site); }
    if (path.endsWith('/enrollments') && method === 'GET') return json({ enrollments: site.browsers });
    if (path.endsWith('/enrollments')) {
      const label = (JSON.parse(String(init!.body)) as { label?: string }).label ?? null;
      site.browsers = [...site.browsers, { id: `e${site.browsers.length + 1}`, label, createdAt: future(0), revokedAt: null }];
      return json({ ...site.browsers.at(-1), browserId: BROWSER }, 201);
    }
    if (path.endsWith('/revoke')) { site.browsers = site.browsers.map((b) => (path.includes(`/${b.id}/`) ? { ...b, revokedAt: future(0) } : b)); return json({ ok: true }); }
    return json({}, 404);
  }) as typeof fetch;
});
afterEach(() => { globalThis.fetch = original; });

function show(): void {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
      <WebsiteSection onOpen={() => undefined} />
    </QueryClientProvider>,
  );
}
async function openSetup(over: Partial<Site> = {}): Promise<void> {
  site = siteOf(over);
  show();
  fireEvent.click(await screen.findByTestId('website-area-setup'));
  fireEvent.click(await screen.findByTestId(`installation-${ID}`));
  await screen.findByTestId('website-setup');
}
const posts = (end: string): Call[] => calls.filter((c) => c.method === 'POST' && c.path.endsWith(end));

describe('originFrom', () => {
  it.each([
    ['www.shop.com', 'https://www.shop.com'], ['  shop.com/tr/?a=1#x ', 'https://shop.com'], ['HTTP://Shop.COM', 'https://shop.com'],
    ['https://shop.com:8443/', 'https://shop.com:8443'], ['http://localhost:4173/x', 'http://localhost:4173'],
  ])('reads %s', (typed, origin) => {
    expect(originFrom(typed)).toBe(origin);
  });
  it.each(['', 'shop', 'ftp://shop.com', 'https://user:pw@shop.com', 'javascript:alert(1)', 'a b.com'])('refuses %s', (typed) => {
    expect(originFrom(typed)).toBeNull();
  });
});

it('queues init before popups, and leaves the key off the loader tag', () => {
  const code = siteSnippet(KEY, 'production');
  expect(code.indexOf(`Messign('init', { siteKey: '${KEY}' })`)).toBeGreaterThan(0);
  expect(code.indexOf("Messign('popups')")).toBeGreaterThan(code.indexOf("Messign('init'"));
  expect(code.indexOf("Messign('page')")).toBeGreaterThan(code.indexOf("Messign('popups')"));
  expect(code).toContain('src="https://www.messign.com/sdk/v1/loader.js"');
  expect(code).not.toContain('data-site-key');
});

it('leaves the consent bar out of the code unless it is chosen', () => {
  expect(siteSnippet(KEY, 'production')).not.toContain('consentBanner');
  expect(siteSnippet(KEY, 'production', 'none')).toBe(siteSnippet(KEY, 'production'));
});

it.each(['en', 'tr'] as const)('adds the consent bar in %s after init, and changes nothing else', (locale) => {
  const code = siteSnippet(KEY, 'production', locale);
  const line = `  Messign('consentBanner', { locale: '${locale}' });\n`;
  expect(code.split(line)).toHaveLength(2);
  expect(code.indexOf(line)).toBeGreaterThan(code.indexOf("Messign('init'"));
  expect(code.replace(line, '')).toBe(siteSnippet(KEY, 'production'));
});

describe('adding a website', () => {
  it('goes from an empty account to a website that is on', async () => {
    show();
    fireEvent.change(await screen.findByTestId('website-add-address'), { target: { value: 'www.shop.com/tr' } });
    expect(screen.getByTestId('website-add-origin')).toHaveTextContent('https://www.shop.com.');
    fireEvent.change(screen.getByTestId('website-add-name'), { target: { value: ' Shop ' } });
    fireEvent.click(screen.getByTestId('website-add-submit'));

    expect(await screen.findByTestId('website-setup')).toBeInTheDocument();
    expect(posts('/installations')[0]!.body).toEqual({ origin: 'https://www.shop.com', environment: 'production', label: 'Shop' });
    expect(screen.queryByTestId('website-add-form')).toBeNull();
    expect(screen.getByTestId('setup-turn-on')).toBeDisabled();

    fireEvent.click(screen.getByTestId('setup-issue'));
    expect(await screen.findByTestId('setup-dns-name')).toHaveTextContent('_messign-site.www.shop.com');
    expect(screen.getByTestId('setup-dns-value')).toHaveTextContent(`messign-site-verify=${CODE}`);
    fireEvent.change(screen.getByTestId('setup-method'), { target: { value: 'file' } });
    expect(screen.getByTestId('setup-file-url')).toHaveTextContent('https://www.shop.com/.well-known/messign-site.txt');
    expect(screen.getByTestId('setup-file-content')).toHaveTextContent(CODE);
    fireEvent.click(screen.getByTestId('setup-check'));
    expect(await screen.findByTestId('setup-verified-until')).toBeInTheDocument();
    expect(posts('/verification/check')[0]!.body).toEqual({ method: 'file' });

    fireEvent.click(screen.getByTestId('setup-key-create'));
    expect((await screen.findByTestId('setup-snippet')).textContent).toBe(siteSnippet(KEY, 'production'));
    expect(screen.getByTestId('setup-push-download')).toHaveAttribute('download', 'messign-push-sw.js');

    fireEvent.click(screen.getByTestId('setup-turn-on'));
    expect(await screen.findByTestId('setup-turn-off')).toBeInTheDocument();
    expect(screen.getByTestId('setup-go-live')).toBeEnabled();
    expect(screen.getByTestId('setup-mode')).toHaveTextContent('only your test browsers see the pop-ups');
  });

  it('refuses something that is not a web address without calling the server', async () => {
    show();
    fireEvent.change(await screen.findByTestId('website-add-address'), { target: { value: 'my shop' } });
    expect(screen.getByTestId('website-add-invalid')).toBeInTheDocument();
    expect(screen.getByTestId('website-add-submit')).toBeDisabled();
    expect(posts('/installations')).toHaveLength(0);
  });

  it('explains a website that was already added', async () => {
    override = (path, method) => (path === '/installations' && method === 'POST' ? json({ error: 'exists', code: 'installation_exists' }, 409) : undefined);
    show();
    fireEvent.change(await screen.findByTestId('website-add-address'), { target: { value: 'shop.com' } });
    fireEvent.click(screen.getByTestId('website-add-submit'));
    expect(await screen.findByText('This website has already been added.')).toBeInTheDocument();
  });

  it.each([null, undefined])('says so when this server does not add websites (%s)', async (value) => {
    environment = value;
    show();
    expect(await screen.findByTestId('website-add-off')).toBeInTheDocument();
    expect(screen.queryByTestId('website-add-form')).toBeNull();
  });

  it('offers a second website next to the first, and can be cancelled', async () => {
    site = siteOf();
    show();
    fireEvent.click(await screen.findByTestId('website-add'));
    expect(screen.getByTestId('website-add-form')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByTestId('website-add-form')).toBeNull();
  });
});

describe('website setup', () => {
  it('explains a failed check and keeps the code on screen', async () => {
    await openSetup();
    override = (path) => (path.endsWith('/check') ? json({ passed: false, code: 'absent' }) : undefined);
    fireEvent.click(screen.getByTestId('setup-issue'));
    fireEvent.click(await screen.findByTestId('setup-check'));
    expect(await screen.findByTestId('setup-check-failed')).toHaveTextContent('The record was not found yet.');
    expect(screen.getByTestId('setup-dns-value')).toBeInTheDocument();
    expect(screen.getByTestId('setup-turn-on')).toBeDisabled();
  });

  it('can check a code that was created before a reload', async () => {
    await openSetup({ challengeExpiresAt: future(1) });
    expect(screen.getByTestId('setup-code-pending')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('setup-check'));
    expect(await screen.findByTestId('setup-verified-until')).toBeInTheDocument();
  });

  it.each([
    ['renews by itself', { status: 'active', verificationMethod: 'dns', verificationExpiresAt: future(20) }, /renews this by itself as long as the DNS record stays in place/, /Verify again before then/],
    ['could not renew a file', { status: 'active', verificationMethod: 'file', verificationExpiresAt: future(5) }, /has not been able to renew this\. Make sure the file on the site is in place/, /by itself/],
    ['has no proof to look for', { status: 'active', verificationMethod: null, verificationExpiresAt: future(20) }, /Verify again before then/, /by itself/],
    ['is off', { status: 'disabled', verificationMethod: 'dns', verificationExpiresAt: future(20) }, /does not renew this while the website is off/, /by itself/],
  ] as Array<[string, Partial<Site>, RegExp, RegExp]>)('says what happens to the proof of a website that %s', async (_name, over, says, never) => {
    await openSetup(over);
    const line = screen.getByTestId('setup-verified-until');
    expect(line).toHaveTextContent(says);
    expect(line).not.toHaveTextContent(never);
  });

  it('asks to leave the code in place when it is created', async () => {
    await openSetup();
    fireEvent.click(screen.getByTestId('setup-issue'));
    expect(await screen.findByText(/Leave it in place after it passes/)).toBeInTheDocument();
  });

  it('shows an active website with a lapsed proof as paused, not on', async () => {
    await openSetup({ status: 'active', verificationStatus: 'verified', verificationExpiresAt: future(-1) });
    expect(screen.getByText('Paused until verified')).toBeInTheDocument();
    expect(screen.getByText('Expired')).toBeInTheDocument();
  });

  it('replaces a key only after a warning, and never shows the full key of an existing one', async () => {
    await openSetup({ keys: [activeKey({ lastUsedAt: future(-0.1) })] });
    expect(screen.getByText('Connected')).toBeInTheDocument();
    expect(screen.queryByTestId('setup-snippet')).toBeNull();
    fireEvent.click(screen.getByTestId('setup-key-create'));
    expect(posts('/keys/rotate')).toHaveLength(0);
    fireEvent.click(screen.getByTestId('setup-key-confirm'));
    expect(await screen.findByTestId('setup-snippet')).toBeInTheDocument();
    expect(posts('/keys/rotate')).toHaveLength(1);
  });

  it('puts the consent bar in the code on screen without a new key', async () => {
    await openSetup();
    expect(screen.queryByTestId('setup-consent-bar')).toBeNull();
    fireEvent.click(screen.getByTestId('setup-key-create'));
    const code = await screen.findByTestId('setup-snippet');
    const choice = screen.getByLabelText('Consent bar');
    expect(choice).toHaveValue('none');
    expect(code.textContent).toBe(siteSnippet(KEY, 'production'));
    expect(screen.getByTestId('setup-consent-bar')).toHaveTextContent('It shows nothing until you publish a policy');
    const before = calls.length;

    fireEvent.change(choice, { target: { value: 'en' } });
    expect(screen.getByTestId('setup-snippet').textContent).toBe(siteSnippet(KEY, 'production', 'en'));
    fireEvent.change(choice, { target: { value: 'tr' } });
    expect(screen.getByTestId('setup-snippet').textContent).toBe(siteSnippet(KEY, 'production', 'tr'));
    fireEvent.change(choice, { target: { value: 'none' } });
    expect(screen.getByTestId('setup-snippet').textContent).toBe(siteSnippet(KEY, 'production'));

    expect(calls.slice(before).filter((c) => c.method !== 'GET')).toEqual([]);
    expect(posts('/keys/rotate')).toHaveLength(1);
  });

  it('gives a site that already has the code one line to add, not a new key', async () => {
    await openSetup({ keys: [activeKey({ lastUsedAt: future(-0.1) })] });
    expect(screen.queryByTestId('setup-consent-bar-line')).toBeNull();
    fireEvent.change(screen.getByLabelText('Consent bar'), { target: { value: 'tr' } });
    expect(screen.getByTestId('setup-consent-bar-line').textContent).toBe("Messign('consentBanner', { locale: 'tr' });");
    expect(screen.queryByTestId('setup-snippet')).toBeNull();
    expect(posts('/keys/rotate')).toHaveLength(0);
  });

  it('turns off only after a warning', async () => {
    await openSetup({ status: 'active', verificationExpiresAt: future(20) });
    fireEvent.click(screen.getByTestId('setup-turn-off'));
    expect(posts('/disable')).toHaveLength(0);
    fireEvent.click(screen.getByTestId('setup-off-confirm'));
    await waitFor(() => expect(screen.getByTestId('setup-turn-on')).toBeEnabled());
  });

  const modeCalls = (): Call[] => calls.filter((c) => c.method === 'PUT' && c.path.endsWith('/mode'));

  it('goes live only after a warning that names the site, and back to test only after another', async () => {
    await openSetup({ status: 'active', verificationExpiresAt: future(20) });
    fireEvent.click(screen.getByTestId('setup-go-live'));
    expect(screen.getByRole('group', { name: 'Go live' })).toHaveTextContent('Every visitor of https://www.shop.com will see the pop-ups that are active now');
    expect(modeCalls()).toHaveLength(0);
    fireEvent.click(screen.getByTestId('setup-live-confirm'));
    fireEvent.click(await screen.findByTestId('setup-go-test'));
    expect(modeCalls().map((c) => c.body)).toEqual([{ mode: 'live' }]);
    expect(screen.queryByTestId('setup-test-browsers')).toBeNull();
    fireEvent.click(screen.getByTestId('setup-test-confirm'));
    expect(await screen.findByTestId('setup-go-live')).toBeEnabled();
    expect(modeCalls().map((c) => c.body)).toEqual([{ mode: 'live' }, { mode: 'test' }]);
  });

  it.each([
    ['off', { status: 'pending', verificationExpiresAt: future(20) }],
    ['on with a lapsed proof', { status: 'active', verificationExpiresAt: future(-1) }],
  ])('cannot go live while it is %s', async (_label, over) => {
    await openSetup(over);
    expect(screen.getByTestId('setup-go-live')).toBeDisabled();
    expect(screen.getByText('Finish steps 1 and 3 to go live.')).toBeInTheDocument();
  });

  it('enrolls a test browser with a link that is shown once, and can remove it', async () => {
    await openSetup({ status: 'active', verificationExpiresAt: future(20) });
    fireEvent.change(screen.getByTestId('setup-browser-name'), { target: { value: ' My phone ' } });
    fireEvent.click(screen.getByTestId('setup-browser-add'));
    expect(await screen.findByTestId('setup-browser-link')).toHaveTextContent(`https://www.shop.com/#messign_test_browser=${BROWSER}`);
    expect(testBrowserLink('https://www.shop.com', BROWSER)).toBe(`https://www.shop.com/#messign_test_browser=${BROWSER}`);
    expect(posts('/enrollments')[0]!.body).toEqual({ label: 'My phone' });
    fireEvent.click(await screen.findByRole('button', { name: 'Remove My phone' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Remove My phone' })).toBeNull());
    expect(screen.queryByTestId('setup-browser-link')).toBeNull();
  });

  it('says in Pop-ups that the website is in test mode, and not once it is live', async () => {
    await openSetup({ status: 'active', verificationExpiresAt: future(20) });
    fireEvent.click(screen.getByTestId('website-area-popups'));
    expect(await screen.findByTestId('popups-test-mode')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('website-area-setup'));
    fireEvent.click(await screen.findByTestId('setup-go-live'));
    fireEvent.click(screen.getByTestId('setup-live-confirm'));
    await screen.findByTestId('setup-go-test');
    fireEvent.click(screen.getByTestId('website-area-popups'));
    await waitFor(() => expect(screen.queryByTestId('popups-test-mode')).toBeNull());
  });
});

describe('the look of the website', () => {
  it('is proposed from the site, and saved only after a person says so', async () => {
    await openSetup({ status: 'active', verificationExpiresAt: future(30) });
    fireEvent.click(await screen.findByTestId('look-read'));
    expect(await screen.findByTestId('look-found')).toHaveTextContent('This is a guess from your home page');
    expect(screen.getByTestId('look-state')).toHaveTextContent('Not saved');
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
    fireEvent.change(screen.getByTestId('look-accent'), { target: { value: '#123456' } });
    fireEvent.change(screen.getByTestId('look-font'), { target: { value: 'friendly' } });
    fireEvent.click(screen.getByTestId('look-save'));
    await waitFor(() => expect(screen.getByTestId('look-state')).toHaveTextContent('Saved'));
    expect(calls.find((c) => c.method === 'PUT')!.body).toEqual({ look: { ...READ_LOOK, accent: '#123456', font: 'friendly' } });
    fireEvent.click(screen.getByTestId('look-forget'));
    await waitFor(() => expect(screen.getByTestId('look-state')).toHaveTextContent('Not set'));
  });

  it('can be filled in by hand when the site cannot be read', async () => {
    override = (path) => (path.endsWith('/brand-look/read') ? json({ error: 'x', code: 'site_unreadable' }, 422) : undefined);
    await openSetup({ status: 'active', verificationExpiresAt: future(30) });
    fireEvent.click(await screen.findByTestId('look-read'));
    expect(await screen.findByText(/could not read this website/)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('look-manual'));
    expect(screen.getByTestId('look-preview')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('look-undo'));
    expect(screen.queryByTestId('look-preview')).not.toBeInTheDocument();
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
  });
});
