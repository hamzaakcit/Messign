const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  const root = 'file://' + path.join(__dirname, 'index.html');
  const out = path.join(__dirname, 'captures', 'spread');
  fs.mkdirSync(out, { recursive: true });
  const metrics = [];
  {
    const page = await browser.newPage();
    await page.goto(`${root}?mode=dossier&craft=spread&lang=en&state=review`);
    if (!page.url().includes('state=home') || !await page.locator('.home-grid').count()) {
      throw Error('A direct review URL invented a saved version');
    }
    await page.close();
  }
  for (const lang of ['en', 'tr']) {
    for (const [width, height, label] of [[1440, 900, 'desktop'], [768, 900, 'tablet'], [390, 844, 'mobile'], [320, 844, 'narrow']]) {
      for (const state of ['home', 'edit', 'review']) {
        const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
        if (state === 'review') {
          await page.goto(`${root}?mode=dossier&craft=spread&lang=${lang}&state=edit`);
          await page.locator('#use').click();
          await page.locator('#save').click();
          await page.waitForURL(/state=review/);
          const changed = lang === 'en' ? 'Your saved pieces are here' : 'Kaydettiğiniz parçalar, siz';
          if (!((await page.locator('.diff>div+div').innerText()).includes(changed))) throw Error(`${lang}-${label}: saved version absent in review`);
        } else {
          await page.goto(`${root}?mode=dossier&craft=spread&lang=${lang}&state=${state}`);
        }
        await page.evaluate(() => document.fonts.ready);
        if (state === 'edit') {
          await page.locator('#use').click();
          if (await page.locator('#save').isDisabled()) throw Error(`${lang}-${label}: unsaved change cannot be saved`);
          await page.locator('.flow-head .back').click();
          if (!await page.locator('.leave-dialog').isVisible()) throw Error(`${lang}-${label}: unsaved exit missing`);
          await page.keyboard.press('Escape');
          if (await page.locator('.leave-dialog').isVisible()) throw Error(`${lang}-${label}: Escape failed`);
        }
        const m = await page.evaluate(() => {
          const rect = s => { const e = document.querySelector(s); if (!e || getComputedStyle(e).display === 'none') return null; const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; };
          return { overflow: document.documentElement.scrollWidth > innerWidth, task: rect('.task'), selectedLine: rect(innerWidth <= 760 ? '.mobile-focus .focus-current p' : '.preview-wrap .email-selected'), decision: rect(innerWidth <= 760 ? '.mobile-focus .focus-decision strong' : '.home-grid>.lucy .lucy-proposal'), action: rect(innerWidth <= 760 ? '.mobile-focus .focus-decision a' : '.task .primary'), bodyHeight: document.body.scrollHeight };
        });
        if (m.overflow) throw Error(`${lang}-${label}-${state}: horizontal overflow`);
        if (state === 'home' && width <= 390) {
          // The full email follows in natural scroll; the selected copy and exact proposal must be visible first.
          if (!m.selectedLine || m.selectedLine.bottom > height || !m.decision || m.decision.bottom > height || !m.action || m.action.bottom > height) throw Error(`${lang}-${label}: selected copy or decision below first viewport ${JSON.stringify(m)}`);
        }
        const name = `spread-${lang}-${state}-${label}.png`;
        await page.screenshot({ path: path.join(out, name), fullPage: width <= 390 });
        metrics.push({ name, ...m });
        if (state === 'review') {
          await page.goto(`${root}?mode=dossier&craft=spread&lang=${lang}&state=home`);
          await page.evaluate(() => document.fonts.ready);
          const expected = lang === 'en' ? 'Draft v2 is ready for review' : 'Taslak sürüm 2 incelemeye hazır';
          if (!(await page.locator('.home-grid>.lucy').innerText()).includes(expected)) throw Error(`${lang}-${label}: saved home has stale advice`);
          await page.screenshot({ path: path.join(out, `spread-${lang}-saved-home-${label}.png`), fullPage: width <= 390 });
        }
        await page.close();
      }
      if (label === 'desktop' || label === 'mobile') {
        const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
        await page.goto(`${root}?mode=dossier&craft=spread&lang=${lang}&state=home&plain=1`);
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: path.join(out, `spread-${lang}-plain-${label}.png`), fullPage: width <= 390 });
        await page.close();
      }
    }
  }
  for (const lang of ['en', 'tr']) {
    const page = await browser.newPage({ viewport: { width: 720, height: 450 }, reducedMotion: 'reduce' });
    await page.goto(`${root}?mode=dossier&craft=spread&lang=${lang}&state=home`);
    await page.evaluate(() => document.fonts.ready);
    const box = await page.locator('.focus-current p').boundingBox();
    if (!box || box.y + box.height > 450 || await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) {
      throw Error(`${lang}: selected line not visible in short reflow`);
    }
    await page.screenshot({ path: path.join(out, `spread-${lang}-home-720x450.png`) });
    await page.close();
  }
  fs.writeFileSync(path.join(out, 'metrics.json'), JSON.stringify(metrics, null, 2));
  await browser.close();
  console.log(`Captured ${metrics.length} states`);
})().catch(e => { console.error(e); process.exit(1); });
