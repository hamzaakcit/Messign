import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Locator } from '@playwright/test';
import { listPopupTemplates } from '../server/src/engage/website/popupTemplates.js';
import { accepted, openShop, type Shop } from './shop.js';

/** Every ready-made pop-up in every browser and phone size. `BROWSER_SHOTS=<folder>` keeps a picture of each. */
const templates = listPopupTemplates({ language: 'tr', now: new Date('2026-12-27T10:00:00Z') });
let shop: Shop;
test.beforeAll(async () => { shop = await openShop(); });
test.afterAll(async () => { await shop.close(); });

/** What is wrong with the pop-up on this screen, in words. */
const faults = (dialog: Locator): Promise<string[]> => dialog.evaluate((box) => {
  const out: string[] = [];
  const name = (el: Element): string => `${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().slice(0, 30)}"`;
  const phone = matchMedia('(pointer: coarse)').matches;
  const outer = box.getBoundingClientRect();
  if (outer.left < -1 || outer.right > innerWidth + 1 || outer.top < -1 || outer.bottom > innerHeight + 1) out.push(`off the screen: ${JSON.stringify(outer)} in ${innerWidth}x${innerHeight}`);
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push('the page can be moved sideways');
  for (const el of box.querySelectorAll('*')) {
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    if (r.width === 0 || r.height === 0 || style.visibility === 'hidden') continue;
    if (r.left < outer.left - 1 || r.right > outer.right + 1) out.push(`cut off at the side: ${name(el)}`);
    if (el.matches('button, a') && (r.width < 24 || r.height < 24)) out.push(`hard to hit, ${Math.round(r.width)}x${Math.round(r.height)}: ${name(el)}`);
    // An iPhone zooms the whole page in on a field with smaller text, and does not zoom out again.
    if (phone && el.matches('input:not([type=checkbox]):not([type=radio]), select, textarea') && parseFloat(style.fontSize) < 16) out.push(`text of ${style.fontSize} in a field: ${name(el)}`);
    if (el.children.length === 0 && (el.textContent ?? '').trim() && el.scrollWidth > el.clientWidth + 1 && style.overflowX !== 'visible' && style.display !== 'inline') out.push(`text cut off: ${name(el)}`);
  }
  return out;
});

/** A browser stays open for ten templates or so: starting one for each takes longer than looking at them. */
const PARTS = 3;
for (let part = 0; part < PARTS; part++) {
  test(`ready-made pop-ups, part ${part + 1} of ${PARTS}`, async ({ page, context, browserName }, info) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    if (browserName === 'chromium') await context.grantPermissions(['notifications'], { origin: shop.origin });
    shop.head = '<meta name="apple-mobile-web-app-capable" content="yes">'; // on an iPhone the offer of notifications needs it
    await page.addInitScript(({ key, value }) => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem(key, value); }, accepted(shop));
    for (const template of templates.filter((_, i) => i % PARTS === part)) {
      // Safari's engine has notifications only in Safari itself, on a real Mac.
      if (JSON.stringify(template.document).includes('enable_push') && info.project.name === 'safari') continue;
      await test.step(template.id, async () => {
        shop.campaign = { format: template.format, document: template.document };
        await page.goto(shop.origin);
        const box = page.locator('[data-messign-popup]');
        const dialog = box.getByRole('dialog').or(box.getByRole('region')).first();
        await expect(dialog, template.id).toBeVisible();
        await page.waitForTimeout(400); // it slides in
        if (template.format === 'embedded_form') await dialog.scrollIntoViewIfNeeded(); // a part of the page, not above it
        const shots = process.env.BROWSER_SHOTS;
        if (shots) { mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, `${info.project.name}-${template.id}.png`) }); }
        expect.soft(await faults(dialog), template.id).toEqual([]);
        if (template.format === 'embedded_form') return; // it stays, like the rest of the page
        await dialog.getByRole('button', { name: /close|kapat/i }).first().click();
        await expect(dialog, `${template.id} closes`).toBeHidden();
      });
    }
    expect(errors).toEqual([]);
  });
}
