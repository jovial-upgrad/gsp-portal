// GSP · Finance, My work (Jovial, 2 Dec: F44–F48): "Where everything is" on top; commission tasks in queues, unassigned,
// picked up by anyone in the queue; each task worked in its panel (invoices to check, setup to fix, a university's
// message); Commission lines keeps no To do. At 390px the tasks are cards and nothing is wider than the page.
//   GSP_URL=file://…/dist-artifact/gsp-partner-portal.html node tests/e2e/mywork-queues.cjs
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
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
    await nav('My work');
    await p.waitForSelector('.fw-list', { timeout: 60000 }); await wait(600);
    const main = await p.locator('main').innerText();
    // F44: the overview heads My work
    ok(await p.locator('main section.cov').count() === 1 && main.indexOf('Where everything is') < main.indexOf('Tasks'), `${width}px: Where everything is heads My work`);
    // F45: queues, unassigned by default, Pick up
    const chips = await p.locator('.fw-queues .ichip').allInnerTexts();
    ok(chips.some((c) => /Commissions: IP lines/.test(c)) && chips.some((c) => /Commissions: RP lines/.test(c)), `${width}px: a chip per queue (${chips.map((c) => c.replace(/\s+/g, ' ')).join(', ')})`);
    const free0 = await n(/Unassigned/), mine0 = await n(/Assigned to me/);
    ok(free0 > 0 && mine0 === 0, `${width}px: commission tasks start unassigned (${free0} unassigned, ${mine0} mine)`);
    const pick = p.locator('main button', { hasText: /^Pick up/ }).first();
    await pick.dispatchEvent('click'); await wait(600);
    ok((await n(/Unassigned/)) === free0 - 1 && (await n(/Assigned to me/)) === 1, `${width}px: Pick up assigns the task to me`);
    ok(/You/.test(await p.locator('.fw-list').innerText()), `${width}px: the task shows You`);
    // the queue chip narrows the list to that queue
    await p.locator('.fw-queues .ichip', { hasText: /Commissions: RP lines/ }).dispatchEvent('click'); await wait(400);
    const rpOnly = (await p.locator('.fw-list tbody, .fw-list .fw-cards').allInnerTexts()).join(' ');
    ok(!/Commissions: IP lines/.test(rpOnly) && /Commissions: RP lines/.test(rpOnly), `${width}px: a queue chip shows only that queue’s tasks`);
    await p.locator('.fw-queues .ichip', { hasText: /^All my queues/ }).dispatchEvent('click'); await wait(400);
    if (width === 390) {
      ok(await p.locator('.fw-cards .fw-card').count() > 0 && await p.locator('.fw-list table').count() === 0, '390px: tasks are cards');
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
    // F48: a university's message about commission
    const msg = await find(/^Answer .+ about .+’s commission/);
    ok(await msg.count() === 1, `${width}px: a university’s message about commission is a task (T104)`);
    if (await msg.count()) {
      await msg.dispatchEvent('click'); await wait(700);
      const t = await sheet().innerText();
      ok(/semester 2 commission/.test(t) && /What GSP claims from/.test(t), `${width}px: its panel quotes the message and the university’s lines`);
      if (width === 1440) {
        await sheet().getByRole('button', { name: /^Reply in the chat/ }).dispatchEvent('click'); await wait(1500);
        ok(/GSP-23663/.test(await p.locator('main').innerText()), 'Reply in the chat opens the application');
        await nav('My work'); await p.waitForSelector('.fw-list', { timeout: 60000 }); await wait(500);
      } else { await p.keyboard.press('Escape'); await wait(400); }
    }
    // the RP invoice to check: Accept closes the task
    const chk = await find(/^Check .+’s invoice/);
    ok(await chk.count() === 1, `${width}px: an RP invoice to check is a task (T90)`);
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
    const tabs = await p.locator('main [role=tab]').allInnerTexts();
    ok(!tabs.some((t) => /^To do/.test(t.trim())), `${width}px: Commission lines has no To do (${tabs.join('|')})`);
    ok(!errs.length, `${width}px: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
