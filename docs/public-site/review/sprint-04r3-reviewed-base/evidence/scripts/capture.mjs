// Usage: node capture.mjs <outDir> <baseUrl>
// Captures full-page EN/TR screenshots at desktop, mobile and narrow widths
// and records measurements. Read-only against the gallery; writes only to outDir.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const repo = '/Users/hamzaakcit/messign-workspace/node_modules';
const { chromium } = await import(`${repo}/playwright-core/index.mjs`);

const [outDir, baseUrl = 'http://127.0.0.1:4221'] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });

const viewports = [
  { name: 'desktop-1440', width: 1440, height: 900, mobile: false },
  { name: 'mobile-390', width: 390, height: 844, mobile: true },
  { name: 'narrow-320', width: 320, height: 740, mobile: true },
];

const browser = await chromium.launch();
const results = [];

for (const lang of ['en', 'tr']) {
  for (const vp of viewports) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.mobile,
      hasTouch: vp.mobile,
      deviceScaleFactor: 1,
      colorScheme: 'light',
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    const consoleErrors = [];
    const failed = [];
    const external = new Set();
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
    page.on('response', (r) => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`); });
    page.on('request', (r) => {
      const u = new URL(r.url());
      if (u.hostname !== '127.0.0.1' && u.hostname !== 'localhost') external.add(r.url());
    });

    await page.goto(`${baseUrl}/growth.html?lang=${lang}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    // Scroll once through the page so lazy images decode before the full-page capture.
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < height; y += 400) { await page.evaluate((v) => window.scrollTo(0, v), y); await page.waitForTimeout(60); }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(600);

    const metrics = await page.evaluate(() => {
      const doc = document.documentElement;
      const cta = [...document.querySelectorAll('a')].find((a) => /Try a demo|Demoyu deneyin|Try it yourself|Kendiniz deneyin/.test(a.textContent || ''));
      let ctaVisible = false;
      if (cta) {
        const r = cta.getBoundingClientRect();
        ctaVisible = r.bottom <= window.innerHeight && r.top >= 0 && r.width > 0;
      }
      const h1 = document.querySelector('h1');
      return {
        docHeight: Math.round(doc.scrollHeight),
        docWidth: doc.scrollWidth,
        viewportWidth: window.innerWidth,
        horizontalOverflow: doc.scrollWidth > window.innerWidth,
        ctaFoundText: cta ? cta.textContent.trim() : null,
        ctaVisibleOnFirstLoad: ctaVisible,
        h1: h1 ? h1.textContent.trim() : null,
        sectionCount: document.querySelectorAll('section, [data-block]').length,
      };
    });

    const file = `${lang}-${vp.name}.png`;
    await page.screenshot({ path: join(outDir, file), fullPage: true });

    // First-view-only capture for the CTA check.
    await page.screenshot({ path: join(outDir, `first-${lang}-${vp.name}.png`), fullPage: false });

    results.push({
      lang,
      viewport: vp.name,
      ...metrics,
      consoleErrors,
      failedResponses: failed,
      externalRequests: [...external],
      screenshot: file,
    });
    await context.close();
  }
}

await browser.close();
writeFileSync(join(outDir, 'measurements.json'), JSON.stringify(results, null, 2));
for (const r of results) {
  console.log(
    `${r.lang} ${r.viewport}: height=${r.docHeight} overflowX=${r.horizontalOverflow} ` +
    `ctaFirstView=${r.ctaVisibleOnFirstLoad} errors=${r.consoleErrors.length} ` +
    `failed=${r.failedResponses.length} external=${r.externalRequests.length}`,
  );
}
