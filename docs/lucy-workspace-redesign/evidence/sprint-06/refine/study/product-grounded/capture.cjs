const { chromium } = require('playwright');
const path = require('node:path');
const fs = require('node:fs/promises');
const assert = require('node:assert/strict');

async function main() {
  const browser = await chromium.launch({ headless: true });
  const root = path.resolve(__dirname);
  const out = path.join(root, 'captures');
  await fs.mkdir(out, { recursive: true });
  const rows = [];
  for (const mode of ['ledger', 'stage', 'folio']) {
    for (const lang of ['en', 'tr']) {
      for (const state of ['home', 'edit', 'review']) {
        for (const size of [{ name: 'desktop', width: 1440, height: 900 }, { name: 'mobile', width: 390, height: 844 }, { name: 'narrow', width: 320, height: 844 }]) {
          const page = await browser.newPage({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce', deviceScaleFactor: 1 });
          const url = new URL(`file://${path.join(root, 'study.html')}`);
          for (const [key, val] of Object.entries({ mode, lang, state })) url.searchParams.set(key, val);
          await page.goto(url.toString(), { waitUntil: 'networkidle' });
          await page.evaluate(() => document.fonts.ready);
          const name = `${mode}-${lang}-${state}-${size.name}.png`;
          await page.screenshot({ path: path.join(out, name), fullPage: true });
          const metrics = await page.evaluate(() => {
            const bounds = selector => {
              const e = document.querySelector(selector);
              if (!e) return null;
              const r = e.getBoundingClientRect();
              return { top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width) };
            };
            return { body: document.body.className, scrollWidth: document.documentElement.scrollWidth, viewport: innerWidth, primary: bounds('.home-intro .primary'), artifact: bounds('.artifact'), lucy: bounds('.lucy'), proposal: bounds('.proposal'), comparison: bounds('.comparison'), decision: bounds('.review-decision') };
          });
          assert.ok(metrics.scrollWidth <= metrics.viewport, `${name}: horizontal overflow`);
          rows.push({ name, ...metrics });
          await page.close();
        }
      }
      for (const size of [{ name: 'desktop', width: 1440, height: 900 }, { name: 'mobile', width: 390, height: 844 }]) {
        const page = await browser.newPage({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });
        const url = new URL(`file://${path.join(root, 'study.html')}`);
        for (const [key, val] of Object.entries({ mode, lang, state: 'home', plain: '1' })) url.searchParams.set(key, val);
        await page.goto(url.toString(), { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: path.join(out, `${mode}-${lang}-plain-${size.name}.png`), fullPage: true });
        await page.close();
      }
    }
  }
  for (const lang of ['en', 'tr']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const url = new URL(`file://${path.join(root, 'study.html')}`);
    for (const [key, val] of Object.entries({ mode: 'folio', lang, state: 'edit' })) url.searchParams.set(key, val);
    await page.goto(url.toString());
    assert.equal(await page.locator('#save').isDisabled(), true);
    const proposal = lang === 'en' ? 'Your selected pieces are ready.' : 'Seçtiğiniz parçalar sizi bekliyor.';
    await page.locator('#line').fill(proposal);
    await page.locator('#use').click();
    assert.equal(await page.locator('.selected-line').innerText(), proposal);
    assert.equal(await page.locator('#save').isEnabled(), true);
    await page.locator('#save').click();
    assert.ok(page.url().includes('state=review'));
    assert.equal(await page.locator('.version.new strong').innerText(), proposal);
    assert.equal(await page.locator('.review-decision .primary').isDisabled(), true);
    await page.close();
  }
  await fs.writeFile(path.join(out, 'metrics.json'), JSON.stringify(rows, null, 2));
  await browser.close();
}
main().catch(e => { console.error(e); process.exitCode = 1; });
