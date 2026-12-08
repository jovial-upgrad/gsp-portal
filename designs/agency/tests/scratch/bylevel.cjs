const { chromium } = require('playwright');
const URL = 'file://' + process.cwd() + '/dist-artifact/gsp-partner-portal.html';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-admin'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); p.setDefaultTimeout(10000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await wait(1500);
  await p.locator('.pnav__group', { hasText: 'Dashboards' }).first().click(); await wait(300);
  await p.locator('.pfly__item', { hasText: /^\s*Leadership\s*$/ }).first().click(); await wait(1500);
  await p.getByRole('tab', { name: 'Targets by level' }).click(); await wait(800);
  await p.getByRole('button', { name: 'Quarterly', exact: true }).last().click(); await wait(800);
  await p.locator('.ins-bylevel__view').scrollIntoViewIfNeeded();
  await p.screenshot({ path: '/tmp/rp/bylevel.png' });
  await p.getByRole('button', { name: 'Destination', exact: true }).click(); await wait(500); await p.getByRole('button', { name: 'Revenue (AUD)', exact: true }).click(); await wait(300);
  await p.getByRole('button', { name: 'Monthly', exact: true }).last().click(); await wait(800);
  await p.locator('.ins-bylevel--periods').scrollIntoViewIfNeeded(); await p.screenshot({ path: '/tmp/rp/bylevel2.png' }); await p.getByRole('button', { name: 'RP', exact: true }).click(); await wait(500); await p.getByRole('button', { name: 'Year', exact: true }).last().click(); await wait(500); console.log((await p.locator('.ins-tab tbody tr').first().innerText()).slice(0,80));
  console.log(errs); await b.close();
})();
