const {chromium}=require('playwright');
const path=require('path'),fs=require('fs');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']});
 const axe=path.join(__dirname,'..','render-tools','node_modules','axe-core','axe.min.js');
 const root='file://'+path.join(__dirname,'states.html');
 const results=[];
 for(const lang of ['en','tr'])for(const work of ['email','journey'])for(const state of ['empty','loading','error','completed','restricted'])for(const [width,height] of [[1440,900],[320,844]]){
  const p=await b.newPage({viewport:{width,height},reducedMotion:'reduce'});
  await p.goto(`${root}?lang=${lang}&work=${work}&state=${state}`);
  await p.addScriptTag({path:axe});
  const ax=await p.evaluate(async()=>{
   const result=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
   return result.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>n.target)}));
  });
  results.push({lang,work,state,width,violations:ax});
  await p.close();
 }
 await b.close();
 fs.writeFileSync(path.join(__dirname,'captures','states','axe-results.json'),JSON.stringify(results,null,2));
 const failures=results.filter(r=>r.violations.length);
 console.log(`${results.length} axe checks; ${failures.length} with violations`);
 if(failures.length){console.log(JSON.stringify(failures.slice(0,6),null,2));process.exitCode=1}
})().catch(e=>{console.error(e);process.exit(1)});
