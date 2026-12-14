const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role','rp-admin'); localStorage.setItem('gsp-theme','light'); localStorage.setItem('gsp-proto-link', JSON.stringify({mode:'off',app:''})); sessionStorage.setItem('i','1'); } });
  const p = await ctx.newPage(); await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 120000 }); await wait(800);
  await p.evaluate(() => [...document.querySelectorAll('button, a')].find((x) => /^(Commission|Earnings)$/.test(x.textContent.trim()))?.click()); await wait(900);
  await p.locator('[role=tab]', { hasText: /^Commission lines/ }).first().click().catch(()=>{}); await wait(700);
  const t = p.locator('table.ctab').first(); await t.scrollIntoViewIfNeeded();
  await t.screenshot({ path: '/tmp/ut/rplines.png' });
  console.log(/% of it/.test(await t.innerText()) ? 'PCT SHOWN' : 'no pct');
  await b.close();
})();
