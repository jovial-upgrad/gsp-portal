// Jovial, 17 Dec (V07, V26–V32): Admin › Permission Roles drives who sees and changes commission on every GSP page
// (proto/commAccess.tsx): Contract details (Commission Key details), an application's Commission tab and the
// Commission lines page (Commission lines), university, IP and MP Commission tabs (Commission terms), the RP record's
// Commission tab (RP commission records; RP Ops looks, R625). Flipping a cell changes the page at once. And the RP's own
// application Commission tab lists only its own lines (V07).
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const errs = [];
const APP = 'GSP-23318';
(async () => {
  const b = await chromium.launch();
  const open = async (role) => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
    await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
    const p = await ctx.newPage(); p.setDefaultTimeout(60000);
    p.on('pageerror', (e) => errs.push(`${role}: ${e.message}`));
    await p.goto(URL + '#home'); await p.waitForSelector('.shell__side nav button', { state: 'visible', timeout: 240000 }); await wait(800);
    return [p, ctx];
  };
  const menu = (p) => p.$$eval('.shell__side .pnav__label', (e) => e.map((x) => x.textContent.trim()));
  const nav = async (p, label, group) => {
    const direct = p.locator('.shell__side nav button', { hasText: new RegExp(`^${label}$`) });
    if (await direct.count()) await direct.first().click();
    else { await p.locator('.shell__side .pnav__group', { hasText: group }).first().click(); await wait(300); await p.locator('.pfly__item', { hasText: new RegExp(`^\\s*${label}\\s*$`) }).first().click(); }
    await wait(1200);
  };
  const tabs = async (p) => (await p.locator('main [role=tab]:not(.akeys__tabs *)').allInnerTexts()).map((x) => x.trim().split('\n')[0].replace(/\s*\d+$/, ''));
  const keyTabs = async (p) => (await p.locator('main .akeys__tabs [role=tab]').allInnerTexts()).map((x) => x.trim());
  const openApp = async (p) => {
    await nav(p, 'Applications');
    await p.locator('main input[type=search]').first().fill(APP); await wait(900);
    await p.locator('main tbody tr, main .arow', { hasText: APP }).first().click(); await wait(1500);
  };
  const openRecord = async (p, list, name, group) => {
    await nav(p, list, group);
    const s = p.locator('main input[type=search]').first();
    if (await s.count()) { await s.fill(name); await wait(700); }
    await p.locator('main .irow__open, main tbody tr', { hasText: name }).first().click(); await wait(1200);
  };
  const role = async (p, label) => { await p.click('.proto__rolebtn'); await p.click(`.proto__role:has(.proto__role-name:text-is("${label}"))`); await p.waitForSelector('.shell__side'); await wait(1500); };

  /* ---------- V07: the RP's application Commission tab: its own lines only ---------- */
  {
    const [p, ctx] = await open('rp-admin');
    await openApp(p);
    await p.locator('main [role=tab]', { hasText: /^Commission/ }).first().click(); await wait(1200);
    const t = await p.locator('main').innerText();
    ok(!/T00492032|T00492033/.test(t), 'V07 RP Admin › GSP-23318 › Commission: no master partner lines');
    ok(/4,073\.14/.test(t) && !/4,655\.02/.test(t), 'V07 Your commission by kind adds only its own lines (AUD 4,073.14)');
    await ctx.close();
  }

  /* ---------- seeded grid ---------- */
  {
    const [p, ctx] = await open('gsp-view');
    ok((await menu(p)).includes('Commission lines'), 'V29 View Only: Commission lines in the menu (grid: View)');
    await nav(p, 'Commission lines');
    ok((await p.locator('main h1', { hasText: 'Commission lines' }).count()) === 1 && (await p.locator('main tbody tr').count()) > 0, 'V29 View Only: Commission lines opens with lines');
    ok((await p.locator('main input[type=checkbox]').count()) === 0 && (await p.getByRole('button', { name: 'Upload withdrawals' }).count()) === 0, 'V29 View Only: no ticking and no Upload withdrawals');
    await openApp(p);
    ok((await tabs(p)).includes('Commission'), 'View Only: the application’s Commission tab (Commission lines: View)');
    await openRecord(p, 'Universities', 'Deakin University');
    ok(!(await tabs(p)).includes('Commission'), 'V30 View Only › Deakin: no Commission tab (Commission terms: No Access)');
    await ctx.close();
  }
  {
    const [p, ctx] = await open('gsp-recruitment');
    await openApp(p);
    ok(!(await tabs(p)).includes('Commission'), 'V28 Recruitment › GSP-23318: no Commission tab');
    ok(!(await keyTabs(p)).some((x) => /Contract/.test(x)), 'V28 Recruitment › GSP-23318: no Contract details');
    await openRecord(p, 'Recruitment partners', 'Horizon Overseas');
    ok(!(await tabs(p)).includes('Commission'), 'V28 Recruitment › Horizon Overseas: no Commission tab');
    await openRecord(p, 'Master Partners', 'South Asia Study Alliance');
    ok(!(await tabs(p)).includes('Commission'), 'V28 Recruitment › South Asia Study Alliance: no Commission tab');
    await ctx.close();
  }
  {
    const [p, ctx] = await open('institution-partner');
    await openApp(p);
    ok(!(await keyTabs(p)).some((x) => /Contract/.test(x)), 'V26 GSP · Institution › GSP-23318: no Contract details (Commission Key details: No Access)');
    await openRecord(p, 'Universities', 'Deakin University');
    ok(!(await tabs(p)).includes('Commission'), 'V30 GSP · Institution › Deakin: no Commission tab');
    await ctx.close();
  }

  /* ---------- Admin flips the grid; the roles see it at once (V32) ---------- */
  {
    const [p, ctx] = await open('rp-ops');
    await openApp(p);
    ok(!(await keyTabs(p)).some((x) => /Contract/.test(x)), 'V26 RP Ops › GSP-23318: no Contract details');
    ok(!(await tabs(p)).includes('Commission'), 'RP Ops › GSP-23318: no Commission tab (seeded)');
    ok(!(await menu(p)).includes('Commission lines'), 'RP Ops: no Commission lines (seeded)');
    await openRecord(p, 'Recruitment partners', 'Horizon Overseas');
    ok((await tabs(p)).includes('Commission'), 'R625 RP Ops › Horizon Overseas: the Commission tab, to look at');

    await role(p, 'GSP · Admin');
    await nav(p, 'Permission Roles', 'User Roles');
    const set = async (r, obj, lv) => {
      await p.locator('#pr-role').click(); await wait(300);
      await p.locator('[role=option]', { hasText: new RegExp(`^${r}$`) }).first().click(); await wait(400);
      await p.locator('.cfg__permbar').getByRole('button', { name: 'Edit' }).click(); await wait(300);
      await p.locator('.cfg__perm tbody tr').filter({ has: p.locator('th, td', { hasText: new RegExp(`^${obj}$`) }) }).locator('select').first().selectOption(lv); await wait(200);
      await p.getByRole('button', { name: 'Save Changes' }).first().click(); await wait(500);
    };
    await set('GSP · Admissions', 'Commission Key details', 'N');
    await set('GSP · RP Ops', 'Commission lines', 'V');
    await set('GSP · Recruitment', 'Commission terms', 'V');

    await role(p, 'GSP · Admissions');
    await openApp(p);
    ok(!(await keyTabs(p)).some((x) => /Contract/.test(x)), 'V32 Admissions after Commission Key details → No Access: no Contract details');
    await role(p, 'GSP · RP Ops');
    ok((await menu(p)).includes('Commission lines'), 'V32 RP Ops after Commission lines → View: Commission lines in the menu');
    await nav(p, 'Commission lines');
    ok((await p.locator('main tbody tr').count()) > 0 && (await p.locator('main input[type=checkbox]').count()) === 0, 'V32 RP Ops: Commission lines, to look at');
    await openApp(p);
    ok((await tabs(p)).includes('Commission'), 'V32 RP Ops: the application’s Commission tab appears');
    await role(p, 'GSP · Recruitment');
    await openRecord(p, 'Master Partners', 'South Asia Study Alliance');
    ok((await tabs(p)).includes('Commission'), 'V32 Recruitment after Commission terms → View: the MP’s Commission tab appears');
    await ctx.close();
  }
  await b.close();
  ok(errs.length === 0, 'no page errors ' + errs.slice(0, 3).join(' | '));
  console.log(`${pass} passed, ${fail} failed`);
  if (fail) process.exitCode = 1;
})();
