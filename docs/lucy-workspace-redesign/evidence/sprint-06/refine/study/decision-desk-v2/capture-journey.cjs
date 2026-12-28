const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
  const root = 'file://' + path.join(__dirname, 'journey.html');
  const out = path.join(__dirname, 'captures', 'journey');
  fs.mkdirSync(out, { recursive: true });
  const metrics = [];
  for (const lang of ['en', 'tr']) {
    for (const [width, height, viewport] of [[1440,900,'desktop'],[768,900,'tablet'],[390,844,'mobile'],[320,844,'narrow']]) {
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
      const page = await context.newPage();
      await page.goto(`${root}?lang=${lang}&state=review&reset=1`);
      if (!page.url().includes('state=home')) throw Error(`${lang}-${viewport}: direct review invented saved work`);
      await page.evaluate(() => document.fonts.ready);
      const check = async state => {
        const m = await page.evaluate(() => {
          const rect = s => { const e=document.querySelector(s); if(!e)return null; const r=e.getBoundingClientRect(); return {top:Math.round(r.top),bottom:Math.round(r.bottom),left:Math.round(r.left),right:Math.round(r.right)} };
          return {overflow:document.documentElement.scrollWidth>innerWidth,heading:rect('.journey-heading h1'),selected:rect('.journey-sheet .selected-wait'),decision:rect('.journey-lucy h2'),primary:rect('.journey-heading .primary'),support:rect('.journey-support'),bodyHeight:document.body.scrollHeight};
        });
        if (m.overflow) throw Error(`${lang}-${viewport}-${state}: horizontal overflow`);
        if (state==='home' && width<=390 && (m.primary?.bottom>height || m.selected?.bottom>height || m.decision?.bottom>height)) throw Error(`${lang}-${viewport}: first-screen task, selected wait, or decision clipped ${JSON.stringify(m)}`);
        if (state==='home' && viewport==='desktop' && m.support?.bottom>height) throw Error(`${lang}: supporting records escaped the first desktop viewport ${JSON.stringify(m)}`);
        const name=`journey-${lang}-${state}-${viewport}.png`;
        await page.screenshot({ path:path.join(out,name), fullPage:width<=390 });
        metrics.push({name,...m});
      };
      await check('home');
      const endings = await page.locator('.journey-home .sheet-foot').innerText();
      if (!endings.includes(lang==='tr'?'İkinci hatırlatma sonrası':'After second reminder') || !endings.includes(lang==='tr'?'Satın alırsa':'If purchased')) throw Error(`${lang}-${viewport}: normal end and conditional early exit are unclear`);
      if (viewport==='desktop' && (!(await page.locator('.journey-home .timing-axis').innerText()).includes(lang==='tr'?'Olası s2':'Possible v2') || !(await page.locator('.journey-home .journey-sheet .sheet-head').innerText()).includes(lang==='tr'?'AKTİF S1':'ACTIVE V1'))) throw Error(`${lang}: active route and possible wait are not explicitly distinguished`);
      await page.locator('.journey-heading .primary').click();
      if (!page.url().includes('state=edit') || !await page.locator('#save-journey').isDisabled() || !(await page.locator('.journey-heading>.label').innerText()).includes(lang==='tr'?'KAYITLI DEĞİL':'NOT SAVED')) throw Error(`${lang}-${viewport}: editor did not open as an unchanged idea`);
      await page.locator('input[value="48"]').check();
      if (await page.locator('#save-journey').isDisabled() || !(await page.locator('.journey-preview .wait-value').innerText()).includes(lang==='tr'?'48 saat':'48 hours') || !(await page.locator('.journey-heading>.label').innerText()).includes(lang==='tr'?'KAYDEDİLMEMİŞ':'UNSAVED') || !(await page.locator('.timing-editor .sheet-head').innerText()).includes(lang==='tr'?'KAYDEDİLMEMİŞ':'UNSAVED') || !(await page.locator('.journey-preview>.label').innerText()).includes(lang==='tr'?'KAYDEDİLMEMİŞ':'UNSAVED') || !(await page.locator('#timing-feedback').textContent()).includes(lang==='tr'?'kaydedilmedi':'not saved')) throw Error(`${lang}-${viewport}: selected wait is not an unsaved preview`);
      await page.locator('input[value="24"]').check();
      if (!await page.locator('#save-journey').isDisabled() || !(await page.locator('.journey-preview .wait-value').innerText()).includes(lang==='tr'?'24 saat':'24 hours') || (await page.locator('.journey-heading>.label').innerText()).includes(lang==='tr'?'KAYDEDİLMEMİŞ':'UNSAVED') || !(await page.locator('.journey-preview>.label').innerText()).includes(lang==='tr'?'KAYITLI DEĞİL':'NOT SAVED') || !(await page.locator('#timing-feedback').textContent()).includes(lang==='tr'?'değişiklik yok':'No unsaved change')) throw Error(`${lang}-${viewport}: reverting to the original wait still claims unsaved work`);
      await page.locator('input[value="48"]').check();
      await page.locator('.journey-heading .back').click();
      if (!await page.locator('.leave-dialog').isVisible()) throw Error(`${lang}-${viewport}: unsaved exit not disclosed`);
      await page.keyboard.press('Escape');
      if (await page.locator('.leave-dialog').isVisible()) throw Error(`${lang}-${viewport}: Escape did not close exit decision`);
      await check('edit');
      await page.locator('#save-journey').click();
      await page.waitForURL(/state=review/);
      const diff = await page.locator('.timing-diff').innerText();
      if (!diff.includes(lang==='tr'?'24 saat':'24 hours') || !diff.includes(lang==='tr'?'48 saat':'48 hours')) throw Error(`${lang}-${viewport}: review lost version difference`);
      if (await page.locator('.approval button:not([disabled])').count() || new Set(await page.locator('.approval p').allInnerTexts()).size!==2) throw Error(`${lang}-${viewport}: external actions not safely blocked`);
      const mapDetails = page.locator('.review-map');
      if ((await mapDetails.evaluate(el=>el.open)) !== (width>760)) throw Error(`${lang}-${viewport}: unexpected review map state`);
      if (width<=390) {
        const bounds=await page.locator('.approval').boundingBox();
        const mapBounds=await mapDetails.boundingBox();
        if (!bounds || !mapBounds || bounds.y+100>height || mapBounds.y<bounds.y+bounds.height) throw Error(`${lang}-${viewport}: comparison and controls are not ahead of the optional map`);
      }
      await check('review');
      if (width<=390) {
        await page.locator('.review-map>summary').focus();
        await page.keyboard.press('Enter');
        if (!await page.locator('.review-map .selected-wait').isVisible()) throw Error(`${lang}-${viewport}: keyboard did not open complete journey`);
        await page.screenshot({path:path.join(out,`journey-${lang}-review-map-open-${viewport}.png`),fullPage:true});
        await page.keyboard.press('Enter');
        if (await page.locator('.review-map .selected-wait').isVisible()) throw Error(`${lang}-${viewport}: keyboard did not close complete journey`);
      }
      await page.locator('.journey-heading .back').click();
      if (!(await page.locator('.journey-lucy').innerText()).includes(lang==='tr'?'48 saat':'48 hours')) throw Error(`${lang}-${viewport}: saved Home did not resume draft`);
      if (await page.locator('.journey-home .timing-possibility').count()) throw Error(`${lang}-${viewport}: saved draft still proposes its own wait as a possibility`);
      await check('saved-home');
      await page.goto(`${root}?lang=${lang}&state=edit`);
      if (!page.url().includes('state=edit') || !await page.locator('input[value="48"]').isChecked() || !await page.locator('#save-journey').isDisabled()) throw Error(`${lang}-${viewport}: saved v2 did not reopen unchanged`);
      await page.goto(`${root}?lang=${lang}&state=home`);
      await page.locator('.related-work').click();
      if (!page.url().includes('index.html') || !page.url().includes(`lang=${lang}`) || !page.url().includes('craft=spread')) throw Error(`${lang}-${viewport}: email work link lost context`);
      await page.locator('.next-link').click();
      if (!page.url().includes('journey.html') || !page.url().includes(`lang=${lang}`)) throw Error(`${lang}-${viewport}: return link lost journey work`);
      await context.close();
      if (viewport==='desktop' || viewport==='mobile') {
        const p=await browser.newPage({viewport:{width,height}});
        await p.goto(`${root}?lang=${lang}&state=home&reset=1&plain=1`);
        await p.screenshot({path:path.join(out,`journey-${lang}-plain-${viewport}.png`),fullPage:width<=390});
        await p.close();
      }
    }
  }
  for (const lang of ['en','tr']) {
    const p=await browser.newPage({viewport:{width:720,height:450}});
    await p.goto(`${root}?lang=${lang}&state=home&reset=1`);
    if (await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) throw Error(`${lang}: short reflow overflow`);
    await p.screenshot({path:path.join(out,`journey-${lang}-home-720x450.png`)});
    await p.locator('.journey-heading .primary').click();
    await p.locator('input[value="48"]').check();
    await p.screenshot({path:path.join(out,`journey-${lang}-edit-720x450.png`)});
    await p.locator('#save-journey').click();
    if (await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth) || await p.locator('.review-map').evaluate(el=>el.open)) throw Error(`${lang}: short review did not reflow with a closed map`);
    await p.screenshot({path:path.join(out,`journey-${lang}-review-720x450.png`)});
    await p.close();
  }
  for (const lang of ['en','tr']) {
    const p=await browser.newPage({viewport:{width:320,height:844},reducedMotion:'reduce'});
    await p.goto(`${root}?lang=${lang}&state=edit&reset=1`);
    await p.locator('input[value="24"]').focus();
    await p.keyboard.press('ArrowDown');
    if (!await p.locator('input[value="48"]').isChecked() || await p.locator('#save-journey').isDisabled()) throw Error(`${lang}: keyboard timing choice did not update preview and action`);
    await p.locator('.journey-heading .back').click();
    if (!await p.locator('#leave-stay').evaluate(el=>document.activeElement===el)) throw Error(`${lang}: dialog did not receive focus`);
    await p.keyboard.press('Shift+Tab');
    if (!await p.locator('#leave-discard').evaluate(el=>document.activeElement===el)) throw Error(`${lang}: dialog focus escaped backwards`);
    await p.locator('#leave-discard').click();
    if (!p.url().includes('state=home') || (await p.locator('.journey-lucy').innerText()).includes(lang==='tr'?'incelemeye hazır':'ready for review')) throw Error(`${lang}: discarded change persisted`);
    await p.close();
  }
  fs.writeFileSync(path.join(out,'metrics.json'),JSON.stringify(metrics,null,2));
  await browser.close();
  console.log(`Captured ${metrics.length} journey states`);
})().catch(e=>{console.error(e);process.exit(1)});
