import { expect, test, type Page } from '@playwright/test';

/**
 * Spanish and French public pages on the production build: language on entry and exit, switching with the selector and
 * back and forward, saved choices that do not override an address, storage that is blocked, layout at phone width, and
 * the network activity of the illustrative interactions. Nothing here publishes a language: the checks run on the branch build.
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

async function overflowOf(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test('the Spanish homepage sets its language and left-to-right direction', async ({ page }) => {
  const { errors } = watch(page);
  await page.goto('/es/');
  await expect(page.getByRole('heading', { level: 1, name: 'Mensajes a clientes, aprobados antes de ejecutarse.' })).toBeVisible();
  expect(await page.evaluate(() => [document.documentElement.lang, document.documentElement.dir])).toEqual(['es', 'ltr']);
  expect(errors).toEqual([]);
});

test('the French Engage page sets French, and leaving it restores English', async ({ page }) => {
  const { errors } = watch(page);
  await page.goto('/fr/engage');
  await expect(page.getByRole('heading', { level: 1, name: 'Du contexte à un envoi maîtrisé.' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('fr');
  await page.goto('/login');
  await expect(page.getByTestId('login-email')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.dir)).toBe('');
  expect(errors).toEqual([]);
});

test('choosing French keeps the equivalent page, its query and its hash, and back and forward work', async ({ page }) => {
  const { errors } = watch(page);
  await page.goto('/en/engage?from=mail#profiles');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByLabel('Language').selectOption('fr');
  await expect(page).toHaveURL(/\/fr\/engage\?from=mail#profiles$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Du contexte à un envoi maîtrisé.' })).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/en\/engage\?from=mail#profiles$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/fr\/engage\?from=mail#profiles$/);
  expect(errors).toEqual([]);
});

test('a saved Spanish choice is offered on an unprefixed page, and the page stays English', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('messign.public.locale', 'es'));
  await page.goto('/engage');
  await expect(page.getByRole('heading', { level: 1, name: 'From context to a controlled send.' })).toBeVisible();
  await expect(page.getByText('Read this page in Español?')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('en');
});

test('an explicit French address wins over a saved Spanish choice', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('messign.public.locale', 'es'));
  await page.goto('/fr/company');
  await expect(page.getByRole('heading', { level: 1, name: 'Un logiciel pour les messages clients qu’une équipe approuve.' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('fr');
});

test('browser storage that is blocked does not stop the Spanish page or the language choice', async ({ page }) => {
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
  await page.goto('/en/developers');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByLabel('Language').selectOption('es');
  await expect(page).toHaveURL(/\/es\/developers$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Envíe perfiles, eventos y disparadores de recorridos desde su sistema.' })).toBeVisible();
  expect(errors.filter((message) => !message.includes('storage blocked'))).toEqual([]);
});

test('the Spanish and French pages have no horizontal overflow at phone width, and the mobile dialog opens', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const { errors } = watch(page);
  for (const path of ['/es/', '/es/engage', '/es/developers', '/fr/', '/fr/engage', '/fr/developers']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await overflowOf(page), path).toBeLessThanOrEqual(0);
  }
  await page.goto('/fr/engage');
  await page.getByRole('button', { name: 'Ouvrir le menu' }).click();
  await expect(page.getByRole('dialog', { name: 'Menu' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Menu' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the Spanish developers page copies its example without any API request', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const { errors, requests } = watch(page);
  await page.goto('/es/developers');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Copiar solicitud' }).click();
  await expect(page.getByRole('status')).toHaveText('Se copió el ejemplo de solicitud.');
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});

test('the French Engage decision buttons change the outcome without any API request', async ({ page }) => {
  const { errors, requests } = watch(page);
  await page.goto('/fr/engage');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'Bloqué : aucun consentement marketing' }).click();
  await expect(page.getByRole('button', { name: 'Bloqué : aucun consentement marketing' })).toHaveAttribute('aria-pressed', 'true');
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});

test('with reduced motion, the Spanish homepage approval preview still moves between stages', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/es/');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.locator('[aria-live]').filter({ hasText: 'Etapa 2 de 3' })).toHaveCount(1);
});

test('an unknown page under French is the French not-found page, not the English one', async ({ page }) => {
  const { errors } = watch(page);
  await page.goto('/fr/nope');
  await expect(page.getByRole('heading', { level: 1, name: 'Cette page a été déplacée ou n’existe pas.' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('no page in Spanish or French links to German or Portuguese, which are unfinished', async ({ page }) => {
  for (const path of ['/es/', '/fr/']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const links = await page.locator('a[href]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href') ?? ''));
    expect(links.filter((href) => /^\/(de|pt-br)(\/|$)/.test(href)), path).toEqual([]);
  }
});
