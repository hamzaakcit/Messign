const {chromium}=require('playwright');
const path=require('path');
const fs=require('fs');
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
  const out=path.join(__dirname,'captures');fs.mkdirSync(out,{recursive:true});
  const results=[];
  for(const mode of ['dossier','sequence']) for(const lang of ['en','tr']) for(const [width,height,label] of [[1440,900,'desktop'],[390,844,'mobile'],[320,844,'narrow']]){
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce'});
    const root='file://'+path.join(__dirname,'index.html');
    for(const state of ['home','edit','review']){
      if(state==='review'){
        await page.goto(`${root}?mode=${mode}&lang=${lang}&state=edit`);
        await page.locator('#use').click();
        await page.locator('#save').click();
        await page.waitForURL(/state=review/);
        if(!(await page.locator('.diff>div+div').innerText()).includes(lang==='en'?'Your saved pieces':'Kaydettiğiniz parçalar')) throw Error('Saved line lost in review');
        if(await page.locator('.approval button:not([disabled])').count()) throw Error('Prototype enabled external action');
      }else await page.goto(`${root}?mode=${mode}&lang=${lang}&state=${state}`);
      await page.evaluate(()=>document.fonts.ready);
      const name=`${mode}-${lang}-${state}-${label}.png`;
      await page.screenshot({path:path.join(out,name),fullPage:label==='desktop'?false:true});
      const m=await page.evaluate(()=>{
        const rect=s=>{let e=document.querySelector(s);if(!e)return null;let r=e.getBoundingClientRect();return {top:Math.round(r.top),bottom:Math.round(r.bottom),left:Math.round(r.left),right:Math.round(r.right)}};
        return {overflow:document.documentElement.scrollWidth>innerWidth,primary:rect('.task .primary'),lucy:rect('.home-grid>.lucy'),email:rect('.preview-wrap .email'),review:rect('.diff'),body:document.body.scrollHeight};
      });
      if(m.overflow) throw Error(`${name}: horizontal overflow`);
      if(mode==='dossier'&&state==='home'&&width<=390){
        const focus=await page.evaluate(()=>({current:document.querySelector('.focus-current p').getBoundingClientRect().bottom,proposal:document.querySelector('.focus-decision strong').getBoundingClientRect().bottom,visible:getComputedStyle(document.querySelector('.mobile-focus')).display!=='none'}));
        if(!focus.visible||focus.current>height||focus.proposal>height) throw Error(`${name}: selected artifact or exact suggestion outside first viewport: ${JSON.stringify(focus)}`);
      }
      results.push({name,...m});
      if(mode==='dossier'&&state==='review'){
        await page.goto(`${root}?mode=dossier&lang=${lang}&state=home`);
        await page.evaluate(()=>document.fonts.ready);
        const savedTitle=lang==='en'?'Draft v2 is ready for review':'Taslak sürüm 2 incelemeye hazır';
        if(!(await page.locator('.home-grid>.lucy').innerText()).includes(savedTitle)) throw Error(`${lang}-${label}: home kept stale Lucy suggestion`);
        if(!(await page.locator('.mobile-focus').innerText()).includes(savedTitle)) throw Error(`${lang}-${label}: mobile focus kept stale suggestion`);
        if(!(await page.locator('.mobile-focus .focus-current').innerText()).includes(lang==='en'?'Your saved pieces':'Kaydettiğiniz parçalar')) throw Error(`${lang}-${label}: saved line missing`);
        if(await page.locator('.home-grid>.lucy .lucy-proposal').count()) throw Error(`${lang}-${label}: proposed line still offered after save`);
        if(width<=390){
          const bounds=await page.locator('.mobile-focus .focus-decision a').boundingBox();
          if(!bounds||bounds.y+bounds.height>height) throw Error(`${lang}-${label}: saved-review action outside first viewport`);
        }
        await page.screenshot({path:path.join(out,`dossier-${lang}-saved-home-${label}.png`),fullPage:label!=='desktop'});
      }
    }
    await page.close();
  }
  for(const mode of ['dossier','sequence']) for(const lang of ['en','tr']) for(const [width,height,label] of [[1440,900,'desktop'],[390,844,'mobile']]){
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce'});
    await page.goto('file://'+path.join(__dirname,'index.html')+`?mode=${mode}&lang=${lang}&state=home&plain=1`);
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:path.join(out,`${mode}-${lang}-home-plain-${label}.png`),fullPage:label==='mobile'});
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
    if(overflow) throw Error(`${mode}-${lang}-plain-${label}: horizontal overflow`);
    await page.close();
  }
  for(const lang of ['en','tr']) for(const [width,height,label] of [[1440,900,'desktop'],[390,844,'mobile'],[320,844,'narrow']]){
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce'});
    await page.goto('file://'+path.join(__dirname,'index.html')+`?mode=dossier&lang=${lang}&state=home`);
    await page.evaluate(()=>document.fonts.ready);
    for(const kind of ['customer','journey']){
      const trigger=page.locator(`.signal [data-inspect="${kind}"]`).first();
      await trigger.focus();await page.keyboard.press('Enter');
      if(!(await page.locator('.inspector').isVisible())) throw Error(`${lang}-${kind}: inspector did not open`);
      if(!(await page.locator('.inspector-rows').innerText()).includes(kind==='customer'?(lang==='en'?'Consent':'İzin'):(lang==='en'?'Version 1':'Sürüm 1'))) throw Error(`${lang}-${kind}: wrong evidence`);
      await page.screenshot({path:path.join(out,`dossier-${lang}-inspect-${kind}-${label}.png`)});
      await page.keyboard.press('Escape');
      if(await page.locator('.inspector').isVisible()) throw Error(`${lang}-${kind}: Escape did not close`);
      if(!(await trigger.evaluate(el=>el===document.activeElement))) throw Error(`${lang}-${kind}: focus did not return`);
    }
    await page.close();
  }
  for(const lang of ['en','tr']) for(const [width,height,label] of [[1440,900,'desktop'],[390,844,'mobile'],[320,844,'narrow']]){
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'reduce'});
    const root='file://'+path.join(__dirname,'index.html');
    await page.goto(`${root}?mode=dossier&lang=${lang}&state=edit`);
    await page.locator('#use').click();
    if(await page.locator('#save').isDisabled()) throw Error(`${lang}-${label}: changed line cannot be saved`);
    await page.locator('.flow-head .back').click();
    if(!(await page.locator('.leave-dialog').isVisible())) throw Error(`${lang}-${label}: no unsaved exit decision`);
    if(!(await page.locator('#leave-stay').evaluate(el=>document.activeElement===el))) throw Error(`${lang}-${label}: dialog focus missing`);
    await page.keyboard.press('Tab');
    if(!(await page.locator('#leave-discard').evaluate(el=>document.activeElement===el))) throw Error(`${lang}-${label}: dialog focus not contained`);
    await page.screenshot({path:path.join(out,`dossier-${lang}-unsaved-exit-${label}.png`)});
    await page.keyboard.press('Escape');
    if(await page.locator('.leave-dialog').isVisible()) throw Error(`${lang}-${label}: Escape did not close exit decision`);
    if(!(await page.locator('.flow-head .back').evaluate(el=>document.activeElement===el))) throw Error(`${lang}-${label}: focus not restored to Back`);
    await page.locator('.flow-head .back').click();
    await page.locator('#leave-discard').click();
    await page.waitForURL(/state=home/);
    if(!(await page.locator('.mobile-focus .focus-current').innerText()).includes(lang==='en'?'Take another look':'Kaydettiğiniz parçalara')) throw Error(`${lang}-${label}: discarded edit reached home`);
    await page.close();
  }
  for(const lang of ['en','tr']){
    const page=await browser.newPage({viewport:{width:720,height:450},deviceScaleFactor:1,reducedMotion:'reduce'});
    const root='file://'+path.join(__dirname,'index.html');
    for(const state of ['home','edit']){
      await page.goto(`${root}?mode=dossier&lang=${lang}&state=${state}`);
      await page.evaluate(()=>document.fonts.ready);
      if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) throw Error(`${lang}-${state}: overflow at 720 × 450`);
      if(state==='home'){
        const bounds=await page.locator('.focus-current p').boundingBox();
        if(!bounds||bounds.y+bounds.height>450) throw Error(`${lang}: selected line not visible at 720 × 450`);
      }
      await page.screenshot({path:path.join(out,`dossier-${lang}-${state}-720x450.png`)});
      if(state==='edit'){
        await page.locator('#edit-line').focus();
        if(!(await page.locator('#edit-line').evaluate(el=>el===document.activeElement))) throw Error(`${lang}: editor not keyboard reachable at 720 × 450`);
      }
    }
    await page.close();
  }
  fs.writeFileSync(path.join(out,'metrics.json'),JSON.stringify(results,null,2));
  await browser.close();
  console.log(`Captured ${results.length} states, no horizontal overflow`);
})().catch(e=>{console.error(e);process.exit(1)});
