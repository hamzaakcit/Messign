import type { Page } from '@playwright/test';

/**
 * The development client first tries to sign in with the Company-OS demo account (App.tsx), twice in strict mode. That account
 * is not in this database, so every sign-in of a test used three of the 100 tries the server allows in a quarter of an hour,
 * and a run of 34 sign-ins ended with "Too many login attempts". This answers those tries here, before they reach the server.
 */
export async function answerDemoSignIn(page: Page): Promise<void> {
  await page.route('**/api/auth/login', async (route) => {
    if (!route.request().postData()?.includes('"alex.chen@messign.com"')) return route.fallback();
    await route.fulfill({ status: 401, json: { success: false, error: { code: 'INVALID_CREDENTIALS', message: 'Not in this database' } } });
  });
}
