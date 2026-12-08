const { chromium } = require('playwright');
const URL = 'file://' + process.cwd() + '/dist-artifact/gsp-partner-portal.html';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000);
  await p.goto(URL + '#home'); await wait(1500);
  await p.locator('.shell__side nav button', { hasText: /^Commission lines$/ }).first().click(); await wait(1200);
  await p.locator('.clines__switch').first().getByRole('button', { name: /RPs/ }).click(); await wait(800);
  await p.fill('#clines-q', 'GSP-23510'); await wait(700);
  const r = p.locator('main tbody tr').first(); const id = (await r.locator('td').nth(1).locator('.iw-strong').innerText()).trim();
  await r.getByRole('button', { name: `Open ${id}` }).click(); await wait(700);
  await p.locator('[role=dialog] .lw-foot__acts').getByRole('button', { name: /^More/ }).click(); await wait(300);
  await p.getByRole('menuitem', { name: /Choose notices/ }).click(); await wait(800);
  await p.locator('.cpick').screenshot({ path: '/tmp/rp/pick.png' }); await b.close();
})();
