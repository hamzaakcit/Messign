import { readFileSync } from 'fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { answerDemoSignIn } from './demoSignIn';

/**
 * Who works here and what changed, as parts of Settings (LW-09). With the real server: a change is in the list at once, with who
 * did it, and the choice who hears is kept after a reload. With made-up answers: how the rows and the list look on four screen
 * sizes. LUCY_SHOTS=<folder> also saves pictures for a person to look at.
 */
interface Seed { email: string; password: string }
const seed = (): Seed => JSON.parse(readFileSync('e2e-engage/.auth/seed.json', 'utf8')) as Seed;
const SHOTS = process.env.LUCY_SHOTS;

async function open(page: Page): Promise<void> {
  const s = seed();
  await answerDemoSignIn(page);
  await page.goto('/marketing?look=new&section=settings');
  await page.getByTestId('login-email').fill(s.email);
  await page.getByTestId('login-password').fill(s.password);
  await page.getByTestId('login-submit').click();
  await expect(page.locator('.lw h1')).toBeVisible({ timeout: 30_000 });
}
async function checkFits(page: Page, where: string): Promise<void> {
  const wider = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth - window.innerWidth,
    parts: [...document.querySelectorAll('#main-content, .lw-part, .lw-set, .lw-set-words, .lw-rule-form, .lw-side, .lw-side-body, .lw-story li')].map((e) => e.scrollWidth - e.clientWidth).filter((w) => w > 0),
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
const story = (page: Page) => page.getByTestId('records-panel').locator('.lw-story li');

test('a change is in the list at once with who did it, and who hears is kept after a reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page);
  const me = page.locator('[data-testid^="rule-person-"][data-testid$="-open"]').filter({ hasText: '(you)' });
  await expect(me).toContainText('Gets an email when something breaks');
  await expect(page.getByTestId('no-mail-yet')).toBeVisible(); // the test server has no address to send from, and says so

  // By keyboard only.
  await me.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('alerts-on')).toBeFocused();
  await page.keyboard.press('Space');
  await page.keyboard.press('Enter');
  await expect(me).toBeFocused();
  await expect(me).toContainText('Saved');
  await expect(page.getByTestId('records-last')).toContainText('gets no more emails when something breaks. You, today');
  await page.reload();
  await expect(me).not.toContainText('Gets an email when something breaks');

  await page.getByTestId('rule-often-open').click();
  await page.getByLabel('Five emails a week').check();
  await page.getByTestId('rule-save').click();
  await expect(page.getByTestId('records-last')).toContainText('Nobody gets more than 5 emails');

  await page.getByTestId('records-open').click();
  await expect(story(page).first()).toContainText('Nobody gets more than 5 emails');
  await expect(story(page).first()).toContainText('You');
  await expect(story(page).nth(1)).toContainText('gets no more emails when something breaks');
  await expect(page.getByTestId('records-broken')).toHaveCount(0);
  await page.getByTestId('records-signins').click();
  await expect(story(page).first()).toContainText('Signed in');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('records-open')).toBeFocused();

  // Put back, so that the other tests see the shop as it was.
  await me.click();
  await page.getByTestId('alerts-on').check();
  await page.getByTestId('rule-save').click();
  await expect(me).toContainText('Gets an email when something breaks');
  await page.getByTestId('rule-often-open').click();
  await page.getByLabel('Three emails a week').check();
  await page.getByTestId('rule-save').click();
  await expect(page.getByTestId('rule-often')).toContainText('three emails a week');
  expect(errors).toEqual([]);
});

// ------------------------------------------------------------------------------------------------- made-up answers

const at = (daysAgo: number, hour: number, minute: number): string => { const d = new Date(); d.setDate(d.getDate() - daysAgo); d.setHours(hour, minute, 0, 0); return d.toISOString(); };
/** Long names on purpose: the rows must still fit on a small phone. */
const TEAM = [
  { id: 'aaaaaaaa-0000-4000-8000-000000000001', name: 'Elif Demir', email: 'elif@aureaskin.example', role: 'admin', canSignIn: true, alerts: true, you: true },
  { id: 'aaaaaaaa-0000-4000-8000-000000000002', name: 'Mert Kaya', email: 'mert@aureaskin.example', role: 'member', canSignIn: true, alerts: false, you: false },
  { id: 'aaaaaaaa-0000-4000-8000-000000000003', name: null, email: 'muhasebe.ve.finans.departmani@aurea-kozmetik-ticaret.example', role: 'member', canSignIn: false, alerts: false, you: false },
];
const you = { kind: 'you', name: null };
const mert = { kind: 'person', name: 'Mert Kaya' };
const CHANGES = [
  { action: 'budget_cap.set', details: { channel: 'email', monthly_cap_minor: 150_000, currency: 'TRY', was_minor: 100_000, was_currency: 'TRY' }, who: you, at: at(0, 0, 9), about: null },
  { action: 'popup.live', details: {}, who: mert, at: at(0, 0, 5), about: 'Ten percent for the first order' },
  { action: 'campaign.started', details: {}, who: you, at: at(1, 16, 20), about: 'The gift guide for the New Year', people: 2030 },
  { action: 'settings.changed', details: { quiet_hours_start: { from: '21:00:00', to: '22:00:00' }, company: { changed: true } }, who: you, at: at(1, 11, 2), about: null },
  { action: 'website.confirmed', details: { origin: 'https://www.aurea-kozmetik-ticaret.example' }, who: { kind: 'messign', name: null }, at: at(20, 9, 40), about: null },
  { action: 'customers.loaded', details: { kind: 'profiles', rows: 1240 }, who: { kind: 'gone', name: null }, at: at(20, 9, 12), about: null },
  { action: 'tenant.created', details: {}, who: { kind: 'messign', name: null }, at: at(21, 9, 0), about: null },
].map((r, i) => ({ seq: 40 - i, ...r }));
const SIGNINS = [
  { action: 'auth.signed_in', details: {}, who: you, at: at(0, 0, 4) }, { action: 'auth.account_locked', details: { minutes: 15 }, who: mert, at: at(2, 14, 1) },
  { action: 'auth.sign_in_failed', details: { attempts: 5 }, who: mert, at: at(2, 14, 1) },
].map((r, i) => ({ seq: 60 - i, about: null, ...r }));

for (const [width, height] of [[1440, 1000], [1024, 900], [390, 844], [320, 640]] as const) {
  test(`how the people and the list look at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    let team = { people: TEAM, invitations: [], canWrite: true, manage: true };
    let intact = true;
    await page.route('**/api/engage/settings/people', (route) => route.fulfill({ json: team }));
    await page.route('**/api/engage/settings/records?*', (route) => {
      const url = new URL(route.request().url());
      const all = url.searchParams.get('kind') === 'signins' ? SIGNINS : CHANGES;
      const older = url.searchParams.has('beforeSeq');
      return route.fulfill({ json: older ? { records: CHANGES.slice(5), more: false } : { records: all === CHANGES ? all.slice(0, 5) : all, more: all === CHANGES, first: { intact, agreement: '2026-09-01T09:00:00.000Z' } } });
    });
    await open(page);
    await expect(page.getByTestId('records-last')).toContainText('Last: The monthly limit is 1,500 TL. You, today');
    await expect(page.getByTestId('agreement')).toHaveText('Noted here on 1 September 2026');
    await checkFits(page, `closed at ${width}`);
    await shot(page, `people-${width}-closed`, '#settings-people');
    await shot(page, `records-${width}-rows`, '#settings-records');
    await page.getByTestId(`rule-person-${TEAM[1]!.id}-open`).click();
    await expect(page.getByText('Write to them when something breaks')).toBeVisible();
    await checkFits(page, `a person at ${width}`);
    await shot(page, `people-${width}-open`, '#settings-people');
    await checkAccess(page);

    await page.getByTestId('records-open').click();
    await expect(story(page)).toHaveCount(5);
    await checkFits(page, `the list at ${width}`);
    await shot(page, `records-${width}-list`);
    await checkAccess(page, '.lw-side');
    await page.getByTestId('records-older').click();
    await expect(story(page)).toHaveCount(7);
    await page.getByTestId('records-signins').click();
    await expect(story(page)).toHaveCount(3);
    await checkFits(page, `signing in at ${width}`);
    await shot(page, `records-${width}-signins`);
    await checkAccess(page, '.lw-side');

    // Nobody hears, no email can leave yet, and the list is not whole.
    team = { ...team, people: TEAM.map((p) => ({ ...p, alerts: false })), canWrite: false };
    intact = false;
    await page.reload();
    await expect(page.getByTestId('nobody-hears')).toBeVisible();
    await expect(page.getByTestId('no-mail-yet')).toBeVisible();
    await checkFits(page, `nobody hears at ${width}`);
    await shot(page, `people-${width}-nobody`, '#settings-people');
    await checkAccess(page);
    await page.getByTestId('records-open').click();
    await expect(page.getByTestId('records-broken')).toBeVisible();
    await shot(page, `records-${width}-broken`);
    await checkAccess(page, '.lw-side');
  });
}
