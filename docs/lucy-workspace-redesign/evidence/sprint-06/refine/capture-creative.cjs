const { chromium } = require('@playwright/test');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');
const path = require('node:path');
const out = path.join(process.cwd(), 'lucy-creative-study');
fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true,args:['--no-sandbox','--allow-file-access-from-files']});const report=[];
try{for(const dir of ['margin','studio'])for(const lang of ['en','tr'])for(const view of ['home','edit','review'])for(const [width,height] of [[1440,900],[390,844]]){
const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce'});const page=await context.newPage();const u=pathToFileURL(path.join(__dirname,'creative-study.html'));u.search=new URLSearchParams({dir,lang,view}).toString();await page.goto(u.href);await page.evaluate(()=>Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,5000))]));const name=`${dir}-${lang}-${view}-${width}`;await page.screenshot({path:path.join(out,name+'.png'),fullPage:false});const m=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,hero:document.querySelector('h1')?.textContent,primary:document.querySelector('.primary')?.getBoundingClientRect().bottom||null}));report.push({name,...m});await context.close();}
fs.writeFileSync(path.join(out,'measurements.json'),JSON.stringify(report,null,2));console.log(`Captured ${report.length} states`);
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
