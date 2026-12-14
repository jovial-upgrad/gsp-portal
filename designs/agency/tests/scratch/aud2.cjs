const { chromium } = require('playwright');const fs=require('fs');
const URL='file://'+process.cwd()+'/dist-artifact/gsp-partner-portal.html';const OUT='/home/claude/prdwork/aud/';
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:1440,height:950}});
await ctx.addInitScript(()=>{try{if(!sessionStorage.getItem('init')){localStorage.clear();localStorage.setItem('gsp-proto-role','gsp-admin');localStorage.setItem('gsp-theme','light');localStorage.setItem('gsp-proto-link',JSON.stringify({mode:'off',app:''}));sessionStorage.setItem('init','1');}}catch{}});
const p=await ctx.newPage();p.setDefaultTimeout(30000);await p.goto(URL+'#home');await wait(2500);
const dash=async(label)=>{await p.locator('.pnav__group',{hasText:'Dashboards'}).first().click();await wait(300);await p.locator('.pfly__item',{hasText:new RegExp('^\\s*'+label+'\\s*$')}).first().click();await wait(2000);};
for(const s of ['Admissions','Sales','Finance','Leadership','Targets','Dashboard settings']){
 try{await dash(s);}catch(e){console.log('nav fail',s);continue}
 const n=s.replace(/ /g,'_');
 fs.writeFileSync(OUT+'dash_'+n+'.txt',await p.locator('main').innerText());
 await p.screenshot({path:OUT+'dash_'+n+'.png'});
 const tabs=await p.locator('main [role=tab]').allInnerTexts();
 for(let i=0;i<Math.min(tabs.length,10);i++){try{await p.locator('main [role=tab]').nth(i).click();await wait(1300);fs.writeFileSync(OUT+'dash_'+n+'__'+i+'_'+tabs[i].trim().split('\n')[0].replace(/[^a-z0-9]+/gi,'_')+'.txt',await p.locator('main').innerText());}catch(e){}}
}
// admin groups
const groups=await p.locator('.pnav__group').allInnerTexts();
fs.writeFileSync(OUT+'admin_groups.txt',groups.join('\n'));
for(const g of groups){const gl=g.trim().split('\n')[0]; if(/Dashboards/.test(gl))continue;
 try{await p.locator('.pnav__group',{hasText:gl}).first().click();await wait(300);}catch(e){continue}
 const items=await p.locator('.pfly__item').allInnerTexts();
 for(const it of items){const il=it.trim().split('\n')[0];
  try{await p.locator('.pnav__group',{hasText:gl}).first().click();await wait(300);await p.locator('.pfly__item',{hasText:new RegExp('^\\s*'+il.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\s*$')}).first().click();await wait(1500);
   fs.writeFileSync(OUT+'admin_'+(gl+'_'+il).replace(/[^a-z0-9]+/gi,'_')+'.txt',await p.locator('main').innerText());}catch(e){console.log('fail',gl,il)}
 }
}
await b.close();})();
