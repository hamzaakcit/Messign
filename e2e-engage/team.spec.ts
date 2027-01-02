import { readFileSync } from 'fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { answerDemoSignIn } from './demoSignIn';

/**
 * Adding people to a shop, their role, and removing them (LW-10). With the real server and two browsers: an admin makes a link,
 * somebody joins with it, becomes an admin, and is out the moment they are removed. With made-up answers: how the rows, the
 * dialogs and the page behind the link look on four screen sizes. LUCY_SHOTS=<folder> also saves pictures for a person to look at.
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
    parts: [...document.querySelectorAll('#main-content, .lw-part, .lw-set, .lw-set-words, .lw-rule-form, .lw-rule-do, .lw-dialog, .lw-dialog .lw-btn, .lw-join > *, .lw-join .lw-btn, .lw-join h1')].map((e) => [e.className, e.scrollWidth - e.clientWidth]).filter(([, w]) => (w as number) > 0),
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

test('somebody is invited, joins, becomes an admin, and is out the moment they are removed', async ({ page, browser }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page);
  const email = `selin-${Date.now()}@aureaskin.example`;

  // By keyboard only, and the focus is back where it came from.
  await page.getByTestId('add-somebody').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('invite-email')).toBeFocused();
  await page.keyboard.type(email);
  await page.keyboard.press('Enter');
  const link = await page.getByTestId('invite-link').inputValue();
  expect(link).toMatch(/^http:\/\/localhost:3200\/join#[A-Za-z0-9_-]{43}$/);
  await page.mouse.click(5, 5); // beside the dialog: the link must not be lost by that
  await expect(page.getByTestId('invite-link')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('add-somebody')).toBeFocused();
  const invited = page.locator('[data-testid^="rule-invite-"]').filter({ hasText: email });
  await expect(invited.first()).toContainText('Member. Invited today, has not joined yet');
  await expect(page.getByTestId('records-last')).toContainText(`${email} was invited. You, today`);

  // Their own browser, which has never seen Messign.
  const theirs = await browser.newContext();
  const selin = await theirs.newPage();
  const asked: string[] = [];
  selin.on('pageerror', (e) => errors.push(e.message));
  selin.on('request', (r) => asked.push(`${r.url()} ${r.headers().referer ?? ''}`));
  await answerDemoSignIn(selin);
  await selin.goto(link);
  await expect(selin.getByRole('heading', { level: 1 })).toContainText('Join ');
  await expect(selin.getByTestId('join-email')).toHaveText(email);
  await selin.getByTestId('join-name').fill('Selin Ak');
  await selin.getByTestId('join-password').fill('Sakura-2027!');
  await selin.keyboard.press('Enter');
  await expect(selin.locator('.lw h1')).toBeVisible({ timeout: 30_000 });
  await expect(selin.locator('.lw-me-text')).toContainText('Selin Ak');
  await expect(selin.locator('.lw-me-text')).toContainText('Member');
  const secret = link.split('#')[1]!;
  expect(asked.filter((a) => a.includes(secret))).toEqual([]); // the secret is in no address and no Referer
  await selin.goto('/marketing?section=settings');
  await expect(selin.getByText('Only an admin can change the settings.')).toBeVisible();
  await expect(selin.getByTestId('add-somebody')).toHaveCount(0);

  await page.reload();
  const row = page.locator('[data-testid^="rule-person-"]').filter({ hasText: 'Selin Ak' });
  await expect(row.first()).toContainText('Member. Prepares things, an admin sends them');
  await expect(invited).toHaveCount(0);
  await row.getByRole('button').first().click();
  await page.getByTestId('role-admin').check();
  await page.getByTestId('rule-save').click();
  await expect(row.first()).toContainText('Admin. Can send, and change everything');
  await expect(page.getByTestId('records-last')).toContainText('Selin Ak is an admin now. You, today');
  await expect(row.first()).toContainText('Gets an email when something breaks'); // an admin hears, unless somebody says no

  await row.getByRole('button').first().click();
  await page.getByTestId('person-remove').click();
  await page.getByTestId('remove-yes').click();
  await expect(row).toHaveCount(0);
  await expect(page.getByTestId('add-somebody')).toBeFocused();
  await expect(page.getByTestId('records-last')).toContainText('Selin Ak was removed from the team. You, today');

  // The next thing their browser asks for ends the session there, and the password works no more.
  await selin.reload();
  await expect(selin.getByTestId('login-email')).toBeVisible({ timeout: 30_000 });
  await selin.getByTestId('login-email').fill(email);
  await selin.getByTestId('login-password').fill('Sakura-2027!');
  await selin.getByTestId('login-submit').click();
  await expect(selin.getByTestId('login-submit')).toBeEnabled();
  await expect(selin.locator('.lw')).toHaveCount(0);
  await selin.goto(link);
  await selin.reload();
  await expect(selin.getByRole('heading', { level: 1 })).toHaveText('This link does not work any more');
  await theirs.close();

  await page.getByTestId('records-open').click();
  await expect(page.getByTestId('records-panel')).toContainText('Selin Ak joined');
  await expect(page.getByTestId('records-panel')).toContainText('Selin Ak, no longer here');
  expect(errors).toEqual([]);
});

// ------------------------------------------------------------------------------------------------- made-up answers

const inDays = (n: number): string => new Date(Date.now() + n * 86_400_000).toISOString();
/** Long names and addresses on purpose: everything must still fit on a small phone. */
const LONG = 'muhasebe.ve.finans.departmani@aurea-kozmetik-ticaret.example';
const TEAM = {
  canWrite: true, manage: true,
  people: [
    { id: 'aaaaaaaa-0000-4000-8000-000000000001', name: 'Elif Demir', email: 'elif@aureaskin.example', role: 'admin', canSignIn: true, alerts: true, you: true },
    { id: 'aaaaaaaa-0000-4000-8000-000000000002', name: 'Mert Kaya', email: 'mert@aureaskin.example', role: 'admin', canSignIn: true, alerts: false, you: false },
  ],
  invitations: [
    { id: 'bbbbbbbb-0000-4000-8000-000000000001', email: 'selin@aureaskin.example', role: 'member', invitedAt: inDays(-1), expiresAt: inDays(6), over: false },
    { id: 'bbbbbbbb-0000-4000-8000-000000000002', email: LONG, role: 'admin', invitedAt: inDays(-9), expiresAt: inDays(-2), over: true },
  ],
};
/** As long as the secret of a real link. Made up, and only ever answered by the routes below. */
const SECRET = 'Demo_link-'.repeat(5).slice(0, 43);

for (const [width, height] of [[1440, 900], [1024, 768], [390, 844], [320, 640]] as const) {
  test(`how the team looks at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.route('**/api/engage/settings/people', (route) => route.fulfill({ json: TEAM }));
    await page.route('**/api/engage/settings/people/invitations', (route) => route.fulfill({ status: 201, json: { link: { id: 'b', email: LONG, token: SECRET, expiresAt: inDays(7), mailed: false }, people: TEAM } }));
    await open(page);
    await expect(page.getByTestId('add-somebody')).toBeVisible();
    await checkFits(page, `the rows at ${width}`);
    await page.getByTestId(`rule-person-${TEAM.people[1]!.id}-open`).click();
    await expect(page.getByTestId('person-remove')).toBeVisible();
    await checkFits(page, `a person at ${width}`);
    await shot(page, `team-${width}-person`, '#settings-people');
    await checkAccess(page);
    await page.getByTestId('person-remove').click();
    await expect(page.getByTestId('remove-dialog')).toBeVisible();
    await checkFits(page, `removing at ${width}`);
    await shot(page, `team-${width}-remove`);
    await checkAccess(page, '.lw-dialog');
    await page.keyboard.press('Escape');
    await page.getByTestId(`rule-invite-${TEAM.invitations[1]!.id}-open`).click();
    await expect(page.getByTestId('invitation-back')).toBeVisible();
    await checkFits(page, `an invitation at ${width}`);
    await shot(page, `team-${width}-invitation`, '#settings-people');
    await checkAccess(page);

    await page.getByTestId('add-somebody').click();
    await expect(page.getByTestId('invite-dialog')).toBeVisible();
    await checkFits(page, `adding at ${width}`);
    await shot(page, `team-${width}-add`);
    await checkAccess(page, '.lw-dialog');
    await page.getByTestId('invite-email').fill(LONG);
    await page.getByTestId('invite-send').click();
    await expect(page.getByTestId('invite-link')).toBeVisible();
    await checkFits(page, `the link at ${width}`);
    await shot(page, `team-${width}-link`);
    await checkAccess(page, '.lw-dialog');
  });

  test(`how the page behind the link looks at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await answerDemoSignIn(page);
    let answer: { status?: number; json: unknown } = { json: { shop: 'Auréa Skin', email: 'selin@aureaskin.example', role: 'member', invitedBy: 'Elif Demir' } };
    await page.route('**/api/engage/join/look', (route) => route.fulfill(answer));
    await page.route('**/api/engage/join', (route) => route.fulfill({ status: 409, json: { error: 'x', code: 'has_account' } }));
    await page.goto(`/join#${SECRET}`);
    await expect(page.getByTestId('join-go')).toBeVisible();
    await checkFits(page, `joining at ${width}`);
    await shot(page, `join-${width}`);
    await checkAccess(page, '.lw-join');
    await page.getByTestId('join-go').click();
    await expect(page.getByTestId('join-problem')).toHaveText('Enter your name.');
    await page.getByTestId('join-name').fill('Selin Ak');
    await page.getByTestId('join-password').fill('Sakura-2027!');
    await page.getByTestId('join-go').click();
    await expect(page.getByTestId('join-problem')).toContainText('Somebody uses Messign with this address already');
    await checkFits(page, `a refusal at ${width}`);
    await shot(page, `join-${width}-refused`);
    await checkAccess(page, '.lw-join');

    answer = { json: { shop: 'Anadolu Zeytinyağlı Sabunlar ve Doğal Kozmetik Ticaret', email: LONG, role: 'admin', invitedBy: 'Muhammed Abdülhamit Karahasanoğulları' } };
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Anadolu');
    await checkFits(page, `a long name at ${width}`);
    await shot(page, `join-${width}-long`);
    answer = { status: 404, json: { error: 'x', code: 'link_gone' } };
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('This link does not work any more');
    await checkFits(page, `a dead link at ${width}`);
    await shot(page, `join-${width}-gone`);
    await checkAccess(page, '.lw-join');
  });
}
