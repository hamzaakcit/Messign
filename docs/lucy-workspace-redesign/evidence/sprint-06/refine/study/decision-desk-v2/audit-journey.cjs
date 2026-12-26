const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const root = 'file://' + path.join(__dirname, 'journey.html');
  const axe = path.join(__dirname, '../render-tools/node_modules/axe-core/axe.min.js');
  const results = [];
  for (const lang of ['en','tr']) for (const width of [1440,320]) for (const state of ['home','edit','review']) {
    const context = await browser.newContext({ viewport: { width, height: width===320?844:900 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto(`${root}?lang=${lang}&state=home&reset=1`);
    if (state !== 'home') await page.locator('.journey-heading .primary').click();
    if (state === 'review') {
      await page.locator('input[value="48"]').check();
      await page.locator('#save-journey').click();
    }
    await page.evaluate(() => document.fonts.ready);
    await page.addScriptTag({ path: axe });
    const report = await page.evaluate(() => axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}));
    results.push({lang,width,state,violations:report.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>n.target)}))});
    await context.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(__dirname,'captures/journey/axe-results.json'),JSON.stringify(results,null,2));
  for(const r of results)console.log(`${r.lang} ${r.width} ${r.state}: ${r.violations.map(v=>`${v.id}(${v.nodes.length})`).join(', ')||'no automated WCAG violations'}`);
  if(results.some(r=>r.violations.length))process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1)});
