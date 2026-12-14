// Master Partner login (Jovial, 2 Dec): the GSP team (RP Ops here) adds a Master Partner's user on its record's Users
// tab (name, email, phone; an invite goes out); the Master Partner role signs in as a user on a record and sees Home,
// Recruitment partners (only its own linked RPs), Earnings and Profile, and no Students, Applications or Find courses.
//   cd designs/agency && npm run build:artifact && node tests/e2e/mp-login.cjs
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const T = 60000;
const ctxFor = async (b, role, width) => {
  const ctx = await b.newContext({ viewport: { width, height: 900 } });
  await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); return { ctx, p, errs };
};
(async () => {
  const b = await chromium.launch();
  {
    // RP Ops adds the first user to a Master Partner that has none
    const { ctx, p, errs } = await ctxFor(b, 'rp-ops', 1440);
    await p.locator('.shell__side nav button', { hasText: /^Master Partners$/ }).first().click({ timeout: T });
    await p.getByRole('button', { name: 'South Asia Study Alliance' }).first().click({ timeout: T });
    await p.getByRole('tab', { name: /^Users/ }).click({ timeout: T });
    ok(/No users yet/.test(await p.locator('main').innerText()), 'a Master Partner with no users says so');
    await p.getByRole('button', { name: 'Add user' }).click();
    await p.getByRole('button', { name: 'Add and send invite' }).click();
    ok(/Enter the user’s name/.test(await p.getByRole('dialog').innerText()), 'name, email and phone are required');
    await p.fill('#mpu-name', 'Priya Deshmukh');
    await p.fill('#mpu-email', 'ramesh@himalayapartners.com.np');
    await p.locator('#mpu-phone').locator('input').last().fill('98220 11111').catch(async () => p.fill('#mpu-phone', '98220 11111'));
    await p.getByRole('button', { name: 'Add and send invite' }).click();
    ok(/already has a Master Partner login/.test(await p.getByRole('dialog').innerText()), 'an email already used for a Master Partner login is refused');
    await p.fill('#mpu-email', 'priya@sasalliance.in');
    await p.getByRole('button', { name: 'Add and send invite' }).click();
    await p.waitForTimeout(600);
    const row = p.locator('main tbody tr', { hasText: 'Priya Deshmukh' });
    ok((await row.count()) === 1 && /Invited/.test(await row.innerText()), 'the user is added, Invited');
    await row.getByRole('button', { name: /View invite/ }).click();
    const inv = await p.getByRole('dialog').innerText();
    ok(/Your upGrad GSP login for South Asia Study Alliance/.test(inv) && /priya@sasalliance.in/.test(inv), 'the invite goes to the user, about this Master Partner');
    await p.getByRole('dialog').getByRole('button', { name: /Close|Cancel/ }).first().click();
    // Jovial, 2 Dec: GSP deactivates and reactivates a Master Partner user; the only user who can sign in stays
    await row.getByRole('button', { name: /^Deactivate/ }).click(); await p.waitForTimeout(300);
    ok(/only user who can sign in/.test(await p.getByRole('alertdialog').innerText()), 'GSP: the last user who can sign in can’t be deactivated');
    await p.getByRole('alertdialog').getByRole('button', { name: 'OK' }).click(); await p.waitForTimeout(300);
    await p.getByRole('button', { name: 'Add user' }).click();
    await p.fill('#mpu-name', 'Arjun Patil'); await p.fill('#mpu-email', 'arjun@sasalliance.in');
    await p.locator('#mpu-phone').locator('input').last().fill('98220 11111').catch(async () => p.fill('#mpu-phone', '98220 11111'));
    await p.getByRole('button', { name: 'Add and send invite' }).click(); await p.waitForTimeout(500);
    await row.getByRole('button', { name: /^Deactivate/ }).click(); await p.waitForTimeout(300);
    await p.getByRole('alertdialog').getByRole('button', { name: 'Deactivate' }).click(); await p.waitForTimeout(400);
    ok(/Deactivated/.test(await row.innerText()) && /Can’t sign in/.test(await row.innerText()), 'GSP deactivates a user: Deactivated, can’t sign in');
    await row.getByRole('button', { name: /^Reactivate/ }).click(); await p.waitForTimeout(300);
    await p.getByRole('alertdialog').getByRole('button', { name: 'Reactivate' }).click(); await p.waitForTimeout(400);
    ok(/Invited/.test(await row.innerText()) && !/Deactivated/.test(await row.innerText()), 'GSP reactivates it, back to Invited');
    await p.getByRole('tab', { name: /^Logs/ }).click();
    ok(/Added user Priya Deshmukh/.test(await p.locator('main').innerText()), 'the Logs record it');
    ok(/Deactivated user Priya Deshmukh/.test(await p.locator('main').innerText()) && /Reactivated user Priya Deshmukh/.test(await p.locator('main').innerText()), 'the Logs record deactivating and reactivating');
    ok(!errs.length, `RP Ops: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  {
    // GSP · Global Ops looks at Master Partners: no Add user
    const { ctx, p } = await ctxFor(b, 'gsp-globalops', 1440);
    await p.locator('.shell__side nav button', { hasText: /^Master Partners$/ }).first().click({ timeout: T });
    await p.getByRole('button', { name: 'Himalaya Partner Network' }).first().click({ timeout: T });
    await p.getByRole('tab', { name: /^Users/ }).click({ timeout: T });
    ok((await p.getByRole('button', { name: 'Add user' }).count()) === 0 && /Ramesh KC/.test(await p.locator('main').innerText()), 'a view-only role sees the users but can’t add one');
    await ctx.close();
  }
  {
    // GSP · Admin adds users too; GSP · Finance (which edits a Master Partner's commission) can't
    const { ctx, p } = await ctxFor(b, 'gsp-admin', 1440);
    await p.locator('.pnav__group', { hasText: 'Partners' }).first().click({ timeout: T }); await p.waitForTimeout(300);
    await p.locator('.pfly__item', { hasText: /^\s*Master Partners\s*$/ }).first().click({ timeout: T });
    await p.getByRole('button', { name: 'Himalaya Partner Network' }).first().click({ timeout: T });
    await p.getByRole('tab', { name: /^Users/ }).click({ timeout: T });
    ok((await p.getByRole('button', { name: 'Add user' }).count()) === 1, 'GSP · Admin can add a Master Partner user');
    await ctx.close();
    const io = await ctxFor(b, 'gsp-finance', 1440);
    await io.p.locator('.shell__side nav button', { hasText: /^Master Partners$/ }).first().click({ timeout: T });
    await io.p.getByRole('button', { name: 'Himalaya Partner Network' }).first().click({ timeout: T });
    await io.p.getByRole('tab', { name: /^Users/ }).click({ timeout: T });
    ok((await io.p.getByRole('button', { name: 'Add user' }).count()) === 0, 'other GSP roles can’t add one');
    await io.ctx.close();
  }
  for (const width of [1440, 390]) {
    const { ctx, p, errs } = await ctxFor(b, 'master-partner', width);
    await p.waitForSelector('main', { timeout: T });
    const nav = width > 900 ? (await p.locator('.shell__side nav').innerText()) : (await p.locator('.tabbar').innerText());
    // Jovial, 14 Dec: Students, Applications and Find courses for its RPs; Team under Profile (no Users page)
    ok(/Home/.test(nav) && /Commission/.test(nav) && !/Earnings/.test(nav) && !/Users|Team/.test(nav) && /Students/.test(nav) && /(Applications|Apps)/.test(nav) && (width < 900 || (/Recruitment partners/.test(nav) && /Find courses/.test(nav) && /Documents/.test(nav) && /Profile/.test(nav))), `${width}px: the menu has Students, Applications and Commission, and no Users`);
    ok(/Hello, Ramesh/.test(await p.locator('main').innerText()), `${width}px: signed in as the Master Partner’s user`);
    // Jovial, 2 Dec: Home's commission tiles, from the Earnings code path; a tile opens Earnings on it
    const homeTiles = await p.locator('main').innerText();
    ok(/Your commission[\s\S]*Not yet ready[\s\S]*In progress[\s\S]*Paid[\s\S]*Invoices to send/.test(homeTiles), `${width}px: Home shows the commission tiles`);
    await p.locator('main button', { hasText: /In progress/ }).first().click(); await p.waitForTimeout(500);
    ok(/Commission/.test(await p.locator('main h1').first().innerText()), `${width}px: a Home tile opens Earnings`);
    if (width > 900) {
      await p.locator('.shell__side nav button', { hasText: /^Recruitment partners$/ }).first().click();
      await p.waitForTimeout(500);
      const rows = await p.locator('main tbody tr').allInnerTexts();
      ok(rows.length >= 1 && rows.every((r) => /Himalayan Study Centre/.test(r)), `${width}px: only its own linked RPs (${rows.length})`);
    }
    if (width === 1440) {
      // Jovial, 2 Dec: after GSP's first user, the Master Partner's users add more themselves
      await p.locator('.shell__side nav button', { hasText: /^Profile$/ }).first().click(); await p.waitForTimeout(400);
      await p.getByRole('button', { name: 'Add user' }).click();
      await p.fill('#mpu-name', 'Sita Gurung'); await p.fill('#mpu-email', 'sita@himalayapartners.com.np');
      await p.locator('#mpu-phone').locator('input').last().fill('98460 11111').catch(async () => p.fill('#mpu-phone', '98460 11111'));
      await p.getByRole('button', { name: 'Add and send invite' }).click(); await p.waitForTimeout(500);
      const u = p.locator('main tbody tr', { hasText: 'Sita Gurung' });
      ok((await u.count()) === 1 && /Invited/.test(await u.innerText()), 'the Master Partner’s user adds another user, Invited');
      await u.getByRole('button', { name: /View invite/ }).click();
      ok(/Ramesh KC at Himalaya Partner Network has added you/.test(await p.getByRole('dialog').innerText()), 'the invite says who added them');
      await p.getByRole('dialog').getByRole('button', { name: /Close|Cancel/ }).first().click();
      // the Master Partner's own user can't deactivate itself, and deactivates another
      const meRow = p.locator('main tbody tr', { hasText: 'ramesh@himalayapartners.com.np' });
      ok((await meRow.getByRole('button', { name: /^Deactivate/ }).count()) === 0, 'an MP user can’t deactivate themself');
      await u.getByRole('button', { name: /^Deactivate/ }).click(); await p.waitForTimeout(300);
      await p.getByRole('alertdialog').getByRole('button', { name: 'Deactivate' }).click(); await p.waitForTimeout(400);
      ok(/Deactivated/.test(await u.innerText()), 'the Master Partner’s user deactivates another user');
    }
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, `${width}px: no sideways scroll (${over})`);
    ok(!errs.length, `${width}px: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
