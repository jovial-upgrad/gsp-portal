const { chromium } = require('playwright');
const URL = 'file://' + process.cwd() + '/dist-artifact/gsp-partner-portal.html';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = (s) => s.replace(/\s+/g, ' ').slice(0, 220);
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); p.setDefaultTimeout(10000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await wait(1500);
  await p.locator('.shell__side nav button', { hasText: /^Commission lines$/ }).first().click(); await wait(1500);
  const r = p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: /^Ready to invoice$/ }) }).first();
  const id = (await r.locator('td').nth(1).locator('.iw-strong').innerText()).trim();
  await r.getByRole('button', { name: `Open ${id}` }).click(); await wait(800);
  const d = p.locator('[role=dialog]').last();
  console.log('top:', T(await d.locator('.lw-top').innerText()), '| foot:', T(await d.locator('.lw-foot__acts').innerText()));
  await d.locator('.lw-foot__acts').getByRole('button', { name: 'Edit' }).click(); await wait(800);
  console.log('dialogs', await p.locator('[role=dialog]').count(), 'pane:', T(await d.locator('.lw-pane').innerText()));
  await p.screenshot({ path: '/tmp/rp/inl1.png' });
  await d.locator('.lw-pane').getByRole('button', { name: 'Cancel' }).click(); await wait(500);
  console.log('pane after cancel', await d.locator('.lw-pane').count());
  for (const item of ['Student withdrew', 'Mark not payable', 'Edit key details']) {
    await d.locator('.lw-foot__acts').getByRole('button', { name: /^More/ }).click(); await wait(300);
    await p.getByRole('menuitem', { name: item }).click(); await wait(800);
    console.log(item, 'dialogs', await p.locator('[role=dialog]').count(), 'pane:', T(await d.locator('.lw-pane').innerText().catch(() => 'NONE')));
    if (item === 'Edit key details') await p.screenshot({ path: '/tmp/rp/inl2.png' });
    await d.locator('.lw-pane .sheet-inline__x').first().click(); await wait(500);
  }
  await d.locator('.lw-aud button', { hasText: 'Enter' }).click(); await p.locator('.lw-aud input').fill('1234'); await d.locator('.lw-aud').getByRole('button', { name: 'Save' }).click(); await wait(600);
  console.log('aud', T(await d.locator('.lw-aud').innerText()));
  console.log('errs', errs); await b.close();
})();
