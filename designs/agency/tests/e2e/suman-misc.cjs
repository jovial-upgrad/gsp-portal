// Suman, 7 Dec (R498–R501): a dashboard number opens in Applications with just its applications (a chip clears them)
// and each row's ID is a link with its own address; University terms shows the partner's agreement dates; Settings has
// "Remind Finance to invoice a university"; the invoice view has each line's transaction date.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const open = async (b, role) => {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
  const p = await ctx.newPage(); p.setDefaultTimeout(60000);
  return p;
};
(async () => {
  const b = await chromium.launch();
  const errs = [];
  // 1. dashboards → Applications
  let p = await open(b, 'gsp-admin');
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.shell__side', { state: 'attached' }); await wait(1500);
  await p.locator('.pnav__group', { hasText: 'Dashboards' }).first().click(); await wait(300);
  await p.locator('.pfly__item', { hasText: /^\s*Overview\s*$/ }).first().click(); await wait(1500);
  await p.locator('button.ins-flow__step').nth(3).click(); await wait(800);
  const sub = await p.locator('.ins-drill').first().innerText();
  const n = +((sub.match(/([\d,]+) applications?/) || [, '0'])[1].replace(/,/g, ''));
  await p.getByRole('button', { name: 'Open in Applications' }).click(); await wait(1500);
  const chip = await p.locator('.apps-only').innerText().catch(() => '');
  ok(/From the dashboard/.test(chip) && chip.includes(n.toLocaleString('en-GB')), `Open in Applications shows the ${n} applications with a chip: ${chip.replace(/\n/g, ' ')}`);
  const href = await p.locator('main tbody a.arow__open').first().getAttribute('href');
  ok(/^#home\/applications\/GSP-\d+$/.test(href || ''), `a row's ID is a link with its own address (${href})`);
  await p.locator('.apps-only .chip__x').click(); await wait(800);
  ok(!(await p.locator('.apps-only').count()), 'the chip clears the list back to every application');
  // the address opens the application
  const id = href.split('/').pop();
  const q = await open(b, 'gsp-admin');
  q.on('pageerror', (e) => errs.push(e.message));
  // a new tab of someone already using the portal (a first visit opens Home, as before)
  await q.goto(URL + '#home'); await wait(2000); await q.goto('about:blank'); await q.goto(URL + href);
  let opened = false;
  for (let i = 0; i < 30 && !opened; i++) { await wait(500); opened = (await q.locator('main').innerText().catch(() => '')).includes(id) && !(await q.locator('main tbody a.arow__open').count()); }
  ok(opened, `the address ${href} opens ${id} on its own page`);
  await q.context().close(); await p.context().close();
  // 2. Finance: Setup › Settings and University terms
  p = await open(b, 'gsp-admin');
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await wait(2000); await p.goto('about:blank'); await p.goto(URL + "#home/setup/settings");
  let shown = false;
  for (let i = 0; i < 30 && !shown; i++) { await wait(500); shown = /Remind Finance to invoice a university/.test(await p.locator('main').innerText().catch(() => '')); }
  ok(shown, 'Setup › Settings (GSP · Admin) shows "Remind Finance to invoice a university"');
  await p.context().close();
  p = await open(b, 'gsp-finance');
  p.on('pageerror', (e) => errs.push(e.message)); await p.goto(URL + '#home/setup/terms'); await wait(3000);
  await p.locator('main tbody tr').first().locator('button').last().click(); await wait(500);
  await p.getByRole('menuitem', { name: /Edit/ }).first().click(); await wait(1500);
  const agr = await p.locator('.ced__agr').first().innerText().catch(() => '');
  ok(/Agreement from/.test(agr) && /Ends/.test(agr) && /Last renewed/.test(agr), 'University terms shows the agreement dates: ' + agr.replace(/\n/g, ' '));
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log(`${pass} passed, ${fail} failed`);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
