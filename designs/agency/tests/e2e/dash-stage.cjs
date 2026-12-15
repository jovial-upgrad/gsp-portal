// Jovial, 15 Dec 15:04: Stage and Status filters in the dashboards' top row; statuses follow the stage picked.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-admin'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('i', '1'); } } catch {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 90000 }); await wait(1500);
  await p.evaluate(() => [...document.querySelectorAll('.shell__side nav button')].find((x) => /^Dashboards?$/.test(x.textContent.trim()))?.click()); await wait(500);
  await p.evaluate(() => [...document.querySelectorAll('[role=menu] [role=menuitem], .nav-pop button, .gmenu button')].find((x) => x.textContent.trim() === 'Overview')?.click()); await wait(2500);
  const stage = p.locator('main [id$="-stage"]').first(), status = p.locator('main [id$="-status"]').first();
  ok(await stage.count() === 1 && await status.count() === 1, 'Overview: Stage and Status filters in the top row');
  const before = (await p.locator('main').innerText()).replace(/\s+/g, ' ');
  await stage.click(); await wait(300);
  const opts = (await p.locator('.imp__opt').allInnerTexts()).map((x) => x.trim()).filter((x) => !/^All /.test(x));
  ok(opts[0] === 'Application initiated', `stages in the journey's order (${opts.slice(0, 3).join(', ')})`);
  await p.locator('.imp__opt', { hasText: /^\s*Offer received\s*$/ }).first().click(); await wait(400); await p.keyboard.press('Escape'); await wait(500);
  const after = (await p.locator('main').innerText()).replace(/\s+/g, ' ');
  ok(after !== before, 'picking a stage changes the counts');
  await status.click(); await wait(300);
  const sts = (await p.locator('.imp__opt').allInnerTexts()).map((x) => x.trim()).filter((x) => x && !/^All /.test(x));
  ok(sts.length > 0 && !sts.includes('Waiting for documents'), `statuses follow the stage (${sts.slice(0, 3).join(', ')})`);
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close(); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
