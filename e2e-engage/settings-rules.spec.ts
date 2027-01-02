import { readFileSync } from 'fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { answerDemoSignIn } from './demoSignIn';

/**
 * The three rules of every email as rows of Settings (LW-07). With the real server: each rule is changed, is still there after
 * a reload, and is put back. With made-up answers: how the rows look, open and closed, on four screen sizes.
 * LUCY_SHOTS=<folder> also saves pictures for a person to look at.
 */
interface Seed { email: string; password: string }
const seed = (): Seed => JSON.parse(readFileSync('e2e-engage/.auth/seed.json', 'utf8')) as Seed;
const SHOTS = process.env.LUCY_SHOTS;

async function open(page: Page, section: string): Promise<void> {
  const s = seed();
  await answerDemoSignIn(page);
  await page.goto(`/marketing?look=new&section=${section}`);
  await page.getByTestId('login-email').fill(s.email);
  await page.getByTestId('login-password').fill(s.password);
  await page.getByTestId('login-submit').click();
  await expect(page.locator('.lw h1')).toBeVisible({ timeout: 30_000 });
}
async function checkFits(page: Page, where: string): Promise<void> {
  const wider = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth - window.innerWidth,
    parts: [...document.querySelectorAll('#main-content, .lw-part, .lw-set, .lw-rule-form')].map((e) => e.scrollWidth - e.clientWidth).filter((w) => w > 0),
  }));
  expect(wider, where).toEqual({ page: 0, parts: [] });
}
async function shot(page: Page, name: string, part?: string): Promise<void> {
  if (!SHOTS) return;
  await page.waitForTimeout(350);
  if (part) await page.locator(part).screenshot({ path: `${SHOTS}/${name}.png` });
  else await page.screenshot({ path: `${SHOTS}/${name}.png` });
}
async function checkAccess(page: Page, part = '.lw'): Promise<void> {
  await page.waitForTimeout(500); // the entrance animation changes the colors for a moment
  const { violations } = await new AxeBuilder({ page }).include(part).analyze();
  expect(violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}
const row = (page: Page, id: string) => page.getByTestId(`rule-${id}`);
const button = (page: Page, id: string) => page.getByTestId(`rule-${id}-open`);
const limit = (page: Page) => page.getByLabel('The most you want to spend on emails in a month');

test('each rule is changed by keyboard or mouse, stays after a reload, and is put back', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page, 'settings');
  const before = (await row(page, 'limit').locator('small').textContent())!.split('.')[0]!; // "10,000 TL"

  // The limit, by keyboard only.
  await button(page, 'limit').focus();
  await page.keyboard.press('Enter');
  await expect(limit(page)).toHaveValue(before.replace(' TL', ''));
  await page.keyboard.press('Tab');
  await expect(limit(page)).toBeFocused();
  await page.keyboard.type('12.500');
  await expect(page.getByTestId('limit-is')).toContainText('12,500 TL a month. That is about');
  await page.keyboard.press('Enter');
  await expect(button(page, 'limit')).toBeFocused();
  await expect(row(page, 'limit')).toContainText('12,500 TL.');
  await expect(row(page, 'limit')).toContainText('Saved');

  await button(page, 'quiet').click();
  await page.getByTestId('quiet-on').check();
  await page.getByLabel('From').selectOption('23:00');
  await page.getByLabel('Until').selectOption('07:00');
  await expect(page.getByTestId('quiet-is')).toHaveText('Campaigns and reminders go out between 07:00 and 23:00, Istanbul time.');
  await page.getByTestId('rule-save').click();
  await expect(row(page, 'quiet')).toContainText('No campaigns or reminders between 23:00 and 07:00.');

  await button(page, 'often').click();
  await page.getByLabel('Two emails a week').check();
  await page.getByTestId('rule-save').click();
  await expect(row(page, 'often')).toContainText('At most two emails a week for each person');

  await page.reload();
  await expect(row(page, 'limit')).toContainText('12,500 TL.');
  await expect(row(page, 'quiet')).toContainText('between 23:00 and 07:00');
  await expect(row(page, 'often')).toContainText('two emails a week');

  // The page behind has only what has no row, and a way back.
  await page.getByTestId('settings-rules').click();
  await expect(page.getByRole('heading', { level: 1, name: 'More settings' })).toBeFocused();
  await expect(page.getByTestId('settings-timezone')).toBeVisible();
  await expect(page.getByTestId('settings-gate')).toHaveCount(0);
  await shot(page, 'rules-1440-more');
  await page.getByRole('link', { name: 'Settings' }).first().click();

  // Put back: the other tests send at any hour.
  await button(page, 'limit').click();
  await limit(page).fill(before);
  await page.getByTestId('rule-save').click();
  await expect(row(page, 'limit')).toContainText(`${before}.`);
  await button(page, 'quiet').click();
  await page.getByTestId('quiet-on').uncheck();
  await page.getByTestId('rule-save').click();
  await expect(row(page, 'quiet')).toContainText('Off. Emails can go out at any hour');
  await button(page, 'often').click();
  await page.getByLabel('Three emails a week').check();
  await page.getByTestId('rule-save').click();
  await expect(row(page, 'often')).toContainText('three emails a week');
  expect(errors).toEqual([]);
});

// ------------------------------------------------------------------------------------------------- made-up answers

const ago = (minutes: number): string => new Date(Date.now() - minutes * 60_000).toISOString();
const rules = {
  limit: { capMinor: 150_000, spentMinor: 22_400, currency: 'TRY', reached: false, renewsOn: '2027-02-01' }, price: { unitMinor: 5, currency: 'TRY' },
  quiet: { start: '21:00', end: '09:00', now: false }, often: { max: 3, windowHours: 168 }, timezone: 'Europe/Istanbul',
};
const GOOD = {
  sending: 'on', stopped: null, sendMode: 'live', missing: [], waiting: { email: 0, other: 0 }, whatsapp: false, rules,
  sender: { replyTo: 'hello@aureaskin.example', company: { kind: 'company', name: 'Auréa Kozmetik Ticaret A.Ş.', number: '0265017991000011', address: null } },
  connections: {
    website: { state: 'ok', sites: [{ id: 'w1', origin: 'https://www.aureaskin.example', state: 'ok', reason: null, proof: null, lastVisitAt: ago(4) }] },
    store: { state: 'ok', reason: null, lastOrderAt: ago(11), lastCartAt: ago(14) },
    email: { state: 'ok', domain: 'mail.aureaskin.example', from: 'hello@mail.aureaskin.example', senderName: 'Auréa Skin', reason: null, checkedAt: ago(95), records: { spf: 'found', dkim: [{ selector: 's1', code: 'found' }], dmarc: 'found' } },
    iys: { state: 'ok', lastPullAt: ago(6), data: { pullStatus: 'ok', pullErrorCode: null, late: 0, atRisk: 0, breached: 0, failed: 0, deadlineMissed: 0 } },
  },
};
const FULL = { ...GOOD, rules: { ...rules, limit: { ...rules.limit, spentMinor: 149_998, reached: true } } };
const UNSET = { ...GOOD, sending: 'never', missing: [{ code: 'no_budget_cap', message: 'x' }], rules: { ...rules, limit: null } };
const NIGHT = { ...GOOD, rules: { ...rules, quiet: { ...rules.quiet, now: true } } };

for (const [width, height] of [[1440, 1000], [1024, 900], [390, 844], [320, 640]] as const) {
  test(`how the rules look at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    let answer: unknown = GOOD;
    await page.route('**/api/engage/settings/state', (route) => route.fulfill({ json: answer }));
    await open(page, 'settings');
    await expect(row(page, 'limit')).toContainText('1,500 TL. 224 TL used in January');
    await checkFits(page, `closed at ${width}`);
    await shot(page, `rules-${width}-closed`, '#settings-emails');
    for (const id of ['limit', 'quiet', 'often']) {
      await button(page, id).click();
      await expect(button(page, id)).toHaveAttribute('aria-expanded', 'true');
      await checkFits(page, `${id} at ${width}`);
      await shot(page, `rules-${width}-${id}`, '#settings-emails');
      await checkAccess(page);
    }
    answer = FULL;
    await page.reload();
    await expect(page.locator('#state-title')).toHaveText('Your monthly limit is reached');
    await shot(page, `rules-${width}-reached`);
    await page.getByTestId('state-action').click();
    await expect(limit(page)).toBeFocused();
    await expect(limit(page)).toBeInViewport();
    await limit(page).fill('1.000');
    await page.getByTestId('rule-save').click();
    await expect(page.getByTestId('rule-problem')).toHaveText('You already used 1,499.98 TL this month. Choose more than that.');
    await checkFits(page, `problem at ${width}`);
    await shot(page, `rules-${width}-problem`);
    await checkAccess(page);
    answer = UNSET;
    await page.reload();
    await expect(row(page, 'limit')).toContainText('Not set yet. No email goes out without one');
    await shot(page, `rules-${width}-unset`);
    answer = NIGHT;
    await page.goto('/marketing?section=campaigns');
    await expect(page.getByTestId('night-notice')).toContainText('It is quiet until 09:00');
    await checkFits(page, `night at ${width}`);
    await shot(page, `rules-${width}-night`);
    await checkAccess(page, '[data-testid="night-notice"]');
  });
}
