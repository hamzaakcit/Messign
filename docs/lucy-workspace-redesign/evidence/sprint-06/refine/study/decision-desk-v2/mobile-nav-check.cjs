const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const out = path.join(__dirname, 'captures', 'mobile-navigation');
  fs.mkdirSync(out, { recursive: true });
  const results = [];
  const pages = [
    ['email', 'index.html?mode=dossier&craft=spread&state=home'],
    ['journey', 'journey.html?state=home'],
    ['customer', 'customer.html?from=journey']
  ];
  for (const lang of ['en', 'tr']) for (const width of [320, 390, 768, 1440]) for (const [name, suffix] of pages) {
    const height = width === 1440 ? 900 : 844;
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    await page.goto(`file://${path.join(__dirname, suffix.split('?')[0])}?lang=${lang}&${suffix.split('?')[1]}`);
    await page.evaluate(() => document.fonts.ready);
    const metrics = await page.evaluate(() => {
      const rect = el => { const r = el.getBoundingClientRect(); return { left:r.left, right:r.right, top:r.top, bottom:r.bottom, width:r.width }; };
      const anchors = [...document.querySelectorAll('.work-nav a')];
      const nav = anchors.map(a => ({ text:a.innerText, visible:getComputedStyle(a).display !== 'none', ...rect(a) }));
      return { nav, brand:rect(document.querySelector('.brand')), header:rect(document.querySelector('.header')), overflow:document.documentElement.scrollWidth > innerWidth, current:anchors.filter(a => a.getAttribute('aria-current') === 'page').length, action:document.querySelector('.task .primary,.journey-heading .primary')?.getBoundingClientRect().bottom };
    });
    const n = metrics.nav;
    if (metrics.overflow || metrics.current !== 1 || n.length !== 3 || n.some(x => !x.visible || x.width < 24 || x.right > width) || n[0].left < metrics.brand.right + 4 || n.some((x,i) => i > 0 && x.left < n[i-1].right + 4)) throw Error(`${lang}/${width}/${name}: navigation collision ${JSON.stringify(metrics)}`);
    if (width === 320 && name !== 'customer' && (!metrics.action || metrics.action > height)) throw Error(`${lang}/${name}: primary action fell below the mobile viewport`);
    if ([320,390].includes(width)) await page.screenshot({ path:path.join(out, `${name}-${lang}-${width}.png`), fullPage:false });
    if (width === 320) {
      await page.locator('.brand').focus();
      for (const a of await page.locator('.work-nav a').all()) {
        await page.keyboard.press('Tab');
        if (!await a.evaluate(e => e === document.activeElement)) throw Error(`${lang}/${name}: header keyboard order failed`);
      }
    }
    results.push({ lang, width, page:name, nav:n.map(x => ({ text:x.text, left:Math.round(x.left), right:Math.round(x.right) })), actionBottom:Math.round(metrics.action || 0), overflow:metrics.overflow });
    await page.close();
  }
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results,null,2));
  await browser.close();
  console.log(`${results.length} navigation layouts and narrow keyboard focus checks passed`);
})().catch(e => { console.error(e); process.exit(1); });
