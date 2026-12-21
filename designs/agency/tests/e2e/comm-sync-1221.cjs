// Jovial, 21 Dec: Finance requests an RP's invoice in one window; another connected window (a tab, or Side by side)
// shows the same line, with the same ID, as Invoice requested (the commission records are shared like the applications).
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'all', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const lines = async (p) => {
    await p.goto(URL + '#home'); await wait(2500);
    await p.evaluate(() => { const x = [...document.querySelectorAll('.shell__side nav button, button.pnav__item')].find((e) => e.textContent.trim() === 'Commissions'); x && x.click(); }); await wait(500);
    await p.evaluate(() => { const x = [...document.querySelectorAll('.pfly__item, button')].find((e) => e.textContent.trim() === 'Commission lines'); x && x.click(); }); await wait(1500);
    await p.waitForSelector('main .clines__switch', { timeout: 60000 });
    await p.locator('.clines__switch button', { hasText: /^RPs/ }).click(); await wait(500);
  };
  const A = await ctx.newPage(); await lines(A);
  const B = await ctx.newPage(); await lines(B);
  const row = A.locator('main tbody tr', { hasText: 'Ready to request' }).first();
  const id = (await row.locator('td').nth(1).innerText()).split('\n')[0];
  await A.evaluate((id) => document.getElementById(`clines-t-${id}`).click(), id); await wait(200);
  await A.getByRole('button', { name: 'Request invoice' }).click(); await wait(300);
  await A.evaluate(() => { const x = [...document.querySelectorAll('[role=alertdialog] button')].find((e) => e.textContent.trim() === 'Request invoice'); x && x.click(); }); await wait(600);
  await A.fill('#clines-q', id); await wait(400);
  ok((await A.locator('main tbody tr').first().innerText()).includes('Invoice requested'), `window A: ${id} is Invoice requested`);
  await wait(1500);
  await B.fill('#clines-q', id); await wait(600);
  const bRow = await B.locator('main tbody tr').first().innerText().catch(() => '');
  ok(bRow.includes(id) && bRow.includes('Invoice requested'), `window B shows the same line ${id} as Invoice requested`);
  console.log(`${pass} passed, ${fail} failed`);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
