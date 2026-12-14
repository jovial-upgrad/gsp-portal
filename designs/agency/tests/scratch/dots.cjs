const { chromium } = require('playwright');
const URL = 'file://' + process.cwd() + '/dist-artifact/gsp-partner-portal.html';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto(URL + '#home'); await wait(1500);
  await p.locator('.shell__side nav button', { hasText: /^Commission lines$/ }).first().click(); await wait(1200);
  await p.locator('.clines__switch button', { hasText: /^Invoiced/ }).first().click(); await wait(800);
  // open a record, start Edit inside it, close the record with the form still open
  const r0 = p.locator('main tbody tr').first(); const id0 = (await r0.locator('td').nth(1).locator('.iw-strong').innerText()).trim();
  await r0.getByRole('button', { name: `Open ${id0}` }).click(); await wait(700);
  await p.locator('[role=dialog] .lw-foot__acts').getByRole('button', { name: /^Edit/ }).click(); await wait(500);
  await p.keyboard.press('Escape'); await wait(500);
  console.log('after closing the record: dialogs', await p.locator('[role=dialog]').count());
  for (const item of ['Edit', 'View invoice', 'Mark paid', 'Credit note']) {
    const row = p.locator('main tbody tr').first();
    await row.locator('button[aria-label^="More for"]').click(); await wait(300);
    await p.getByRole('menuitem', { name: new RegExp('^' + item) }).first().click(); await wait(800);
    console.log(item, '-> dialogs', await p.locator('[role=dialog]').count(), (await p.locator('[role=dialog]').last().innerText().catch(() => '')).slice(0, 60).replace(/\n/g, ' '));
    await p.keyboard.press('Escape'); await wait(400);
  }
  console.log(errs); await b.close();
})();
