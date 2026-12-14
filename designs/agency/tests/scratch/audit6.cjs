const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const fs=require('fs');const wait=(ms)=>new Promise(r=>setTimeout(r,ms));const OUT='/home/claude/prdwork/audit/s-';
(async()=>{const b=await chromium.launch();
 const ctx=await b.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 await ctx.addInitScript(()=>{try{if(!sessionStorage.getItem('i')){localStorage.clear();localStorage.setItem('gsp-proto-role','rp-admin');localStorage.setItem('gsp-proto-link',JSON.stringify({mode:'off',app:''}));sessionStorage.setItem('i','1')}}catch{}});
 const p=await ctx.newPage();await p.goto(URL+'#portal-suspended');await wait(2500);
 const r=[];
 for(const n of ['Students','Applications']){await p.evaluate((n)=>{const x=[...document.querySelectorAll('nav button')].find(e=>e.innerText.trim()===n);x.click()},n);await wait(1200);
  const btn=await p.evaluate(()=>[...document.querySelectorAll('main button')].filter(b=>/Add (application|student)/.test(b.innerText)).map(b=>b.innerText.trim()+' disabled='+(b.disabled||b.getAttribute('aria-disabled'))));r.push(n+': '+btn.join(', '));await p.screenshot({path:OUT+n+'.png'});}
 // home start application
 fs.writeFileSync(OUT+'out.txt',r.join('\n'));await b.close();})();
