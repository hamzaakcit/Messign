const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  const root = 'file://' + path.join(__dirname, 'index.html');
  const out = path.join(__dirname, 'captures', 'mobile-context');
  fs.mkdirSync(out, { recursive: true });
  const results = [];
  for (const lang of ['en', 'tr']) for (const width of [320, 390]) {
    for (const state of ['home', 'edit', 'review']) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
      if (state === 'review') {
        await page.goto(`${root}?mode=dossier&craft=spread&lang=${lang}&state=edit`);
        await page.locator('#use').click();
        await page.locator('#save').click();
        await page.waitForURL(/state=review/);
        const disclosure = page.locator('.related-journey summary');
        await disclosure.focus();
        await page.keyboard.press('Enter');
        if (!await page.locator('.related-journey').evaluate(e => e.open)) throw Error('Journey disclosure did not open');
      } else {
        await page.goto(`${root}?mode=dossier&craft=spread&lang=${lang}&state=${state}`);
      }
      await page.evaluate(() => document.fonts.ready);
      const measure = async () => page.evaluate(() => {
        const box = selector => { const e = document.querySelector(selector); if (!e) return null; const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) }; };
        return { scrollHeight: document.documentElement.scrollHeight, overflow: document.documentElement.scrollWidth > innerWidth, journeyVisible: [...document.querySelectorAll('.journey-wrap,.flow-left>.journey')].some(e => getComputedStyle(e).display !== 'none'), secondary: box('.next-link'), signals: box('.signal-row'), disclosure: box('.related-journey'), steps: [...document.querySelectorAll('.related-journey .steps span')].map(e => ({ top: Math.round(e.getBoundingClientRect().top), width: Math.round(e.getBoundingClientRect().width), text: e.innerText })) };
      });
      const current = await measure();
      if (current.overflow || (state !== 'review' && current.journeyVisible)) throw Error(`${lang}/${width}/${state}: redundant journey or overflow`);
      if (state === 'review' && (current.steps.length !== 5 || current.steps.some((step, i) => i && step.top <= current.steps[i - 1].top))) throw Error(`${lang}/${width}: journey detail is not a readable vertical sequence`);
      if (state !== 'review') {
        await page.addStyleTag({ content: '.craft-spread.state-home .journey-wrap,.craft-spread.state-edit .flow-left>.journey{display:block!important}' });
        const old = await measure();
        if (old.scrollHeight <= current.scrollHeight) throw Error(`${lang}/${width}/${state}: no density reduction`);
        results.push({ lang, width, state, oldHeight: old.scrollHeight, newHeight: current.scrollHeight, savedPx: old.scrollHeight - current.scrollHeight, secondaryTop: current.secondary?.top });
        await page.reload();
        await page.evaluate(() => document.fonts.ready);
      } else results.push({ lang, width, state, newHeight: current.scrollHeight, stepTops: current.steps.map(s => s.top), stepWidths: current.steps.map(s => s.width) });
      await page.screenshot({ path: path.join(out, `${lang}-${state}-${width}.png`), fullPage: true });
      await page.close();
    }
  }
  fs.writeFileSync(path.join(out, 'metrics.json'), JSON.stringify(results, null, 2));
  await browser.close();
  console.log(JSON.stringify(results, null, 2));
})().catch(e => { console.error(e); process.exit(1); });
