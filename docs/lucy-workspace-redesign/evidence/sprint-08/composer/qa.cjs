const {chromium}=require('playwright');
const path=require('path');
const fs=require('fs');
const root='file://'+path.join(__dirname,'index.html');
const out=path.join(__dirname,'captures');fs.mkdirSync(out,{recursive:true});
const axePath=require.resolve('axe-core/axe.min.js');
async function main(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||chromium.executablePath(),args:['--no-sandbox']});
 const measurements=[];
 for(const lang of ['en','tr'])for(const state of ['empty','clarify','working','draft','resume','error'])for(const [width,height] of [[1440,900],[390,844],[320,844]]){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
  await page.goto(`${root}?lang=${lang}&state=${state}`);await page.evaluate(()=>document.fonts.ready);
  const m=await page.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth,action:document.querySelector('#composer .primary')?.getBoundingClientRect().bottom,choices:document.querySelector('.choice-row')?.getBoundingClientRect().bottom,hasDraft:!!document.querySelector('.email-sheet'),language:document.documentElement.lang}));
  if(m.overflow||m.language!==lang)throw Error(`${lang}/${state}/${width}: overflow or language`);
  if(state==='empty'&&m.action>height-45)throw Error(`${lang}/${width}: ordinary composer action below first view`);
  if(state==='clarify'&&m.choices>height-45)throw Error(`${lang}/${width}: clarification choices below first view`);
  if(['empty','clarify','working'].includes(state)&&m.hasDraft)throw Error(`${lang}/${state}: unsaved draft presented`);
  if(['draft','resume'].includes(state)&&!m.hasDraft)throw Error(`${lang}/${state}: saved draft missing`);
  if(state==='error'&&m.hasDraft)throw Error(`${lang}/error: fixture has no prior version`);
  if(['empty','clarify','draft','error'].includes(state)&&[1440,390,320].includes(width))await page.screenshot({path:path.join(out,`${state}-${lang}-${width}.png`),fullPage:width<1440});
  if(['empty','clarify','draft','error'].includes(state)&&[1440,390].includes(width)){
   await page.addScriptTag({path:axePath});const violations=await page.evaluate(()=>axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}}).then(r=>r.violations.map(v=>v.id)));
   if(violations.length)throw Error(`${lang}/${state}/${width}: axe ${violations.join(',')}`);
  }
  measurements.push({lang,state,width,height,...m});await page.close();
 }
 for(const lang of ['en','tr']){
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  await page.goto(`${root}?lang=${lang}&state=empty`);
  await page.locator('#composer .primary').click();
  if(!await page.locator('.input-error').isVisible()||await page.locator('#prompt').getAttribute('aria-invalid')!=='true')throw Error(`${lang}: empty brief accepted`);
  await page.locator('#prompt').fill(lang==='tr'?'Yaz kampanyası için SMS hazırla.':'Write an SMS for a summer campaign.');
  await page.locator('#composer .primary').click();
  if(!await page.locator('.input-error').textContent().then(v=>v.includes(lang==='tr'?'Başka bir talep':'different request'))||await page.locator('.choice-row').count())throw Error(`${lang}: unrelated brief reached fixed winter fixture`);
  await page.locator('#example').click();if(!await page.locator('#prompt').inputValue())throw Error(`${lang}: example not editable`);
  await page.locator('#tools-toggle').click();if(!await page.locator('.tools').isVisible()||await page.locator('.tools').textContent().then(v=>!v.includes(lang==='tr'?'etkin değil':'Not active')))throw Error(`${lang}: advanced affordance misrepresented`);
  await page.locator('#edit-context').click();await page.locator('#channel').selectOption('sms');await page.locator('#composer .primary').click();
  if(!await page.locator('.input-error').textContent().then(v=>v.includes(lang==='tr'?'taslak oluşturulmadı':'No draft was created'))||await page.locator('.email-sheet').count())throw Error(`${lang}: unsupported channel generated email`);
  await page.locator('#channel').selectOption('email');await page.locator('#composer .primary').click();
  if(!await page.locator('.choice-row').isVisible()||await page.locator('.email-sheet').count())throw Error(`${lang}: clarification skipped`);
  await page.locator('[data-choice=collection]').click();if(!await page.locator('.progress-list').isVisible()||await page.locator('.email-sheet').count())throw Error(`${lang}: draft shown before save`);
  await page.locator('.email-sheet').waitFor({timeout:3000});
  if(!await page.locator('.email-content p').textContent().then(v=>v.includes(lang==='tr'?'koleksiyonunu':'collection'))||page.url().includes('state=draft'))throw Error(`${lang}: local saved version or recovery URL`);
  await page.reload();if(!await page.locator('.task-state').textContent().then(v=>v.includes(lang==='tr'?'geri açıldı':'recovered'))||!await page.locator('.email-sheet').isVisible())throw Error(`${lang}: refresh did not recover local draft`);
  await page.locator('#change-choice').click();if(!await page.locator('.choice-row').isVisible()||!await page.locator('.email-content p').textContent().then(v=>v.includes(lang==='tr'?'koleksiyonunu':'collection')))throw Error(`${lang}: previous saved version lost during revision`);
  await page.locator('[data-choice=bouquet]').click();await page.locator('.email-sheet').waitFor();await page.waitForTimeout(900);
  if(!await page.locator('.email-top').textContent().then(v=>v.includes('2'))||!await page.locator('.email-content p').textContent().then(v=>v.includes(lang==='tr'?'buketini':'bouquet')))throw Error(`${lang}: revision did not create new version`);
  await page.locator('#state-preview').selectOption('error');if(!await page.locator('.email-sheet').isVisible()||!await page.locator('.email-top').textContent().then(v=>v.includes('2')))throw Error(`${lang}: failed revision removed prior version`);
  await page.screenshot({path:path.join(out,`error-with-prior-${lang}-390.png`),fullPage:true});
  await page.locator('#retry').click();await page.waitForTimeout(900);if(!await page.locator('.email-top').textContent().then(v=>v.includes('3')))throw Error(`${lang}: retry did not create linked version`);
  if(await page.locator('button').allTextContents().then(v=>v.some(x=>/send|publish|gönder|yayın/i.test(x))))throw Error(`${lang}: external action offered`);
  await page.close();
 }
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(measurements,null,2));await browser.close();console.log(`${measurements.length} layout states, 16 axe views, and two recovery/version flows passed`);
}
main().catch(e=>{console.error(e);process.exit(1)});
