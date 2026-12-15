// Suman, 18 Nov: Finance works an application's lines on its Commission tab (the same menus as Commission lines).
// Jovial, 15 Dec: no Add lines or Student withdrew there; no page errors.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await wait(1500);
  await p.locator('.shell__side nav button', { hasText: /^Applications$/ }).first().click(); await wait(1000);
  await p.locator('main input[type=search]').first().fill('Kavya Reddy'); await wait(900);
  await p.locator('main tbody tr', { hasText: 'Kavya Reddy' }).first().click(); await wait(1200);
  await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Commission/ }).first().click(); await wait(800);
  // Jovial, 15 Dec 10:12: no Add lines or Student withdrew on the application (Commission lines has them)
  ok(await p.locator('main').getByRole('button', { name: 'Add lines', exact: true }).count() === 0 && await p.locator('main').getByRole('button', { name: 'Student withdrew', exact: true }).count() === 0, 'no Add lines or Student withdrew on the application');
  const menus = await p.locator('.clines--app button[aria-label^="More for"]').count();
  ok(menus > 0, `each line has its menu on the application (${menus})`);
  ok(!errs.length, `no page errors ${errs.join(' | ')}`);
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
