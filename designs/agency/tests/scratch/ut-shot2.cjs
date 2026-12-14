const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role','gsp-finance'); localStorage.setItem('gsp-theme','light'); localStorage.setItem('gsp-proto-link', JSON.stringify({mode:'off',app:''})); sessionStorage.setItem('i','1'); } });
  const p = await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 120000 }); await wait(800);
  await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Setup')?.click()); await wait(900);
  await p.locator('main [role=tab]', { hasText: /^University terms/ }).first().click(); await wait(600);
  await p.screenshot({ path: '/tmp/ut/list2.png', fullPage: true });
  await p.locator('main tbody tr').first().click(); await wait(900);
  await p.locator('#cut-invoice').selectOption('Census date'); await wait(200);
  await p.locator('#cut-unit').selectOption('Semester'); await wait(300);
  console.log('charges', await p.locator('#cut-charge option').allInnerTexts());
  await p.locator('#sec-pay').screenshot({ path: '/tmp/ut/pay2.png' });
  for (const [sec, btn] of [['#sec-promos','Add promotion'],['#sec-addl','Add additional commission'],['#sec-bonus','Add bonus scheme']]) {
    const s = p.locator(sec); await s.scrollIntoViewIfNeeded();
    const add = s.getByRole('button', { name: btn }); if (await add.count()) { await add.first().click(); await wait(400); }
  }
  // promo: switch to amount with no value, then type
  const promo = p.locator('#sec-promos');
  await promo.getByRole('radio').last().click(); await wait(200);
  console.log('promo amount checked:', await promo.getByRole('radio').last().getAttribute('aria-checked'));
  await promo.locator('input.cunit__in').first().fill('500'); await wait(200);
  console.log('after typing still amount:', await promo.getByRole('radio').last().getAttribute('aria-checked'));
  await promo.locator('input.cunit__in').first().fill(''); await wait(200);
  console.log('after clearing still amount:', await promo.getByRole('radio').last().getAttribute('aria-checked'));
  await promo.screenshot({ path: '/tmp/ut/promo.png' });
  await p.locator('#sec-addl').screenshot({ path: '/tmp/ut/addl.png' });
  await p.locator('#sec-bonus select[id$="-per-0"]').selectOption('By count'); await wait(300);
  await p.locator('#sec-bonus').getByRole('button', { name: 'Add a count' }).click(); await wait(300);
  await p.locator('#sec-bonus').screenshot({ path: '/tmp/ut/bonus.png' });
  await p.locator('#sec-rows').scrollIntoViewIfNeeded();
  const ar = p.locator('#sec-rows').getByRole('button', { name: 'Add exception' }); if (await ar.count()) { await ar.first().click(); await wait(400); }
  await p.locator('#sec-rows').screenshot({ path: '/tmp/ut/rows.png' });
  await p.locator('#sec-earn').screenshot({ path: '/tmp/ut/earn.png' });
  console.log('errors', errs);
  await b.close();
})();
