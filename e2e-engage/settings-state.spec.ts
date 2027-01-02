import { readFileSync } from 'fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { answerDemoSignIn } from './demoSignIn';

/**
 * The first part of Settings (LW-06). With the real server: stopping all emails and letting them go again, and where else
 * that is said. With made-up answers of the server: how the other states look, on four screen sizes.
 * LUCY_SHOTS=<folder> also saves pictures for a person to look at.
 */
interface Seed { email: string; password: string }
const seed = (): Seed => JSON.parse(readFileSync('e2e-engage/.auth/seed.json', 'utf8')) as Seed;
const SHOTS = process.env.LUCY_SHOTS;

async function openSettings(page: Page): Promise<void> {
  const s = seed();
  await answerDemoSignIn(page);
  await page.goto('/marketing?look=new&section=settings');
  await page.getByTestId('login-email').fill(s.email);
  await page.getByTestId('login-password').fill(s.password);
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('state')).toBeVisible({ timeout: 30_000 });
}
async function checkFits(page: Page, where: string): Promise<void> {
  const wider = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth - window.innerWidth,
    parts: [...document.querySelectorAll('#main-content, .lw-dialog, .lw-side, .lw-conn, .lw-state')].map((e) => e.scrollWidth - e.clientWidth).filter((w) => w > 0),
  }));
  expect(wider, where).toEqual({ page: 0, parts: [] });
}
async function shot(page: Page, name: string): Promise<void> {
  if (!SHOTS) return;
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}
async function checkAccess(page: Page, part: string): Promise<void> {
  await page.waitForTimeout(500); // the entrance animation changes the colors for a moment
  const { violations } = await new AxeBuilder({ page }).include(part).analyze();
  expect(violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}
const title = (page: Page) => page.locator('#state-title');

test('stops all emails, says so everywhere, and lets them go again', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openSettings(page);
  await shot(page, 'state-1440-real');
  await checkAccess(page, '.lw');

  await page.getByTestId('stop-emails').click();
  await expect(page.getByRole('dialog', { name: 'Stop all emails?' })).toBeVisible();
  await shot(page, 'state-1440-stop');
  await checkAccess(page, '.lw-dialog');
  await page.getByTestId('sending-no').click();
  await expect(page.getByTestId('stop-emails')).toBeFocused();

  try {
    await page.getByTestId('stop-emails').click();
    await page.getByTestId('sending-yes').click();
    await expect(title(page)).toHaveText('You stopped all emails');
    await expect(title(page)).toBeFocused();
    await expect(page.getByTestId('stop-emails')).toHaveCount(0);
    await expect(page.getByTestId('settings-attention-dot').first()).toBeVisible();
    await shot(page, 'state-1440-stopped');
    await checkAccess(page, '.lw');

    // The same is said where somebody would wonder why nothing leaves.
    await page.getByTestId('menu-lucy').click();
    await expect(page.getByTestId('hold-notice')).toContainText('You stopped all emails.');
    await shot(page, 'state-1440-home');
    await page.getByTestId('menu-campaigns').click();
    await expect(page.getByTestId('hold-notice')).toContainText('You stopped all emails.');
    await shot(page, 'state-1440-campaigns');
    await page.getByTestId('hold-notice').getByRole('button').click();
    await page.reload();
    await expect(title(page)).toHaveText('You stopped all emails');
  } finally {
    await page.getByTestId('state-action').click();
    await expect(page.getByRole('dialog', { name: 'Let emails go out again?' })).toBeVisible();
    await shot(page, 'state-1440-let-go');
    await page.getByTestId('sending-yes').click();
    await expect(page.getByTestId('stop-emails')).toBeVisible();
  }
  await expect(title(page)).toBeFocused();
  await page.getByTestId('menu-lucy').click();
  await expect(page.getByTestId('hold-notice')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('each connection opens at the side and gives the focus back; the pages behind have a way back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openSettings(page);
  for (const id of ['website', 'store', 'email', 'iys']) {
    await page.getByTestId(`connection-${id}`).click();
    await expect(page.getByTestId('connection-panel')).toBeVisible();
    await checkFits(page, id);
    await checkAccess(page, '.lw-side');
    await shot(page, `state-1440-real-${id}`);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('connection-panel')).toHaveCount(0);
    await expect(page.getByTestId(`connection-${id}`)).toBeFocused();
  }
  for (const [row, name] of [['settings-rules', 'More settings'], ['settings-website', 'Your website']]) {
    await page.getByTestId(row).click();
    await expect(page.getByRole('heading', { level: 1, name })).toBeFocused();
    await page.getByRole('link', { name: 'Settings' }).first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeFocused();
  }
  // "You" is the last part of the page and has its own address.
  await page.getByTestId('menu-me').click();
  await expect(page).toHaveURL(/section=account$/);
  await expect(page.getByRole('heading', { level: 2, name: 'You' })).toBeFocused();
  await expect(page.getByTestId('account-sign-out')).toBeInViewport();
});

// ------------------------------------------------------------------------------------------------- made-up answers

const ago = (minutes: number): string => new Date(Date.now() - minutes * 60_000).toISOString();
const GOOD = {
  sending: 'on', stopped: null, sendMode: 'live', missing: [], waiting: { email: 0, other: 0 }, whatsapp: false,
  sender: { replyTo: 'hello@aureaskin.example', company: { kind: 'company', name: 'Auréa Kozmetik Ticaret A.Ş.', number: '0265017991000011', address: null } },
  rules: {
    limit: { capMinor: 150_000, spentMinor: 22_400, currency: 'TRY', reached: false, renewsOn: '2027-02-01' }, price: { unitMinor: 5, currency: 'TRY' },
    quiet: { start: '21:00', end: '09:00', now: false }, often: { max: 3, windowHours: 168 }, timezone: 'Europe/Istanbul',
  },
  connections: {
    website: { state: 'ok', sites: [{ id: 'w1', origin: 'https://www.aureaskin.example', state: 'ok', reason: null, proof: null, lastVisitAt: ago(4) }] },
    store: { state: 'ok', reason: null, lastOrderAt: ago(11), lastCartAt: ago(14) },
    email: { state: 'ok', domain: 'mail.aureaskin.example', from: 'hello@mail.aureaskin.example', senderName: 'Auréa Skin', reason: null, checkedAt: ago(95), records: { spf: 'found', dkim: [{ selector: 's1', code: 'found' }], dmarc: 'found' } },
    iys: { state: 'ok', lastPullAt: ago(6), data: { pullStatus: 'ok', pullErrorCode: null, late: 0, atRisk: 0, breached: 0, failed: 0, deadlineMissed: 0 } },
  },
};
const HOLD = {
  ...GOOD, missing: [{ code: 'readiness_missing', message: 'x', items: ['email_domain_authenticated'] }], waiting: { email: 12, other: 0 },
  connections: { ...GOOD.connections, email: { ...GOOD.connections.email, state: 'bad', reason: 'records_missing', records: { spf: 'found', dkim: [{ selector: 's1', code: 'dkim_missing' }], dmarc: 'dmarc_missing' } } },
};
const NEW = {
  ...GOOD, sending: 'never', sendMode: 'off', missing: [{ code: 'no_email_account', message: 'x' }],
  connections: {
    website: { state: 'none', sites: [] }, store: { state: 'none', reason: null, lastOrderAt: null, lastCartAt: null },
    email: { state: 'none', domain: null, from: null, senderName: null, reason: 'no_account', checkedAt: null, records: null }, iys: { state: 'none', lastPullAt: null, data: null },
  },
};
const STATES = { good: [GOOD, 'Everything works'], hold: [HOLD, 'Your emails are on hold'], new: [NEW, 'Nothing is connected yet'] } as const;

for (const [width, height] of [[1440, 1000], [1024, 900], [390, 844], [320, 640]] as const) {
  test(`how the states look at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    let answer: unknown = GOOD;
    await page.route('**/api/engage/settings/state', (route) => route.fulfill({ json: answer }));
    await openSettings(page);
    for (const [name, [state, says]] of Object.entries(STATES)) {
      answer = state;
      await page.reload();
      await expect(title(page)).toHaveText(says);
      await checkFits(page, `${name} at ${width}`);
      await shot(page, `state-${width}-${name}`);
      await checkAccess(page, '.lw');
    }
    answer = HOLD;
    await page.reload();
    await page.getByTestId('state-action').click();
    await expect(page.getByTestId('records')).toContainText('_dmarc.mail.aureaskin.example');
    await checkFits(page, `records at ${width}`);
    await shot(page, `state-${width}-records`);
    await checkAccess(page, '.lw-side');
  });
}
