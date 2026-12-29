const {chromium}=require('playwright');
const fs=require('fs'),path=require('path');

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
  const out=path.join(__dirname,'captures','compact-copy','final');
  fs.mkdirSync(out,{recursive:true});
  const results=[];
  for(const work of ['email','journey'])for(const lang of ['en','tr'])for(const copy of ['full','concise'])for(const [width,height,label] of [[1440,900,'desktop'],[390,844,'phone'],[320,844,'narrow']]){
    const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
    const file=work==='email'?'index.html':'journey.html';
    const query=work==='email'?`mode=dossier&craft=spread&state=home&lang=${lang}`:`state=home&lang=${lang}&reset=1`;
    await page.goto('file://'+path.join(__dirname,file)+'?'+query+(copy==='full'?'&copy=full':''));
    await page.evaluate(()=>document.fonts.ready);
    const data=await page.evaluate(work=>{
      const r=s=>{const e=document.querySelector(s);if(!e||getComputedStyle(e).display==='none')return null;return Math.round(e.getBoundingClientRect().bottom)};
      const decision=work==='email'?(innerWidth<=760?'.mobile-focus .focus-decision':'.home-grid>.lucy'):'.journey-lucy';
      const action=work==='email'?(innerWidth<=760?'.mobile-focus .focus-decision a':'.home-grid>.lucy .lucy-action'):'.journey-lucy .lucy-action';
      const proposal=work==='email'?(innerWidth<=760?'.mobile-focus .focus-decision strong':'.home-grid>.lucy .lucy-proposal strong'):'.journey-proposal';
      return {overflow:document.documentElement.scrollWidth>innerWidth,decisionBottom:r(decision),actionBottom:r(action),proposalBottom:r(proposal),decisionWords:(document.querySelector(decision)?.innerText||'').trim().split(/\s+/).length};
    },work);
    if(data.overflow||!data.actionBottom||!data.proposalBottom)throw Error(`${work}/${lang}/${copy}/${label}: missing first decision or overflow`);
    if(copy==='concise'&&width<=390&&(data.actionBottom>height||data.proposalBottom>height))throw Error(`${work}/${lang}/${label}: decision below first viewport ${JSON.stringify(data)}`);
    const name=`${work}-${lang}-${copy}-${label}.png`;
    await page.screenshot({path:path.join(out,name)});
    results.push({work,lang,copy,width,height,name,...data});
    await page.close();
  }
  for(const work of ['email','journey'])for(const lang of ['en','tr'])for(const width of [1440,390,320]){
    const full=results.find(x=>x.work===work&&x.lang===lang&&x.width===width&&x.copy==='full');
    const concise=results.find(x=>x.work===work&&x.lang===lang&&x.width===width&&x.copy==='concise');
    if(concise.decisionWords>=full.decisionWords)throw Error(`${work}/${lang}/${width}: decision copy did not shrink`);
  }
  for(const lang of ['en','tr']){
    const page=await browser.newPage();
    await page.goto('file://'+path.join(__dirname,'index.html')+`?mode=dossier&craft=spread&lang=${lang}&state=home&copy=full`);
    await page.locator('.work-nav a').nth(1).click();
    if(!page.url().includes('copy=full'))throw Error(`${lang}: full-copy comparison was lost at journey`);
    await page.locator('.work-nav a').first().click();
    if(!page.url().includes('copy=full'))throw Error(`${lang}: full-copy comparison was lost at email`);
    await page.close();
  }
  fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(results,null,2));
  await browser.close();
  console.log(`${results.length} EN/TR comparative layouts captured; concise actions fit 320 and 390`);
})().catch(e=>{console.error(e);process.exit(1)});
