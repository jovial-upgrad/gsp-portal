// Commissions, parity with the sandbox (Jovial, 10 Nov): GSP · Finance's Commission lines (worklist tiles, exceptions,
// tier periods to close, students to confirm, the Promotion type) and Setup (Groups, Settings, the new terms
// fields); GSP · Admissions' Key details inputs and the GSP-side Commission tab; RP Admin's Earnings and Commission tab
// with no payment details, no GSP amounts or rates, and none of Admissions' commission fields.
//   cd designs/agency && npm run build:artifact && node tests/e2e/commissions-parity.cjs
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/index.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0;
const fails = [];
const ok = (c, m) => (c ? (pass++, console.log('PASS ', m)) : (fails.push(m), console.log('FAIL ', m)));

async function role(b, key) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript((k) => { try { if (!sessionStorage.getItem('init')) { localStorage.setItem('gsp-proto-role', k); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, key);
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home');
  await wait(1800);
  // 15 Dec: Commissions' pages sit in the side menu's Commissions flyout
  const nav = (label) => ({
    click: async () => {
      const d = p.locator('.shell__side nav button', { hasText: new RegExp(`^${label}$`) }).first();
      if ((await d.count()) && (await d.isVisible())) return d.click();
      await p.locator('.shell__side .pnav__group', { hasText: 'Commissions' }).first().click(); await wait(300);
      await p.locator('.pfly__item', { hasText: new RegExp(`^${label}$`) }).first().click();
    },
  });
  const main = () => p.locator('main').innerText();
  return { ctx, p, errs, nav, main };
}
const openApp = async (p, nav, id) => {
  await nav('Applications').click();
  await wait(900);
  const row = p.locator('main tr', { hasText: id }).first();
  if (!(await row.count())) return false;
  await row.click();
  await wait(1000);
  return true;
};

(async () => {
  const b = await chromium.launch();

  /* ---------- GSP · Finance ---------- */
  {
    const { ctx, p, errs, nav, main } = await role(b, 'gsp-finance');
    // 2 Dec (F44, F47): Commission lines' To do moved to My work: the stages on top, setup problems as tasks
    await nav('My work').click();
    await wait(1200);
    let t = await main();
    for (let i = 0; i < 20; i++) {
      const nx = p.getByRole('button', { name: 'Next page' }).first();
      if (!(await nx.count()) || (await nx.isDisabled())) break;
      await nx.click(); await wait(300); t += await main();
    }
    for (const k of ['Ready to invoice', 'Overdue', 'RP invoices to approve', 'RP payments due']) ok(t.includes(k), `Finance › My work: the ${k} stage`);
    ok(/commission setup: contract ended/.test(t) && /commission setup: rate missing/.test(t), 'My work: setup problems are tasks, Contract ended and Rate missing (held)');
    await nav('Commission lines').click();
    await wait(1200);
    const cl = await main();
    ok(!cl.includes('Tier periods to close') && !(await p.getByRole('button', { name: /^Close period/ }).count()), 'Commission lines: no tier periods to close (Jovial, 16 Nov)');
    // 17 Nov (after the Finance demo): no continuity check, so no To confirm tile or Students to confirm
    ok(!cl.includes('To confirm') && !cl.includes('Students to confirm'), 'Commission lines: no Students to confirm (17 Nov)');
    await nav('My work').click();
    await wait(1200);
    await p.locator('main .cov .itile', { hasText: 'Ready to invoice' }).first().click();
    await wait(1000);
    ok((await p.locator('main tbody tr').count()) > 0, 'The Ready to invoice stage opens its lines');
    // Jovial, 13 Nov: no lump sums (a one-off payment is a Record payment on its lines, or goes in Xero)
    ok((await p.getByRole('button', { name: 'Record lump sum' }).count()) === 0, 'No Record lump sum');
    await p.locator('#clines-more[aria-expanded=false]').click({ timeout: 1500 }).catch(() => {}); await wait(200); await p.locator('#clines-type').click().catch(() => {});
    await wait(300);
    ok((await p.getByText('Promotion', { exact: true }).count()) > 0, 'Type filter offers Promotion');
    await p.keyboard.press('Escape');

    await nav('Setup').click();
    await wait(1000);
    const tabs = (await p.locator('main [role=tab]:not(.akeys__tabs *)').allInnerTexts()).map((x) => x.trim().split('\n')[0].replace(/\s*\d+$/, ''));
    ok(tabs.includes('Institution partners') && tabs.includes('Settings'), `Setup tabs: ${tabs.join(', ')}`);
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Institution partners/ }).click();
    await wait(600);
    ok((await main()).includes('Northgate University Group') && (await main()).includes('Northgate volume bonus'), 'Setup › Institution partners: Northgate with its volume bonus');
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Settings/ }).click();
    await wait(600);
    const st = await main();
    ok(st.includes('Census fallback') && st.includes('GST on invoices to universities') && !st.includes('Region groups'), 'Setup › Settings: fallback weeks, GST, region groups (R196: the RP share after year 1 is fixed in the product)');
    await p.getByRole('button', { name: 'Edit settings' }).click();
    await wait(600);
    ok((await p.getByText('Edit Commission settings').count()) > 0, 'Edit settings opens its form');
    await p.keyboard.press('Escape');
    await wait(300);
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^University terms/ }).click();
    await wait(600);
    await p.getByRole('button', { name: 'Add university terms' }).first().click();
    await wait(700);
    const form = await p.locator('body').innerText();
    for (const f of ['Commission frequency', 'Chargeable for', 'Exceptions', 'Promotions', 'Additional commission', 'GSP’s bonus schemes']) ok(form.includes(f), `University terms form: ${f}`);
    ok((await p.locator('.sheet textarea').count()) <= 1, 'University terms form: no typed rules, at most the Notes box');
    await p.getByRole('button', { name: 'Add tiers' }).first().click();
    await wait(300);
    const tierForm = await p.locator('body').innerText();
    for (const f of ['Band bonuses', 'Counted per student nationality', 'Levels in the tier']) ok(tierForm.toLowerCase().includes(f.toLowerCase()), `University terms form, with a band: ${f}`);
    await p.keyboard.press('Escape');
    await wait(300);
    // the tiers added make the form changed, so closing it asks first
    if (await p.getByRole('alertdialog').count()) { await p.getByRole('alertdialog').getByRole('button', { name: 'Discard' }).click(); await wait(300); }
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^RP records/ }).click();
    await wait(600);
    ok(!/bank/i.test(await main()), 'Setup › RP records: no bank details');
    // Jovial, 13 Nov: no Own terms column; 15 Dec (Nesil's layout): From and To as one In force column ("No end date" when open)
    const recHeads = (await p.locator('main thead th').allInnerTexts()).map((x) => x.trim());
    ok(!recHeads.includes('Own terms') && recHeads.includes('In force') && /No end date|to \d/.test(await main()), 'Setup › RP records: In force (from, and to or No end date), no Own terms column');
    // the application's Commission tab, GSP side: terms in force, exceptions, and the working on each line
    if (await openApp(p, nav, 'GSP-23318')) {
      await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Commission/ }).first().click().catch(() => {});
      await wait(800);
      // Q139 (16 Nov): the terms fold to one row; Show all opens them
      await p.locator('main .capp-terms button', { hasText: /^Show all/ }).first().click().catch(() => {});
      await wait(400);
      const c = await main();
      ok(c.includes('Terms') && c.includes('University pays GSP') && c.includes('GSP pays the RP') && !c.includes('Student type missing'), 'Finance › application Commission: the terms, both sides, and no Key details exception (Q148)');
      ok((await p.locator('main details.chow').count()) > 0, 'Finance › application Commission: How it’s worked out on the lines');
      ok(c.includes('GST'), 'Finance › application Commission: GST on the Australian university’s lines (C6)');
    } else ok(false, 'Finance: opens GSP-23318');
    ok(errs.length === 0, `Finance: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }

  /* ---------- GSP · Admissions ---------- */
  {
    const { ctx, p, errs, nav, main } = await role(b, 'gsp-team');
    const opened = await openApp(p, nav, 'GSP-23318');
    ok(opened, 'Admissions: opens GSP-23318 (Deakin, enrolled)');
    const t = await main();
    ok(t.includes('Student type') && t.includes('Leave of absence from'), 'Admissions › Key details: student type (Australia), leave of absence (Q136–Q137: only the earning years’ fees)');
    ok(t.includes('Entered by'), 'Key details: who entered the fee, and when (D7)');
    ok((await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Commission/ }).count()) === 0, 'Admissions: no Commission tab (as the access sheet has it)');
    ok(errs.length === 0, `Admissions: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }

  /* ---------- RP Admin ---------- */
  {
    const { ctx, p, errs, nav, main } = await role(b, 'rp-admin');
    await nav('Commission').click();
    await wait(1200);
    // the lines are on Earnings' Commission lines tab (12 Nov)
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Overview/ }).first().click(); await wait(400);
    const over = await main();
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Commission lines/ }).first().click(); await wait(500);
    const t = over + (await main());
    ok(!/bank/i.test(t), 'RP Admin › Earnings: no bank details');
    ok(t.includes('Estimate, can change until GSP is paid'), 'Earnings: amounts that can change are labelled as estimates (D21)');
    const whats = await p.locator('main table tbody tr td:nth-child(4)').allInnerTexts();
    ok(whats.length > 0 && whats.every((w) => !/%|GSP’s/.test(w)), 'Earnings: no rate or GSP amount in what each line is for');
    ok((await p.locator('main details.chow').count()) === 0 && !t.includes('How it’s worked out'), 'Earnings: no How it’s worked out (GSP’s working)');
    ok(!/GST|Held:/.test(t), 'Earnings: no GST or exception text');
    const opened = await openApp(p, nav, 'GSP-23318');
    if (opened) {
      await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Commission/ }).first().click().catch(() => {});
      await wait(800);
      await p.locator('main .capp-terms button', { hasText: /^Show all/ }).first().click().catch(() => {});
      await wait(400);
      const c = await main();
      ok(!c.includes('Tiers and exceptions') && !c.includes('University → GSP') && (await p.locator('main details.chow').count()) === 0, 'RP Admin › application Commission: GSP → RP only, no working, no tiers or exceptions');
      ok(c.includes('Your terms') && !c.includes('University pays GSP') && !c.includes('GSP’s base'), 'RP Admin › application Commission: the fee and its own terms at the top, never GSP’s rate');
      for (const f of ['Student type', 'Credit points', 'Fee payments', 'Leave of absence', 'Campus', 'Units (']) ok(!c.includes(f), `RP Admin › application: no Admissions field “${f}”`);
    } else ok(false, 'RP Admin: opens GSP-23318');
    ok(errs.length === 0, `RP Admin: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }

  await b.close();
  console.log(`${pass} passed, ${fails.length} failed`);
  process.exit(fails.length ? 1 : 0);
})();
