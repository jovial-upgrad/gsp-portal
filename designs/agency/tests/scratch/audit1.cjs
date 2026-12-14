const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const OUT='/home/claude/prdwork/audit/';const fs=require('fs');
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
const tokens=['signup','signup-errors','signup-code','signin','signin-code','signin-locked','portal-setup','portal-setup-docs','portal-verifying','portal-sent-back','portal-agreement','portal-agreement-sent','portal-agreement-back','portal-verified','portal-suspended','portal-rejected','courses','courses-results','courses-none','students-empty','students','students-add','student-new','student-education','student-complete','student-documents','applications-empty','applications','application-offer','application-late','application-reupload','application-request','application-documents','application-visa','application-chat','application-enrolled','application-new','application-new-check','application-new-miss'];
(async()=>{const b=await chromium.launch();
for(const w of [1440,390]){
 for(const t of tokens){
  const ctx=await b.newContext({viewport:{width:w,height:w>500?900:844},reducedMotion:'reduce'});
  await ctx.addInitScript(()=>{try{if(!sessionStorage.getItem('i')){localStorage.clear();localStorage.setItem('gsp-proto-role','rp-admin');localStorage.setItem('gsp-theme','light');localStorage.setItem('gsp-proto-link',JSON.stringify({mode:'off',app:''}));sessionStorage.setItem('i','1')}}catch{}});
  const p=await ctx.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  try{await p.goto(URL+'#'+t);await wait(2200);
  const txt=await p.evaluate(()=>document.body.innerText);
  fs.writeFileSync(OUT+`${w}-${t}.txt`,txt+(errs.length?'\n\nERRORS:'+errs.join('\n'):''));
  const ov=await p.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth);
  if(ov) fs.appendFileSync(OUT+'overflow.txt',`${w} ${t}\n`);
  await p.screenshot({path:OUT+`${w}-${t}.png`,fullPage:false});}catch(e){fs.appendFileSync(OUT+'fail.txt',t+' '+e.message+'\n')}
  await ctx.close();}}
await b.close();})();
