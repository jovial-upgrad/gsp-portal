// Jovial, 8 Dec: which dashboards, and which tabs inside them, each role sees, set in Admin › Permission Roles ›
// Dashboards. Seeded: every tab shown. Admin hides two Admissions tabs from GSP · Admissions and one Leadership tab
// from GSP · View Only; the change is logged, and those roles' dashboards lose the tabs at once; GSP · Admin keeps
// every tab; a role keeps at least one tab; Dashboard settings links to the setting. SHOTS=<dir> saves screenshots.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const SHOTS = process.env.SHOTS;

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-admin'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); p.setDefaultTimeout(90000);
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.shell__side', { state: 'attached' }); await wait(1500);
  const shot = async (n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });
  const adminTo = async (group, label) => { await p.locator('.pnav__group', { hasText: group }).first().click(); await wait(300); await p.locator('.pfly__item', { hasText: new RegExp('^\\s*' + label + '\\s*$') }).first().click(); await wait(1000); };
  const role = async (label) => { await p.click('.proto__rolebtn'); await p.click(`.proto__role:has(.proto__role-name:text-is("${label}"))`); await p.waitForSelector('.shell__side'); await wait(1500); };
  const tabsShown = (label) => p.$$eval(`[aria-label="${label}"] [role="tab"]`, (e) => e.map((x) => x.textContent.trim()));
  const panel = () => p.locator('.cfg__panel:has(#daxt-matrix)');

  // 1. Admin: the panel, seeded with every tab shown
  await adminTo('User Roles', 'Permission Roles');
  await p.click('#prtab-dash'); await p.waitForSelector('#daxt-matrix'); await wait(300);
  ok((await p.$$eval('#daxt-dash option', (o) => o.map((x) => x.textContent.trim()))).join('|') === 'Admissions (9 tabs)|Sales (6 tabs)|Finance (2 tabs)|Leadership (4 tabs)', 'the dashboards with tabs, from the registry');
  const heads = await p.$$eval('#daxt-matrix thead th', (e) => e.map((x) => x.textContent.trim()));
  ok(heads[0] === 'Role' && heads.length === 10 && heads[1] === 'University tracker' && heads[9] === 'Reports', `Admissions' tabs as columns (${heads.length - 1})`);
  const sub = (r) => p.$eval(`#daxt-matrix tr[data-role="${r}"] .cfg__sub`, (e) => e.textContent.trim());
  ok((await sub('GSP · Admissions')) === '9 of 9 tabs', 'seeded: GSP · Admissions sees every Admissions tab');
  ok((await sub('GSP · Finance')) === 'No Admissions dashboard', 'a role without the dashboard has no tabs to pick');
  ok((await sub('GSP · Admin')) === 'Every tab, can’t be changed', 'GSP · Admin: every tab, fixed');
  await shot('tabs-panel');

  // 2. Edit: hide Reports and Deposit → visa from GSP · Admissions
  await panel().getByRole('button', { name: 'Edit' }).click(); await wait(300);
  ok((await p.$$('#daxt-matrix tr[data-role="GSP · Admin"] .dax__seg')).length === 0, 'the Admin row stays fixed while editing');
  ok((await p.$$('#daxt-matrix tr[data-role="GSP · Finance"] .dax__seg')).length === 0, 'a role without the dashboard can’t be given its tabs');
  ok(await p.isDisabled('#daxt-dash'), 'the dashboard can’t be switched mid-edit');
  await p.click('#daxt-GSP\\ ·\\ Admissions-reports button:text-is("Hidden")');
  await p.click('#daxt-GSP\\ ·\\ Admissions-visa button:text-is("Hidden")');
  ok((await p.$$('#daxt-matrix td.is-changed')).length === 2, 'the two changes are marked');
  await panel().getByRole('button', { name: /Save/ }).click(); await wait(600);
  ok((await sub('GSP · Admissions')) === '7 of 9 tabs', 'saved: 7 of 9 tabs');
  const logTxt = await p.$eval('.cfg__history', (e) => e.textContent);
  ok(/GSP · Admissions: Admissions › Deposit → visa → Hidden; Admissions › Reports → Hidden/.test(logTxt) && /Ishaan Verma/.test(logTxt), 'the change is logged with who and what');

  // 3. Leadership: a role keeps at least one tab
  await p.selectOption('#daxt-dash', 'leadership'); await wait(300);
  await panel().getByRole('button', { name: 'Edit' }).click(); await wait(300);
  for (const t of ['pack', 'targets', 'country']) await p.click(`#daxt-GSP\\ ·\\ View\\ Only-${t} button:text-is("Hidden")`);
  ok(await p.isDisabled('#daxt-GSP\\ ·\\ View\\ Only-ip button:text-is("Hidden")'), 'the last tab left can’t be hidden');
  // keep just Country report hidden
  for (const t of ['pack', 'targets']) await p.click(`#daxt-GSP\\ ·\\ View\\ Only-${t} button:text-is("Shown")`);
  await panel().getByRole('button', { name: /Save/ }).click(); await wait(600);
  ok((await sub('GSP · View Only')) === '3 of 4 tabs', 'saved: View Only sees 3 of 4 Leadership tabs');

  // 4. Admin's own dashboards keep every tab; Dashboard settings links to the setting
  await adminTo('Dashboards', 'Leadership');
  ok((await tabsShown('Leadership dashboards')).join('|') === 'Leadership pack|Targets by level|Country report|IP team', 'GSP · Admin still sees every Leadership tab');
  await adminTo('Dashboards', 'Admissions');
  ok((await tabsShown('Admissions dashboards')).length === 9, 'GSP · Admin still sees every Admissions tab');
  await adminTo('Dashboards', 'Dashboard settings');
  ok(await p.isVisible('#ds-access'), 'Dashboard settings says where dashboard access is set');
  await p.click('#ds-access button'); await wait(800);
  ok(await p.isVisible('#daxt-matrix') && (await p.getAttribute('#prtab-dash', 'aria-selected')) === 'true', 'the link opens Permission Roles › Dashboards');

  // 5. The roles: tabs gone at once
  await role('GSP · View Only');
  const nav = async (key) => { await p.locator('.shell__side .pnav__item', { hasText: 'Dashboards' }).click(); await wait(1200); await p.selectOption('#dash-pick', key); await wait(1200); };
  await nav('leadership');
  ok((await tabsShown('Leadership dashboards')).join('|') === 'Leadership pack|Targets by level|IP team', 'GSP · View Only: Country report gone');
  await shot('viewonly-leadership');
  await role('GSP · Admissions');
  await nav('admissions');
  const adm = await tabsShown('Admissions dashboards');
  ok(adm.length === 7 && !adm.includes('Reports') && !adm.includes('Deposit → visa'), `GSP · Admissions: Reports and Deposit → visa gone (${adm.join(', ')})`);
  ok(!(await p.isVisible('#ds-access')), 'no Admin link outside GSP · Admin');

  ok(!errs.length, `no page errors ${errs.join(' | ')}`);
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
