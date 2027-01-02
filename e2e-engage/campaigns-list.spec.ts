import { readFileSync } from 'fs';
import AxeBuilder from '@axe-core/playwright';
import pg from 'pg';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { answerDemoSignIn } from './demoSignIn';

/**
 * Everything a shop makes on one page (LW-11), with a real server and database behind it: a design becomes an email that is
 * sent, a pop-up goes live, is paused, finished and used again, an automatic message is turned off and on, a notification is
 * thrown away. LUCY_SHOTS=<folder> also saves pictures for a person to look at.
 */
interface Seed { email: string; password: string; organizationId: string }
const seed = (): Seed => JSON.parse(readFileSync('e2e-engage/.auth/seed.json', 'utf8')) as Seed;
const SHOTS = process.env.LUCY_SHOTS;
const suffix = Date.now().toString(36);

async function openWork(page: Page): Promise<void> {
  const s = seed();
  await answerDemoSignIn(page);
  await page.goto('/marketing?look=new&section=campaigns');
  await page.getByTestId('login-email').fill(s.email);
  await page.getByTestId('login-password').fill(s.password);
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('view-journeys')).toBeVisible({ timeout: 30_000 });
}
async function api<T>(page: Page, url: string, method = 'GET', body?: unknown): Promise<T> {
  return page.evaluate(async ([u, m, b]) => {
    const { fetchAPI } = await import('/src/lib/apiCore.ts' as string) as { fetchAPI: (p: string, o?: RequestInit) => Promise<unknown> };
    return fetchAPI(u as string, { method: m as string, ...(b === null ? {} : { body: JSON.stringify(b) }) });
  }, [`/engage${url}`, method, body ?? null] as const) as Promise<T>;
}
async function inDatabase<T extends pg.QueryResultRow>(sql: string, values: unknown[]): Promise<T[]> {
  const db = new pg.Client({ connectionString: process.env.ENGAGE_E2E_ADMIN_URL });
  await db.connect();
  try { return (await db.query<T>(sql, values)).rows; } finally { await db.end(); }
}
/** A website whose visitors see what is live on it. */
async function makeSite(page: Page, host: string): Promise<string> {
  const { id } = await api<{ id: string }>(page, '/website/installations', 'POST', { origin: `https://${host}-${suffix}.example.com`, label: host, environment: 'production' });
  await inDatabase(`UPDATE engage.website_installations SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days' WHERE id = $1`, [id]);
  await api(page, `/website/installations/${id}/activate`, 'POST', {});
  await api(page, `/website/installations/${id}/mode`, 'PUT', { mode: 'live' });
  return id;
}
/** What the AI email studio leaves behind when Lucy has finished a design. */
async function makeDesign(subject: string): Promise<string> {
  const org = seed().organizationId;
  const [{ id }] = await inDatabase<{ id: string }>(`INSERT INTO engage.ai_email_projects (organization_id, created_by, title, latest_status) VALUES ($1, gen_random_uuid(), 'A letter', 'ready') RETURNING id`, [org]) as [{ id: string }];
  await inDatabase(`INSERT INTO engage.ai_email_generations (project_id, organization_id, version_number, prompt, copy_deck, compiled_html) VALUES ($1, $2, 1, 'A letter about new things', $3::jsonb, $4)`,
    [id, org, JSON.stringify({ subjectLine: subject }), `<body style="margin:0;font-family:Arial"><div style="height:300px;background:#8e6bbf"></div><h1 style="padding:30px;text-align:center">${subject}</h1><p style="padding:0 40px">Dear {{first_name | default: "friend"}}, we put a few things together.</p><a href="{{unsubscribe_url}}">Stop these emails</a></body>`]);
  return id;
}

/** Neither the page nor what is open over it scrolls sideways, and nothing in a card is cut off. */
async function checkFits(page: Page, where: string): Promise<void> {
  const wider = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth - window.innerWidth,
    parts: [...document.querySelectorAll('#main-content, .lw-side, .lw-dialog, .lw-card-say, .lw-works > li > button')].filter((e) => e.scrollWidth - e.clientWidth > 1).map((e) => e.className || e.id),
  }));
  expect(wider, where).toEqual({ page: 0, parts: [] });
}
async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}
/** The whole list: the page scrolls inside its own box, so the window is made as high as the list for a moment. */
async function shotAll(page: Page, name: string): Promise<void> {
  const size = page.viewportSize()!;
  if (!SHOTS) return;
  const high = await page.evaluate(() => document.querySelector('#main-content')!.scrollHeight);
  await page.setViewportSize({ ...size, height: high + 80 });
  await shot(page, name);
  await page.setViewportSize(size);
}
async function checkAccess(page: Page, part: string): Promise<void> {
  await page.waitForTimeout(500); // the entrance animation changes the colors for a moment
  const { violations } = await new AxeBuilder({ page }).include(part).exclude('.lw-art').analyze();
  expect(violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}
/** The other tests make things too, so what is looked for may be behind "Show more". */
async function showAll(page: Page): Promise<void> {
  await expect(page.getByTestId('work')).toHaveAttribute('aria-busy', 'false');
  for (const part of ['waiting', 'running', 'finished']) if (await page.getByTestId(`work-more-${part}`).count()) await page.getByTestId(`work-more-${part}`).click();
}
const card = (page: Page, name: string): Locator => page.locator('.lw-card').filter({ has: page.getByRole('heading', { name, exact: true }) });
const row = (page: Page, name: string): Locator => page.locator('.lw-works > li > button').filter({ has: page.getByText(name, { exact: true }) });
const side = (page: Page): Locator => page.getByTestId('work-panel');
async function back(page: Page): Promise<void> {
  await page.getByTestId('menu-campaigns').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Campaigns' })).toBeVisible();
  await showAll(page);
}

test('a design waits, gets its people, is sent, and is finished', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 900 });
  const subject = `A calm start ${suffix}`;
  const unwanted = `Not this one ${suffix}`;
  const id = await makeDesign(subject);
  await makeDesign(unwanted);
  await openWork(page);
  await api(page, '/templates', 'POST', { key: `studio-${id.replace(/-/g, '').slice(0, 20)}`, name: subject, subject, html: '<h1>Hello</h1><a href="{{unsubscribe_url}}">Stop these emails</a>' });
  await page.reload();
  await showAll(page);
  await expect(card(page, subject)).toContainText('The design is ready. Nobody has got it yet.');
  await expect(card(page, subject).locator('iframe')).toHaveCount(1);
  await expect(card(page, unwanted)).toContainText('Not finished yet.');
  await shot(page, 'work-1440-waiting');

  await card(page, unwanted).getByRole('button', { name: /^Delete/ }).click();
  await checkAccess(page, '.lw-dialog');
  await shot(page, 'work-1440-delete');
  await page.getByTestId('work-delete-yes').click();
  await expect(page.getByTestId('work-delete')).toHaveCount(0);
  await expect(card(page, unwanted)).toHaveCount(0);

  await card(page, subject).getByRole('button', { name: /^Choose who gets it/ }).click();
  await expect(page.getByTestId('campaign-template').locator('option:checked')).toContainText(subject);
  const name = `Calm ${suffix}`;
  // Only people who bought: the customers with a cart are read by customer-trace.spec.ts, which looks at their newest message.
  const segment = await api<{ segment: { id: string } }>(page, '/segments', 'POST', { key: `calm-${suffix}`, name: `Buyers who said yes ${suffix}`, definition: { where: { all: [{ field: 'consent.email', op: 'eq', value: 'granted' }, { field: 'orders.count', op: 'gte', value: 1 }] } } });
  await page.keyboard.press('Escape');
  await page.reload();
  await showAll(page);
  await card(page, subject).getByRole('button', { name: /^Choose who gets it/ }).click();
  await page.getByLabel('Campaign name').fill(name);
  await page.getByTestId('campaign-segment').selectOption(segment.segment.id);
  await page.getByTestId('check-campaign').click();
  await page.getByTestId('confirm-campaign').check();
  await page.getByTestId('send-campaign').click();

  // What was just sent opens beside the list, and the page follows it until everybody has it.
  await expect(side(page).getByRole('heading', { name })).toBeVisible();
  await expect(page.getByTestId('hub-panel')).toHaveCount(0);
  await expect(side(page)).toContainText('Finished', { timeout: 45_000 });
  await shot(page, 'work-1440-sent');
  await page.keyboard.press('Escape');
  await showAll(page);
  await expect(row(page, name)).toBeFocused();
  await expect(row(page, name)).toContainText('Sent today');
  await expect(card(page, subject), 'it is that email now, and no longer a design that waits').toHaveCount(0);

  await row(page, name).click();
  await side(page).getByTestId('work-again').click();
  await expect(page.getByTestId('campaign-template').locator('option:checked')).toContainText(subject);
  await expect(page.getByTestId('campaign-segment')).toHaveValue(segment.segment.id);
  expect(errors).toEqual([]);
});

test('a pop-up goes live, is paused and turned on, is finished, and is used again', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openWork(page);
  const site = await makeSite(page, 'list-shop');
  const name = `Free delivery ${suffix}`;
  await api(page, `/website/installations/${site}/popup-campaigns`, 'POST', { name, format: 'centered_modal' });
  await page.reload();
  await showAll(page);
  await expect(card(page, name)).toContainText('Not on your website yet.');
  await card(page, name).getByRole('button', { name: /^Go on with it/ }).click();
  await expect(page.getByTestId('editor-toolbar')).toBeVisible();
  await page.getByTestId('library-item-heading').click();
  await page.getByTestId('toolbar-save').click();
  await expect(page.getByTestId('save-status')).toHaveText('Saved');
  await page.getByTestId('toolbar-exit').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Campaigns' }), 'leaving the editor leads back to the list').toBeVisible();

  await showAll(page);
  await card(page, name).getByRole('button', { name: /^Put it live/ }).click();
  await page.getByTestId('popup-go-live-toggle').click();
  await page.getByTestId('popup-schedule-submit').click();
  await expect(page.getByTestId('popup-lifecycle')).toContainText('Live now');
  await back(page);
  await expect(row(page, name)).toContainText('Live on your website');
  await expect(row(page, name)).toContainText('Nobody has seen it yet');

  await row(page, name).click();
  await expect(side(page)).toContainText('Live');
  await checkAccess(page, '.lw-side');
  await shot(page, 'work-1440-popup');
  await side(page).getByTestId('work-pause').click();
  await expect(side(page)).toContainText('Paused. Nobody sees it.');
  await side(page).getByTestId('work-on').click();
  await expect(side(page)).toContainText('Live on your website.');
  await side(page).getByTestId('work-pause').click();
  await side(page).getByTestId('work-stop').click();
  await checkAccess(page, '.lw-side');
  await side(page).getByTestId('work-yes').click();
  await expect(side(page)).toContainText('Ended today');
  await side(page).getByTestId('work-again').click();
  await expect(page.getByTestId('editor-toolbar')).toBeVisible();
  await page.getByTestId('toolbar-exit').click();
  await showAll(page);
  await expect(card(page, name), 'a new one that nobody sees yet').toHaveCount(1);
  await expect(row(page, name)).toContainText('Ended today');
});

test('an automatic message is turned off and on again, and a notification is thrown away', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openWork(page);
  await showAll(page);
  const { items } = await api<{ items: Array<{ kind: string; id: string; name: string; state: string }> }>(page, '/work');
  const auto = items.find((i) => i.kind === 'automatic' && i.state === 'on')!;
  await page.getByTestId(`work-row-automatic-${auto.id}`).click();
  await expect(side(page).getByTestId('work-facts')).toContainText('got it in all');
  await shot(page, 'work-1440-automatic');
  await side(page).getByTestId('work-stop').click();
  await expect(side(page).getByTestId('work-question')).toContainText('You can turn it on again any time.');
  await side(page).getByTestId('work-yes').click();
  await expect(side(page)).toContainText('Turned off. Nobody gets it.');
  await side(page).getByTestId('work-on').click();
  await expect(side(page)).toContainText('On since');
  await page.keyboard.press('Escape');

  const site = await makeSite(page, 'bell-shop');
  const name = `Night balm ${suffix}`;
  await inDatabase(`INSERT INTO engage.website_push_campaigns (organization_id, installation_id, name, title, body, status) VALUES ($1, $2, $3, 'It is back', 'For as long as it lasts', 'draft')`, [seed().organizationId, site, name]);
  await page.reload();
  await showAll(page);
  await expect(card(page, name)).toContainText('It is back');
  await card(page, name).getByRole('button', { name: /^Go on with it/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Pop-ups and notifications' })).toBeVisible();
  await expect(page.locator('input').filter({ visible: true }).first()).toBeVisible();
  await expect.poll(() => page.locator('input, textarea').evaluateAll((all) => all.map((e) => (e as HTMLInputElement).value))).toContain('It is back');
  await back(page);
  await card(page, name).getByRole('button', { name: /^Delete/ }).click();
  await page.getByTestId('work-delete-yes').click();
  await expect(page.getByTestId('work-delete')).toHaveCount(0);
  await expect(card(page, name)).toHaveCount(0);
});

/** Made-up things in every state, so that each width shows all of them. */
const DAY = 86_400_000;
const ago = (days: number): string => new Date(Date.now() - days * DAY).toISOString();
const SITE = { id: '11111111-1111-4111-8111-111111111111', origin: 'https://www.a-shop-with-a-rather-long-address.example' };
const LONG = `Kahramanmaraş'taki ${'çok-uzun-isimli-'.repeat(4)}kampanya`;
const made = (kind: string, n: number, name: string, state: string, o: object = {}) => ({
  kind, id: `${n}0000000-0000-4000-8000-000000000000`, name, state, channel: kind === 'popup' ? null : kind === 'notification' ? 'push' : 'email', at: ago(n), endsAt: null, changed: false,
  site: kind === 'popup' || kind === 'notification' ? SITE : null, hidden: null, journeyId: kind === 'email' ? `j${n}` : null, audience: null, compared: false, templateId: null, segmentId: null, asks: false, ready: null, ...o,
});
const ITEMS = [
  made('design', 1, 'A calm start to the year', 'draft', { templateId: 't' }), made('popup', 2, LONG, 'draft'), made('notification', 3, 'Back in stock', 'draft'),
  made('email', 4, 'January sale', 'going', { audience: 12840 }), made('automatic', 5, LONG, 'on', { changed: true }), made('popup', 6, 'Exit offer', 'off', { asks: true }),
  made('email', 7, 'Gift guide', 'sent', { compared: true, templateId: 't' }), made('email', 8, 'Autumn letter', 'stopped'),
];
async function answer(page: Page, items: object[]): Promise<void> {
  await page.route('**/api/engage/work', (r) => r.fulfill({ json: { items, pushHold: null, more: false } }));
  await page.route(/\/api\/engage\/work\/\w+\/[^/]+\/picture/, (r) => r.fulfill({ json: { picture: r.request().url().includes('/notification/') ? { type: 'notification', title: 'It is back', body: 'For as long as it lasts', icon: null, image: null }
    : r.request().url().includes('/popup/') ? null : { type: 'email', subject: 'Good to have you here', html: '<div style="height:400px;background:#8e6bbf"></div>' } } }));
  await page.route(/\/api\/engage\/work\/\w+\/[^/]+\/number/, (r) => r.fulfill({ json: { people: 9200, week: 1310, waiting: 0, acted: 812, actedWeek: 42 } }));
  await page.route(/\/journeys\/j7\/analytics/, (r) => r.fulfill({ json: { windowHours: 72, conversion: { treatment: { n: 2180, converted: 135 }, holdout: { n: 1000, converted: 25 }, uplift: { difference: 0.037, significant: true } } } }));
}

for (const [width, height] of [[1440, 900], [1024, 768], [390, 844], [320, 640]] as const) {
  test(`fits at ${width} wide, and passes the automatic accessibility check`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await answer(page, ITEMS);
    await openWork(page);
    await page.getByTestId(/^work-row-email-7/).scrollIntoViewIfNeeded();
    await expect(page.getByTestId(/^work-row-email-7/)).toContainText('It helped');
    await checkFits(page, 'list');
    await checkAccess(page, '.lw');
    await shotAll(page, `work-${width}-list`);
    for (const key of ['email-7', 'automatic-5', 'popup-6', 'email-4']) {
      await page.getByTestId(new RegExp(`^work-row-${key}`)).click();
      await expect(side(page)).toBeVisible();
      await expect(side(page).locator('.lw-side-do')).toBeVisible();
      await checkFits(page, key);
      await checkAccess(page, '.lw-side');
      await shot(page, `work-${width}-${key}`);
      await page.keyboard.press('Escape');
      await expect(side(page)).toHaveCount(0);
      await expect(page.getByTestId(new RegExp(`^work-row-${key}`))).toBeFocused();
    }
    await page.unroute('**/api/engage/work');
    await answer(page, []);
    await page.reload();
    await expect(page.getByTestId('work-nothing')).toBeVisible();
    await checkFits(page, 'nothing');
    await checkAccess(page, '.lw');
    await shot(page, `work-${width}-nothing`);
  });
}
