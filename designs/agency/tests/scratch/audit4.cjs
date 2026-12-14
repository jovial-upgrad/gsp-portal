const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const OUT='/home/claude/prdwork/audit/g-';const fs=require('fs');const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await chromium.launch();
for(const [role,w] of [['rp-admin',1440],['rp-counsellor',1440],['rp-admin',390]]){
 const ctx=await b.newContext({viewport:{width:w,height:w>500?900:844},reducedMotion:'reduce'});
 await ctx.addInitScript((r)=>{try{if(!sessionStorage.getItem('i')){localStorage.clear();localStorage.setItem('gsp-proto-role',r);localStorage.setItem('gsp-theme','light');localStorage.setItem('gsp-proto-link',JSON.stringify({mode:'off',app:''}));sessionStorage.setItem('i','1')}}catch{}},role);
 const p=await ctx.newPage();const shot=async(n)=>{fs.writeFileSync(OUT+`${role}-${w}-${n}.txt`,await p.evaluate(()=>document.body.innerText));await p.screenshot({path:OUT+`${role}-${w}-${n}.png`})};
 await p.goto(URL+'#home');await wait(2500);
 await p.evaluate(()=>{const x=[...document.querySelectorAll('nav button, .tabbar button')].find(e=>/^(Find courses|Courses)$/.test(e.innerText.trim()));x&&x.click()});await wait(1500);
 await p.locator('input[type=search], input[placeholder*="Search"], input[placeholder*="search"]').first().fill('masters in data science in australia');await p.keyboard.press('Enter');await wait(2500);
 await shot('res');
 try{await p.getByRole('button',{name:'Details'}).first().click({timeout:3000});await wait(1500);await shot('details');
  for(const t of ['Costs','Eligibility','University']){try{await p.getByRole('tab',{name:new RegExp('^'+t)}).first().click({timeout:1500});await wait(700);await shot('details-'+t)}catch(e){}}
  await p.keyboard.press('Escape');await wait(700);}catch(e){fs.appendFileSync(OUT+'log.txt',role+w+' details\n')}
 try{await p.getByRole('button',{name:'Apply'}).first().click({timeout:3000});await wait(1500);await shot('apply');await p.keyboard.press('Escape');await wait(700);}catch(e){fs.appendFileSync(OUT+'log.txt',role+w+' apply\n')}
 try{await p.locator('label:has-text("Compare")').nth(0).click({timeout:2000});await p.locator('label:has-text("Compare")').nth(1).click({timeout:2000});await wait(800);await shot('comparebar');await p.getByRole('button',{name:/Compare \d/}).first().click({timeout:2000});await wait(1200);await shot('compare');}catch(e){fs.appendFileSync(OUT+'log.txt',role+w+' compare '+e.message.slice(0,80)+'\n')}
 await ctx.close();}
await b.close();})();
