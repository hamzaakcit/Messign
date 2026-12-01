import { expect, test, type Page } from '@playwright/test';

/**
 * Turkish and Arabic public pages on the production build: language on entry and exit, switching with the selector,
 * storage that is blocked, layout at phone width, and network activity from the illustrative interactions.
 * Nothing here publishes a language: these checks run against the branch build.
 */

function watch(page: Page) {
  const errors: string[] = [];
  const requests: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (url.pathname.startsWith('/api/')) requests.push(`${r.method()} ${url.pathname}`);
  });
  return { errors, requests };
}

test('the Turkish homepage sets its language and left-to-right direction', async ({ page }) => {
  const { errors } = watch(page);
  await page.goto('/tr/');
  await expect(page.getByRole('heading', { level: 1, name: 'Müşteri mesajları, gönderilmeden önce onaylanır.' })).toBeVisible();
  expect(await page.evaluate(() => [document.documentElement.lang, document.documentElement.dir])).toEqual(['tr', 'ltr']);
  expect(errors).toEqual([]);
});

test('the Arabic Engage page is right-to-left, and leaving it restores English direction', async ({ page }) => {
  const { errors } = watch(page);
  await page.goto('/ar/engage');
  await expect(page.getByRole('heading', { level: 1, name: 'من السياق إلى إرسال مُضبوط.' })).toBeVisible();
  expect(await page.evaluate(() => [document.documentElement.lang, document.documentElement.dir])).toEqual(['ar', 'rtl']);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.ms-site')!).direction)).toBe('rtl');
  await page.goto('/login');
  await expect(page.getByTestId('login-email')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.dir)).toBe('');
  expect(errors).toEqual([]);
});

test('choosing a language keeps the equivalent page, its query and its hash', async ({ page }) => {
  const { errors } = watch(page);
  await page.goto('/en/engage?from=mail#profiles');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByLabel('Language').selectOption('ar');
  await expect(page).toHaveURL(/\/ar\/engage\?from=mail#profiles$/);
  await expect(page.getByRole('heading', { level: 1, name: 'من السياق إلى إرسال مُضبوط.' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/en\/engage\?from=mail#profiles$/);
  expect(errors).toEqual([]);
});

test('a visitor who saved Arabic sees an offer on an unprefixed page, and the page stays English', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('messign.public.locale', 'ar'));
  await page.goto('/engage');
  await expect(page.getByRole('heading', { level: 1, name: 'From context to a controlled send.' })).toBeVisible();
  await expect(page.getByText('Read this page in العربية?')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('en');
});

test('browser storage that is blocked does not stop the Arabic page or the language choice', async ({ page }) => {
  await page.addInitScript(() => {
    for (const method of ['getItem', 'setItem', 'removeItem'] as const) {
      Object.defineProperty(Storage.prototype, method, {
        configurable: true,
        value: () => {
          throw new DOMException('storage blocked', 'SecurityError');
        },
      });
    }
  });
  const { errors } = watch(page);
  await page.goto('/en/engage');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByLabel('Language').selectOption('ar');
  await expect(page).toHaveURL(/\/ar\/engage$/);
  await expect(page.getByRole('heading', { level: 1, name: 'من السياق إلى إرسال مُضبوط.' })).toBeVisible();
  expect(errors.filter((message) => !message.includes('storage blocked'))).toEqual([]);
});

test('the Arabic page has no horizontal overflow at phone width, and the mobile dialog opens', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const { errors } = watch(page);
  for (const path of ['/ar/', '/ar/engage', '/ar/developers']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
  await page.goto('/ar/engage');
  await page.getByRole('button', { name: 'فتح القائمة' }).click();
  await expect(page.getByRole('dialog', { name: 'القائمة' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'القائمة' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the Arabic developers page copies its example without any API request', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const { errors, requests } = watch(page);
  await page.goto('/ar/developers');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'نسخ الطلب' }).click();
  await expect(page.getByRole('status')).toHaveText('تم نسخ مثال الطلب.');
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});

test('the Turkish Engage decision buttons change the outcome without any API request', async ({ page }) => {
  const { errors, requests } = watch(page);
  await page.goto('/tr/engage');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Engellendi: pazarlama izni yok' }).click();
  await expect(page.getByRole('button', { name: 'Engellendi: pazarlama izni yok' })).toHaveAttribute('aria-pressed', 'true');
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});

test('with reduced motion, the Arabic homepage approval preview still moves between stages', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/ar/');
  await page.getByRole('button', { name: 'التالي' }).click();
  await expect(page.locator('[aria-live]').filter({ hasText: 'المرحلة 2 من 3' })).toHaveCount(1);
});
