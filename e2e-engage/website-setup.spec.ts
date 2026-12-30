import { readFileSync } from 'fs';
import path from 'path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import pg from 'pg';

/**
 * From "Add website" to a pop-up on the shop's own page, with nothing mocked between the two except the network edge:
 * the shop page, the SDK files (from the local build) and the public API are answered here, and every other outside
 * address is blocked, so the test never reaches a real site or the production API. DNS proof is the one step a test
 * domain cannot pass, so its window is opened in the throwaway database after the screen has shown the failed check.
 *
 * On the way it proves test mode: a visitor sees nothing, the browser that opened the test link sees the pop-up, and
 * after Go live the visitor sees it too. The visitor and the test browser are separate browser contexts.
 *
 * The pop-up is the ready-made newsletter form, on a page that never asks for a visitor token (the code from Setup does
 * not). The visitor's answers have to reach the results screen, also when the first try to send them fails.
 * The code on the shop page is the one on screen, with the consent bar in Turkish. The bar stays away until a policy is
 * published, and then shows to every visitor, in test mode too.
 */
interface Seed { email: string; password: string; organizationId: string }
const seed = (): Seed => JSON.parse(readFileSync('e2e-engage/.auth/seed.json', 'utf8')) as Seed;
const API = 'http://127.0.0.1:3201';
const SDK_DIR = path.resolve('client/public/sdk/v1');

async function signIn(page: Page): Promise<void> {
  const s = seed();
  await page.goto('/login');
  await page.getByTestId('login-email').fill(s.email);
  await page.getByTestId('login-password').fill(s.password);
  await page.getByTestId('login-submit').click();
  await expect(page).toHaveURL(/\/marketing$/, { timeout: 30_000 });
}

/** From a fresh page load, so what it shows comes from the server. */
async function openSetup(page: Page): Promise<void> {
  await page.goto('/marketing');
  await page.getByTestId('hub-tab-website').click();
  await page.getByTestId('website-area-setup').click();
  await page.getByRole('button', { name: /New shop/ }).click();
}

/** Eight browsers that were offered notifications by this shop's pop-up, as if its button turned them on. */
async function seedOptIn(host: string): Promise<void> {
  const db = new pg.Client({ connectionString: process.env.ENGAGE_E2E_ADMIN_URL });
  await db.connect();
  try {
    const { rows: [v] } = await db.query(
      `SELECT v.organization_id AS org, i.id AS site, v.campaign_id AS campaign, v.id AS version FROM engage.website_popup_campaign_versions v
         JOIN engage.website_popup_campaigns k ON k.id = v.campaign_id JOIN engage.website_installations i ON i.id = k.installation_id
        WHERE i.origin = $1 AND v.published_at IS NOT NULL LIMIT 1`, [`https://${host}`]);
    await db.query(
      `INSERT INTO engage.website_popup_campaign_versions
       SELECT (jsonb_populate_record(v, jsonb_build_object('id', $2::uuid, 'version', v.version + 100, 'superseded_at', now(),
                'design_document', '{"root":{"action":{"type":"enable_push"}}}'::jsonb))).* FROM engage.website_popup_campaign_versions v WHERE v.id = $1`,
      [v.version, '7a1c2c2e-7b1a-4e3a-9c2d-00000000e2e1']);
    const steps = ['', '', '', 'subscribed', 'subscribed', 'refused', 'unanswered', 'home_screen'];
    for (const step of steps) {
      await db.query(
        `INSERT INTO engage.website_events (organization_id, installation_id, client_consent_id, client_event_id, name, category, policy_version, properties, occurred_at)
         SELECT $1, $2, b.id, 'seed-' || gen_random_uuid(), e.name, 'analytics', 1, e.properties, now()
           FROM (SELECT gen_random_uuid() AS id) b, (VALUES ('popup_impression', jsonb_build_object('campaignId', $3::text, 'versionId', $4::text)),
             ('push_opt_in', jsonb_build_object('campaignId', $3::text, 'step', $5::text))) AS e(name, properties)
          WHERE e.name = 'popup_impression' OR $5::text <> ''`,
        [v.org, v.site, v.campaign, '7a1c2c2e-7b1a-4e3a-9c2d-00000000e2e1', step]);
    }
  } finally { await db.end(); }
}

/** Pictures for a person to look at: the composer with two texts as a shop with subscribers sees it. This site has none. */
async function pushTestShots(page: Page): Promise<void> {
  const shot = (name: string) => page.getByTestId('push-new-campaign').screenshot({ path: process.env.SETUP_SHOT!.replace('.png', `-${name}.png`) });
  const estimate = '**/push-audience-estimate';
  await page.route(estimate, (r) => r.fulfill({ json: { estimate: 2400, atLimit: 0, quiet: 0 } }));
  await page.getByTestId('push-test-percent').selectOption('30');
  await page.waitForTimeout(11_000); // the count is asked for again after ten seconds
  await page.getByTestId('push-submit').click();
  await expect(page.getByTestId('push-confirm-test')).toBeVisible();
  const window = page.viewportSize()!;
  await page.setViewportSize({ width: 1500, height: 2600 });
  await shot('push-two-texts');
  await page.setViewportSize({ width: 390, height: 3600 });
  await shot('push-two-texts-phone');
  await page.setViewportSize(window);
  await page.getByTestId('push-confirm-back').click();
  await page.unroute(estimate);
}

/** The same for the results of three campaigns: waiting, a clear winner, and not enough data. */
async function pushResultShots(page: Page): Promise<void> {
  const list = '**/push-campaigns**';
  const f = (sent: number, clicked: number) => ({ sent, clicked });
  const of = (n: number, name: string, test: object, sendCounts: object, over: object = {}) => ({
    id: `11111111-1111-4111-8111-00000000000${n}`, name, title: 'Yeni ürünler geldi', body: 'Kış koleksiyonu mağazada.', iconUrl: null, imageUrl: null, destinationUrl: null, actions: [],
    audienceRule: { all: true }, status: 'completed', scheduledAt: '2026-12-27T07:00:00.000Z', timezone: 'UTC', visitorTime: false, createdAt: '2026-12-27T07:00:00.000Z', sendCounts,
    clicks: { totalClicks: 0, uniqueClickedSends: 0, clickThroughRate: null, byAction: {} }, receipts: { received: 0, closed: 0 }, heldReason: null, expiredSends: 0, limitedSends: 0, quietSends: 0,
    test: { title: 'Bu hafta 40 yeni ürün', body: 'İlk siz görün.', percent: 50, waitHours: 4, a: f(600, 24), b: f(600, 51), rest: { waiting: 0, a: f(0, 0), b: f(0, 0) }, decidesAt: null, decidedAt: '2026-12-27T11:01:00.000Z', result: null, laterWinner: null, ...test } , ...over });
  const all = [
    of(1, 'Waiting', { decidedAt: null, decidesAt: new Date(Date.now() + 7_200_000).toISOString(), rest: { waiting: 1200, a: f(0, 0), b: f(0, 0) } }, { queued: 1200, sending: 0, accepted: 1125, failed: 0, clicked: 75 }, { status: 'scheduled' }),
    of(2, 'Clear', { result: { winner: 'b', a: f(600, 22), b: f(600, 48) }, rest: { waiting: 0, a: f(0, 0), b: f(1190, 98) } }, { queued: 0, sending: 0, accepted: 2217, failed: 10, clicked: 173 }),
    of(3, 'Open', { a: f(60, 4), b: f(60, 7), result: { winner: null, a: f(60, 4), b: f(60, 6) }, rest: { waiting: 0, a: f(60, 3), b: f(60, 5) } }, { queued: 0, sending: 0, accepted: 221, failed: 0, clicked: 19 }),
  ];
  await page.route(list, (r) => r.fulfill({ json: /push-campaigns\/[0-9a-f]/.test(r.request().url()) ? all.find((c) => r.request().url().includes(c.id)) : { campaigns: all } }));
  await page.reload();
  await page.getByTestId('hub-tab-website').click();
  await page.getByTestId('website-area-push').click();
  await page.getByRole('button', { name: /New shop/ }).click();
  for (const [i, c] of all.entries()) {
    const row = page.getByTestId(`push-campaign-${c.id}`);
    await row.getByRole('button').first().click();
    await expect(row.getByTestId('push-test-outcome')).toBeVisible();
    await page.waitForTimeout(700);
    await row.screenshot({ path: process.env.SETUP_SHOT!.replace('.png', `-push-result-${i + 1}.png`) });
  }
  await page.unroute(list);
}

test.use({ actionTimeout: 15_000 });
test('a new website can be added and turned on, tested in one browser, and then taken live for every visitor', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const host = `www.new-shop-${Date.now().toString(36)}.example.com`;
  await signIn(page);
  await page.getByTestId('hub-tab-website').click();
  await page.getByTestId('website-add').click();
  await page.getByTestId('website-add-address').fill(`${host}/tr`);
  await page.getByTestId('website-add-name').fill('New shop');
  await page.getByTestId('website-add-submit').click();
  await expect(page.getByTestId('website-setup')).toBeVisible();
  await expect(page.getByTestId('setup-turn-on')).toBeDisabled();

  await page.getByTestId('setup-issue').click();
  await expect(page.getByTestId('setup-dns-name')).toHaveText(`_messign-site.${host}`);
  await page.getByTestId('setup-check').click();
  await expect(page.getByTestId('setup-check-failed')).toBeVisible();

  const db = new pg.Client({ connectionString: process.env.ENGAGE_E2E_ADMIN_URL });
  await db.connect();
  try {
    const r = await db.query(
      `UPDATE engage.website_installations SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days'
        WHERE organization_id = $1 AND origin = $2`, [seed().organizationId, `https://${host}`]);
    expect(r.rowCount).toBe(1);
  } finally { await db.end(); }

  await openSetup(page);
  await expect(page.getByTestId('setup-verified-until')).toBeVisible();
  await page.getByTestId('setup-key-create').click();
  const plain = await page.getByTestId('setup-snippet').innerText();
  expect(plain).not.toContain('consentBanner');
  await page.getByTestId('setup-consent-bar-choice').selectOption('tr');
  const snippet = await page.getByTestId('setup-snippet').innerText();
  expect(snippet.replace("  Messign('consentBanner', { locale: 'tr' });\n", '')).toBe(plain);
  await page.getByTestId('setup-turn-on').click();
  await expect(page.getByTestId('setup-turn-off')).toBeVisible();
  if (process.env.SETUP_SHOT) await page.screenshot({ path: process.env.SETUP_SHOT, fullPage: true });

  await page.getByTestId('website-area-popups').click();
  await page.getByTestId('popup-new').click();
  await page.getByTestId('popup-new-name').fill('Welcome');
  await page.getByTestId('popup-new-create').click();
  await expect(page.getByTestId('editor-toolbar')).toBeVisible();

  await page.getByTestId('library-item-heading').click();
  await page.getByTestId('toolbar-save').click();
  await expect(page.getByTestId('save-status')).toHaveText('Saved');

  // Publishing has its own tests. Here the campaign is published and activated through the same admin API.
  const published = await page.evaluate(async () => {
    const { fetchAPI } = await import('/src/lib/apiCore.ts' as string) as { fetchAPI: (p: string, o?: RequestInit) => Promise<Record<string, unknown>> };
    const { installations } = await fetchAPI('/engage/website/installations') as { installations: Array<{ id: string; label: string }> };
    const base = `/engage/website/installations/${installations.find((i) => i.label === 'New shop')!.id}/popup-campaigns`;
    const { campaigns } = await fetchAPI(base) as { campaigns: Array<{ id: string }> };
    const send = (p: string, method: string, body: unknown) => fetchAPI(`${base}/${campaigns[0]!.id}${p}`, { method, body: JSON.stringify(body) });
    const { templates } = await fetchAPI('/engage/website/popup-templates') as { templates: Array<{ id: string; document: unknown }> };
    await send('/draft', 'PUT', { designDocument: templates.find((t) => t.id === 'newsletter-signup')!.document });
    await send('/publish', 'POST', {});
    return (await send('/activate', 'POST', {})).status;
  });
  expect(published).toBe('active');

  const escaped: string[] = [];
  const serveShop = (context: BrowserContext) => context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.host === host) return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html><head>${snippet}</head><body><h1>Shop</h1></body></html>` });
    if (url.host === 'www.messign.com' && url.pathname.startsWith('/sdk/v1/')) {
      return route.fulfill({ contentType: 'application/javascript', body: readFileSync(path.join(SDK_DIR, path.basename(url.pathname))) });
    }
    if (url.pathname.startsWith('/api/engage/website/v1/')) return route.fulfill({ response: await route.fetch({ url: `${API}${url.pathname}${url.search}` }) });
    escaped.push(url.href);
    return route.abort();
  });
  /** Opens the shop and returns how many pop-up campaigns the API served to this browser. */
  const visit = async (shop: Page, url = `https://${host}/`): Promise<number> => {
    const answer = shop.waitForResponse((r) => r.url().endsWith('/website/v1/popup-campaigns') && r.request().method() === 'POST');
    await shop.goto(url);
    const response = await answer;
    expect(response.status()).toBe(200);
    return ((await response.json()) as { campaigns: unknown[] }).campaigns.length;
  };
  const visitorContext = await browser.newContext();
  const testerContext = await browser.newContext();
  try {
    for (const context of [visitorContext, testerContext]) await serveShop(context);
    const visitor = await visitorContext.newPage();
    const tester = await testerContext.newPage();

    // Test mode: nothing for a visitor.
    expect(await visit(visitor)).toBe(0);
    await expect(visitor.getByRole('dialog')).toHaveCount(0);

    // The link from Setup turns one browser into a test browser, and it stays one on the next page.
    await openSetup(page);
    await page.getByTestId('setup-browser-name').fill('Laptop');
    await page.getByTestId('setup-browser-add').click();
    const link = await page.getByTestId('setup-browser-link').innerText();
    if (process.env.SETUP_SHOT) await page.screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-test-mode.png'), fullPage: true });
    expect(await visit(tester, link)).toBe(1);
    await expect(tester.getByRole('dialog').getByRole('heading')).toBeVisible();
    expect(tester.url()).toBe(`https://${host}/`);
    expect(await visit(tester)).toBe(1);

    // Live, after a confirmation: the same visitor now sees it.
    await page.getByTestId('setup-go-live').click();
    await page.getByTestId('setup-live-confirm').click();
    await expect(page.getByTestId('setup-go-test')).toBeVisible();
    if (process.env.SETUP_SHOT) await page.screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-live.png'), fullPage: true });
    expect(await visit(visitor)).toBe(1);
    await expect(visitor.getByRole('dialog').getByRole('heading')).toBeVisible();
    if (process.env.SETUP_SHOT) await visitor.screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-shop.png') });

    // Nothing is sent before the form is filled in. A failed try keeps the answers, and the next one saves them.
    const form = visitor.getByRole('dialog');
    const subscribe = form.getByRole('button', { name: 'Subscribe' });
    const sent: string[] = [];
    visitor.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith('/leads')) sent.push(r.url()); });
    await subscribe.click();
    await form.getByLabel('Email address').fill('visitor@example.com');
    await form.getByLabel('I want to receive marketing emails').check();
    expect(sent).toHaveLength(0);
    await visitorContext.route('**/leads', (route) => route.abort());
    await subscribe.click();
    await expect(form.getByRole('alert')).toHaveText('Your answers could not be sent. Please try again.');
    if (process.env.SETUP_SHOT) await visitor.screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-shop-failed.png') });
    await visitorContext.unroute('**/leads');
    await subscribe.click();
    await expect(form.getByRole('status')).toHaveText('Thank you, you are on the list.');
    if (process.env.SETUP_SHOT) await visitor.screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-shop-saved.png') });

    // Somebody who answered is not asked again: a new campaign starts with that setting.
    expect(await visit(visitor)).toBe(1);
    await visitor.waitForTimeout(1_000);
    await expect(visitor.getByRole('dialog')).toHaveCount(0);

    // The code has asked for the consent bar on every visit so far. It shows once there is a policy, in test mode too.
    const bar = visitor.getByRole('region', { name: 'Gizlilik seçimleri' });
    await expect(bar).toHaveCount(0);
    await page.getByTestId('setup-go-test').click();
    await page.getByTestId('setup-test-confirm').click();
    await expect(page.getByTestId('setup-go-live')).toBeVisible();
    await page.evaluate(async () => {
      const { fetchAPI } = await import('/src/lib/apiCore.ts' as string) as { fetchAPI: (p: string, o?: RequestInit) => Promise<Record<string, unknown>> };
      const { installations } = await fetchAPI('/engage/website/installations') as { installations: Array<{ id: string; label: string }> };
      const base = `/engage/website/installations/${installations.find((i) => i.label === 'New shop')!.id}/consent-policy`;
      await fetchAPI(base, { method: 'PUT', body: JSON.stringify({ policyText: 'Test policy text.', categories: ['essential', 'analytics'] }) });
      await fetchAPI(`${base}/publish`, { method: 'POST', body: JSON.stringify({}) });
    });
    expect(await visit(visitor)).toBe(0);
    await expect(bar.getByRole('button', { name: 'Tümünü kabul et' })).toBeVisible();
    if (process.env.SETUP_SHOT) await visitor.screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-consent-bar.png') });
    // Whoever accepts is counted, and the shop's own code reports a cart and an order (PX-10).
    const reported = visitor.waitForResponse((r) => r.url().endsWith('/website/v1/events') && (r.request().postData() ?? '').includes('order_completed'));
    await bar.getByRole('button', { name: 'Tümünü kabul et' }).click();
    await expect(bar).toHaveCount(0);
    await visitor.evaluate(() => {
      const messign = (window as unknown as { Messign: (...a: unknown[]) => void }).Messign;
      messign('track', { name: 'cart_add' });
      messign('track', { name: 'order_completed' });
    });
    expect((await reported).status()).toBe(200);
    expect(escaped).toEqual([]);
  } finally {
    await visitorContext.close();
    await testerContext.close();
  }

  // The site has now used its key, so Setup says it is connected.
  await openSetup(page);
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();

  const leads = await page.evaluate(async () => {
    const { fetchAPI } = await import('/src/lib/apiCore.ts' as string) as { fetchAPI: (p: string) => Promise<Record<string, unknown>> };
    const { installations } = await fetchAPI('/engage/website/installations') as { installations: Array<{ id: string; label: string }> };
    const base = `/engage/website/installations/${installations.find((i) => i.label === 'New shop')!.id}/popup-campaigns`;
    const { campaigns } = await fetchAPI(base) as { campaigns: Array<{ id: string }> };
    return ((await fetchAPI(`${base}/${campaigns[0]!.id}/leads`)).leads as Array<{ fields: unknown; emailPermission: unknown }>).map((l) => [l.fields, l.emailPermission]);
  });
  expect(leads).toEqual([[{ email: 'visitor@example.com' }, 'given']]);

  // When it opens and how often can be changed on the live campaign, and the server keeps it.
  await page.getByTestId('website-area-popups').click();
  await page.getByTestId(/^popup-results-open-/).click();
  await expect(page.getByTestId('popup-display-summary')).toHaveText('When the page opens · everyone · once per visit');
  await page.getByTestId('popup-display-edit').click();
  await page.getByTestId('popup-display-trigger').selectOption('delay');
  await page.getByTestId('popup-display-number').fill('5');
  await page.getByTestId('audience-custom').click();
  await page.getByTestId('audience-add-condition').click();
  await page.getByLabel('Page address').fill(`https://${host}/*`);
  if (process.env.SETUP_SHOT) await page.getByTestId('popup-results').screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-rules.png') });
  await page.getByTestId('popup-display-save').click();
  await expect(page.getByTestId('popup-display-summary')).toHaveText('After some time on the page (seconds: 5) · a chosen audience · once per visit');

  // Whoever signs up gets a code of their own by email: the codes and the drafts are made right here (PX-11).
  await expect(page.getByTestId(/^popup-lead-permission-/)).toHaveText('Can be emailed: ticked the box');
  await page.getByTestId('signup-code-set-up').click();
  await page.getByTestId('code-list-name').fill('Newsletter 10%');
  await page.getByTestId('code-list-codes').fill(Array.from({ length: 40 }, (_, i) => `HOSGELDIN-${1000 + i}`).join('\n'));
  if (process.env.SETUP_SHOT) await page.getByTestId('signup-code').screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-codes-new.png') });
  await page.getByTestId('code-list-save').click();
  await expect(page.getByTestId('signup-code-list')).toContainText('Newsletter 10%: 40 left, each code works for 14 days');
  if (process.env.SETUP_SHOT) {
    await page.getByTestId('signup-code').screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-codes.png') });
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('signup-code').screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-codes-phone.png') });
    await page.setViewportSize(size);
  }
  await page.getByTestId('signup-code-save').click();
  await expect(page.getByTestId('signup-code-state')).toHaveText('Not running');
  if (process.env.SETUP_SHOT) await page.getByTestId('popup-results').screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-codes-ready.png') });

  // A push notification is kept as a draft, opens again as it was, and is not offered to nobody (this site has no subscribers).
  // For the cart reminder further down: the answer for a website that has reported its carts, but no order.
  await page.route(/\/push-cart$/, async (r) => r.fulfill({ json: { ...await (await r.fetch()).json(), reports: { cart: new Date().toISOString(), order: null } } }));
  await page.getByTestId('website-area-push').click();
  await expect(page.getByTestId('push-opt-in-empty')).toBeVisible();
  await page.getByTestId('push-ask-again-edit').click();
  await page.getByTestId('push-ask-again-days').fill('30');
  await page.getByTestId('push-ask-again-save').click();
  await expect(page.getByTestId('push-ask-again-summary')).toContainText('not asked again for 30 days');
  await seedOptIn(host);
  await page.getByTestId('push-opt-in-days').selectOption('7');
  await expect(page.getByTestId('push-opt-in-steps')).toContainText('Saw the offer8');
  await expect(page.getByTestId('push-opt-in-steps')).toContainText('Subscribed2 · 25%');
  await expect(page.getByTestId('push-opt-in-drops').locator('li').first()).toContainText('Did not press the button');
  if (process.env.SETUP_SHOT) {
    await page.getByTestId('push-opt-in').screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-push-opt-in.png') });
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('push-opt-in').screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-push-opt-in-phone.png') });
    await page.setViewportSize(size);
  }
  // The welcome push is one button away, with a text to start from (PX-09).
  await expect(page.getByTestId('push-welcome-state')).toHaveText('Off');
  await page.getByTestId('push-welcome-edit').click();
  await page.getByTestId('push-welcome-page').fill('yeni');
  if (process.env.SETUP_SHOT) {
    await page.getByTestId('push-welcome').screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-welcome.png') });
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('push-welcome').screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-welcome-phone.png') });
    await page.setViewportSize(size);
  }
  await page.getByTestId('push-welcome-save').click();
  await expect(page.getByTestId('push-welcome-state')).toHaveText('On');
  if (process.env.SETUP_SHOT) await page.getByTestId('push-welcome').screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-welcome-on.png') });
  // The cart reminder can be set up, because the shop page reported a cart and an order above (PX-10).
  // At first it hears of a cart only, and asks for the orders.
  await expect(page.getByTestId('push-cart-report-order')).toContainText("Messign('track', { name: 'order_completed' });");
  await expect(page.getByTestId('push-cart-edit')).toHaveCount(0);
  if (process.env.SETUP_SHOT) await page.getByTestId('push-cart').screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-cart-first.png') });
  await page.unroute(/\/push-cart$/);
  await page.getByTestId('push-cart-again').click();
  await expect(page.getByTestId('push-cart-state')).toHaveText('Off');
  await page.getByTestId('push-cart-edit').click();
  await page.getByTestId('push-cart-wait').selectOption('180');
  await page.getByTestId('push-cart-page').fill('sepet');
  if (process.env.SETUP_SHOT) {
    await page.getByTestId('push-cart').screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-cart.png') });
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('push-cart').screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-cart-phone.png') });
    await page.setViewportSize(size);
  }
  await page.getByTestId('push-cart-save').click();
  await expect(page.getByTestId('push-cart-state')).toHaveText('On');
  await expect(page.getByTestId('push-cart-summary')).toContainText('3 hours after their last visit');
  if (process.env.SETUP_SHOT) {
    await page.getByTestId('push-cart').screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-cart-on.png') });
  }
  await expect(page.getByTestId('push-limits-summary')).toContainText('from 22:00 to 09:00');
  await page.getByTestId('push-limits-edit').click();
  await page.getByTestId('push-quiet-end').fill('08:30');
  await page.getByTestId('push-weekly-max').fill('2');
  if (process.env.SETUP_SHOT) await page.screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-push-limits.png') });
  await page.getByTestId('push-limits-save').click();
  await expect(page.getByTestId('push-limits-summary')).toContainText('from 22:00 to 08:30, on each visitor\'s own clock · at most 2 a week');
  await page.getByTestId('push-new').click();
  await page.getByTestId('push-title').fill('Yeni ürünler geldi');
  await page.getByTestId('push-page').fill('yeni');
  await expect(page.getByTestId('push-page-opens')).toHaveText(`Opens https://${host}/yeni`);
  await page.getByTestId('push-add-button').click();
  await page.getByTestId('push-button-label-0').fill('Ayakkabılar');
  await page.getByTestId('push-button-page-0').fill('/ayakkabi');
  await page.getByTestId('push-save-draft').click();
  await expect(page.getByTestId('push-saved')).toBeVisible();
  await page.getByTestId('push-later').click();
  await page.getByTestId('push-visitor-time').check();
  if (process.env.SETUP_SHOT) await page.getByTestId('push-new-campaign').screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-push-later.png') });
  await page.getByTestId('push-now').click();
  // A second text for a part of the subscribers (PX-13) is kept with the draft.
  await page.getByTestId('push-test-add').click();
  await page.getByTestId('push-test-title-b').fill('Bu hafta 40 yeni ürün');
  await page.getByTestId('push-test-body-b').fill('İlk siz görün.');
  await page.getByTestId('push-show-b').click();
  if (process.env.SETUP_SHOT) await pushTestShots(page);
  await page.getByTestId('push-save-draft').click();
  await expect(page.getByTestId('push-saved')).toBeVisible();
  await page.getByTestId('push-submit').click();
  await expect(page.getByTestId('push-confirm')).toContainText('Nobody would get this now.');
  await page.getByTestId('push-confirm-back').click();
  await page.getByTestId('push-close').click();
  await page.getByTestId(/^push-campaign-/).getByRole('button').click();
  await expect(page.getByTestId('push-title')).toHaveValue('Yeni ürünler geldi');
  await expect(page.getByTestId('push-button-page-0')).toHaveValue('/ayakkabi');
  await expect(page.getByTestId('push-test-title-b')).toHaveValue('Bu hafta 40 yeni ürün');
  await page.getByTestId('push-delete').click();
  await page.getByTestId('push-delete-confirm').click();
  await expect(page.getByText('No push campaigns yet.')).toBeVisible();

  if (process.env.SETUP_SHOT) await pushResultShots(page);

  // The code journey is an ordinary one too: it opens in the editor with its pop-up and its list, and its codes are under Journeys.
  await page.getByTestId('hub-tab-journeys').click();
  await page.getByRole('button', { name: 'Kayıt kodu' }).click();
  await page.getByTestId('hub-panel').getByRole('button', { name: 'New version', exact: true }).click();
  await expect(page.getByTestId('trigger-popup').locator('option:checked')).toHaveText('Welcome');
  await expect(page.getByTestId('step-1-list').locator('option:checked')).toContainText('Newsletter 10%');
  await page.getByRole('button', { name: 'Check', exact: true }).click();
  await expect(page.getByText('The journey is valid.')).toBeVisible();
  if (process.env.SETUP_SHOT) await page.screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-codes-journey.png') });
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('journey-editor')).toHaveCount(0);
  await page.getByTestId('open-code-lists').click();
  await expect(page.getByTestId('code-lists')).toContainText('0 given · 40 left');
  if (process.env.SETUP_SHOT) await page.screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-codes-lists.png') });
  await page.keyboard.press('Escape');

  // It is an ordinary journey: a second push is added in Journeys, and the Push screen then leaves the text to Journeys.
  await page.getByTestId('hub-tab-journeys').click();
  await page.getByRole('button', { name: `Welcome push: ${host}` }).click();
  const journey = page.getByTestId('hub-panel');
  await expect(journey.getByTestId('version-1').getByTestId('status-active')).toBeVisible();
  await expect(journey.getByTestId('push-journey-results')).toContainText('Nobody has subscribed');
  if (process.env.SETUP_SHOT) await page.screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-welcome-journey.png') });
  await journey.getByRole('button', { name: 'New version', exact: true }).click();
  await page.getByTestId('add-delay').click();
  await page.getByTestId('add-push').click();
  await page.getByTestId('step-2-push-title').fill('Ilk siparişinize hazır mısınız?');
  await page.getByTestId('step-2-push-page').fill('/kampanya');
  await expect(page.getByTestId('step-2-push-page-opens')).toHaveText(`Opens https://${host}/kampanya`);
  if (process.env.SETUP_SHOT) await page.getByTestId('step-2').screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-push-step.png') });
  await page.getByTestId('save-journey').click();
  await journey.getByTestId('approve-2').click();
  await journey.getByTestId('activate-2').click();
  await expect(journey.getByTestId('version-2').getByTestId('status-active')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByTestId('hub-tab-website').click();
  await page.getByTestId('website-area-push').click();
  await page.getByRole('button', { name: /New shop/ }).click();
  await expect(page.getByTestId('push-welcome-journeys')).toBeVisible();

  // The look of the website: saved by hand here (the test site is not on the internet), then a new pop-up starts with it.
  await openSetup(page);
  await page.getByTestId('look-manual').click();
  await page.getByTestId('look-background').fill('#fff8f0');
  await page.getByTestId('look-button').fill('#c8102e');
  await page.getByTestId('look-font').selectOption('elegant');
  await page.getByTestId('look-corners').selectOption('round');
  if (process.env.SETUP_SHOT) await page.getByTestId('setup-look').screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-look.png') });
  await page.getByTestId('look-save').click();
  await expect(page.getByTestId('look-state')).toHaveText('Saved');
  await page.getByTestId('website-area-popups').click();
  await page.getByTestId('popup-browse-templates').click();
  // Every card draws the pop-up itself, in the look that was just saved.
  const red = (scope: ReturnType<Page['getByTestId']>, name: string) => expect(scope.getByTestId('popup-thumbnail').contentFrame().getByText(name, { exact: true })).toHaveCSS('background-color', 'rgb(200, 16, 46)');
  await red(page.getByTestId('template-card-newsletter-signup'), 'Abone ol');
  await page.getByTestId('template-language-en').click();
  await red(page.getByTestId('template-card-newsletter-signup'), 'Subscribe');
  if (process.env.SETUP_SHOT) {
    const window = page.viewportSize()!;
    await page.setViewportSize({ width: 1720, height: 8000 });
    await page.getByTestId('template-language-tr').click();
    for (const colours of ['shop', 'template'] as const) {
      await page.getByTestId(`template-colours-${colours}`).click();
      await expect(page.getByTestId('popup-thumbnail')).toHaveCount(30);
      await page.waitForTimeout(1_000);
      await page.getByTestId('popup-template-gallery').screenshot({ path: process.env.SETUP_SHOT.replace('.png', `-gallery-${colours}.png`) });
    }
    await page.setViewportSize(window);
    await page.getByTestId('template-colours-shop').click();
    await page.getByTestId('template-language-en').click();
    await expect(page.getByTestId('template-use-newsletter-signup')).toBeEnabled();
  }
  await page.getByTestId('template-use-newsletter-signup').click();
  await page.getByTestId('toolbar-preview').click();
  await expect(page.getByTestId('preview-frame').contentFrame().getByRole('button', { name: 'Subscribe' })).toHaveCSS('background-color', 'rgb(200, 16, 46)');
  if (process.env.SETUP_SHOT) await page.screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-dressed.png') });

  // "Write with AI" reaches the server, which refuses a description with contact details before any model is asked.
  await openSetup(page);
  await page.getByTestId('website-area-popups').click();
  await page.getByTestId('popup-ai').click();
  await page.getByTestId('popup-ai-own-words').click();
  await page.getByTestId('popup-ai-brief').fill('A discount for ayse@example.com on the first order');
  await page.getByTestId('popup-ai-create').click();
  await expect(page.getByTestId('popup-ai-form').getByRole('alert')).toContainText('personal data');
  if (process.env.SETUP_SHOT) await page.getByTestId('popup-ai-form').screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-ai.png') });

  // Three versions, a change in words, and the chosen one saved. Only the two answers of the AI are made up here
  // (ai-versions.json); saving goes through the real server, which builds the design from the idea again.
  interface Version { document: object; idea: { heading: string }; changes: string[] }
  const versions = JSON.parse(readFileSync('e2e-engage/ai-versions.json', 'utf8')) as Version[];
  await page.route('**/popup-ai/versions', (route) => route.fulfill({ json: { versions, leftOut: 0 } }));
  await page.route('**/popup-ai/change', (route) => {
    const { idea, changes, change } = route.request().postDataJSON() as { idea: Version['idea']; changes: string[]; change: string };
    const text = JSON.stringify({ ...versions[1], idea, changes: [...changes, change] }).replaceAll(idea.heading, 'Hoş geldiniz');
    return route.fulfill({ json: { version: JSON.parse(text) as Version, unchanged: false } });
  });
  await page.getByTestId('popup-ai-brief').fill('Yeni üyelere ilk siparişte %10 indirim, e-posta adresi karşılığında');
  await page.getByTestId('popup-ai-create').click();
  const picture = (n: number) => page.getByTestId('popup-thumbnail').nth(n - 1).contentFrame();
  await expect(picture(1).getByText('İlk siparişinize özel indirim')).toBeVisible();
  await expect(picture(3).getByText('İlk siparişte indirim')).toBeVisible();
  // The pictures leave the keyboard alone, and the whole card can be clicked, the picture too.
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('IFRAME');
  const second = await page.getByTestId('popup-thumbnail').nth(1).boundingBox();
  await page.mouse.click(second!.x + second!.width / 2, second!.y + second!.height / 2);
  await expect(page.getByTestId('popup-ai-version-2')).toHaveAttribute('aria-pressed', 'true');
  if (process.env.SETUP_SHOT) await page.getByTestId('popup-ai-versions').screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-versions.png') });
  await page.getByTestId('popup-ai-mobile').click();
  await expect(picture(2).getByText('Aramıza hoş geldiniz')).toBeVisible();
  if (process.env.SETUP_SHOT) await page.getByTestId('popup-ai-versions').screenshot({ path: process.env.SETUP_SHOT.replace('.png', '-versions-phone.png') });
  await page.getByTestId('popup-ai-change').fill('başlık daha kısa olsun');
  await page.getByTestId('popup-ai-change').press('Enter');
  await expect(picture(2).getByText('Hoş geldiniz')).toBeVisible();
  await page.getByTestId('popup-ai-preview').click();
  await expect(page.getByTestId('preview-frame').contentFrame().getByText('Hoş geldiniz')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByTestId('popup-ai-use').click();
  await expect(page.getByTestId('popup-editor-shell').getByText('Hoş geldiniz').first()).toBeVisible();
});
