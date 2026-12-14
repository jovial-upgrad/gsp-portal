// GSP · Finance, My work (Jovial, 2 Dec: F44–F48; 3 Dec: R225–R227): "Where everything is" on top; commission tasks in
// queues, unassigned, each one's Assigned to a dropdown of its queue's people that anyone in the queue sets; a queue filter; each task worked in its panel (invoices to check, setup to fix, a university's
// message); Commission lines keeps no To do. At 390px the tasks are cards and nothing is wider than the page.
//   GSP_URL=file://…/dist-artifact/gsp-partner-portal.html node tests/e2e/mywork-queues.cjs
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// 14 Dec (Nesil's My work): a row's Reassign (or Assign) link opens a window; pick a person there and confirm
const reassignIn = async (p, scope, name) => {
  await scope.locator('button.wka-re').first().click(); await new Promise((r) => setTimeout(r, 400));
  const dlg = p.locator('[role=dialog]:visible', { hasText: /(Reassign|Assign) task/ }).last();
  const box = dlg.getByRole('combobox').first();
  await box.focus(); await box.fill(''); await new Promise((r) => setTimeout(r, 300));
  const people = await p.locator('[role=listbox] [role=option]').allInnerTexts();
  await box.type(name === 'Me' ? '(you)' : name); await new Promise((r) => setTimeout(r, 300));
  const opt = p.locator('[role=listbox] [role=option]', { hasText: name === 'Me' ? '(you)' : name }).first();
  await opt.click({ force: true }); await new Promise((r) => setTimeout(r, 200));
  await dlg.getByRole('button', { name: /^(Reassign|Assign)$/ }).click(); await new Promise((r) => setTimeout(r, 600));
  return people;
};

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  for (const width of [1440, 390]) {
    const ctx = await b.newContext({ viewport: { width, height: width > 500 ? 1000 : 844 } });
    await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(URL + '#home');
    await p.waitForSelector('button.pnav__item', { timeout: 240000, state: 'attached' }); await wait(1000);
    const nav = async (n) => { await p.evaluate((n) => { const x = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === n); x && x.click(); }, n); await wait(1000); };
    const n = async (re) => Number(((await p.locator('.fw-tile', { hasText: re }).locator('.fw-tile__n').innerText()) || '0').replace(/,/g, ''));
    // a task by its title, on whichever page it's on (dispatched: the prototype's bar sits over the page's foot)
    const find = async (re) => {
      const one = p.locator('[aria-label="Page 1"]'); if (await one.count()) { await one.dispatchEvent('click'); await wait(300); }
      const x = p.locator('main .iw-open', { hasText: re });
      for (let i = 0; i < 20 && !(await x.count()); i++) {
        const nx = p.locator('[aria-label="Next page"]');
        if (!(await nx.count()) || (await nx.isDisabled())) break;
        await nx.dispatchEvent('click'); await wait(300);
      }
      return x.first();
    };
    const sheet = () => p.getByRole('dialog').last();
    // 3 Dec: the assignee dropdown and the queue filter are GSP's dropdown: open it, pick a choice by its name
    const pickIn = async (btn, name) => { await btn.dispatchEvent('click'); await wait(300); await p.locator('[role=listbox] [role=option]').filter({ has: p.locator('.cbx__name', { hasText: new RegExp(`^${name}$`) }) }).first().dispatchEvent('click'); await wait(500); };
    await nav('My work');
    await p.waitForSelector('.fw-list', { timeout: 60000 }); await wait(600);
    const main = await p.locator('main').innerText();
    // F44: the overview heads My work
    ok(await p.locator('main section.cov').count() === 1 && main.indexOf('Where everything is') < main.indexOf('Tasks'), `${width}px: Where everything is heads My work`);
    // F45 and 3 Dec (R226): a queue filter, All my queues and each queue Rhythm is in
    await p.locator('#fw-queue').dispatchEvent('click'); await wait(300);
    const qopts = await p.locator('[role=listbox] [role=option] .cbx__name').allInnerTexts();
    await p.locator('#fw-queue').dispatchEvent('click'); await wait(200);
    ok(qopts[0] === 'All my queues' && qopts.includes('Commissions: IP lines') && qopts.includes('Commissions: RP lines') && !(await p.locator('.fw-queues').count()), `${width}px: a queue filter, no chips (${qopts.join(', ')})`);
    const free0 = await n(/Unassigned/), mine0 = await n(/Assigned to me/);
    ok(free0 > 0 && mine0 === 0, `${width}px: commission tasks start unassigned (${free0} unassigned, ${mine0} mine)`);
    // 3 Dec (R225): no Pick up; the task's Assigned to is a dropdown: Unassigned, Me, then the queue's people
    ok(!(await p.locator('main button', { hasText: /^Pick up/ }).count()), `${width}px: no Pick up`);
    const scope = p.locator('main .fw-list');
    const people = await reassignIn(p, scope, 'Me');
    ok(people[0] === 'Unassigned' && people.some((x) => /Suman Verma/.test(x)) && people.length >= 3, `${width}px: the Assign window lists Unassigned, then the queue (${people.join(', ')})`);
    ok((await n(/Unassigned/)) === free0 - 1 && (await n(/Assigned to me/)) === 1, `${width}px: setting it to Me assigns the task to me`);
    ok(/Assigned to you/.test(await p.locator('.toast').last().innerText().catch(() => '')), `${width}px: a toast says who it went to`);
    // a member who isn't the lead passes it to someone else in the queue
    await reassignIn(p, p.locator('main .fw-list tbody tr, main .fw-list .wkc', { hasText: /Reassign/ }).first(), 'Suman Verma');
    ok((await n(/Assigned to me/)) === 0 && /Assigned to Suman Verma/.test(await p.locator('.toast').last().innerText().catch(() => '')), `${width}px: Rhythm (not the lead) reassigns to anyone in the queue`);
    // the queue filter narrows the list to that queue
    await pickIn(p.locator('#fw-queue'), 'Commissions: RP lines');
    const rpOnly = (await p.locator('.fw-list tbody, .fw-list .wkc-list').allInnerTexts()).join(' ');
    ok(!/Commissions: IP lines/.test(rpOnly) && /Commissions: RP lines/.test(rpOnly), `${width}px: the queue filter shows only that queue’s tasks`);
    await pickIn(p.locator('#fw-queue'), 'All my queues');
    if (width === 390) {
      ok(await p.locator('.wkc-list .wkc').count() > 0 && await p.locator('.fw-list table').count() === 0 && await p.locator('.wkc .wka-re').count() > 0, '390px: tasks are cards, each with Assign or Reassign');
      ok(!(await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1)), '390px: nothing wider than the page');
    }
    // F47: a setup problem is a task, its panel lists what it holds
    const fix = await find(/commission setup: contract ended/);
    ok(await fix.count() === 1, `${width}px: a contract that ended is a setup task (T88)`);
    if (await fix.count()) {
      await fix.dispatchEvent('click'); await wait(700);
      const t = await sheet().innerText();
      ok(/Held by the setup/.test(t) && /Contract ended · held/.test(t) && /Closes when/.test(t), `${width}px: its panel lists the held applications and what closes it`);
      ok(await sheet().getByRole('button', { name: /IP’s agreement/ }).count() === 1, `${width}px: and opens the IP’s agreement`);
      await p.keyboard.press('Escape'); await wait(400);
    }
    // 3 Dec (R227): a university's chat message about commission is a notification (N28), not a task (T104 is off)
    {
      const one = p.locator('[aria-label="Page 1"]'); if (await one.count()) { await one.dispatchEvent('click'); await wait(300); }
      const msg = await find(/^Answer .+ about .+’s commission/);
      ok(await msg.count() === 0, `${width}px: no task for a university’s message about commission (T104 off)`);
      await p.locator('button[aria-label^="Notifications"]:visible').first().click(); await wait(800);
      const note = p.locator('.inote', { hasText: /wrote about commission/ }).first();
      ok(await note.count() === 1, `${width}px: the bell says the university wrote about commission (N28)`);
      if (width === 1440 && (await note.count())) {
        await note.click(); await wait(1500);
        ok(/GSP-23663/.test(await p.locator('main').innerText()), 'the notification opens the application');
        await nav('My work'); await p.waitForSelector('.fw-list', { timeout: 60000 }); await wait(500);
      } else { await p.keyboard.press('Escape'); await wait(400); }
    }
    // QA round 3 (S6): T95, T99 and T100 open panels with what they're about and the way to work them
    for (const [re, want, action, label] of [
      [/^Escalated: /, /Why it was escalated/, /Open in Commission lines/, 'T95 escalated invoice'],
      [/^Set GST and invoicing details for /, /GST on GSP’s invoices/, /terms in Setup/, 'T99 GST and invoicing'],
      [/^Check .+’s agreement covers /, /Universities under /, /partner’s agreement/, 'T100 IP agreement'],
    ]) {
      const one = p.locator('[aria-label="Page 1"]'); if (await one.count()) { await one.dispatchEvent('click'); await wait(300); }
      const x = await find(re);
      ok(await x.count() === 1, `${width}px: ${label}: its title opens it`);
      if (!(await x.count())) continue;
      await x.dispatchEvent('click'); await wait(800);
      const t = await sheet().innerText();
      ok(want.test(t) && /Closes when/.test(t) && (await sheet().getByRole('button', { name: action }).count()) === 1, `${width}px: ${label}: its panel shows what it’s about, what closes it and its action`);
      await p.keyboard.press('Escape'); await wait(400);
    }
    // 3 Dec (R225): no Assign or Reassign in the ⋯ menu: the dropdown is the one way, for everyone in the queue
    {
      const one = p.locator('[aria-label="Page 1"]'); if (await one.count()) { await one.dispatchEvent('click'); await wait(300); }
      const menus = p.locator('main button[aria-label^="More for"]');
      let assign = 0;
      for (let i = 0; i < Math.min(await menus.count(), 4); i++) {
        await menus.nth(i).dispatchEvent('click'); await wait(300);
        assign += await p.locator('[role="menuitem"]', { hasText: /Assign|Reassign/ }).count();
        await p.keyboard.press('Escape'); await wait(200);
      }
      ok(assign === 0 && (await p.locator('main .wka-re').count()) > 0, `${width}px: Assign or Reassign on the row, not in a menu`);
    }
    // QA round 3 (B7): no task reads "0 working hours" or a due date in the past while On track
    {
      const txt = (await p.locator('.fw-list').innerText()).replace(/\s+/g, ' ');
      ok(!/\b0 working hours|Due in /.test(txt), `${width}px: no "Due in 0 working hours"`);
    }
    // the RP invoice to check: Accept closes the task
    const chk = await find(/^Check .+’s invoice/);
    ok(await chk.count() === 1, `${width}px: an RP invoice to check is a task (T90)`);
    // QA round 3 (S9): the invoice's line IDs open the line window
    if (width === 390 && (await chk.count())) {
      await chk.dispatchEvent('click'); await wait(700);
      const link = sheet().locator('a.wl-line').first();
      ok(await sheet().locator('a.wl-line').count() > 0 && /#line\//.test((await link.getAttribute('href')) || ''), '390px: the invoice’s line IDs are #line links');
      const id = (await link.innerText()).replace(/\(open the line\)/, '').trim();
      await link.click(); await wait(2000);
      ok(new RegExp(id).test(await p.getByRole('dialog').last().innerText().catch(() => '')), `390px: a line ID opens that line’s window (${id})`);
      // QA r3b (N2): the window opens over My work, and closing it goes back to the task's panel
      ok((await p.locator('.fw-list').count()) > 0, '390px N2: the line window opens over My work (the page stays)');
      await p.keyboard.press('Escape'); await wait(800);
      ok(/^Check .+’s invoice/.test((await sheet().innerText().catch(() => '')).trim()) && (await p.locator('.lw').count()) === 0, '390px N2: closing the line window goes back to the task’s panel');
      await p.keyboard.press('Escape'); await wait(500);
      if (!(await p.locator('.fw-list').count())) { await nav('My work'); await p.waitForSelector('.fw-list', { timeout: 60000 }); await wait(500); }
    }
    if (width === 1440 && (await chk.count())) {
      const title = (await chk.innerText()).trim();
      await chk.dispatchEvent('click'); await wait(700);
      await sheet().getByRole('button', { name: /^Accept/ }).first().dispatchEvent('click'); await wait(600);
      const conf = p.getByRole('alertdialog');
      if (await conf.count()) { await conf.getByRole('button', { name: /^Accept/ }).dispatchEvent('click'); await wait(800); }
      await p.keyboard.press('Escape'); await wait(500);
      const again = await find(new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`));
      ok(await again.count() === 0, 'accepting the invoice closes its task');
    }
    // F44: Commission lines keeps no To do
    await nav(width < 700 ? 'Lines' : 'Commission lines');
    const tabs = await p.locator('main [role=tab]:not(.akeys__tabs *)').allInnerTexts();
    ok(!tabs.some((t) => /^To do/.test(t.trim())), `${width}px: Commission lines has no To do (${tabs.join('|')})`);
    // QA round 3 (S13): Home is Finance's: its queues, what to do first, and where the money is
    await nav('Home'); await wait(800);
    const home = await p.locator('main').innerText();
    ok(/waiting on Finance/.test(home) && /Your queues/.test(home) && /Commissions: IP lines/.test(home) && /Where everything is/.test(home) && !/Institution Team/.test(home), `${width}px: Home is Finance’s own`);
    await p.locator('main .ovn-home .itile', { hasText: 'Unassigned' }).dispatchEvent('click'); await wait(1000);
    ok(await p.locator('.fw-list').count() === 1 && (await p.locator('.iw-views .ichip[aria-pressed="true"]').innerText()).startsWith('Unassigned'), `${width}px: a Home tile opens My work on its view`);
    if (width === 390) {
      // QA round 3 (S14): every menu item is reachable on a phone: four tabs and More
      const tabs = (await p.locator('.tabbar .tab__label').allInnerTexts()).map((x) => x.split(':')[0].trim());
      await p.locator('.tabbar button', { hasText: 'More' }).click(); await wait(700);
      const more = (await p.getByRole('dialog').last().locator('.tmore__label').allInnerTexts()).map((x) => x.trim());
      const menu = (await p.locator('.pnav__label').allInnerTexts()).map((x) => x.trim());
      const shorts = { Home: 'Home', Inbox: 'Inbox', 'My work': 'My work', 'Commission lines': 'Lines' };
      const missing = menu.filter((m) => !more.includes(m) && !tabs.includes(shorts[m] ?? m));
      ok(tabs.length === 5 && tabs[4] === 'More' && missing.length === 0, `390px: every menu item is a tab or in More (missing: ${missing.join(', ') || 'none'})`);
      await p.getByRole('dialog').last().locator('button', { hasText: 'Universities' }).click(); await wait(1200);
      ok(/Universities/.test(await p.locator('main h1').first().innerText()) && (await p.locator('.tabbar button', { hasText: 'More' }).getAttribute('aria-current')) === 'page', '390px: More opens the page and stays lit');
      await p.locator('.topend__me').click(); await wait(800);
      const acc = await p.locator('main').innerText();
      ok(/access to GSP · Finance/.test(acc) && !/Institution Team/.test(acc), '390px: Account names GSP · Finance');
    }
    ok(!errs.length, `${width}px: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
