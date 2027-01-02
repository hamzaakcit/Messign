import { readFileSync } from 'fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { answerDemoSignIn } from './demoSignIn';

/**
 * Where answers go and who an email is from, as rows of Settings (LW-08). With the real server: both are set, stand at the
 * bottom of the preview of a template, are still there after a reload, and are put back. With made-up answers: how the rows
 * look, empty and filled, on four screen sizes. LUCY_SHOTS=<folder> also saves pictures for a person to look at.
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
const answers = (page: Page) => page.getByLabel('When somebody answers your email, it goes to');

async function api<T>(page: Page, url: string, method: string, body: unknown): Promise<T> {
  return page.evaluate(async ([u, m, b]) => {
    const { fetchAPI } = await import('/src/lib/apiCore.ts' as string) as { fetchAPI: (p: string, o?: RequestInit) => Promise<unknown> };
    return fetchAPI(u as string, { method: m as string, body: JSON.stringify(b) });
  }, [`/engage${url}`, method, body] as const) as Promise<T>;
}

test('both are set by keyboard or mouse, stand at the bottom of an email, and stay after a reload', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await open(page, 'settings');
  await expect(row(page, 'reply')).toContainText('Not chosen yet');

  // By keyboard only. The server asks DNS whether the domain gets email, so this is one that does.
  await button(page, 'reply').focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(answers(page)).toBeFocused();
  await page.keyboard.type('hello');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('rule-problem')).toContainText('Write a full email address');
  await expect(answers(page)).toBeFocused();
  await page.keyboard.type('@messign.com');
  await page.keyboard.press('Enter');
  await expect(button(page, 'reply')).toBeFocused();
  await expect(row(page, 'reply')).toContainText('hello@messign.com');
  await expect(row(page, 'reply')).toContainText('Saved');

  await button(page, 'company').click();
  await page.getByLabel('Company name').fill('Auréa Kozmetik Ticaret A.Ş.');
  await page.getByLabel('MERSİS number').fill('0265 0179 9100 0011');
  await page.getByLabel(/^Address/).fill('Bağdat Cad. No: 1, Kadıköy / İstanbul');
  await expect(page.getByTestId('bottom-is')).toContainText('Auréa Kozmetik Ticaret A.Ş.MERSİS No: 0265017991000011');
  await page.getByTestId('rule-save').click();
  await expect(row(page, 'company')).toContainText('Auréa Kozmetik Ticaret A.Ş.');

  await page.reload();
  await expect(row(page, 'reply')).toContainText('hello@messign.com');
  await expect(row(page, 'company')).toContainText('Auréa Kozmetik Ticaret A.Ş.');

  // What a customer gets: the server writes the lines into every email, and the preview of a template shows the same.
  const made = await api<{ template: { id: string } }>(page, '/templates', 'POST', {
    key: `sender-${Date.now()}`, name: 'Who sent it', subject: 'Hello', html: '<html><body><p>Hello</p><a href="{{unsubscribe_url}}">Unsubscribe</a></body></html>', text: 'Hello {{unsubscribe_url}}',
  });
  const shown = await api<{ html: string; text: string }>(page, `/templates/${made.template.id}/preview`, 'POST', { attributes: {}, payload: {} });
  for (const part of [shown.html, shown.text]) {
    expect(part).toMatch(/Auréa Kozmetik Ticaret A\.Ş\.(<br>|\n)MERSİS No: 0265017991000011/);
    expect(part).toContain('hello@messign.com');
  }

  // Put back, so that the other tests see a shop that has chosen nothing.
  await api(page, '/settings/reply', 'PUT', { replyTo: '' });
  await api(page, '/settings/company', 'PUT', { company: null });
  await page.reload();
  await expect(row(page, 'company')).toContainText('Not there yet');
  expect(errors).toEqual([]);
});

// ------------------------------------------------------------------------------------------------- made-up answers

const ago = (minutes: number): string => new Date(Date.now() - minutes * 60_000).toISOString();
const EMPTY = {
  sending: 'on', stopped: null, sendMode: 'live', waiting: { email: 0, other: 0 }, whatsapp: false,
  missing: [{ code: 'no_company', message: 'x' }, { code: 'no_reply_address', message: 'x' }],
  sender: { replyTo: null, company: null },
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
/** Long on purpose: a registered name can be, and the rows and the preview must still fit. */
const FULL = { ...EMPTY, missing: [], sender: { replyTo: 'merhaba@aureaskin.example', company: {
  kind: 'company', name: 'Auréa Kozmetik ve Kişisel Bakım Ürünleri Sanayi ve Ticaret Anonim Şirketi', number: '0265017991000011', address: 'Caferağa Mah. Bağdat Cad. No: 1 Kat: 2, Kadıköy / İstanbul',
} } };

for (const [width, height] of [[1440, 1000], [1024, 900], [390, 844], [320, 640]] as const) {
  test(`how the two rows look at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    let answer: unknown = EMPTY;
    await page.route('**/api/engage/settings/state', (route) => route.fulfill({ json: answer }));
    await open(page, 'settings');
    await expect(page.locator('#state-title')).toHaveText('Your emails cannot go out');
    await shot(page, `sender-${width}-empty`);
    await page.getByTestId('state-action').click();
    await expect(page.getByLabel('Company name')).toBeFocused();
    await expect(page.getByLabel('Company name')).toBeInViewport();
    await page.getByTestId('rule-save').click();
    await expect(page.getByTestId('rule-problem')).toHaveText('Write the name of your company.');
    await checkFits(page, `problem at ${width}`);
    await shot(page, `sender-${width}-problem`, '#settings-emails');
    await checkAccess(page);
    await page.getByLabel('A sole trader (esnaf)').check();
    await page.getByLabel('Name and surname').fill('Ayşe Yılmaz');
    await page.getByLabel('Tax number, or T.C. identity number').fill('2650179911');
    await expect(page.getByTestId('number-is')).toContainText('One digit looks wrong');
    await checkFits(page, `trader at ${width}`);
    await shot(page, `sender-${width}-trader`, '#settings-emails');
    await checkAccess(page);

    answer = FULL;
    await page.reload();
    await expect(row(page, 'company')).toContainText('Anonim Şirketi');
    await checkFits(page, `closed at ${width}`);
    await shot(page, `sender-${width}-closed`, '#settings-emails');
    await button(page, 'company').click();
    await expect(page.getByTestId('bottom-is')).toContainText('merhaba@aureaskin.example');
    await checkFits(page, `company at ${width}`);
    await shot(page, `sender-${width}-company`, '#settings-emails');
    await checkAccess(page);
    await button(page, 'reply').click();
    await answers(page).fill('aurea.skin.istanbul@gmail.com');
    await expect(page.getByTestId('reply-is')).toContainText('gmail.com is not the address of your shop');
    await checkFits(page, `reply at ${width}`);
    await shot(page, `sender-${width}-reply`, '#settings-emails');
    await checkAccess(page);
  });
}
