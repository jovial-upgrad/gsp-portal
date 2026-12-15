// Jovial with Suman, 15 Dec: an exception can be for some study modes (Pathway among them) and pay by year of the
// course; Commission overview's months can be chosen (ahead or back) and By RP never spills out of its cells.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('i', '1'); } } catch {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 90000 }); await wait(1500);
  await p.evaluate(() => { location.hash = '#home/setup'; }); await wait(1500);
  await p.locator('main [role=tab]', { hasText: /^University terms/ }).first().click(); await wait(500);
  await p.getByRole('button', { name: 'Add university terms' }).first().click(); await wait(800);
  await p.locator('.sheet').getByRole('button', { name: 'Add exception', exact: true }).first().click(); await wait(500);
  ok(await p.locator('#cut-rows-modes-0').count() === 1, 'an exception asks for study modes');
  await p.locator('#cut-rows-modes-0').click(); await wait(300);
  ok(await p.locator('.imp__opt', { hasText: /^\s*Pathway\s*$/ }).count() > 0, 'Pathway is a study mode');
  await p.keyboard.press('Escape'); await wait(200);
  ok(await p.locator('#cut-rows-byyear-0').count() === 1, 'an exception can set its rate by year');
  await p.locator('#cut-rows-byyear-0').click(); await wait(300);
  ok(await p.locator('#cut-rows-year-0-2').count() === 1, 'it asks for year 2');
  if (process.env.SHOT) await p.locator('#sec-rows').screenshot({ path: `${process.env.SHOT}-exc.png` });
  await p.keyboard.press('Escape'); await wait(400); const d = p.getByRole('button', { name: /^Discard/ }); if (await d.count()) await d.first().click(); await wait(400);
  // the overview
  await p.evaluate(() => { location.hash = '#home/overview'; }); await wait(2000);
  if (!(await p.locator('.ovn-who').count())) { await p.locator('.pnav__group, .pnav__item', { hasText: /^Commissions$/ }).first().click().catch(() => {}); await wait(300); await p.locator('.pfly__item, .pnav__item', { hasText: /^Commission overview$/ }).first().click().catch(() => {}); await wait(2000); }
  ok(await p.locator('#cl-six').innerText().catch(() => '') === 'Money in and out, month by month', 'the chart has a clear title');
  await p.locator('#cl-period').click(); await wait(300);
  const opts = await p.locator('[role=option]').allInnerTexts();
  ok(['Next 3 months', 'Next 24 months', 'Last 3 months', 'Last 24 months'].every((x) => opts.some((o) => o.includes(x))), `months: next and last 3 to 24 (${opts.length})`);
  await p.locator('[role=option]', { hasText: 'Last 12 months' }).first().click(); await wait(600);
  ok((await p.locator('.ovn-whotab thead th').count()) === 14, 'By university follows: 12 months and a total');
  ok(await p.locator('#cl-who-uni').count() === 1 && await p.locator('#cl-who-dest').count() === 1 && await p.locator('#cl-who-ip').count() === 1, 'By university: University, Destination and Institution partner filters');
  await p.locator('.ovn-who .sseg__btn', { hasText: /^RPs$/ }).click(); await wait(500);
  ok(await p.locator('#cl-who-reg').count() === 1 && await p.locator('#cl-who-ip').count() === 0, 'By RP: a Sales region filter');
  const spill = await p.evaluate(() => [...document.querySelectorAll('.ovn-whotab td')].filter((td) => { const r = td.getBoundingClientRect(); return [...td.querySelectorAll('span')].some((s) => { const q = s.getBoundingClientRect(); return q.width && (q.right > r.right + 1 || q.left < r.left - 1); }); }).length);
  ok(spill === 0, `By RP: nothing spills out of its cell (${spill})`);
  if (process.env.SHOT) await p.locator('.ovn-who').screenshot({ path: `${process.env.SHOT}-who.png` });
  ok(!errs.length, `no page errors ${errs.join(' | ')}`);
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
