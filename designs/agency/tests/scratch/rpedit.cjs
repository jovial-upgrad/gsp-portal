const { chromium } = require('playwright');
const URL = 'file://' + process.cwd() + '/dist-artifact/gsp-partner-portal.html';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await wait(1500);
  await p.locator('.shell__side nav button', { hasText: /^Commission lines$/ }).first().click(); await wait(1200);
  await p.locator('.clines__switch').first().getByRole('button', { name: /RPs/ }).click(); await wait(800);
  for (const st of ['Expected', 'Invoice requested']) {
    const r = p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: new RegExp(`^${st}$`) }) }).first();
    const id = (await r.locator('td').nth(1).locator('.iw-strong').innerText()).trim();
    await r.locator('button[aria-label^="More for"]').click(); await wait(300);
    await p.getByRole('menuitem', { name: /^Edit/ }).first().click(); await wait(600);
    const d = p.locator('[role=dialog]').last();
    console.log(st, id, 'amount enabled', await d.locator('#cov-amount').isEnabled(), 'gst', await d.locator('#cov-gst').count(), 'total', await d.locator('#cov-total').count(), 'status', await d.locator('#cov-status').count(), 'txdate', await d.locator('#cov-txdate').count(), 'fee', await d.locator('#cov-fee').count());
    const was = Number((await d.locator('#cov-amount').inputValue()).replace(/,/g, ''));
    await d.locator('#cov-amount').fill(String(was + 100)); await d.locator('#cov-reason').fill('RP agreed a higher share');
    await d.getByRole('button', { name: 'Save' }).click(); await wait(900); if (await p.locator('[role=dialog]').count()) { console.log(' still open:', (await p.locator('[role=dialog] .field__error, [role=dialog] [role=alert], [role=dialog] .cerr').allInnerTexts()).join(' | ')); await p.keyboard.press('Escape'); await wait(300); }
    await p.fill('#clines-q', id.slice(0, 0)); 
    const toast = (await p.locator('[role=status]').allInnerTexts()).join(' | '); console.log(' saved:', toast.slice(-120).replace(/\n/g, ' '));
  }
  console.log(errs); await b.close();
})();
