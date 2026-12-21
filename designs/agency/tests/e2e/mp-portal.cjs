// Jovial, 14 Dec: the Master Partner works its linked RPs' students and applications (from the link date): Add a
// student asks for RP, branch and counsellor; applications and chat as an RP, with no commission; Find courses with no
// commission; Documents with whose each is; Team under Profile.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const SHOTS = process.env.SHOTS || '';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'master-partner'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('i', '1'); } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const shot = async (n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png` });
  const menu = async (label) => { await p.evaluate((l) => [...document.querySelectorAll('.pnav button')].find((x) => x.textContent.trim() === l)?.click(), label); await wait(900); };
  await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 120000 }); await wait(800);
  const nav = await p.locator('.pnav .pnav__label').allInnerTexts();
  // Jovial, 14 Dec: Team, Documents and Recruitment partners are Profile's tabs
  ok(['Home', 'Students', 'Applications', 'Find courses', 'Commission', 'Profile'].every((x) => nav.includes(x)) && !['Team', 'Users', 'Documents', 'Recruitment partners'].some((x) => nav.includes(x)), `menu: ${nav.join(', ')}`);
  await shot('mp-home');
  await menu('Students');
  const rows = await p.locator('tbody tr').count();
  ok(rows === 5, `students: the linked RP's from the link date, and any with an application since (${rows})`);
  ok(/Himalayan Study Centre/.test(await p.locator('tbody').innerText()), 'students: whose each is');
  { const th = await p.locator('thead th').allInnerTexts(); const c = await p.locator('tbody tr').first().locator('td.srow__branch').innerText();
    await shot('mp-students');
    { const n = await p.locator('tbody td.srow__apps .sapps-n').allInnerTexts(); ok(n.some((x) => parseInt(x, 10) > 0), `students: application counts come from the applications (${n.map((x) => parseInt(x, 10)).join(',')})`); }
    ok(th[1] === 'Recruitment partner' && th[2] === 'Branch' && c.trim().length > 0, `students: Recruitment partner and Branch columns (Jovial, 21 Dec) ${th.join('|')} / ${c}`); }
  ok(await p.locator('#st-rp').count() === 1, 'students: an RP filter');
  await p.getByRole('button', { name: /^Add a student|^Add student/ }).first().click(); await wait(700);
  ok(await p.locator('#as-mprp').isVisible() && await p.locator('#as-mpbranch').isVisible() && await p.locator('#as-mpcounsellor').isVisible(), 'add a student: RP, branch, counsellor');
  await p.locator('#as-mprp').selectOption({ index: 0 }).catch(() => {}); await wait(200);
  const opts = await p.locator('#as-mpbranch option').count();
  ok(opts >= 1, `add a student: the RP's branches (${opts})`);
  await shot('mp-add-student');
  await p.keyboard.press('Escape'); await wait(400);
  if (await p.getByRole('button', { name: 'Discard' }).isVisible().catch(() => false)) { await p.getByRole('button', { name: 'Discard' }).click(); await wait(300); }
  await menu('Applications');
  const arows = await p.locator('tbody tr.arow').count();
  ok(arows === 5, `applications: the linked RP's from the link date (${arows})`);
  { const th = await p.locator('thead th').allInnerTexts(); const v = await p.locator('tbody tr.arow').first().locator('td.arow__rp').isVisible();
    ok(th[2] === 'Recruitment partner' && th[3] === 'Branch' && v, `applications: Recruitment partner and Branch columns (Jovial, 21 Dec) ${th.join('|')}`); }
  await shot('mp-apps');
  await p.locator('tbody tr').first().click(); await wait(1200);
  const tabs = await p.locator('[role=tab]').allInnerTexts();
  ok(!tabs.some((t) => /Commission/.test(t)), `application: no Commission tab (${tabs.join(', ')})`);
  await shot('mp-app');
  await menu('Find courses');
  ok(!/commission/i.test(await p.locator('main').innerText()), 'find courses: no commission');
  await menu('Profile'); await p.click('#mp-prof-documents'); await wait(600);
  const head = await p.locator('.recdocs thead').innerText();
  ok(/Belongs to/.test(head), 'documents: Belongs to column');
  const owners = new Set(await p.locator('.recdocs tbody td[data-label="Belongs to"]').allInnerTexts());
  ok(owners.size >= 1, `documents: owners ${[...owners].join(', ')}`);
  await shot('mp-docs');
  await p.click('#mp-prof-team'); await wait(500);
  ok(await p.locator('#mp-team').isVisible(), 'profile: the Team tab');
  await p.click('#mp-prof-rps'); await wait(500);
  ok(/Himalayan Study Centre/.test(await p.locator('#mp-prof-panel').innerText()), 'profile: the Recruitment partners tab lists the linked RPs');
  const tabsP = await p.locator('[role=tablist][aria-label="Profile"] [role=tab]').allInnerTexts();
  ok(tabsP.map((t) => t.replace(/\s*\d+$/, '').trim()).join('|') === 'Details|Team|Documents|Recruitment partners', `profile tabs: ${tabsP.join(', ')}`);
  ok(errs.length === 0, `no page errors ${errs.slice(0, 2).join(' | ')}`);
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
