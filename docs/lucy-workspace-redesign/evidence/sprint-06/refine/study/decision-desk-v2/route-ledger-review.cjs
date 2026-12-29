const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const root = 'file://' + path.join(__dirname, 'journey.html');
  const out = path.join(__dirname, 'captures', 'route-ledger');
  fs.mkdirSync(out, { recursive: true });
  const results = [];
  for (const lang of ['en', 'tr']) for (const [width, height] of [[1440, 900], [1024, 768], [768, 900], [390, 844], [320, 844]]) {
    for (const route of ['columns', 'ledger']) for (const state of ['home', 'edit', 'review']) {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
      await page.goto(`${root}?lang=${lang}&state=edit${route === 'columns' ? '&route=columns' : ''}`);
      await page.evaluate(() => sessionStorage.removeItem('lucy-journey-study-v2'));
      await page.goto(`${root}?lang=${lang}&state=${state === 'review' ? 'edit' : state}${route === 'columns' ? '&route=columns' : ''}`);
      if (state === 'review') {
        await page.locator('input[value="48"]').check();
        await page.locator('#save-journey').click();
        await page.waitForURL(/state=review/);
      }
      await page.evaluate(() => document.fonts.ready);
      const metrics = await page.evaluate(() => {
        const bounds = selector => {
          const e = document.querySelector(selector);
          if (!e || getComputedStyle(e).display === 'none') return null;
          const r = e.getBoundingClientRect();
          return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) };
        };
        const route = document.querySelector('.route-track');
        return { overflow: document.documentElement.scrollWidth > innerWidth,
          order: [...route.children].map(e => e.querySelector('b')?.textContent.slice(0, 2)),
          map: bounds('.journey-work .route-track') || bounds('.review-map .route-track'),
          decision: bounds('.journey-lucy .lucy-action'),
          primary: bounds('.journey-heading .primary'),
          approval: bounds('.journey-review .approval'),
        };
      });
      if (metrics.overflow || metrics.order.join(',') !== '01,02,03,04,05') throw Error(`${lang} ${width} ${route} ${state}: route order or overflow`);
      const name = `${route}-${lang}-${state}-${width}.png`;
      if (width === 1440 || width === 390 || width === 320) await page.screenshot({ path: path.join(out, name), fullPage: width <= 390 });
      results.push({ name, lang, width, height, route, state, ...metrics });
      await page.close();
    }
  }
  fs.writeFileSync(path.join(out, 'metrics.json'), JSON.stringify(results, null, 2));
  await browser.close();
  console.log(`${results.length} journey layouts compared`);
})().catch(error => { console.error(error); process.exit(1); });
