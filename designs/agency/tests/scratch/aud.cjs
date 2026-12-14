const { chromium } = require('playwright');
const fs=require('fs');
const URL='file://'+process.cwd()+'/dist-artifact/gsp-partner-portal.html';
const OUT='/home/claude/prdwork/aud/';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await chromium.launch();
 for (const role of (process.env.ROLES||'gsp-finance').split(',')) {
  const ctx=await b.newContext({viewport:{width:1440,height:950}});
  await ctx.addInitScript((r)=>{try{if(!sessionStorage.getItem('init')){localStorage.setItem('gsp-proto-role',r);localStorage.setItem('gsp-theme','light');localStorage.setItem('gsp-proto-link',JSON.stringify({mode:'off',app:''}));sessionStorage.setItem('init','1');}}catch{}},role);
  const p=await ctx.newPage(); p.setDefaultTimeout(30000);
  const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL+'#home'); await wait(2500);
  const menu=(await p.locator('.shell__side nav button').allInnerTexts()).map(x=>x.trim().split('\n')[0]);
  fs.writeFileSync(OUT+role+'-menu.txt',menu.join('\n'));
  for (const m of menu){
   const l=p.locator('.shell__side nav button',{hasText:new RegExp('^'+m.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'))}).first();
   try{await l.click();}catch(e){continue}
   await wait(1800);
   const safe=(role+'-'+m).replace(/[^a-z0-9]+/gi,'_');
   const t=await p.locator('main').innerText().catch(()=>'');
   fs.writeFileSync(OUT+safe+'.txt',t);
   await p.screenshot({path:OUT+safe+'.png',fullPage:false});
   // tabs
   const tabs=await p.locator('main [role=tab]').allInnerTexts().catch(()=>[]);
   let i=0;
   for(const tb of tabs.slice(0,12)){
     try{await p.locator('main [role=tab]').nth(i).click(); await wait(1200);
       fs.writeFileSync(OUT+safe+'__'+(i)+'_'+tb.trim().split('\n')[0].replace(/[^a-z0-9]+/gi,'_')+'.txt',await p.locator('main').innerText());}catch(e){}
     i++;
   }
  }
  fs.writeFileSync(OUT+role+'-errors.txt',errs.join('\n'));
  await ctx.close();
 }
 await b.close();
})();
