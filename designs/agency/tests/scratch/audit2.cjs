const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const OUT='/home/claude/prdwork/audit/h-';const fs=require('fs');
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const roles=(process.argv[2]||'rp-admin,rp-counsellor,rp-branch,master-partner').split(',');
(async()=>{const b=await chromium.launch();
for(const role of roles) for(const w of [1440,390]){
  const ctx=await b.newContext({viewport:{width:w,height:w>500?900:844},reducedMotion:'reduce'});
  await ctx.addInitScript((r)=>{try{if(!sessionStorage.getItem('i')){localStorage.clear();localStorage.setItem('gsp-proto-role',r);localStorage.setItem('gsp-theme','light');localStorage.setItem('gsp-proto-link',JSON.stringify({mode:'off',app:''}));sessionStorage.setItem('i','1')}}catch{}},role);
  const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL+'#home');await wait(2500);
  const shot=async(n)=>{const txt=await p.evaluate(()=>document.body.innerText);fs.writeFileSync(OUT+`${role}-${w}-${n}.txt`,txt);await p.screenshot({path:OUT+`${role}-${w}-${n}.png`});const ov=await p.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+2);if(ov)fs.appendFileSync(OUT+'overflow.txt',`${role} ${w} ${n}\n`)};
  await shot('home');
  const navs=await p.evaluate(()=>[...document.querySelectorAll('nav button, nav a, .tabbar button')].map(e=>e.innerText.trim()).filter(Boolean));
  fs.writeFileSync(OUT+`${role}-${w}-nav.txt`,navs.join('\n'));
  for(const n of [...new Set(navs)].slice(0,12)){
    if(/^(Home|More)$/.test(n)) continue;
    try{await p.evaluate((n)=>{const x=[...document.querySelectorAll('nav button, nav a, .tabbar button')].find(e=>e.innerText.trim()===n);x&&x.click()},n);await wait(1500);await shot(n.replace(/\W+/g,'_'));}catch(e){}
  }
  if(errs.length) fs.writeFileSync(OUT+`${role}-${w}-errors.txt`,errs.join('\n'));
  await ctx.close();}
await b.close();})();
