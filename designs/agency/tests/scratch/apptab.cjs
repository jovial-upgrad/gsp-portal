const { chromium } = require('playwright');
const URL = 'file://' + process.cwd() + '/dist-artifact/gsp-partner-portal.html';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); p.setDefaultTimeout(10000);
  await p.goto(URL + '#home'); await wait(1500);
  await p.locator('.shell__side nav button', { hasText: /^Applications$/ }).first().click(); await wait(1000);
  await p.locator('main input[type=search]').first().fill('Kavya Reddy'); await wait(900);
  await p.locator('main tbody tr', { hasText: 'Kavya Reddy' }).first().click(); await wait(1200);
  await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Commission/ }).first().click(); await wait(800);
  await p.locator('.clines-app').first().scrollIntoViewIfNeeded(); await wait(300);
  console.log(await p.evaluate(() => [...document.styleSheets].some((ss) => { try { return [...ss.cssRules].some((r) => r.cssText.includes('clines-app__what')); } catch { return false; } }))); console.log(await p.evaluate(() => { const td = document.querySelector('.clines-app td.clines-app__what'); const cs = getComputedStyle(td); const tb = td.closest('table'); return JSON.stringify({ w: td.getBoundingClientRect().width, minw: cs.minWidth, width: cs.width, tl: getComputedStyle(tb).tableLayout, tbw: tb.getBoundingClientRect().width, cls: tb.className, wrapW: tb.parentElement.getBoundingClientRect().width }); })); await p.screenshot({ path: '/tmp/rp/apptab.png' }); await b.close();
})();
