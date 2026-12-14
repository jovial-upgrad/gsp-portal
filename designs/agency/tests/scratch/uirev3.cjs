const { chromium } = require('playwright');
const URL = 'file:///home/claude/prdwork/proto.html';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/^https?:\/\//, (r) => r.abort());
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'rp-admin'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); p.setDefaultTimeout(90000);
  await p.goto(URL + '#home'); await p.locator('.shell__side nav button').first().waitFor(); await wait(3000);
  await p.locator('.shell__side nav button', { hasText: /^Commission$/ }).first().click(); await wait(3000);
  await p.getByRole('tab', { name: /^Overview/ }).click(); await wait(2000);
  await p.screenshot({ path: '/home/claude/prdwork/shots2/rp-earn-overview-1440.png' });
  await p.evaluate(() => { const c = [...document.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientHeight > 400); if (c) c.scrollTop = 800; }); await wait(800);
  await p.screenshot({ path: '/home/claude/prdwork/shots2/rp-earn-overview2-1440.png' });
  await b.close();
})();
