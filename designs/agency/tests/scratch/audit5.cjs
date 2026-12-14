const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const fs=require('fs');const wait=(ms)=>new Promise(r=>setTimeout(r,ms));const OUT='/home/claude/prdwork/audit/m-';
(async()=>{const b=await chromium.launch();
 const ctx=await b.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 await ctx.addInitScript(()=>{try{if(!sessionStorage.getItem('i')){localStorage.clear();localStorage.setItem('gsp-proto-role','rp-admin');localStorage.setItem('gsp-theme','light');localStorage.setItem('gsp-proto-link',JSON.stringify({mode:'off',app:''}));sessionStorage.setItem('i','1')}}catch{}});
 const p=await ctx.newPage();
 await p.goto(URL+'#home');await wait(2500);
 await p.evaluate(()=>{const x=[...document.querySelectorAll('nav button')].find(e=>e.innerText.trim()==='Applications');x.click()});await wait(1500);
 const rows=await p.locator('main table tbody tr').count();fs.writeFileSync(OUT+'rows.txt',String(rows));
 for(let i=0;i<Math.min(rows,6);i++){
  await p.locator('main table tbody tr').nth(i).click();await wait(1300);
  const head=await p.locator('main').innerText();
  try{await p.getByRole('button',{name:/^More/}).first().click({timeout:2000});await wait(500);
   const items=await p.evaluate(()=>[...document.querySelectorAll('[role=menu] [role=menuitem], .mmenu button')].map(e=>e.innerText.trim()));
   fs.appendFileSync(OUT+'more.txt',head.split('\n').slice(0,12).join(' | ')+'\n  MENU: '+items.join(' ; ')+'\n');
   await p.keyboard.press('Escape');}catch(e){fs.appendFileSync(OUT+'more.txt','no more '+i+'\n')}
  await p.screenshot({path:OUT+`app${i}.png`});
  await p.evaluate(()=>{const x=[...document.querySelectorAll('nav button')].find(e=>e.innerText.trim()==='Applications');x.click()});await wait(1200);
 }
 await b.close();})();
