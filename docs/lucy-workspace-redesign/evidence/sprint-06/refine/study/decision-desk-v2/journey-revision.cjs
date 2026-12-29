const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH, args:['--no-sandbox'] });
  const out = path.join(__dirname,'captures','review-continuity');
  const axe = path.join(__dirname,'../render-tools/node_modules/axe-core/axe.min.js');
  fs.mkdirSync(out,{recursive:true});
  const results=[];
  for(const lang of ['en','tr']) for(const width of [1440,390,320]) {
    const page=await browser.newPage({viewport:{width,height:width===1440?900:844},reducedMotion:'reduce'});
    const root=`file://${path.join(__dirname,'journey.html')}?lang=${lang}&state=`;
    await page.goto(root+'home&reset=1');
    await page.locator('.journey-heading .primary').click();
    await page.locator('input[value="48"]').check();
    await page.locator('#save-journey').click();
    await page.waitForURL(/state=review/);
    await page.locator('.review-meta .revise-link').focus();
    await page.keyboard.press('Enter');
    await page.waitForURL(/state=edit/);
    if(!await page.locator('input[value="48"]').isChecked() || !await page.locator('#save-journey').isDisabled()) throw Error(`${lang}/${width}: saved v2 reopened as an unsaved choice`);
    await page.locator('input[value="24"]').check();
    if(await page.locator('#save-journey').isDisabled() || !(await page.locator('#timing-feedback').innerText()).includes(lang==='tr'?'kaydedilmedi':'not saved')) throw Error(`${lang}/${width}: v3 choice not identified as unsaved`);
    await page.locator('.journey-heading .back').click();
    if(!await page.locator('.leave-dialog').isVisible()) throw Error(`${lang}/${width}: revision can be lost without a warning`);
    await page.locator('#leave-stay').click();
    if(!await page.locator('input[value="24"]').isChecked()) throw Error(`${lang}/${width}: Stay lost the unsaved timing`);
    await page.screenshot({path:path.join(out,`journey-edit-v3-${lang}-${width}.png`),fullPage:width<=390});
    await page.locator('#save-journey').click();
    await page.waitForURL(/state=review/);
    const text=await page.locator('.timing-diff').innerText();
    if(!text.includes(lang==='tr'?'S3':'V3') || !text.includes(lang==='tr'?'S2':'V2') || !text.includes(lang==='tr'?'48 saat':'48 hours') || !text.includes(lang==='tr'?'24 saat':'24 hours')) throw Error(`${lang}/${width}: immutable v2-to-v3 comparison missing`);
    if(await page.locator('.approval button:not([disabled])').count()) throw Error(`${lang}/${width}: review activated execution`);
    await page.evaluate(()=>document.fonts.ready);
    if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) throw Error(`${lang}/${width}: review overflow`);
    await page.screenshot({path:path.join(out,`journey-review-v3-${lang}-${width}.png`),fullPage:width<=390});
    if(width!==390) {
      await page.addScriptTag({path:axe});
      const violations=await page.evaluate(()=>axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}).then(r=>r.violations.map(v=>v.id)));
      if(violations.length) throw Error(`${lang}/${width}: revised journey accessibility ${violations}`);
    }
    await page.locator('.journey-heading .back').click();
    await page.waitForURL(/state=home/);
    if(!(await page.locator('.journey-work .selected-wait').innerText()).includes(lang==='tr'?'24 saat':'24 hours')) throw Error(`${lang}/${width}: Lucy did not resume v3`);
    await page.locator('.journey-heading .primary').click();
    await page.waitForURL(/state=review/);
    await page.locator('.review-meta .revise-link').click();
    await page.waitForURL(/state=edit/);
    if(!await page.locator('input[value="24"]').isChecked()) throw Error(`${lang}/${width}: current v3 wait was lost`);
    await page.locator('input[value="48"]').check();
    await page.locator('#save-journey').click();
    await page.waitForURL(/state=review/);
    const history=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('lucy-journey-study-versions')));
    if(history.join(',')!=='24,48,24,48' || !(await page.locator('.journey-heading h1').innerText()).includes(lang==='tr'?'s4':'v4')) throw Error(`${lang}/${width}: earlier versions overwritten`);
    await page.screenshot({path:path.join(out,`journey-review-v4-${lang}-${width}.png`),fullPage:width<=390});
    results.push({lang,width,history,overflow:false});
    await page.close();
  }
  fs.writeFileSync(path.join(out,'journey-results.json'),JSON.stringify(results,null,2));
  await browser.close();
  console.log(`${results.length} EN/TR journey v2 → v3 → v4 revision loops passed`);
})().catch(e=>{console.error(e);process.exit(1)});
