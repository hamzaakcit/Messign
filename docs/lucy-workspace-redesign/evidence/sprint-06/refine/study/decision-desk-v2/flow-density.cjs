const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const root = 'file://' + path.join(__dirname, 'index.html');
  const out = path.join(__dirname, 'captures', 'flow-density');
  fs.mkdirSync(out, { recursive: true });
  const results = [];
  for (const lang of ['en', 'tr']) for (const width of [1440, 390, 320]) {
    const height = width === 1440 ? 900 : 844;
    for (const work of ['email', 'journey']) for (const state of ['edit', 'review']) for (const copy of ['compact', 'full']) {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
      const base = work === 'email' ? 'index.html' : 'journey.html';
      const query = `?mode=dossier&craft=spread&lang=${lang}&state=edit${copy === 'full' ? '&copy=full' : ''}`;
      await page.goto(`${root.replace('index.html', base)}${query}`);
      if (state === 'review') {
        if (work === 'email') {
          await page.locator('#use').click();
          await page.locator('#save').click();
        } else {
          await page.locator('input[value="48"]').check();
          await page.locator('#save-journey').click();
        }
        await page.waitForURL(/state=review/);
      }
      await page.evaluate(() => document.fonts.ready);
      const measure = await page.evaluate(() => {
        const bounds = selector => {
          const el = document.querySelector(selector);
          if (!el || getComputedStyle(el).display === 'none') return null;
          const box = el.getBoundingClientRect();
          return { top: Math.round(box.top), bottom: Math.round(box.bottom) };
        };
        return {
          overflow: document.documentElement.scrollWidth > innerWidth,
          repeatedLucy: !!document.querySelector('.flow-right .lucy-edit'),
          repeatedJourneyReason: !!document.querySelector('.journey-preview .journey-reason'),
          journeyDisclosure: !!document.querySelector('.review-main .related-journey'),
          sendReason: bounds('.review-main .approval>div:last-child p'),
          activationReason: bounds('.journey-review .approval>div:last-child p'),
          editableLine: bounds('#edit-line'),
          selectedWait: bounds('.journey-preview .selected-wait'),
        };
      });
      if (measure.overflow) throw Error(`${lang} ${width} ${work} ${state} ${copy}: overflow`);
      if (copy === 'compact') {
        if (work === 'email' && state === 'edit' && measure.repeatedLucy) throw Error('Repeated Lucy note');
        if (work === 'email' && state === 'review' && !measure.journeyDisclosure) throw Error('Missing journey disclosure');
        if (work === 'journey' && state === 'edit' && measure.repeatedJourneyReason) throw Error('Repeated timing reason');
      }
      const id = `${work}-${state}-${lang}-${width}-${copy}`;
      if (width === 1440 || (width === 320 && copy === 'compact')) {
        await page.screenshot({ path: path.join(out, `${id}.png`), fullPage: width !== 1440 });
      }
      results.push({ id, ...measure });
      await page.close();
    }
  }
  fs.writeFileSync(path.join(out, 'metrics.json'), JSON.stringify(results, null, 2));
  await browser.close();
  console.log(`${results.length} compact and historical flow states measured`);
})().catch(error => { console.error(error); process.exit(1); });
