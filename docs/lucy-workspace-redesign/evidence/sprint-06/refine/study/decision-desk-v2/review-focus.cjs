const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium',args:['--no-sandbox']});
  const output = path.join(__dirname,'captures','review-focus');
  fs.mkdirSync(output,{recursive:true});
  const axePath = path.join(__dirname,'../render-tools/node_modules/axe-core/axe.min.js');
  const results = [];
  for (const lang of ['en','tr']) for (const width of [1440,1001,1000,768,390,320]) {
    const page = await browser.newPage({viewport:{width,height:width>=768?900:844},reducedMotion:'reduce'});
    await page.goto(`file://${path.join(__dirname,'index.html')}?mode=dossier&craft=spread&lang=${lang}&state=home`);
    await page.locator('.task .primary').click();
    await page.locator('#use').click();
    await page.locator('#save').click();
    await page.locator('.revise-link').click();
    await page.locator('#edit-line').fill('   ');
    if (!await page.locator('#save').isDisabled() || !await page.locator('#edit-error').isVisible() || await page.locator('#edit-line').getAttribute('aria-invalid')!=='true') throw Error(`${lang}/${width}: a blank line can be saved or its reason is hidden`);
    if ((await page.evaluate(()=>JSON.parse(sessionStorage.getItem('lucy-study-versions')))).length!==2) throw Error(`${lang}/${width}: blank edit changed saved history`);
    if ([1440,320].includes(width)) {
      await page.addScriptTag({path:axePath});
      const invalidViolations=await page.evaluate(()=>axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}).then(r=>r.violations.map(v=>v.id)));
      if (invalidViolations.length) throw Error(`${lang}/${width}: blank editor accessibility ${invalidViolations.join(', ')}`);
    }
    if (width===320) await page.screenshot({path:path.join(output,`blank-${lang}-${width}.png`),fullPage:false});
    await page.locator('#edit-line').fill(lang==='tr'?'Parçalarınız sizi bekliyor.':'Your saved pieces are ready when you are.');
    if (await page.locator('#save').isDisabled() || await page.locator('#edit-error').isVisible() || await page.locator('#edit-line').getAttribute('aria-invalid')!=='false') throw Error(`${lang}/${width}: valid revision did not recover`);
    await page.locator('#save').click();
    await page.waitForURL(/state=review/);
    await page.evaluate(() => document.fonts.ready);
    const initial = await page.evaluate(() => {
      const preview = document.querySelector('.review-preview');
      const summary = preview.querySelector('summary');
      const diff = document.querySelector('.diff');
      const button = document.querySelector('.approval');
      return {open:preview.open,summaryVisible:summary.getClientRects().length>0,
        previewTop:preview.getBoundingClientRect().top,approvalTop:button.getBoundingClientRect().top,
        diffTop:diff.getBoundingClientRect().top,bodyHeight:document.body.scrollHeight,
        overflow:document.documentElement.scrollWidth>innerWidth,
        marks:[...diff.querySelectorAll('mark')].map(el=>el.textContent.trim())};
    });
    if (initial.overflow || initial.marks.length!==2 || initial.marks.some(mark=>!mark)) throw Error(`${lang}/${width}: diff or overflow`);
    const mobile=width<=1000;
    if (initial.open===mobile || initial.summaryVisible!==mobile) throw Error(`${lang}/${width}: unexpected preview disclosure state`);
    if (mobile && !(initial.diffTop<initial.previewTop && initial.previewTop<initial.approvalTop)) throw Error(`${lang}/${width}: review order is wrong`);
    if (![1001,1000].includes(width)) await page.screenshot({path:path.join(output,`review-${lang}-${width}-collapsed.png`),fullPage:mobile});
    let expandedHeight=initial.bodyHeight;
    if (mobile) {
      await page.locator('.review-preview summary').focus();
      await page.keyboard.press('Enter');
      if (!await page.locator('.review-preview').evaluate(el=>el.open)) throw Error(`${lang}/${width}: Enter did not open preview`);
      if (!(await page.locator('.review-preview .email-selected').innerText()).includes(lang==='tr'?'Parçalarınız sizi bekliyor.':'Your saved pieces are ready when you are.')) throw Error(`${lang}/${width}: preview is not latest saved version`);
      expandedHeight=await page.evaluate(()=>document.body.scrollHeight);
      if (expandedHeight-initial.bodyHeight<100) throw Error(`${lang}/${width}: preview did not reduce mobile page length`);
      if (width<=768) await page.screenshot({path:path.join(output,`review-${lang}-${width}-expanded.png`),fullPage:true});
      await page.keyboard.press('Enter');
      if (await page.locator('.review-preview').evaluate(el=>el.open)) throw Error(`${lang}/${width}: Enter did not close preview`);
    }
    await page.addScriptTag({path:axePath});
    const violations=await page.evaluate(()=>axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}).then(r=>r.violations.map(v=>v.id)));
    if (violations.length) throw Error(`${lang}/${width}: axe ${violations.join(', ')}`);
    results.push({lang,width,...initial,expandedHeight,collapseSavings:expandedHeight-initial.bodyHeight,axeViolations:0});
    await page.close();
  }
  fs.writeFileSync(path.join(output,'results.json'),JSON.stringify(results,null,2));
  await browser.close();
  console.log(`${results.length} review comparison, disclosure, keyboard, layout and axe checks passed`);
})().catch(e=>{console.error(e);process.exit(1)});
