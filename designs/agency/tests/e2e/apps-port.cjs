// Nesil's applications work, ported 3 Dec (Jovial): Key details in tabs (Contract details only in GSP's roles), bulk
// reassign from GSP · Admissions' list (R201's rules), the chat dot on list rows (RP Admin and GSP · Admissions),
// RP Admin's CSV column picker and "Additional" for an application's rank. 1440 and 390.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const open = async (b, role, width = 1440) => {
  const ctx = await b.newContext({ viewport: { width, height: width > 900 ? 1000 : 844 } });
  await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await wait(1500);
  return { ctx, p, errs };
};
const nav = async (p, t) => { await p.evaluate((t) => { const x = [...document.querySelectorAll('.pnav__item, .tabbar__item, .mnav__item')].find((x) => x.textContent.trim() === t); if (x) x.click(); }, t); await wait(1200); };
const tabs = async (p) => (await p.locator('.akeys__tabs [role=tab]').allInnerTexts()).map((x) => x.trim());
const keyVal = async (p, k) => (await p.locator('.akeys__panel:not([hidden]) dt', { hasText: new RegExp(`^${k}$`) }).locator('xpath=following-sibling::dd[1]').first().innerText()).trim();
(async () => {
  const b = await chromium.launch();
  for (const width of [1440, 390]) {
    const W = `${width}px:`;
    // GSP · Admissions: three tabs, the IDs edited in place, the chat dot, bulk reassign
    {
      const { ctx, p, errs } = await open(b, 'gsp-team', width);
      await nav(p, 'Applications');
      const dot = p.locator('tbody tr', { hasText: 'GSP-23944' }).locator('.achatdot');
      ok(await dot.count() === 1 && /1 new message in the chat/.test(await dot.getAttribute('aria-label')), `${W} GSP · Admissions: a row with the RP's new message has the chat dot`);
      // 4 Dec: the list is 20 a page now; the other row with a dot may be on a later page
      ok(await p.locator('tbody .achatdot').count() >= 1, `${W} …on each such row on this page (${await p.locator('tbody .achatdot').count()})`);
      ok(/Additional/.test(await p.locator('tbody .arank').allInnerTexts().then((x) => x.join())) && !/Secondary/.test(await p.locator('main').innerText()), `${W} ranks read Primary or Additional, never Secondary`);
      await p.locator('tbody tr', { hasText: 'GSP-23944' }).first().click(); await wait(1500);
      ok((await tabs(p)).join() === 'Course details,Additional details,Contract details', `${W} Key details has three tabs: ${(await tabs(p)).join(', ')}`);
      ok(/\d{4}/.test(await keyVal(p, 'Application start date')) && (await keyVal(p, 'Program level')).length > 0, `${W} Course details: Application start date, Program level…`);
      await p.getByRole('tab', { name: 'Contract details' }).click(); await wait(300);
      ok(/Tuition fee a year/.test(await p.locator('.akeys__panel:not([hidden])').innerText()), `${W} Contract details holds the tuition fee`);
      await p.getByRole('tab', { name: 'Additional details' }).click(); await wait(300);
      await p.getByRole('button', { name: 'Add the acceptance id' }).click(); await wait(300);
      await p.fill('#gkey-accept', 'ACC-77812'); await p.locator('#gkey-row-accept').getByRole('button', { name: 'Save' }).click(); await wait(400);
      ok(/ACC-77812/.test(await keyVal(p, 'Acceptance ID')), `${W} Acceptance ID edited in place`);
      ok(/Allocated to/.test(await p.locator('.akeys__panel:not([hidden])').innerText()), `${W} Additional details has Allocated to`);
      // the chat is the first tab, so its dot goes once the page opened
      await nav(p, 'Applications');
      ok(await p.locator('tbody tr', { hasText: 'GSP-23944' }).locator('.achatdot').count() === 0, `${W} opening the chat reads the message: the dot goes`);
      // bulk reassign
      await p.getByRole('button', { name: 'Reassign applications' }).click(); await wait(400);
      const free = p.locator('tbody .check__input:not([disabled])');
      ok(await free.count() > 1, `${W} rows in your queues can be ticked (${await free.count()})`);
      const ids = [];
      for (let i = 0; i < 2; i++) { const row = free.nth(i).locator('xpath=ancestor::tr[1]'); ids.push((await row.locator('.arow__open').innerText()).trim()); await free.nth(i).check({ force: true }); }
      await wait(300);
      ok(/2\s*selected/.test(await p.locator('.gticks').innerText()), `${W} the bar says 2 selected`);
      await p.getByRole('button', { name: 'Reassign (2)' }).click(); await wait(500);
      const sh = p.getByRole('dialog');
      await sh.getByRole('button', { name: 'Continue' }).click(); await wait(300);
      const errsShown = await sh.locator('.field__msg--error').allInnerTexts();
      ok(errsShown.includes('Choose who they go to.') && !errsShown.includes('Say why.'), `${W} who is required, why is optional (R524)`);
      const opts = await p.locator('#greas-to option').allInnerTexts();
      // R472 (4 Dec): anyone who works applications, grouped by queue, the ticked applications' queue first
      const groups = await p.$$eval('#greas-to optgroup', (g) => g.map((x) => x.label));
      ok(opts.some((o) => /\(leader\)/.test(o)) && opts.some((o) => /Freddy Forrest \(you\)/.test(o)) && groups.length > 1 && /\(their queue\)$/.test(groups[0]), `${W} everyone who works applications is offered, by queue, theirs first (${groups.join(' | ')})`);
      await p.selectOption('#greas-to', 'Alfiya Khan'); await p.fill('#greas-why', 'Workload');
      await sh.getByRole('button', { name: 'Continue' }).click(); await wait(400);
      ok(/Reassign \d applications? to Alfiya Khan\?/.test(await sh.innerText()) && (await sh.locator('.greas__item').count()) === 2, `${W} the confirm step lists each application`);
      await sh.getByRole('button', { name: 'Confirm reassign' }).click(); await wait(800);
      await p.locator('tbody tr', { hasText: ids[0] }).first().click(); await wait(1500);
      await p.getByRole('tab', { name: 'Additional details' }).click(); await wait(300);
      ok(/Alfiya Khan/.test(await keyVal(p, 'Allocated to')), `${W} Key details' Allocated to shows the new person (${ids[0]})`);
      await p.getByRole('tab', { name: /Logs|Activity/ }).first().click().catch(() => {}); await wait(600);
      ok(/Reassigned from .* to Alfiya Khan \(.*\): Workload/.test(await p.locator('main').innerText()), `${W} its Logs say who, the queue and why`);
      ok(errs.length === 0, `${W} GSP · Admissions: no page errors ${errs.join(' | ')}`);
      await ctx.close();
    }
    // RP roles: two tabs, no Contract details; RP Admin's chat dots and CSV picker
    for (const role of ['rp-admin', 'rp-branch', 'rp-counsellor']) {
      const { ctx, p, errs } = await open(b, role, width);
      await nav(p, 'Applications');
      if (role === 'rp-admin') {
        ok(await p.locator('tbody .achatdot').count() >= 1, `${W} RP Admin: rows with GSP's new messages have the chat dot`);
        await p.getByRole('button', { name: 'Download' }).click(); await wait(600);
        const sheet = p.locator('.xsheet');
        ok(await sheet.isVisible(), `${W} RP Admin: Download opens the column picker`);
        const labels = (await sheet.locator('.xsheet__opt').allInnerTexts()).join(' | ');
        ok(/Acceptance ID/.test(labels) && !/Tuition fee \(entered\)|Allocated to|Application BDM|Partner name \(IP\)|Student type/.test(labels), `${W} RP Admin: the picker offers only what the RP sees`);
        await sheet.getByRole('button', { name: 'Cancel' }).click(); await wait(300);
      }
      const rows = p.locator('main tbody tr');
      if (await rows.count()) {
        await rows.first().click(); await wait(1500);
        const t = await tabs(p);
        ok(t.join() === 'Course details,Additional details', `${W} ${role}: Key details has two tabs, no Contract details (${t.join(', ')})`);
        ok(!/Tuition fee a year|Scholarship a year/.test(await p.locator('.acard--keys').innerText()), `${W} ${role}: none of Contract details' rows`);
        ok(await p.locator('.acard--keys .gedit__pen').count() === 0, `${W} ${role}: nothing to edit`);
      } else ok(true, `${W} ${role}: no applications to open`);
      ok(errs.length === 0, `${W} ${role}: no page errors ${errs.join(' | ')}`);
      await ctx.close();
    }
    // GSP · Finance (view only, edits commission Key details): three tabs
    {
      const { ctx, p, errs } = await open(b, 'gsp-finance', width);
      await nav(p, 'Applications');
      await p.locator('main tbody tr').first().click(); await wait(1500);
      ok((await tabs(p)).includes('Contract details'), `${W} GSP · Finance: Contract details shows`);
      ok(errs.length === 0, `${W} GSP · Finance: no page errors ${errs.join(' | ')}`);
      await ctx.close();
    }
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
