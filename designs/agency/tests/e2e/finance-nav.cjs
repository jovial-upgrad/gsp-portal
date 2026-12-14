// Jovial, 14 Dec: GSP · Finance's sidebar groups Commissions (overview, lines, setup) and Partners (RPs, master
// partners, institution partners, universities), each opening its pages beside the sidebar; no Courses.
const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('i', '1'); } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 90000 }); await wait(1500);
  const nav = (await p.locator('.shell__side nav .pnav__item').allInnerTexts()).map((x) => x.trim());
  ok(JSON.stringify(nav) === JSON.stringify(['Home', 'Inbox', 'My work', 'Students', 'Applications', 'Course search', 'Partners', 'Commissions', 'Dashboards']), `the menu: ${nav.join(', ')}`);
  ok(!nav.includes('Courses'), 'no Courses for Finance');
  const open = async (g) => { await p.locator('.shell__side .pnav__group', { hasText: g }).click(); await wait(400); return (await p.locator('.pfly [role=menuitem]').allInnerTexts()).map((x) => x.trim()); };
  const comm = await open('Commissions');
  ok(comm.join('|') === 'Commission overview|Commission lines|Setup', `Commissions opens: ${comm.join(', ')}`);
  await p.locator('.pfly [role=menuitem]', { hasText: 'Commission lines' }).click(); await wait(1200);
  ok(/Commission lines/.test(await p.locator('main h1').first().innerText()) && (await p.locator('.pnav__group.is-active', { hasText: 'Commissions' }).count()) === 1, 'Commission lines opens, and Commissions wears the lens');
  const part = await open('Partners');
  ok(part.join('|') === 'Recruitment partners|Master Partners|Institution partners|Universities', `Partners opens: ${part.join(', ')}`);
  await p.locator('.pfly [role=menuitem]', { hasText: 'Universities' }).click(); await wait(1200);
  ok(/Universities/.test(await p.locator('main h1').first().innerText()) && (await p.locator('.pnav__group.is-active', { hasText: 'Partners' }).count()) === 1, 'Universities opens, and Partners wears the lens');
  await p.locator('.shell__side .pnav__group', { hasText: 'Partners' }).click(); await wait(300);
  await p.keyboard.press('Escape'); await wait(300);
  ok((await p.locator('.pfly').count()) === 0, 'Esc closes the group’s menu');
  ok(errs.length === 0, `no page errors (${errs.join('; ')})`);
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
