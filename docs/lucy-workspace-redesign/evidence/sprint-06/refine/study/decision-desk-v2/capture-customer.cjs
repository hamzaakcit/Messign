const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const root = 'file://' + path.join(__dirname, 'customer.html');
  const out = path.join(__dirname, 'captures', 'customer-record');
  fs.mkdirSync(out, { recursive: true });
  const axe = path.join(__dirname, '../render-tools/node_modules/axe-core/axe.min.js');
  const results = [];
  for (const lang of ['en', 'tr']) for (const [width, height, label] of [[1440,900,'desktop'],[768,900,'tablet'],[390,844,'mobile'],[320,844,'narrow']]) for (const from of ['email','journey']) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    await page.goto(`${root}?lang=${lang}&from=${from}`);
    await page.evaluate(() => document.fonts.ready);
    const m = await page.evaluate(() => {
      const box = selector => { const r = document.querySelector(selector).getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) }; };
      return { overflow: document.documentElement.scrollWidth > innerWidth, title: box('.customer-heading h1'), consent: box('.consent'), trail: box('.customer-trail li:first-child'), height: document.documentElement.scrollHeight };
    });
    if (m.overflow || m.title.bottom > height || m.consent.bottom > height || m.trail.top > height) throw Error(`${lang}/${label}/${from}: record's first view clipped or overflows`);
    const trail = await page.locator('.customer-trail ol li').allInnerTexts();
    if (trail.length !== 6 || !trail[2].includes(lang==='tr'?'İlk hatırlatma':'First reminder') || !trail[4].includes(lang==='tr'?'İkinci hatırlatma':'Second reminder')) throw Error(`${lang}/${label}: source sequence is wrong`);
    const boundary = await page.locator('.trail-end').innerText();
    if (!boundary.includes(lang==='tr'?'Sipariş olsaydı':'An order would')) throw Error(`${lang}/${label}: conditional exit missing`);
    if (from === 'journey' && (width === 1440 || width === 320)) {
      await page.screenshot({ path: path.join(out, `customer-${lang}-${label}.png`), fullPage: width === 320 });
      await page.addScriptTag({ path: axe });
      const violations = await page.evaluate(() => axe.run(document, { runOnly: { type:'tag', values:['wcag2a','wcag2aa','wcag21aa'] } }).then(r => r.violations.map(v => ({ id:v.id, nodes:v.nodes.map(n => n.target) }))));
      if (violations.length) throw Error(`${lang}/${label}: automated accessibility ${JSON.stringify(violations)}`);
    }
    const back = page.locator('.customer-heading .back');
    await back.focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(new RegExp(from === 'journey' ? 'journey\\.html' : 'index\\.html'));
    if (!page.url().includes(from === 'journey' ? 'journey.html' : 'index.html') || !page.url().includes(`lang=${lang}`)) throw Error(`${lang}/${label}/${from}: keyboard return lost work context`);
    results.push({ lang, width, from, ...m });
    await page.close();
  }
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 2));
  await browser.close();
  console.log(`${results.length} customer-record layouts and returns passed`);
})().catch(e => { console.error(e); process.exit(1); });
