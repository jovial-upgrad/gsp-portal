// Jovial, 22 Dec: invites expire 7 days after they're sent and show Expired; the RP Admin resends or cancels them
// (asked first), each logged; Master Partner user invites the same (R893–R895). The invite is one email from GSP's
// no-reply address naming the role and branch (R892). The education card's Qualification and Degree or course name (R890).
//   cd designs/agency && npm run build:artifact && NODE_PATH=/opt/node-tools/node_modules node tests/e2e/inv-1222.cjs
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (p, ms = 500) => p.waitForTimeout(ms);
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (hash, role) => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
    const p = await ctx.newPage(); p.setDefaultTimeout(60000);
    p.on('pageerror', (e) => errs.push(`${role}: ${e.message}`));
    await p.goto(URL + '#' + hash); await wait(p, 2000);
    return { p, ctx };
  };
  const menu = async (p, row, item) => {
    await row.locator('button[aria-label^="More for"]').click(); await wait(p, 300);
    await p.getByRole('menuitem', { name: item }).click(); await wait(p, 400);
  };

  /* ---------- RP Admin: Profile › Branches and team ---------- */
  {
    const { p, ctx } = await open('home', 'rp-admin');
    await p.locator('.topend__me, .pnav__item:has-text("Profile")').first().click(); await wait(p, 800);
    await p.getByRole('tab', { name: 'Branches and team' }).click(); await wait(p, 500);
    const rows = p.locator('.ttable tbody tr');
    const live = rows.filter({ hasText: 'Rahul Hegde' });
    const old = rows.filter({ hasText: 'Meera Rao' });
    ok(/Invited/.test(await live.innerText()) && /expires/.test(await live.innerText()), `a pending invite shows Invited and when it expires (${(await live.innerText()).replace(/\s+/g, ' ')})`);
    ok(/Expired/.test(await old.innerText()) && /expired/.test(await old.innerText()), `an invite sent over 7 days ago shows Expired (${(await old.innerText()).replace(/\s+/g, ' ')})`);
    // View invite: from no-reply, the role and branch, the code and the days
    await menu(p, old, 'View invite');
    const inv = await p.locator('.sheet').last().innerText();
    ok(/no-reply@gsp\.upgrad\.com/.test(inv) && /Your role: Branch Manager, at Bengaluru head office\./.test(inv) && /6-digit code/.test(inv) && /works for 7 days/.test(inv), 'the invite: from no-reply, names the role and branch, 6-digit code, 7 days');
    await p.keyboard.press('Escape'); await wait(p, 400);
    // Resend: Invited again, logged
    await menu(p, old, 'Resend invite');
    ok(/Invited/.test(await old.innerText()) && !/Expired/.test(await old.innerText()), 'Resend: the expired invite is Invited again, its 7 days restarted');
    ok(/Invite to Meera Rao sent again/.test(await p.locator('main').innerText()), 'Resend is logged');
    // Cancel: asked first; Keep leaves it; Cancel removes it, logged
    await menu(p, live, 'Cancel invite');
    const dlg = p.getByRole('alertdialog');
    ok(/Cancel the invite to Rahul Hegde\?/.test(await dlg.innerText()), 'Cancel asks first');
    await dlg.getByRole('button', { name: 'Keep invite' }).click(); await wait(p, 300);
    ok((await rows.filter({ hasText: 'Rahul Hegde' }).count()) === 1, 'Keep invite leaves it');
    await menu(p, live, 'Cancel invite');
    await p.getByRole('alertdialog').getByRole('button', { name: 'Cancel invite' }).click(); await wait(p, 400);
    ok((await rows.filter({ hasText: 'Rahul Hegde' }).count()) === 0, 'Cancel removes the invite');
    ok(/Invite to Rahul Hegde cancelled/.test(await p.locator('main').innerText()), 'Cancel is logged');
    // a member who joined has no invite actions
    await rows.filter({ hasText: 'Karthik Nair' }).locator('button[aria-label^="More for"]').click(); await wait(p, 300);
    ok((await p.getByRole('menuitem', { name: /invite/i }).count()) === 0, 'a member who joined has no invite actions');
    await p.keyboard.press('Escape');
    await ctx.close();
  }

  /* ---------- RP Admin: the education card's fields ---------- */
  {
    const { p, ctx } = await open('students', 'rp-admin');
    // a complete student, so the cards are filled in
    await p.getByText('Priya Raman', { exact: true }).first().click(); await wait(p, 1500);
    await p.getByRole('tab', { name: /^Academics/ }).click(); await wait(p, 600);
    const lv = await p.locator('label[for^="re-"][for$="-level"]').allInnerTexts();
    const qu = await p.locator('label[for^="re-"][for$="-qualification"]').allInnerTexts();
    ok(lv.length > 0 && lv.every((x) => /^Qualification/.test(x.trim())), `the level field reads Qualification (${lv.join('|')})`);
    ok(qu.length > 0 && qu.every((x) => /^Degree or course name/.test(x.trim())), `the free-text field reads Degree or course name (${qu.join('|')})`);
    ok(!/Program Level|Qualification or degree/.test(await p.locator('main').innerText()), 'no Program Level or Qualification or degree on the record');
    await ctx.close();
  }

  /* ---------- RP Ops: an RP's team, and a Master Partner's users ---------- */
  {
    const { p, ctx } = await open('home', 'rp-ops');
    await p.locator('.shell__side nav button', { hasText: /^Master Partners$/ }).first().click();
    await p.getByRole('button', { name: 'Himalaya Partner Network' }).first().click();
    await p.getByRole('tab', { name: /^Users/ }).click(); await wait(p, 500);
    const r = (n) => p.locator('main tbody tr', { hasText: n });
    ok(/Expired/.test(await r('Puja Gurung').innerText()), 'MP: an invite over 7 days old shows Expired');
    ok(/Invitation sent/.test(await r('Anil Shrestha').innerText()) && !/Expired/.test(await r('Anil Shrestha').innerText()), 'MP: a pending invite shows Invitation sent');
    await r('Puja Gurung').getByRole('button', { name: /^Resend invite/ }).click(); await wait(p, 400);
    ok(!/Expired/.test(await r('Puja Gurung').innerText()), 'MP: Resend restarts it');
    await r('Anil Shrestha').getByRole('button', { name: /^Cancel invite/ }).click(); await wait(p, 300);
    await p.getByRole('alertdialog').getByRole('button', { name: 'Cancel invite' }).click(); await wait(p, 400);
    ok((await r('Anil Shrestha').count()) === 0, 'MP: Cancel (asked first) removes the user');
    await p.getByRole('tab', { name: /^Log/ }).click().catch(() => {}); await wait(p, 400);
    const lg = await p.locator('main').innerText();
    ok(/Sent the invite to Puja Gurung .* again/.test(lg) && /Cancelled the invite to Anil Shrestha/.test(lg), 'MP: both are logged');
    await ctx.close();
  }

  /* ---------- the Master Partner's own Profile › Team ---------- */
  {
    const { p, ctx } = await open('home', 'master-partner');
    await p.locator('.shell__side nav button', { hasText: /^Profile$/ }).first().click(); await wait(p, 600);
    await p.getByRole('tab', { name: /^Team/ }).click(); await wait(p, 400);
    const r = (n) => p.locator('main tbody tr', { hasText: n });
    ok(/Expired/.test(await r('Puja Gurung').innerText()), 'MP portal: the expired invite shows Expired');
    ok((await r('Puja Gurung').getByRole('button', { name: /^Resend invite/ }).count()) === 1 && (await r('Puja Gurung').getByRole('button', { name: /^Cancel invite/ }).count()) === 1, 'MP portal: Resend and Cancel on an invite');
    ok((await r('ramesh@himalayapartners.com.np').getByRole('button', { name: /invite/i }).filter({ hasText: /Resend|Cancel/ }).count()) === 0, 'MP portal: none on a user who signed in');
    await r('Puja Gurung').getByRole('button', { name: /^Resend invite/ }).click(); await wait(p, 400);
    ok(!/Expired/.test(await r('Puja Gurung').innerText()), 'MP portal: Resend restarts it');
    await ctx.close();
  }

  ok(errs.length === 0, `no page errors ${errs.slice(0, 3).join(' | ')}`);
  console.log(`\n${pass} passed, ${fail} failed`);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
