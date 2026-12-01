import { expect, test, type Page } from '@playwright/test';

/**
 * The public site on the production build, with the sign-in check in each storage state. Before the fix, a public page
 * waited for the 2.5 s fail-safe because the store's hydration callback could not run; these checks fail if that
 * comes back (the fail-safe warning is logged) and if the public page or the sign-in gate stops working.
 */

const SESSION_KEY = 'messign-auth';
const FAIL_SAFE_WARNING = 'Auth hydration callback did not run';

function watch(page: Page) {
  const errors: string[] = [];
  const failSafeWarnings: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'warning' && m.text().includes(FAIL_SAFE_WARNING)) failSafeWarnings.push(m.text());
  });
  return { errors, failSafeWarnings };
}

/** A stored session in the shape the store writes. The token is a placeholder: the preview has no API to check it. */
const signedInSnapshot = JSON.stringify({
  state: {
    user: { id: 'user-1', email: 'user@example.com', name: 'Test User', role: 'employee' },
    accessToken: 'test-token',
    expiresAt: Date.now() + 60_000,
    mustChangePassword: false,
    isAuthenticated: true,
    isAdmin: false,
  },
  version: 0,
});

test('the public homepage and Engage render without the sign-in fail-safe', async ({ page }) => {
  const { errors, failSafeWarnings } = watch(page);
  await page.goto('/engage');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('Loading…')).toHaveCount(0);
  expect(failSafeWarnings).toEqual([]);
  expect(errors).toEqual([]);
});

test('a malformed stored session does not hold up the public page', async ({ page }) => {
  await page.addInitScript((key) => {
    try {
      localStorage.setItem(key, '{not valid json');
    } catch {
      /* storage blocked: the other test covers it */
    }
  }, SESSION_KEY);
  const { errors, failSafeWarnings } = watch(page);
  await page.goto('/developers');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(failSafeWarnings).toEqual([]);
  expect(errors).toEqual([]);
});

test('browser storage that throws does not hold up the public page', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Storage.prototype, 'getItem', {
      configurable: true,
      value: () => {
        throw new DOMException('storage blocked', 'SecurityError');
      },
    });
  });
  const { failSafeWarnings } = watch(page);
  await page.goto('/engage');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(failSafeWarnings).toEqual([]);
});

test('a signed-out visitor who opens a workspace address is sent to sign-in', async ({ page }) => {
  const { failSafeWarnings } = watch(page);
  await page.goto('/dashboard');
  await expect(page.getByTestId('login-email')).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  expect(failSafeWarnings).toEqual([]);
});

test('a signed-in visitor sees the workspace link on the public page, and no sign-in link', async ({ page }) => {
  await page.addInitScript(([key, value]) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* ignore */
    }
  }, [SESSION_KEY, signedInSnapshot]);
  const { failSafeWarnings } = watch(page);
  await page.goto('/engage');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('a[href="/dashboard"]').first()).toBeVisible();
  await expect(page.getByTestId('site-login')).toHaveCount(0);
  expect(failSafeWarnings).toEqual([]);
});
