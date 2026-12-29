const {chromium}=require('playwright');
const path=require('path');
const fs=require('fs');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),args:['--no-sandbox']});
  const output=path.join(__dirname,'captures');fs.mkdirSync(output,{recursive:true});
  const root='file://'+path.join(__dirname,'index.html');
  const axePath=require.resolve('axe-core/axe.min.js');
  const results=[];
  for(const lang of ['en','tr']) for(const role of ['marketing','creator','crm','owner','social','admin']) for(const [width,height] of [[1440,900],[768,1024],[720,450],[390,844],[320,844]]){
    const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
    await page.goto(`${root}?lang=${lang}&role=${role}&case=return`);
    await page.evaluate(()=>document.fonts.ready);
    const measure=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,head:document.querySelector('h1').getBoundingClientRect().bottom,composer:document.querySelector('.composer button[type=submit]').getBoundingClientRect().bottom,work:document.querySelector('.folio .primary').getBoundingClientRect().bottom,images:document.querySelectorAll('.campaign-art,.journey-art,.readiness-art').length,nav:[...document.querySelectorAll('.appbar nav a')].filter(e=>e.getClientRects().length>0).map(e=>e.textContent)}));
    if(measure.overflow||measure.images!==1||measure.composer>height)throw Error(`${lang}/${role}/${width}: overflow, art or new-task action`);
    if(width===390&&role==='marketing'&&measure.work>height)throw Error(`${lang}/${role}: resume below first mobile viewport`);
    if(width===320&&['marketing','creator','owner'].includes(role)&&measure.work>height-50)throw Error(`${lang}/${role}: email action too close to the 320px viewport edge`);
    if(['marketing','owner','crm'].includes(role)&&[1440,390,320].includes(width)||role==='creator'&&width===1440||['social','admin'].includes(role)&&width===390)await page.screenshot({path:path.join(output,`home-${lang}-${role}-${width}.png`),fullPage:width<=390});
    if(role==='marketing'&&[1440,320].includes(width)){
      await page.addScriptTag({path:axePath});const violations=await page.evaluate(()=>axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}).then(r=>r.violations.map(v=>v.id)));
      if(violations.length)throw Error(`${lang}/${role}/${width}: axe ${violations}`);
      await page.locator('.folio .primary').click();if(!page.url().includes('screen=work')||!await page.locator('.no-execution').isVisible()||await page.locator('.detail-grid .primary').count()||!await page.locator('.handoff').isVisible())throw Error(`${lang}/${width}: work handoff`);
      if(!await page.locator('.review-box').textContent().then(v=>v.includes(lang==='tr'?'kaydedilmedi':'not saved')))throw Error(`${lang}/${width}: unsaved suggestion misrepresented`);
      if(width===1440)await page.screenshot({path:path.join(output,`work-${lang}-marketing-1440.png`)});
      await page.locator('.back').click();await page.locator(width===320?'.record-links a:first-child':'.appbar nav a:nth-child(3)').click();if(!page.url().includes('screen=records')||!await page.locator('.record-table').isVisible())throw Error(`${lang}/${width}: direct record`);
      if(width===1440)await page.screenshot({path:path.join(output,`records-${lang}-1440.png`)});
      await page.goto(`${root}?lang=${lang}&role=${role}&case=return`);
      await page.locator('.support-list a').first().click();if(!page.url().includes('item=journey')||!await page.locator('.review-box').isVisible())throw Error(`${lang}/${width}: supporting journey`);
      if(width===1440){await page.goto(`${root}?lang=${lang}&role=${role}&case=return`);await page.locator('.appbar nav a:nth-child(2)').click();if(!page.url().includes('screen=projects')||await page.locator('.record-table a').count()!==2)throw Error(`${lang}: project route`);await page.screenshot({path:path.join(output,`projects-${lang}-1440.png`)});await page.locator('.record-table a').first().click();if(!page.url().includes('screen=work')||!await page.locator('.review-box').isVisible()||!await page.locator('.detail .eyebrow').first().textContent().then(v=>v.includes(lang==='tr'?'Taslak':'Draft')))throw Error(`${lang}: project draft route`)}
    }
    if(width===390&&['crm','owner','social','admin'].includes(role)){
      await page.addScriptTag({path:axePath});const violations=await page.evaluate(()=>axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}).then(r=>r.violations.map(v=>v.id)));
      if(violations.length)throw Error(`${lang}/${role}/${width}: axe ${violations}`);
    }
    if(role==='social'&&width===390){await page.locator('.folio .primary').click();if(!page.url().includes('screen=brief')||!await page.locator('#brief-value').textContent().then(v=>v.includes(copyText(lang,'social'))))throw Error(`${lang}: social brief handoff`);await page.screenshot({path:path.join(output,`social-brief-${lang}-390.png`),fullPage:true})}
    if(role==='admin'&&width===390){await page.locator('.folio .primary').click();if(!page.url().includes('screen=work')||!await page.locator('.detail .eyebrow').first().textContent().then(v=>v.includes('SETUP-01')))throw Error(`${lang}: admin record identity`)}
    if(role==='owner'&&width===1440){if(!await page.locator('.selected p').textContent().then(v=>v.includes(lang==='tr'?'siz hazır olduğunuzda':'when you are')))throw Error(`${lang}: review home shows prior line`);await page.locator('.folio .primary').click();await page.screenshot({path:path.join(output,`review-${lang}-owner-1440.png`)})}
    if(role==='marketing'&&[390,320].includes(width)){
      await page.goto(`${root}?lang=${lang}&role=${role}&case=return`);await page.locator('.desk-projects').click();
      if(!page.url().includes('screen=projects')||await page.locator('.record-table a').count()!==2||!await page.locator('.record-table a:first-child').textContent().then(v=>v.includes(lang==='tr'?'Taslak':'Draft')))throw Error(`${lang}/${width}: mobile project route or draft state`);
      if(width===390)await page.screenshot({path:path.join(output,`projects-${lang}-390.png`),fullPage:true});
    }
    results.push({lang,role,width,height,...measure});await page.close();
  }
  for(const lang of ['en','tr'])for(const [width,height] of [[1440,900],[390,844],[320,844]]){
    const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});await page.goto(`${root}?lang=${lang}&role=marketing&case=first`);await page.evaluate(()=>document.fonts.ready);
    if(await page.locator('.folio').count()||!await page.locator('.empty-folio').isVisible())throw Error(`${lang}/${width}: fake saved work on first use`);
    if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error(`${lang}/${width}: first-use overflow`);
    if(width===390){await page.addScriptTag({path:axePath});const violations=await page.evaluate(()=>axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}).then(r=>r.violations.map(v=>v.id)));if(violations.length)throw Error(`${lang}/${width}: first-use axe ${violations}`)}
    await page.screenshot({path:path.join(output,`first-${lang}-${width}.png`),fullPage:width<=390});
    if(width===390){const projects=await browser.newPage({viewport:{width,height}});await projects.goto(`${root}?lang=${lang}&role=marketing&case=first&screen=projects`);if(await projects.locator('.record-table a').count()||!await projects.locator('.project-empty').isVisible())throw Error(`${lang}: first-use projects invented`);await projects.close()}
    await page.locator('.composer button[type=submit]').click();if(!await page.locator('.prompt-error').isVisible()||await page.locator('#prompt').getAttribute('aria-invalid')!=='true')throw Error(`${lang}/${width}: empty brief validation`);
    await page.locator('.example').first().click();if(!await page.locator('#prompt').inputValue())throw Error(`${lang}/${width}: example not editable`);
    await page.locator('.context-toggle').click();if(await page.locator('.context-toggle').getAttribute('aria-expanded')!=='true'||!await page.locator('#context-audience').isVisible())throw Error(`${lang}/${width}: context toggle`);
    await page.locator('#context-audience').selectOption('all');await page.locator('#context-channel').selectOption('sms');
    if(!await page.locator('#context-audience-summary').textContent().then(v=>v.includes(lang==='tr'?'Tüm müşteriler':'All customers')))throw Error(`${lang}/${width}: context summary`);
    await page.locator('.composer button[type=submit]').click();if(!page.url().includes('screen=brief')||!await page.locator('#brief-value').isVisible()||!await page.locator('.no-execution').isVisible())throw Error(`${lang}/${width}: brief claims generation`);
    if(!await page.locator('.brief-context').textContent().then(v=>v.includes('SMS')&&v.includes(lang==='tr'?'Tüm müşteriler':'All customers')))throw Error(`${lang}/${width}: context handoff`);
    await page.screenshot({path:path.join(output,`brief-${lang}-${width}.png`),fullPage:width<=390});
    await page.close();
  }
  for(const lang of ['en','tr'])for(const [width,height] of [[1440,900],[390,844],[320,844]]){
    const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});await page.goto(`${root}?lang=${lang}&role=marketing&case=loading`);await page.evaluate(()=>document.fonts.ready);
    if(await page.locator('.folio,.empty-folio').count()||!await page.locator('.loading-folio').isVisible()||await page.locator('.composer button[type=submit]').isEnabled())throw Error(`${lang}/${width}: loading state claims work or allows action`);
    if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error(`${lang}/${width}: loading overflow`);
    if(width===390){await page.addScriptTag({path:axePath});const violations=await page.evaluate(()=>axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}).then(r=>r.violations.map(v=>v.id)));if(violations.length)throw Error(`${lang}/${width}: loading axe ${violations}`)}
    await page.screenshot({path:path.join(output,`loading-${lang}-${width}.png`),fullPage:width<=390});await page.close();
  }
  for(const lang of ['en','tr']){
    const page=await browser.newPage({viewport:{width:720,height:450},reducedMotion:'reduce'});await page.goto(`${root}?lang=${lang}&role=marketing&case=return`);await page.evaluate(()=>document.fonts.ready);
    if(!await page.evaluate(()=>document.fonts.check('400 16px "DM Sans"')&&document.fonts.check('400 30px "Playfair Display"')))throw Error(`${lang}: local fonts did not load`);
    await page.locator('#prompt').focus();await page.keyboard.press('Tab');if(!await page.locator('.composer button[type=submit]').evaluate(e=>e===document.activeElement))throw Error(`${lang}: composer tab order`);
    await page.keyboard.press('Tab');if(!await page.locator('.context-toggle').evaluate(e=>e===document.activeElement))throw Error(`${lang}: context tab order`);
    await page.keyboard.press('Enter');if(!await page.locator('#context-brand').evaluate(e=>e===document.activeElement))throw Error(`${lang}: context focus`);
    if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error(`${lang}: narrow desktop overflow`);
    await page.screenshot({path:path.join(output,`keyboard-context-${lang}-720.png`),fullPage:true});await page.close();
  }
  for(const lang of ['en','tr'])for(const [width,height] of [[1440,900],[390,844],[320,844]]){
    const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});await page.goto(`${root}?lang=${lang}&role=marketing&case=return&asset=none`);await page.evaluate(()=>document.fonts.ready);
    if(await page.locator('.campaign-art').count()||await page.locator('.no-photo-art').count()!==1||await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error(`${lang}/${width}: fallback artwork`);
    if(width===390&&await page.locator('.folio .primary').evaluate(e=>e.getBoundingClientRect().bottom)>height)throw Error(`${lang}: fallback resume below first viewport`);
    if(width===320&&await page.locator('.folio .primary').evaluate(e=>e.getBoundingClientRect().bottom)>height-50)throw Error(`${lang}: fallback resume too close to edge`);
    if(width===390){
      await page.locator('.desk-projects').click();
      if(!page.url().includes('asset=none')||!page.url().includes('screen=projects'))throw Error(`${lang}: no-photo project context lost`);
      await page.locator('.locale').click();
      if(!page.url().includes('asset=none')||!page.url().includes(`lang=${lang==='en'?'tr':'en'}`))throw Error(`${lang}: no-photo locale context lost`);
      await page.goto(`${root}?lang=${lang}&role=marketing&case=return&asset=none`);
    }
    await page.screenshot({path:path.join(output,`no-photo-${lang}-${width}.png`),fullPage:width<=390});await page.close();
  }
  fs.writeFileSync(path.join(output,'results.json'),JSON.stringify(results,null,2));await browser.close();console.log(`${results.length} returning-role layouts and 6 first-use brief paths passed`);
})().catch(e=>{console.error(e);process.exit(1)});
function copyText(lang,kind){return lang==='tr'?'Yalnızca planlama brief’i':'A planning brief only'}
