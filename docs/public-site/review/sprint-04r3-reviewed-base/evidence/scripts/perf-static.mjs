// Cold loads of the measurement build, served by Playwright request routing (no server process).
// Conditions: font served vs font 404 (emulates the state before the restoration). Cache disabled per context.
// Bytes are raw response sizes and gzip sizes computed with zlib. LCP from PerformanceObserver.
// Lab numbers, local machine, no network or CPU throttling applied.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { gzipSync } from 'node:zlib';
const { chromium } = await import('/Users/hamzaakcit/messign-workspace/node_modules/playwright-core/index.mjs');
const [dir, runs = '5', only = ''] = process.argv.slice(2);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff': 'font/woff', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain', '.ico': 'image/x-icon' };
const profiles = [
  { name: 'desktop-EN', lang: 'en', viewport: { width: 1440, height: 900 }, mobile: false },
  { name: 'mobile-EN', lang: 'en', viewport: { width: 390, height: 844 }, mobile: true },
  { name: 'mobile-TR', lang: 'tr', viewport: { width: 390, height: 844 }, mobile: true },
];
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const b = await chromium.launch();
const out = {};
for (const prof of profiles) {
  for (const cond of ['font-served', 'font-404']) {
    const lcp = []; const raw = []; const gz = []; const jsRaw = []; const jsGz = []; const cssGz = []; const reqs = [];
    for (let i = 0; i < Number(runs); i++) {
      const ctx = await b.newContext({ viewport: prof.viewport, isMobile: prof.mobile, hasTouch: prof.mobile, reducedMotion: 'reduce', deviceScaleFactor: 1 });
      let rawSum = 0; let gzSum = 0; let jsR = 0; let jsG = 0; let cssG = 0; let n = 0;
      await ctx.route('http://127.0.0.1:4232/**', (route) => {
        const url = new URL(route.request().url());
        if (cond === 'font-404' && /Manrope[^/]*\.woff$/.test(url.pathname)) {
          return route.fulfill({ status: 404, body: '' });
        }
        let p = join(dir, decodeURIComponent(url.pathname === '/' ? '/growth.html' : url.pathname));
        if (!existsSync(p) || statSync(p).isDirectory()) p = join(dir, 'growth.html');
        const body = readFileSync(p);
        const ext = extname(p);
        n += 1;
        rawSum += body.length;
        const g = gzipSync(body).length; gzSum += g;
        if (ext === '.js') { jsR += body.length; jsG += g; }
        if (ext === '.css') cssG += g;
        return route.fulfill({ status: 200, body, contentType: types[ext] || 'application/octet-stream', headers: { 'cache-control': 'no-store' } });
      });
      const p = await ctx.newPage();
      await p.addInitScript(() => {
        window.__lcp = 0;
        new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
      });
      await p.goto(`http://127.0.0.1:4232/growth.html?lang=${prof.lang}`, { waitUntil: 'networkidle' });
      await p.waitForTimeout(400);
      lcp.push(await p.evaluate(() => window.__lcp));
      raw.push(rawSum); gz.push(gzSum); jsRaw.push(jsR); jsGz.push(jsG); cssGz.push(cssG); reqs.push(n);
      await ctx.close();
    }
    const kb = (x) => +(median(x) / 1024).toFixed(1);
    out[`${prof.name} ${cond}`] = { lcpMedianMs: Math.round(median(lcp)), lcpRangeMs: [Math.round(Math.min(...lcp)), Math.round(Math.max(...lcp))], requestsMedian: median(reqs), rawKB: kb(raw), gzipKB: kb(gz), jsGzipKB: kb(jsGz), cssGzipKB: kb(cssGz) };
  }
}
await b.close();
console.log(JSON.stringify(out, null, 1));
