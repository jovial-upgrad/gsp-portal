const { chromium } = require('playwright');
const URL = 'file:///home/claude/gsp-portal/designs/agency/dist-artifact/gsp-partner-portal.html';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  await p.goto(URL + '#home'); await wait(1500);
  await p.locator('.shell__side nav button', { hasText: /^My work$/ }).first().click(); await wait(1000); await p.locator('main .cov .itile', { hasText: /Overdue/ }).first().click(); await wait(800);
  const row = p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: /^Overdue$/ }) }).first();
  await row.locator('button[aria-label^="More for"]').click(); await wait(300);
  console.log('menu1', await p.getByRole('menu').innerText());
  await p.getByRole('menuitem', { name: /^Mark paid$/ }).click(); await wait(600); await p.keyboard.press('Escape'); await wait(500);
  console.log('dialogs', await p.locator('[role=dialog]').count());
  await row.locator('button[aria-label^="More for"]').click(); await wait(400);
  console.log('menu2', await p.getByRole('menu').innerText().catch(e=>'none'));
  console.log(await p.evaluate(() => { const m = document.querySelector('[role=menu]'); const l = document.getElementById('layer'); return JSON.stringify({ m: m && m.getBoundingClientRect(), mh: m && m.offsetHeight, sh: m && m.scrollHeight, l: l && l.getBoundingClientRect(), ih: innerHeight, cls: m && m.className, par: m && m.parentElement.className }); })); await p.screenshot({ path: '/tmp/rp/lr.png' }); await b.close();
})();
