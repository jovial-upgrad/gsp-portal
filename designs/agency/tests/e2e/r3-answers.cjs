// Jovial's answers, 3 Dec (R225–R230): every role's My work has the assignee dropdown (Unassigned, Me, the queue's
// people; anyone in the queue sets it), a queue filter and phone cards; Finance's task panel has the dropdown too; a
// university's chat mention notifies (the words in Finance's settings); Admin › Emails keeps the mail categories (add,
// rename, reorder, remove, asking where mails in use go); the chat's Request document reads Admin's request categories.
//   GSP_URL=file://…/dist-artifact/gsp-partner-portal.html node tests/e2e/r3-answers.cjs
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m, x = '') => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m + (c || !x ? '' : `  ${x}`)); };
(async () => {
  const b = await chromium.launch();
  const open = async (role, width) => {
    const ctx = await b.newContext({ viewport: { width, height: width > 500 ? 1000 : 844 } });
    await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
    const p = await ctx.newPage(); p.setDefaultTimeout(60000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(URL + '#home'); await p.waitForSelector('button.pnav__item', { timeout: 240000, state: 'attached' }); await wait(1200);
    const nav = async (n) => { await p.evaluate((n) => { const x = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === n); x && x.click(); }, n); await wait(1200); };
    return { p, ctx, errs, nav };
  };
  const names = (p) => p.locator('[role=listbox] [role=option] .cbx__name').allInnerTexts();
  const pick = async (p, name) => { await p.locator('[role=listbox] [role=option]').filter({ has: p.locator('.cbx__name', { hasText: new RegExp(`^${name}$`) }) }).first().click(); await wait(500); };

  // every role's My work: the queue filter, the assignee dropdown, no Pick up or Assign links, cards on a phone
  const ROLES = [
    ['gsp-finance', 'My work', 'All open'],
    ['gsp-team', 'My work', 'My team'],
    ['institution-partner', 'My work', 'My team'],
    ['rp-ops', 'My work', 'My team'],
    ['gsp-globalops', 'My work', 'My team'],
    ['gsp-instops', 'My work', 'My team'],
    ['gsp-recruitment', 'My work', 'My team'],
    ['gsp-admin', 'My work', 'All work'],
  ];
  for (const width of [1440, 390]) {
    for (const [role, page, view] of ROLES) {
      const { p, ctx, errs, nav } = await open(role, width);
      const T = (m) => `${width}px ${role}: ${m}`;
      await nav(page); await wait(600);
      const chip = p.locator('main .ichip', { hasText: new RegExp(`^\\s*${view}`) }).first();
      if (await chip.count()) { await chip.dispatchEvent('click'); await wait(600); }
      const q = p.locator('main [id$="-queue"].smenu__btn, main [id$="-queue"]').first();
      ok((await q.count()) === 1 && /^All (my )?queues/.test((await q.innerText()).trim()), T('a queue filter: All my queues'), await q.innerText().catch(() => 'none'));
      // 14 Dec (Nesil's): Reassign or Assign links in the rows, the name as text
      const combos = p.locator('main button.wka-re');
      const nc = await combos.count();
      const rows = await p.locator('main tbody tr, main .wkc').count();
      // a queue with no open tasks (Global Admissions today) shows its empty state
      ok(rows === 0 ? /No open tasks|Nothing assigned/.test(await p.locator('main').innerText()) : nc > 0 && nc >= rows - 1, T(`each task has Reassign or Assign (${nc} of ${rows})`));
      ok((await p.locator('main button', { hasText: /^Pick up(\s|$)/ }).count()) === 0, T('no Pick up on a task'));
      if (nc) {
        await combos.first().click(); await wait(400);
        const dlg = p.getByRole('dialog').last();
        ok(/^(Reassign|Assign) task/.test(await dlg.innerText()) && /People in /.test(await dlg.innerText()), T('Reassign opens a window with the queue’s people'));
        await dlg.getByRole('combobox').first().click(); await wait(250);
        const opts = await p.locator('[role=listbox] [role=option]').allInnerTexts();
        ok(opts[0] === 'Unassigned' && opts.length >= 2, T(`the list: Unassigned first (${opts.slice(0, 4).join(', ')}…)`));
        await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await wait(250);
        const go = dlg.getByRole('button', { name: /^(Reassign|Assign)$/ });
        if (await go.isEnabled()) { await go.click(); await wait(600); } else { await dlg.getByRole('button', { name: 'Cancel' }).click(); await wait(300); }
        const toast = await p.locator('.toast').last().innerText().catch(() => '');
        ok(/Assigned to |Unassigned/.test(toast) || !(await go.count()), T(`picked from the keyboard, the toast names who it went to (${toast.split('\n')[0]})`));
      }
      if (width === 390) {
        ok((await p.locator('main table').count()) === 0 && (await p.locator('main .wkc').count()) === rows, T(`tasks are cards (${rows})`));
        ok(!(await p.evaluate(() => [...document.querySelectorAll('main *')].some((e) => e.getBoundingClientRect().right > window.innerWidth + 1))), T('nothing in My work wider than the page'));
      }
      ok(!errs.length, T('no page errors'), errs.join(' | '));
      await ctx.close();
    }
  }

  // Finance: the task's panel has the dropdown; Anna Ocampo is in Commissions: IP lines; the chat words are a setting
  {
    const { p, ctx, errs, nav } = await open('gsp-finance', 1440);
    await nav('My work'); await p.waitForSelector('.fw-list'); await wait(600);
    await p.locator('#fw-queue').dispatchEvent('click'); await wait(300); await pick(p, 'Commissions: IP lines');
    await p.locator('main .iw-open').first().dispatchEvent('click'); await wait(800);
    const sh = p.getByRole('dialog').last();
    const who = sh.getByRole('combobox', { name: /^Assigned to, / });
    ok((await who.count()) === 1, 'Finance: the task’s panel has the assignee dropdown');
    await who.dispatchEvent('click'); await wait(300);
    const opts = await names(p);
    ok(opts.includes('Anna Ocampo') && !opts.includes('Anna'), `Finance: Anna is Anna Ocampo (${opts.join(', ')})`);
    await pick(p, 'Anna Ocampo');
    ok(/Anna Ocampo/.test(await sh.innerText()) && /Assigned to Anna Ocampo/.test(await p.locator('.toast').last().innerText()), 'Finance: the panel passes the task to Anna Ocampo');
    await p.keyboard.press('Escape'); await wait(500);
    await nav('Setup'); await wait(800);
    await p.getByRole('tab', { name: /^Settings/ }).click(); await wait(600);
    ok(!/chat message|Reminders/.test(await p.locator('main').innerText()), 'Finance: Setup › Settings has no chat message notification or reminders (Jovial, 10 Dec)');
    ok(!errs.length, 'Finance: no page errors', errs.join(' | '));
    await ctx.close();
  }

  // Admin: Request categories reach the chat's Request document; Emails › Mail Categories
  {
    const { p, ctx, errs, nav } = await open('gsp-admin', 1440);
    const go = async (g, item) => { await p.locator('.pnav__group', { hasText: g }).click(); await wait(300); await p.locator('.pfly__item', { hasText: new RegExp('^\\s*' + item + '\\s*$') }).first().click(); await wait(800); };
    await go('Application Configuration', 'Document Configuration');
    await p.getByRole('button', { name: 'Edit', exact: true }).first().click(); await wait(300);
    await p.locator('#rc-new').fill('Proof of address'); await p.getByRole('button', { name: 'Add Category' }).click(); await wait(200);
    await p.getByRole('button', { name: 'Save Changes' }).first().click(); await wait(600);
    await go('User Modules', 'Applications');
    await p.locator('main tbody tr').first().click(); await wait(1500);
    const chatTab = p.getByRole('tab', { name: /^Chat/ }); if (await chatTab.count()) { await chatTab.click(); await wait(500); }
    await p.getByRole('button', { name: /^Request document/ }).first().click(); await wait(600);
    let types = [];
    if (await p.locator('#greq-type-0').count()) { await p.locator('#greq-type-0').click(); await wait(300); types = await names(p); await p.keyboard.press('Escape'); }
    else types = (await p.locator('#greq-cat option').allInnerTexts()).map((x) => x.trim());
    ok(types.includes('Proof of address') && types.includes('Bank statement') && types.some((x) => /^Other/.test(x)), `Request document lists Admin’s request categories, a new one too (${types.slice(0, 9).join(', ')}…)`);
    await p.keyboard.press('Escape'); await wait(300);

    // a mail in Admin's own Inbox gets a category, so one is in use
    await nav('Inbox'); await wait(800);
    await p.locator('.mbx__row').first().click(); await wait(600);
    await p.locator('.mbx__topic .smenu__btn').first().click(); await wait(300); await pick(p, 'Visa');
    await go('User Roles', 'Emails');
    const panel = p.locator('.cfg__panel', { hasText: 'Mail Categories' });
    ok(await panel.count() === 1, 'Emails: a Mail Categories panel');
    const rowsOf = async () => (await panel.locator('.cfg__topic .cfg__topic-name .cfg__strong').allInnerTexts()).map((x) => x.trim());
    const before = await rowsOf();
    ok(before.includes('Visa') && /1 mail/.test(await panel.locator('.cfg__topic', { hasText: 'Visa' }).innerText()), `Emails: the categories, Visa carried by 1 mail (${before.join(', ')})`);
    // add
    await panel.getByRole('button', { name: 'Add Category' }).click(); await wait(400);
    await p.locator('#mc-name').fill('Scholarship');
    await p.getByRole('dialog').last().getByRole('button', { name: 'Add Category' }).click(); await wait(500);
    const added = await rowsOf();
    ok(added[added.length - 1] === 'Scholarship' && !/From Outlook|Portal|words/i.test(await panel.innerText()), 'Emails: a category added, last; no Outlook source and no suggestion words (14 Dec)');
    // reorder
    await p.getByRole('button', { name: 'Move Scholarship up' }).click(); await wait(400);
    const moved = await rowsOf();
    ok(moved[moved.length - 2] === 'Scholarship', 'Emails: moved up one place');
    ok(await p.evaluate(() => document.activeElement?.getAttribute('aria-label')) === 'Move Scholarship up', 'Emails: the arrow keeps the focus, to move it again');
    // rename
    await p.getByRole('button', { name: 'More for Scholarship' }).click(); await wait(300);
    await p.getByRole('menuitem', { name: /Rename/ }).click(); await wait(400);
    await p.locator('#mc-name').fill('Scholarships'); await p.getByRole('dialog').last().getByRole('button', { name: 'Save Changes' }).click(); await wait(500);
    ok((await rowsOf()).includes('Scholarships'), 'Emails: renamed');
    // remove one not in use: asked simply
    await p.getByRole('button', { name: 'More for Scholarships' }).click(); await wait(300);
    await p.getByRole('menuitem', { name: 'Remove Category' }).click(); await wait(400);
    ok(/No mail carries it/.test(await p.locator('[role=alertdialog], .confirm').last().innerText()), 'Emails: removing one not in use asks first');
    await p.locator('[role=alertdialog], .confirm').last().getByRole('button', { name: 'Remove Category' }).click(); await wait(500);
    ok(!(await rowsOf()).includes('Scholarships'), 'Emails: removed');
    // remove one in use: what happens to its mails
    await p.getByRole('button', { name: 'More for Visa' }).click(); await wait(300);
    await p.getByRole('menuitem', { name: 'Remove Category' }).click(); await wait(500);
    const sh = p.getByRole('dialog').last();
    ok(/1 mail carries it/.test(await sh.innerText()) && /Move them to another category/.test(await sh.innerText()) && /Leave them without a category/.test(await sh.innerText()), 'Emails: removing one in use asks where its mails go');
    await sh.getByRole('button', { name: 'Remove Category' }).click(); await wait(300);
    ok(/Choose the category they move to/.test(await sh.innerText()), 'Emails: …moving needs a category');
    await p.locator('#mc-to-field').click(); await wait(300); await pick(p, 'COE');
    await sh.getByRole('button', { name: 'Remove Category' }).click(); await wait(600);
    ok(!(await rowsOf()).includes('Visa') && /1 mail/.test(await panel.locator('.cfg__topic', { hasText: 'COE' }).innerText()), 'Emails: Visa removed, its mail moved to COE');
    ok(/Mail categories: removed Visa; its 1 mail moved to COE/.test(await p.locator('.cfg__history').innerText().catch(() => '')) || (await p.locator('.cfg__history summary').innerText()).match(/Logs \((\d+)\)/)?.[1] > 0, 'Emails: logged');
    await nav('Inbox'); await wait(800);
    await p.locator('.mbx__row').first().click(); await wait(500);
    ok(/COE/.test(await p.locator('.mbx__topic').first().innerText()), 'Inbox: the mail now reads COE');
    ok(!errs.length, 'Admin: no page errors', errs.join(' | '));
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
