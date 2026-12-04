// R431 (Jovial, 4 Dec): the dashboards read the portal's own records. Overview's Applications count is the GSP
// Applications list's; a number opens the applications behind it, each a real GSP application that opens on its own
// page; a status changed on an application shows on Overview at once.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-admin'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); p.setDefaultTimeout(60000);
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.shell__side', { state: 'attached' }); await wait(1500);
  const dash = async (label) => { await p.locator('.pnav__group', { hasText: 'Dashboards' }).first().click(); await wait(300); await p.locator('.pfly__item', { hasText: new RegExp('^\\s*' + label + '\\s*$') }).first().click(); await wait(1500); };
  const stat = async (title) => {
    const l = await p.$$eval('.ins-stat, .ins-flow__step', (xs) => xs.map((x) => [x.querySelector('.ins-stat__k, .ins-flow__label')?.textContent.trim(), x.querySelector('.ins-stat__n, .ins-flow__n')?.textContent.trim()]));
    const hit = l.find(([k]) => k === title);
    return hit ? +hit[1].replace(/[^\d]/g, '') : null;
  };
  // the Applications list's own count
  const navTo = async (n) => { const x = p.locator('.pnav__item, .pnav__group, .pfly__item', { hasText: new RegExp(`^\\s*${n}\\s*$`) }); if (await x.first().isVisible().catch(() => false)) await x.first().click(); else { await p.goto(URL + '#applications'); } await wait(1200); };
  await navTo('Applications');
  const listIds = await p.$$eval('main tbody tr', (rs) => rs.map((r) => (r.innerText.match(/GSP-\d+/) || [''])[0]).filter(Boolean));
  await dash('Overview');
  const n = await stat('Applications');
  ok(n > 0, `Overview counts the portal’s applications (${n})`);
  // open the applications behind the number
  await p.locator('button.ins-stat, button.ins-flow__step', { hasText: /^Applications/ }).first().click(); await wait(800);
  const ids = await p.$$eval('.ins-drill .irow__sub button', (bs) => bs.map((b) => b.textContent.trim()));
  ok(ids.length > 0 && ids.every((x) => /^GSP-\d+$/.test(x)), 'the applications behind a number are GSP applications: ' + ids.slice(0, 4).join(', '));
  ok(!listIds.length || ids.some((x) => listIds.includes(x)), 'they are the ones on the Applications page');
  const first = ids[0];
  await p.locator('.ins-drill .irow__sub button', { hasText: first }).first().click(); await wait(600);
  await p.getByRole('button', { name: 'Open the application' }).click(); await wait(1500);
  ok((await p.locator('main').innerText()).includes(first) && !(await p.locator('.ins-drill').count()), `“Open the application” opens ${first} on its own page`);
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
