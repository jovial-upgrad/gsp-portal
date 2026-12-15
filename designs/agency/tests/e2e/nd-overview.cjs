// 15 Dec (Jovial: Nesil's design language): Commission overview and GSP · Finance's Home in Nesil's components and
// style, with every one of our figures and actions kept.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('i', '1'); } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 240000 }); await wait(1200);

  /* ---------- Home: her layout, our content ---------- */
  const tiles = await p.locator('main .ovn-home > .itiles .atile__label').allInnerTexts();
  ok(tiles.join('|') === 'Breached|Due soon|Unassigned|Assigned to you', `home: her tiles, our four (${tiles.join(', ')})`);
  ok(await p.locator('main .ovn-home .card.stable table.itab--queue').count() === 1, 'home: the tasks as her queue table');
  const count = await p.locator('#fh-count').innerText();
  const all = Number((count.match(/(\d[\d,]*)/) || [])[1]?.replace(/,/g, '') || 0);
  ok(all > 0 && (await p.locator('main .itab--queue tbody tr').count()) === Math.min(20, all), `home: 20 a page (${all} tasks)`);
  ok(await p.locator('main .itab--queue tbody .dpill').count() > 0, 'home: SLA as her pills');
  await p.locator('main .ovn-home .ichip', { hasText: /^Unassigned$/ }).click(); await wait(400);
  ok(/of/.test(await p.locator('#fh-count').innerText()) || all === 0, 'home: whose filters the table');
  const home = await p.locator('main').innerText();
  ok(/Your queues/.test(home) && /Commissions: IP lines/.test(home) && /Where everything is/.test(home), 'home: our queues and Where everything is kept');
  ok(await p.locator('main .cov .ovn-stage').count() === 6, 'Where everything is: her stage tiles, six');
  ok(await p.evaluate(() => !document.querySelector('main [style*="tabular"], main .num') || [...document.querySelectorAll('main .num')].every((e) => !/tnum|tabular/.test(getComputedStyle(e).fontVariantNumeric + getComputedStyle(e).fontFeatureSettings))), 'no tabular figures');

  /* ---------- Commission overview ---------- */
  await p.locator('.shell__side .pnav__group', { hasText: 'Commissions' }).click(); await wait(300);
  await p.locator('.pfly [role=menuitem]', { hasText: 'Commission overview' }).first().click(); await wait(1200);
  const figs = await p.locator('main .ovn-fig').allInnerTexts();
  ok(figs.length === 2 && figs.every((f) => /AUD/.test(f)), 'overview: two figures, no Difference (Jovial, 15 Dec)');
  ok(await p.locator('main .dov__h').count() >= 4, 'overview: her card heads');
  ok(await p.locator('#cl-six-view .sseg__btn').count() === 2, 'overview: her Chart / Table switch');
  await p.getByRole('button', { name: 'Table', exact: true }).click(); await wait(300);
  ok(await p.locator('main table.ovn-sixtab tbody tr').count() === 6, 'overview: the table in her table style');
  await p.locator('main button.ovn-fig').first().click(); await wait(1000);
  ok(/commission-lines/.test(await p.evaluate(() => location.hash)), 'overview: a figure opens its lines');

  ok(errs.length === 0, `no page errors ${errs.slice(0, 2).join(' | ')}`);
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
