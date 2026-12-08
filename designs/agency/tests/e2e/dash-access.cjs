// Jovial, 3 Dec: who sees which dashboard. Admin › Permission Roles › Dashboards (a matrix of GSP roles × the seven
// sections; 8 Dec: by role only, no person's own access); each role's Dashboards menu item and its sections read
// from it; read-only Targets and Dashboard settings; a change in Admin shows in the other role at once; phones (390).
// SHOTS=<dir> saves screenshots.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const SHOTS = process.env.SHOTS;

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (role, width = 1440) => {
    const ctx = await b.newContext({ viewport: { width, height: width < 500 ? 844 : 1000 } });
    await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
    const p = await ctx.newPage(); p.setDefaultTimeout(90000);
    p.on('pageerror', (e) => errs.push(`${role}: ${e.message}`));
    await p.goto(URL + '#home'); await p.waitForSelector('.shell__side', { state: 'attached' }); await wait(1500);
    return [p, ctx];
  };
  const shot = async (p, n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: true });
  const role = async (p, label) => { await p.click('.proto__rolebtn'); await p.click(`.proto__role:has(.proto__role-name:text-is("${label}"))`); await p.waitForSelector('.shell__side'); await wait(1500); };
  const menu = (p) => p.$$eval('.shell__side .pnav__label', (e) => e.map((x) => x.textContent.trim()));
  const adminTo = async (p, group, label) => { await p.locator('.pnav__group', { hasText: group }).first().click(); await wait(300); await p.locator('.pfly__item', { hasText: new RegExp('^\\s*' + label + '\\s*$') }).first().click(); await wait(1000); };
  const dashTab = async (p) => { await p.click('#prtab-dash'); await p.waitForSelector('.dax__matrix, .dax__cards'); await wait(300); };
  const cellText = (p, r, k) => p.$eval(`.dax__matrix tbody tr:has(th .cfg__strong:text-is("${r}")) td:nth-of-type(${k})`, (e) => e.textContent.trim());
  const sections = (p) => p.$$eval('select#dash-pick option', (o) => o.map((x) => x.textContent.trim()).filter(Boolean));

  /* ---------- 1. Admin: the matrix, seeded defaults, edits saved and logged ---------- */
  {
    const [p, ctx] = await open('gsp-admin');
    await adminTo(p, 'Dashboards', 'Overview');
    await p.locator('.pnav__group', { hasText: 'Dashboards' }).first().click(); await wait(300);
    ok((await p.$$eval('.pfly__item', (e) => e.map((x) => x.textContent.trim()))).join('|') === 'Overview|Admissions|Sales|Finance|Leadership|Targets|Dashboard settings', 'Admin: every dashboard section in its menu');
    await p.keyboard.press('Escape');
    await adminTo(p, 'User Roles', 'Permission Roles');
    ok((await p.$$eval('#prtab-perms, #prtab-dash', (e) => e.map((x) => x.textContent.trim()))).join('|') === 'Permissions|Dashboards', 'Permission Roles has two tabs, Permissions and Dashboards');
    ok(!/Overview dashboard/.test(await p.locator('main').innerText()), 'the old Overview dashboard permission row is gone');
    await dashTab(p);
    const heads = await p.$$eval('.dax__matrix thead th', (e) => e.map((x) => x.textContent.trim()));
    ok(heads.join('|') === 'Role|Overview|Admissions|Sales|Finance|Leadership|Targets|Dashboard settings', 'the matrix: sections as columns');
    const rows = await p.$$eval('.dax__matrix tbody th .cfg__strong', (e) => e.map((x) => x.textContent.trim()));
    ok(rows.length === 9 && rows.every((r) => r.startsWith('GSP · ')) && !rows.some((r) => /RP Admin|Master Partner/.test(r)), `GSP roles as rows, no partner roles (${rows.length})`);
    const row = async (r) => { const out = []; for (let k = 1; k <= 7; k++) out.push(await cellText(p, r, k)); return out.join(','); };
    ok((await row('GSP · Admin')) === 'View,View,View,View,View,Edit,Edit', 'seeded: Admin sees all, Targets and Dashboard settings with Edit');
    ok((await row('GSP · View Only')) === 'View,View,View,View,View,View,View', 'seeded: View Only (Leadership) sees all, view only');
    ok((await row('GSP · Finance')) === 'View,—No Access,—No Access,View,—No Access,—No Access,—No Access', 'seeded: Finance sees Overview and Finance');
    ok((await row('GSP · Admissions')) === 'View,View,—No Access,—No Access,—No Access,—No Access,—No Access', 'seeded: Admissions sees Overview and Admissions');
    ok((await row('GSP · Recruitment')) === 'View,—No Access,View,—No Access,—No Access,View,—No Access', 'seeded: Recruitment sees Overview, Sales and Targets to look at');
    ok((await row('GSP · Institution')).startsWith('View') && (await row('GSP · Institution')).split(',').slice(1).every((x) => /No Access/.test(x)), 'seeded: Institution looks at the Overview only (8 Dec, roles sheet)');
    await shot(p, 'admin-matrix-1440');
    // Edit: Finance gets Targets with Edit and loses nothing; Recruitment loses Sales
    await p.locator('.cfg__panel:has(.dax__matrix)').getByRole('button', { name: 'Edit' }).click(); await wait(300);
    ok((await p.$$('.dax__matrix tr.dax__fixed .dax__seg')).length === 0, 'the Admin row stays fixed while editing');
    ok((await p.$$eval('[aria-label="GSP · Finance: Overview"] button', (e) => e.map((x) => x.textContent))).join() === 'Off,View', 'a section with nothing to change offers Off and View');
    ok((await p.$$eval('[aria-label="GSP · Finance: Targets"] button', (e) => e.map((x) => x.textContent))).join() === 'Off,View,Edit', 'Targets offers Off, View and Edit');
    await p.click('[aria-label="GSP · Finance: Targets"] button:text-is("Edit")');
    await p.click('[aria-label="GSP · Recruitment: Sales"] button:text-is("Off")');
    ok((await p.$$('.dax__cell.is-changed')).length === 2, 'the changed cells are tinted');
    await shot(p, 'admin-matrix-edit-1440');
    await p.getByRole('button', { name: 'Save Changes' }).first().click(); await wait(500);
    ok((await cellText(p, 'GSP · Finance', 6)) === 'Edit' && (await cellText(p, 'GSP · Recruitment', 3)).includes('No Access'), 'saved: Finance Targets Edit, Recruitment no Sales');
    await p.click('.cfg__history summary'); await wait(200);
    ok(/GSP · Finance: Targets → View and Edit/.test(await p.locator('.cfg__history').innerText()), 'the change is logged');
    // Jovial, 8 Dec: by role only: no per-person view
    ok(!(await p.$('#dax-who')) && !/People With Their Own Access|By Person/.test(await p.locator('main').innerText()), 'no per-person access (by role only, 8 Dec)');
    await ctx.close();
  }

  /* ---------- 2. A role sees only its sections; Admin's changes show at once ---------- */
  {
    const [p, ctx] = await open('gsp-finance');
    const m = await menu(p);
    ok(m.includes('Dashboards') && m.indexOf('Dashboards') === m.indexOf('Setup') + 1, 'Finance: Dashboards in the menu, after Setup');
    await p.locator('.shell__side .pnav__item', { hasText: 'Dashboards' }).click(); await wait(1200);
    ok((await sections(p)).join('|') === 'Overview|Finance', 'Finance sees only Overview and Finance');
    ok(/Where every application is/.test(await p.locator('main').innerText()), 'it opens on Overview');
    await p.selectOption('#dash-pick', 'finance'); await wait(1200);
    ok(/From the (paid )?commission lines/.test(await p.locator('main').innerText()) && !(await p.$('.iviewonly')), 'the Finance dashboard opens, without the view-only line');
    await shot(p, 'finance-dashboards-1440');
    // switch to Admin, give Finance Targets (view) and take Finance away, come back: it shows at once
    await role(p, 'GSP · Admin');
    await adminTo(p, 'User Roles', 'Permission Roles'); await dashTab(p);
    await p.locator('.cfg__panel:has(.dax__matrix)').getByRole('button', { name: 'Edit' }).click(); await wait(200);
    await p.click('[aria-label="GSP · Finance: Targets"] button:text-is("View")');
    await p.click('[aria-label="GSP · Finance: Finance"] button:text-is("Off")');
    await p.getByRole('button', { name: 'Save Changes' }).first().click(); await wait(400);
    await role(p, 'GSP · Finance');
    await p.locator('.shell__side .pnav__item', { hasText: 'Dashboards' }).click(); await wait(1200);
    ok((await sections(p)).join('|') === 'Overview|Targets', 'a change in Admin shows in the role at once (Finance: Overview and Targets)');
    // Targets, view only: no upload, no template, no Make current or Delete
    await p.selectOption('#dash-pick', 'targets'); await wait(1000);
    const t = await p.locator('main').innerText();
    ok(/View only: you can look at the targets/.test(t), 'read-only Targets says so');
    ok(!(await p.getByRole('button', { name: 'Upload targets' }).count()) && !(await p.getByRole('button', { name: 'Download template' }).count()), 'read-only Targets: no Upload targets or template');
    ok(!(await p.getByRole('button', { name: /^Change / }).count()) && !(await p.getByRole('button', { name: 'Add a target' }).count()) && !(await p.getByRole('button', { name: /^Delete$/ }).count()), 'read-only Targets: no Change, Add a target or Delete');
    await shot(p, 'finance-targets-readonly-1440');
    // Admin takes every section from Finance: no menu item
    await role(p, 'GSP · Admin');
    await adminTo(p, 'User Roles', 'Permission Roles'); await dashTab(p);
    await p.locator('.cfg__panel:has(.dax__matrix)').getByRole('button', { name: 'Edit' }).click(); await wait(200);
    await p.click('[aria-label="GSP · Finance: Overview"] button:text-is("Off")');
    await p.click('[aria-label="GSP · Finance: Targets"] button:text-is("Off")');
    await p.getByRole('button', { name: 'Save Changes' }).first().click(); await wait(400);
    await role(p, 'GSP · Finance');
    ok(!(await menu(p)).includes('Dashboards'), 'no section: no Dashboards in the menu');
    await ctx.close();
  }

  /* ---------- 3. Recruitment: Targets view only; a role change removes a section; settings read only ---------- */
  {
    const [p, ctx] = await open('gsp-recruitment');
    await p.locator('.shell__side .pnav__item', { hasText: 'Dashboards' }).click(); await wait(1200);
    ok((await sections(p)).join('|') === 'Overview|Sales|Targets', 'Recruitment sees Overview, Sales and Targets');
    // Admin takes Sales from Recruitment and gives it Dashboard settings to look at
    await role(p, 'GSP · Admin');
    await adminTo(p, 'User Roles', 'Permission Roles'); await dashTab(p);
    await p.locator('.cfg__panel:has(.dax__matrix)').getByRole('button', { name: 'Edit' }).click(); await wait(200);
    await p.click('[aria-label="GSP · Recruitment: Sales"] button:text-is("Off")');
    await p.click('[aria-label="GSP · Recruitment: Dashboard settings"] button:text-is("View")');
    await p.getByRole('button', { name: 'Save Changes' }).first().click(); await wait(400);
    await role(p, 'GSP · Recruitment');
    await p.locator('.shell__side .pnav__item', { hasText: 'Dashboards' }).click(); await wait(1200);
    ok((await sections(p)).join('|') === 'Overview|Targets|Dashboard settings', 'the role change removes Sales and adds Dashboard settings');
    await p.selectOption('#dash-pick', 'settings'); await wait(800);
    ok(!(await p.getByRole('button', { name: 'Save settings' }).count()) && (await p.$eval('#ds-idle', (e) => e.matches(':disabled'))) && /View only: you can look at these settings/.test(await p.locator('main').innerText()), 'read-only Dashboard settings: fields locked, no Save');
    await shot(p, 'recruitment-settings-readonly-1440');
    await ctx.close();
  }

  /* ---------- 4. Roles with none, and View Only ---------- */
  {
    const [p, ctx] = await open('institution-partner');
    // 8 Dec (roles sheet, Q12): Institution and RP Ops look at the Overview only
    const ov = async (who) => {
      const m = await menu(p);
      ok(m.includes('Dashboards'), `${who}: Dashboards in the menu`);
      await p.locator('.shell__side .pnav__item', { hasText: 'Dashboards' }).click(); await wait(1200);
      const sec = await sections(p);
      ok((sec.length === 0 || sec.join('|') === 'Overview') && /Overview/.test(await p.locator('main').innerText()), `${who}: the Overview only (${sec.join(', ')})`);
    };
    await ov('GSP · Institution');
    await role(p, 'GSP · RP Ops');
    await ov('GSP · RP Ops');
    await role(p, 'GSP · View Only');
    await p.locator('.shell__side .pnav__item', { hasText: 'Dashboards' }).click(); await wait(1200);
    ok((await sections(p)).length === 7, 'GSP · View Only sees every section');
    await p.selectOption('#dash-pick', 'targets'); await wait(800);
    ok(!(await p.getByRole('button', { name: 'Upload targets' }).count()), 'View Only: Targets read only');
    await ctx.close();
  }

  /* ---------- 5. Phones (390) ---------- */
  {
    const [p, ctx] = await open('gsp-finance', 390);
    await p.click('.tabbar button:has-text("More")'); await wait(500);
    ok(/Dashboards/.test(await p.locator('.tmore').innerText()), 'phone: Dashboards is under More (Finance)');
    await p.locator('.tmore__item', { hasText: 'Dashboards' }).click(); await wait(1200);
    ok((await sections(p)).join('|') === 'Overview|Finance', 'phone: the section picker');
    const sw = await p.evaluate(() => document.documentElement.scrollWidth);
    ok(sw <= 392, `phone: no sideways scroll on Dashboards (${sw})`);
    await shot(p, 'finance-dashboards-390');
    await ctx.close();
    const [q, c2] = await open('gsp-admin', 390);
    await q.goto(URL + '#home/permissions'); await wait(1500);
    await dashTab(q);
    ok((await q.$$('.dax__card:has(.dax__list)')).length === 9, 'phone: the matrix as a card per role');
    await q.locator('.cfg__panel:has(.dax__list)').getByRole('button', { name: 'Edit' }).click(); await wait(200);
    await q.click('[aria-label="GSP · Institution Ops: Overview"] button:text-is("View")');
    await q.getByRole('button', { name: 'Save Changes' }).first().click(); await wait(400);
    ok(/View/.test(await q.locator('.dax__card:has(.cfg__strong:text-is("GSP · Institution Ops"))').innerText()), 'phone: a role edited and saved');
    const sw2 = await q.evaluate(() => document.documentElement.scrollWidth);
    ok(sw2 <= 392, `phone: no sideways scroll on Permission Roles › Dashboards (${sw2})`);
    await shot(q, 'admin-matrix-390');
    await c2.close();
  }

  ok(!errs.length, `no page errors ${errs.join(' | ')}`);
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
