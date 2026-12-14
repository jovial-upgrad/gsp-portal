const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const OUT='/home/claude/prdwork/audit/f-';const fs=require('fs');
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
(async()=>{const b=await chromium.launch();
for(const w of [1440,390]){
  const ctx=await b.newContext({viewport:{width:w,height:w>500?900:844},reducedMotion:'reduce'});
  await ctx.addInitScript(()=>{try{if(!sessionStorage.getItem('i')){localStorage.clear();localStorage.setItem('gsp-proto-role','rp-admin');localStorage.setItem('gsp-theme','light');localStorage.setItem('gsp-proto-link',JSON.stringify({mode:'off',app:''}));sessionStorage.setItem('i','1')}}catch{}});
  const p=await ctx.newPage();const log=(m)=>fs.appendFileSync(OUT+'log.txt',`${w} ${m}\n`);
  const shot=async(n)=>{fs.writeFileSync(OUT+`${w}-${n}.txt`,await p.evaluate(()=>document.body.innerText));await p.screenshot({path:OUT+`${w}-${n}.png`})};
  const nav=async(n)=>{await p.evaluate((n)=>{const x=[...document.querySelectorAll('nav button, nav a, .tabbar button')].find(e=>e.innerText.trim()===n);x&&x.click()},n);await wait(1400)};
  const click=async(re,n)=>{try{await p.getByRole('button',{name:re}).first().click({timeout:3000});await wait(1200);if(n)await shot(n);return true}catch(e){log('no button '+re+' for '+n);return false}};
  await p.goto(URL+'#home');await wait(2500);
  // courses
  await nav(w>500?'Find courses':'Courses');
  try{await p.locator('input[type=search], input[placeholder*="Search"]').first().fill('data science');await p.keyboard.press('Enter');await wait(2000);}catch(e){log('search '+e.message)}
  await shot('courses-results');
  await click(/^Details$/,'course-details');
  await p.keyboard.press('Escape');await wait(600);
  await click(/^Apply$/,'course-apply');
  await p.keyboard.press('Escape');await wait(600);
  // students
  await nav('Students');await shot('students');
  try{await p.locator('main table tbody tr, main .card, main li').first().click({timeout:3000});await wait(1500);await shot('student-record');}catch(e){log('student row')}
  await nav('Students');await click(/Add (a )?student/,'student-add');await p.keyboard.press('Escape');await wait(600);
  // applications
  await nav('Applications');await shot('apps');
  try{await p.locator('main table tbody tr').first().click({timeout:3000});await wait(1500);await shot('app-detail');
   for(const t of ['Documents','Chat','Conditions','Commission','Logs','Track']){try{await p.getByRole('tab',{name:new RegExp('^'+t)}).first().click({timeout:1500});await wait(900);await shot('app-'+t);}catch(e){}}
  }catch(e){log('app row')}
  await nav('Applications');await click(/(New|Add|Start).*application/i,'app-new');await p.keyboard.press('Escape');await wait(600);
  // commission
  await nav('Commission');await shot('comm');
  for(const t of ['Invoices to send','Commission lines']){try{await p.getByRole('tab',{name:new RegExp('^'+t)}).first().click({timeout:1500});await wait(900);await shot('comm-'+t.replace(/\W+/g,'_'));}catch(e){log('tab '+t)}}
  // profile
  await nav('Profile');await shot('profile');
  for(const t of ['Business details','Documents','Branches','Team','Branches and team','Email preferences','Agreement']){try{await p.getByRole('tab',{name:new RegExp('^'+t)}).first().click({timeout:1500});await wait(900);await shot('profile-'+t.replace(/\W+/g,'_'));}catch(e){}}
  // bell + megaphone
  try{await p.locator('button[aria-label*="otification"]').first().click({timeout:2000});await wait(900);await shot('bell');await p.keyboard.press('Escape');}catch(e){log('bell')}
  await ctx.close();}
await b.close();})();
