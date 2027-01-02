import { readFileSync } from 'fs';
import path from 'path';
import pg from 'pg';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { answerDemoSignIn } from './demoSignIn';

/**
 * PX-19: pop-ups built by hand, the way the editor offers it and without correcting anything, then opened as a visitor
 * with the real website script. Each of these once said "Live now" while visitors saw less or their answers were lost.
 */
interface Seed { email: string; password: string; organizationId: string }
const seed = (): Seed => JSON.parse(readFileSync('e2e-engage/.auth/seed.json', 'utf8')) as Seed;
const API = 'http://127.0.0.1:3201';
const SDK_DIR = path.resolve('client/public/sdk/v1');
const LABEL = 'Hand-built shop';
const LONG_LABEL = 'Shop with a long list';
const host = `hand-built-${Date.now().toString(36)}.example.com`;

async function signIn(page: Page): Promise<void> {
  const s = seed();
  await answerDemoSignIn(page);
  await page.goto('/login');
  await page.getByTestId('login-email').fill(s.email);
  await page.getByTestId('login-password').fill(s.password);
  await page.getByTestId('login-submit').click();
  await expect(page).toHaveURL(/\/marketing$/, { timeout: 30_000 });
}

async function api<T>(page: Page, url: string, method = 'GET', body?: unknown): Promise<T> {
  return page.evaluate(async ([u, m, b]) => {
    const { fetchAPI } = await import('/src/lib/apiCore.ts' as string) as { fetchAPI: (p: string, o?: RequestInit) => Promise<unknown> };
    return fetchAPI(u as string, { method: m as string, ...(b === null ? {} : { body: JSON.stringify(b) }) });
  }, [`/engage/website/installations${url}`, method, body ?? null] as const) as Promise<T>;
}

/** A website that is live, with a key for its script. */
async function makeShop(page: Page, at = host, label = LABEL): Promise<{ id: string; siteKey: string }> {
  const { id } = await api<{ id: string }>(page, '', 'POST', { origin: `https://${at}`, label, environment: 'production' });
  const db = new pg.Client({ connectionString: process.env.ENGAGE_E2E_ADMIN_URL });
  await db.connect();
  try {
    await db.query(`UPDATE engage.website_installations SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days' WHERE id = $1`, [id]);
  } finally { await db.end(); }
  const { siteKey } = await api<{ siteKey: string }>(page, `/${id}/keys`, 'POST', {});
  await api(page, `/${id}/activate`, 'POST', {});
  await api(page, `/${id}/mode`, 'PUT', { mode: 'live' });
  return { id, siteKey };
}

async function openList(page: Page, label = LABEL): Promise<void> {
  await page.goto('/marketing');
  await page.getByTestId('hub-tab-website').click();
  await page.getByTestId('website-area-popups').click();
  await page.getByRole('button', { name: new RegExp(label) }).click();
  await expect(page.getByTestId('website-popups')).toBeVisible();
}

const add = (page: Page, ...types: string[]) => types.reduce((before, type) => before.then(() => page.getByTestId(`library-item-${type}`).click()), Promise.resolve());

async function build(page: Page, name: string, format: string | null, design: () => Promise<void>): Promise<string> {
  await openList(page);
  await page.getByTestId('popup-new').click();
  await page.getByTestId('popup-new-name').fill(name);
  if (format) await page.getByTestId('popup-new-format').selectOption(format);
  await page.getByTestId('popup-new-create').click();
  await expect(page.getByTestId('editor-toolbar')).toBeVisible();
  await design();
  await page.getByTestId('toolbar-save').click();
  await expect(page.getByTestId('save-status')).toHaveText('Saved');
  if (process.env.HAND_SHOT) await page.screenshot({ path: process.env.HAND_SHOT.replace('.png', `-${name}.png`) });
  await page.getByTestId('toolbar-exit').click();
  const row = page.locator('[data-testid^=popup-row-]').filter({ hasText: name });
  const id = (await row.getAttribute('data-testid'))!.replace('popup-row-', '');
  await row.getByRole('button', { name: 'Results' }).click();
  await page.getByTestId('popup-go-live-toggle').click();
  await expect(page.getByTestId('popup-schedule-form')).toBeVisible();
  return id;
}
async function goLive(page: Page): Promise<void> {
  await page.getByTestId('popup-schedule-submit').click();
  await expect(page.getByTestId('popup-lifecycle')).toContainText('Live now');
}

async function visit(browser: Browser, siteKey: string): Promise<Page> {
  const context = await browser.newContext();
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    if (url.host === host) {
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><html lang="en"><head><script>window.Messign=window.Messign||function(){(Messign.q=Messign.q||[]).push(arguments)};
        Messign('init',{siteKey:'${siteKey}'});Messign('popups');</script><script async src="https://www.messign.com/sdk/v1/loader.js"></script></head><body><h1>Shop</h1></body></html>` });
    }
    if (url.pathname.startsWith('/sdk/v1/')) return route.fulfill({ contentType: 'application/javascript', body: readFileSync(path.join(SDK_DIR, path.basename(url.pathname))) });
    if (url.pathname.startsWith('/api/engage/website/v1/')) return route.fulfill({ response: await route.fetch({ url: `${API}${url.pathname}${url.search}` }) });
    return route.abort();
  });
  const shop = await context.newPage();
  await shop.goto(`https://${host}/`);
  await expect(shop.getByRole('dialog')).toBeVisible();
  return shop;
}

/** The script may still be asking something: a request that is answered after the browser closed would fail the test. */
async function leave(shop: Page): Promise<void> {
  await shop.context().unrouteAll({ behavior: 'ignoreErrors' });
  await shop.context().close();
}

test.use({ actionTimeout: 15_000 });
test('a form, an image and steps built by hand do for a visitor what the editor shows', async ({ page, browser }) => {
  test.setTimeout(120_000);
  await signIn(page);
  const { id: site, siteKey } = await makeShop(page);
  const pause = (campaign: string) => api(page, `/${site}/popup-campaigns/${campaign}/pause`, 'POST', {});

  // A form with an email address and two questions, and an image nobody chose a picture for.
  const form = await build(page, 'Signup', null, async () => {
    await add(page, 'heading', 'image', 'form', 'email_field', 'input_field', 'input_field', 'button');
  });
  await expect(page.getByTestId('design-check-no_picture')).toBeVisible();
  for (const id of ['not_sent', 'same_name']) await expect(page.getByTestId(`design-check-${id}`)).toHaveCount(0);
  await goLive(page);
  await expect(page.getByTestId('live-problem-no_picture')).toBeVisible();
  const signup = await visit(browser, siteKey);
  const dialog = signup.getByRole('dialog');
  await expect(dialog.getByRole('heading')).toBeVisible();
  await expect(dialog.locator('img')).toHaveCount(0);
  for (const [i, answer] of ['visitor@example.com', 'Ada', 'Izmir'].entries()) await dialog.locator('input').nth(i).fill(answer);
  await dialog.getByRole('button', { name: 'Button' }).click();
  await expect.poll(async () => (await api<{ leads: Array<{ fields: object }> }>(page, `/${site}/popup-campaigns/${form}/leads`)).leads.map((l) => l.fields))
    .toEqual([{ email: 'visitor@example.com', field: 'Ada', field_2: 'Izmir' }]);
  await pause(form);

  // Steps: what was there first is Step 1, and with nothing selected a component goes into the open step.
  const steps = await build(page, 'Steps', 'multi_step', async () => {
    await add(page, 'heading', 'button');
    await page.getByTestId('prop-button-action-next_step').click();
    await page.getByTestId('step-strip-add').click();
    await expect(page.locator('[data-testid^=step-strip-tab-]')).toHaveCount(2);
    await page.getByTestId('tab-layers').click();
    await page.getByTestId('layer-ROOT').click();
    await page.getByTestId('tab-components').click();
    await add(page, 'text');
  });
  await expect(page.getByTestId('design-check-outside_steps')).toHaveCount(0);
  await goLive(page);
  const shop = await visit(browser, siteKey);
  await expect(shop.getByRole('dialog').getByRole('heading')).toBeVisible();
  await expect(shop.getByRole('dialog').getByText('Text', { exact: true })).toHaveCount(0);
  await shop.getByRole('dialog').getByRole('button', { name: 'Button' }).click();
  await expect(shop.getByRole('dialog').getByText('Text', { exact: true })).toBeVisible();
  await pause(steps);

  // Changing a live pop-up: visitors keep the published version until "Publish changes", and the app says so everywhere.
  const heading = async (words: string) => {
    await page.getByTestId('tab-layers').click();
    await page.locator('[data-testid^=layer-label-]').filter({ hasText: 'Heading' }).click();
    await page.getByTestId('prop-heading-text').fill(words);
    await page.getByTestId('tab-components').click();
    await page.getByTestId('toolbar-save').click();
    await expect(page.getByTestId('save-status')).toHaveText('Saved');
  };
  const offer = await build(page, 'Offer', null, async () => { await add(page, 'heading', 'button'); await heading('Ten percent'); });
  await goLive(page);
  const sees = async (words: string) => { const at = await visit(browser, siteKey); await expect(at.getByRole('dialog').getByRole('heading')).toHaveText(words); await leave(at); };
  await sees('Ten percent'); // and on without a reload: the editor opens what was just published
  await expect(page.getByTestId(`popup-row-${offer}`)).toBeVisible();
  await expect(page.getByTestId(`popup-waiting-${offer}`)).toHaveCount(0);
  await page.getByTestId(`popup-row-${offer}`).click();
  await expect(page.getByTestId('editor-toolbar')).toBeVisible();
  await expect(page.getByTestId('editor-live-changes')).toHaveCount(0);
  await heading('Twenty percent');
  await expect(page.getByTestId('editor-live-changes')).toContainText('Visitors still see the version you published');
  if (process.env.HAND_SHOT) await page.screenshot({ path: process.env.HAND_SHOT.replace('.png', '-waiting.png') });
  await sees('Ten percent');
  await page.getByTestId('toolbar-exit').click();
  await expect(page.getByTestId(`popup-waiting-${offer}`)).toBeVisible();
  await expect(page.getByTestId(`popup-results-open-${offer}`)).toHaveAttribute('aria-expanded', 'true'); // still open from before
  await expect(page.locator('[data-testid^=popup-waiting-changes-]')).toBeVisible();
  if (process.env.HAND_SHOT) await page.screenshot({ path: process.env.HAND_SHOT.replace('.png', '-results.png') });
  await page.getByTestId(`popup-row-${offer}`).click();
  await page.getByTestId('editor-publish-changes').click();
  await expect(page.getByTestId('editor-live-changes')).toContainText('Published.');
  await sees('Twenty percent');
  // Changed again, then changed back: nothing waits.
  await heading('Thirty percent');
  await expect(page.getByTestId('editor-publish-changes')).toBeVisible();
  await heading('Twenty percent');
  await expect(page.getByTestId('editor-publish-changes')).toHaveCount(0);
  await page.getByTestId('toolbar-exit').click();
  await expect(page.getByTestId(`popup-row-${offer}`)).toBeVisible();
  await expect(page.getByTestId(`popup-waiting-${offer}`)).toHaveCount(0);
  await pause(offer);

  // Nothing in the panel stops the saving, and no choice is out of reach.
  const link = await build(page, 'Link', null, async () => {
    await add(page, 'heading', 'button');
    const panel = (await page.getByTestId('properties-panel').boundingBox())!;
    for (const choice of ['close', 'open_url', 'next_step', 'previous_step', 'submit_form', 'enable_push']) {
      const box = (await page.getByTestId(`prop-button-action-${choice}`).boundingBox())!;
      expect(box.x, choice).toBeGreaterThanOrEqual(panel.x);
      expect(box.x + box.width, choice).toBeLessThanOrEqual(panel.x + panel.width);
    }
    await page.getByTestId('prop-button-action-enable_push').click();
    await expect(page.getByTestId('prop-button-action-enable-push-notice')).toBeVisible();
    // A click on the name of a setting changes nothing.
    await page.getByTestId('properties-panel').getByText('When clicked', { exact: true }).click();
    await expect(page.getByTestId('prop-button-action-enable_push')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('prop-button-action-close').click();
    await page.getByTestId('prop-button-action-open_url').click();
    if (process.env.HAND_SHOT) await page.screenshot({ path: process.env.HAND_SHOT.replace('.png', '-link.png') });
    await page.getByTestId('prop-button-label').fill('To the sale');
    await page.getByTestId('toolbar-save').click();
    await expect(page.getByTestId('save-status')).toHaveText('Saved');
    // The choice is still open, and the address needs no https://.
    await page.getByTestId('prop-button-action-url').fill('www.shop.example.com/indirim');
    await page.getByTestId('prop-button-action-url').press('Enter');
    await expect(page.getByTestId('prop-button-action-url')).toHaveValue('https://www.shop.example.com/indirim');
  });
  await goLive(page);
  const buyer = await visit(browser, siteKey);
  const goes = buyer.waitForRequest((r) => r.url() === 'https://www.shop.example.com/indirim');
  await buyer.getByRole('dialog').getByRole('button', { name: 'To the sale' }).or(buyer.getByRole('dialog').getByRole('link', { name: 'To the sale' })).click();
  await goes;
  await pause(link);
});

/** PX-19, C1 to C4, where only a real browser can tell: what is on the screen after a click, and what a key does. */
test('a click always shows something, a key never deletes by surprise, and leaving saves', async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page);
  const { id: site } = await makeShop(page, `long-${host}`, LONG_LABEL);
  for (let i = 1; i <= 24; i += 1) await api(page, `/${site}/popup-campaigns`, 'POST', { name: `Pop-up ${i}`, format: 'centered_modal' });
  await openList(page, LONG_LABEL);

  // Results of the last pop-up open where one can see them, and so do those of the one above it.
  const rows = page.locator('[data-testid^=popup-row-]');
  await expect(rows).toHaveCount(24);
  for (const row of [rows.last(), rows.nth(20)]) {
    await row.getByRole('button', { name: 'Results' }).click();
    await expect(page.getByTestId('popup-results')).toHaveCount(1);
    await expect(page.getByTestId('popup-results')).toContainText((await row.locator('p').first().textContent())!);
    await expect(row).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId('popup-results-close')).toBeInViewport({ ratio: 1 });
  }
  if (process.env.HAND_SHOT) await page.screenshot({ path: process.env.HAND_SHOT.replace('.png', '-results.png') });
  await page.getByTestId('popup-results-close').click();

  await rows.last().click();
  await expect(page.getByTestId('editor-toolbar')).toBeVisible();
  await add(page, 'form', 'email_field', 'countdown');
  await expect(page.getByTestId('library-note')).toBeInViewport();
  await expect(page.getByTestId('library-note')).toHaveText('Countdown does not fit into the Form, so it is now next to it.');
  if (process.env.HAND_SHOT) await page.screenshot({ path: process.env.HAND_SHOT.replace('.png', '-note.png') });

  await add(page, 'button');
  await page.getByTestId('prop-button-fullWidth').click();
  await page.keyboard.press('Backspace');
  await expect(page.getByTestId('prop-button-fullWidth')).toBeChecked();

  // Typed and left at once: no question, and the words are there the next time.
  await page.getByTestId('prop-button-label').fill('Typed at the last moment');
  await page.getByTestId('toolbar-exit').click();
  await expect(page.getByTestId('website-popups')).toBeVisible();
  await rows.last().click();
  await expect(page.getByTestId('editor-canvas').getByText('Typed at the last moment')).toBeVisible();
});

/** PX-19, C5 to C8, where only a real browser can tell: real sizes, a real double click, real keys. */
test('the design follows the view, the letters and the finger', async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page);
  const { id: site } = await makeShop(page, `follow-${host}`, 'Shop that follows');
  await api(page, `/${site}/popup-campaigns`, 'POST', { name: 'Follows', format: 'multi_step' });
  await openList(page, 'Shop that follows');
  await page.locator('[data-testid^=popup-row-]').first().click();
  const canvas = page.getByTestId('editor-canvas');
  const sizeOf = (words: string) => canvas.getByText(words, { exact: true }).evaluate((el) => getComputedStyle(el).fontSize);
  await add(page, 'step', 'heading', 'text', 'button');

  // A double click on words, then only the keyboard. The design has every letter at once.
  await canvas.getByText('Heading', { exact: true }).dblclick();
  await page.keyboard.type('Welcome back');
  await expect(canvas.getByText('Welcome back', { exact: true })).toBeVisible();
  await expect(page.getByTestId('prop-heading-text')).toBeFocused();
  await canvas.getByText('Button', { exact: true }).dblclick();
  await page.keyboard.type('Show me');
  await expect(canvas.getByText('Show me', { exact: true })).toBeVisible();
  await page.getByTestId('toolbar-undo').click();
  await expect(canvas.getByText('Button', { exact: true })).toBeVisible();
  await expect(canvas.getByText('Welcome back', { exact: true })).toBeVisible();

  // Every kind of text says the size it really has, on the computer and on a phone.
  await canvas.getByText('Welcome back', { exact: true }).click();
  for (const level of ['1', '2', '3', '4', '5', '6']) {
    await page.getByTestId('prop-heading-level').selectOption(level);
    const real = String(Math.round(parseFloat(await sizeOf('Welcome back'))));
    await expect(page.getByTestId('prop-heading-fontSize')).toHaveValue(real);
    await page.getByTestId('responsive-breakpoint-mobile').click();
    await expect(page.getByTestId('responsive-mobile-fontSize')).toHaveValue(real);
    await page.getByTestId('responsive-breakpoint-desktop').click();
  }
  await page.getByTestId('prop-heading-level').selectOption('1');

  // A setting for the phone is in sight while it is typed, and only there.
  await page.getByTestId('responsive-breakpoint-mobile').click();
  await expect(page.getByTestId('simulated-page')).toHaveAttribute('data-viewport', 'mobile');
  await page.getByTestId('responsive-mobile-fontSize').fill('20');
  await expect.poll(() => sizeOf('Welcome back')).toBe('20px');
  if (process.env.HAND_SHOT) await page.screenshot({ path: process.env.HAND_SHOT.replace('.png', '-phone.png') });
  await page.getByTestId('viewport-desktop').click();
  await expect.poll(() => sizeOf('Welcome back')).toBe('32px');
  await expect(page.getByTestId('responsive-breakpoint-desktop')).toHaveAttribute('aria-pressed', 'true');

  // Nothing under the mouse, and the buttons of the open step are there, at least 32 by 32.
  await page.mouse.move(700, 700);
  for (const name of ['Move Step 1 earlier', 'Move Step 1 later', 'Duplicate Step 1', 'Delete Step 1']) {
    const tool = page.getByTestId('step-strip').getByLabel(name);
    await expect(tool).toBeVisible();
    const box = (await tool.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(32);
  }
  await page.getByTestId('step-strip').getByLabel('Delete Step 1').click();
  await expect(page.getByTestId('step-delete-guard')).toContainText('Delete Step 1 and everything in it?');
  if (process.env.HAND_SHOT) await page.screenshot({ path: process.env.HAND_SHOT.replace('.png', '-step.png') });
  await page.keyboard.press('Enter'); // the safe answer has the focus
  await expect(canvas.getByText('Welcome back', { exact: true })).toBeVisible();
  await page.getByTestId('step-strip').getByLabel('Delete Step 1').click();
  await page.getByTestId('step-delete-confirm').click();
  await expect(page.getByTestId('step-strip').getByRole('tab')).toHaveCount(0);
  await page.getByTestId('toolbar-undo').click();
  await expect(canvas.getByText('Welcome back', { exact: true })).toBeVisible();
});
