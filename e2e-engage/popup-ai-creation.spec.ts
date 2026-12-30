import { readFileSync } from 'fs';
import http from 'http';
import { expect, test, type Locator, type Page } from '@playwright/test';
import pg from 'pg';
import { answerDemoSignIn } from './demoSignIn';

/**
 * PX-15 in a real browser: the questions, one piece, the steps, the design check, and other words in the editor. The real
 * server builds, checks, counts and saves everything; only the AI model is played here, on the address that
 * playwright.engage.config.ts gives the server. Set AI_SHOT to a file name ending in .png to keep pictures.
 */
interface Seed { email: string; password: string; installationId: string; organizationId: string }
const seed = (): Seed => JSON.parse(readFileSync('e2e-engage/.auth/seed.json', 'utf8')) as Seed;
const shot = async (part: Locator, name: string): Promise<void> => {
  if (process.env.AI_SHOT) await part.screenshot({ path: process.env.AI_SHOT.replace('.png', `-${name}.png`) });
};

const LOOKS = [
  { background: '#fffaf3', text: '#2b1b12', button: '#0f5132', button_text: '#ffffff', corners: 'soft', accent: '#0f5132', accent_end: '#0b3d2e', font: 'elegant' },
  { background: '#ffffff', text: '#1b1b1b', button: '#b3261e', button_text: '#ffffff', corners: 'round', accent: '#b3261e', accent_end: null, font: 'friendly' },
  { background: '#14142b', text: '#ffffff', button: '#ffd166', button_text: '#14142b', corners: 'soft', accent: '#ffd166', accent_end: null, font: 'modern' },
];
/** What the model was asked, as text. */
const asked: string[] = [];
let model: http.Server;

function answer(system: string, user: string): object {
  const n = asked.length;
  // It tries to change the look too, which must not get through.
  if (system.includes('You rewrite one text')) return { text: `Hoş geldiniz ${'!'.repeat(n % 3)}`.trim(), look: LOOKS[2], button: 'BUTTON MOVED' };
  const percent = /(\d+)% off/.exec(user)?.[1];
  return {
    name: `Fikir ${'ABC'[n % 3]}`, format: 'centered_modal', trigger: 'exit_intent', layout: ['side_panel', 'solid', 'top_band'][n % 3], eyebrow: 'Size özel', highlight: percent ? `%${percent}` : '',
    heading: percent ? 'İlk siparişinize özel indirim' : 'Yeni ürünlerimizle tanışın', text: 'Sizin için seçtiklerimize göz atın.', button: 'Hemen göz at', note: '', success: '', ends_at: null,
    fields: [], coupon: /The code is (\w+)\./.exec(user)?.[1] ?? null, look: LOOKS[n % 3],
  };
}

test.beforeAll(async () => {
  model = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (d: Buffer) => { raw += d.toString(); });
    req.on('end', () => {
      const body = JSON.parse(raw || '{}') as { model?: string; system?: unknown; messages?: unknown };
      const user = JSON.stringify(body.messages);
      asked.push(user);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({
        id: `msg_${asked.length}`, type: 'message', role: 'assistant', model: body.model, stop_reason: 'end_turn', stop_sequence: null,
        content: [{ type: 'text', text: JSON.stringify(answer(JSON.stringify(body.system), user)) }], usage: { input_tokens: 1000, output_tokens: 200 },
      }));
    });
  });
  await new Promise<void>((resolve, reject) => { model.once('error', reject); model.listen(3299, '127.0.0.1', resolve); });
});
test.afterAll(async () => { await new Promise((resolve) => { model.close(resolve); }); });

async function openAiForm(page: Page): Promise<void> {
  const s = seed();
  await answerDemoSignIn(page);
  await page.goto('/login');
  await page.getByTestId('login-email').fill(s.email);
  await page.getByTestId('login-password').fill(s.password);
  await page.getByTestId('login-submit').click();
  await expect(page).toHaveURL(/\/marketing$/, { timeout: 30_000 });
  await page.getByTestId('hub-tab-website').click();
  await page.getByTestId('website-area-popups').click();
  await page.getByTestId(`installation-${s.installationId}`).click();
  await page.getByTestId('popup-ai').click();
}
const picture = (page: Page, n: number) => page.getByTestId('popup-thumbnail').nth(n - 1).contentFrame();
/** Nothing sticks out at the side of the page. */
const fits = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
async function campaigns(): Promise<number> {
  const db = new pg.Client({ connectionString: process.env.ENGAGE_E2E_ADMIN_URL });
  await db.connect();
  try { return (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM engage.website_popup_campaigns WHERE organization_id = $1', [seed().organizationId])).rows[0]!.n; } finally { await db.end(); }
}

test('from the questions to a published design, with one piece changed at a time', async ({ page }) => {
  await openAiForm(page);
  await page.getByTestId('popup-ai-goal-code').click();
  await expect(page.getByTestId('popup-ai-create')).toBeDisabled();
  await page.getByTestId('popup-ai-offer').selectOption('percent');
  await page.getByTestId('popup-ai-amount').fill('10');
  await page.getByTestId('popup-ai-code').fill('YENI10');
  await page.getByTestId('popup-ai-day').selectOption('valentines-day');
  await page.getByTestId('popup-ai-audience').selectOption('new');
  await expect(page.getByTestId('popup-ai-guided-text')).toContainText('The code is YENI10.');
  await shot(page.getByTestId('popup-ai-form'), 'questions');
  const before = await campaigns();
  asked.length = 0;
  await page.getByTestId('popup-ai-create').click();
  await expect(picture(page, 1).getByText('İlk siparişinize özel indirim')).toBeVisible();
  // The button was at the end of a long form. The versions start where the marketer is looking.
  await expect(page.getByTestId('popup-ai-version-1')).toBeInViewport();
  expect(asked).toHaveLength(3);
  expect(asked[0]).toContain('Sevgililer Günü');

  // Only the headline. The model also sent another look and another button text; neither arrives.
  await page.getByTestId('popup-ai-scope').selectOption('heading');
  await page.getByTestId('popup-ai-apply').click();
  await expect(picture(page, 1).getByText('Hoş geldiniz')).toBeVisible();
  await expect(picture(page, 1).getByText('Hemen göz at')).toBeVisible();
  await expect(picture(page, 1).getByText('YENI10')).toBeVisible();
  await expect(page.getByTestId('popup-ai-step-2')).toHaveAttribute('aria-current', 'step');
  await expect(page.getByTestId('design-check-ok')).toBeVisible();
  await shot(page.getByTestId('popup-ai-versions'), 'versions');
  await page.getByTestId('popup-ai-step-1').click();
  await expect(picture(page, 1).getByText('İlk siparişinize özel indirim')).toBeVisible();
  await page.getByTestId('popup-ai-step-2').click();
  expect(await campaigns()).toBe(before); // nothing is saved until a design is chosen
  await page.getByTestId('popup-ai-use').click();

  const editor = page.getByTestId('popup-editor-shell');
  await expect(editor.getByTestId('editor-canvas').getByText('Hoş geldiniz')).toBeVisible();
  expect(await campaigns()).toBe(before + 1);
  await editor.getByTestId('editor-canvas').getByText('Hoş geldiniz').click();
  await page.getByTestId('rewrite-open').click();
  await expect(page.getByTestId('rewrite-language')).toHaveValue('tr');
  await page.getByTestId('rewrite-wish').fill('daha kısa');
  await page.getByTestId('rewrite-ask').click();
  await expect(page.getByTestId('rewrite-suggestion').or(page.getByText('The AI had nothing better'))).toBeVisible();
  await shot(editor, 'editor');
  await page.getByTestId('editor-earlier-versions').locator('summary').click();
  await page.getByTestId('earlier-versions-load').click();
  await expect(page.getByTestId('earlier-versions-none')).toBeVisible();
});

test('"Surprise me" on a phone: three ideas, three more, and nothing is saved', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openAiForm(page);
  await fits(page);
  await shot(page.getByTestId('popup-ai-form'), 'phone-questions');
  const before = await campaigns();
  asked.length = 0;
  await page.getByTestId('popup-ai-surprise').click();
  await expect(picture(page, 3).getByText('Yeni ürünlerimizle tanışın').first()).toBeVisible();
  await page.getByTestId('popup-ai-more').click();
  await expect(page.getByTestId('popup-ai-version-6')).toBeVisible();
  expect(asked).toHaveLength(6);
  expect(asked.every((a) => a.includes('There is no discount'))).toBe(true);
  await page.getByTestId('popup-ai-scope').selectOption('button');
  await fits(page);
  await shot(page.getByTestId('popup-ai-versions'), 'phone-versions');
  await page.getByTestId('popup-ai-back').click();
  await page.getByTestId('popup-ai-made-1').click();
  await expect(page.getByTestId('popup-ai-version-6')).toBeVisible();
  expect(await campaigns()).toBe(before);
});
