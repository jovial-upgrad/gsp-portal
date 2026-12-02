// GSP · Finance (Nesil, 6 Nov): GSP · Institution's pages, with RP Ops' partners; Inbox, My work, Students and Course
// search to use; commission to change on applications, recruitment partners and Master Partners; the rest to look at.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/index.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0;
const fails = [];
const ok = (c, m) => (c ? (pass++, console.log('PASS ', m)) : (fails.push(m), console.log('FAIL ', m)));
const EDIT = /^(Add|Edit|Save|Delete|Remove|New (mail|application|announcement|Master)|Import|Upload|Update QS|Assign(\s|$)|Reassign|Mark as completed|Publish|Go live|Pause|Resume|Withdraw|Change|Start application|Send|Reject|Accept|Request|Verify|Link|Unlink|Set (in)?active|Hide|Show again|Make (in)?active)/i;
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); p.setDefaultTimeout(90000);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home');
  await wait(1800);
  const labels = () => p.locator('main button:visible:not(.mbx__folder):not([role=tab]), main label.btn:visible').evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ')));
  const edits = async () => (await labels()).filter((l) => EDIT.test(l));
  // a menu item's click waits until its page is the current one (pages can take seconds to open under load)
  const nav = (label) => {
    const l = p.locator('.shell__side nav button', { hasText: new RegExp(`^${label}$`) }).first();
    return { count: () => l.count(), click: async () => { await l.click(); await p.waitForFunction((lab) => [...document.querySelectorAll('.shell__side nav button[aria-current=page]')].some((x) => x.textContent.trim().startsWith(lab)), label, { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(800); } };
  };
  const tab = (name) => p.locator('main [role=tab]', { hasText: new RegExp(`^${name}`) }).first();
  const tabNames = async () => (await p.locator('main [role=tab]').allInnerTexts()).map((x) => x.trim().split('\n')[0].replace(/\s*\d+$/, ''));

  const menu = (await p.locator('.shell__side nav button').allInnerTexts()).map((x) => x.trim());
  ok(menu.join('|') === 'Home|Inbox|My work|Students|Applications|Course search|Recruitment partners|Master Partners|Institution partners|Universities|Courses|Commission lines|Setup', 'menu (Commission lines and Setup): ' + menu.join(', '));
  ok((await p.locator('.shell__brand').innerText()).replace(/\s+/g, ' ').includes('GSP Finance'), 'GSP Finance beside the logo');
  ok((await p.locator('.shell__sidefoot').innerText()).includes('Rhythm Jain'), 'signed in as Rhythm Jain, GSP · Finance');

  // to use
  await nav('Inbox').click(); await wait(800);
  ok((await p.getByRole('button', { name: 'New mail' }).count()) === 1, 'Inbox: New mail (edit access)');
  ok((await p.locator('.iviewonly--page').count()) === 0, 'Inbox: no view-only line');
  await nav('My work').click(); await wait(800);
  ok((await p.locator('.iw-tab tbody tr').count()) >= 1, 'My work: Rhythm’s Finance tasks (from the rules)');
  // 2 Dec (F45): commission tasks land unassigned; anyone in the queue picks one up
  ok((await p.getByRole('button', { name: /^Pick up/ }).count()) >= 1, 'My work: Pick up (edit access)');
  await nav('Students').click(); await wait(800);
  ok((await p.getByRole('button', { name: 'Add student' }).count()) >= 1, 'Students: Add student (edit access)');
  await p.locator('main tr.srow').first().click(); await wait(800);
  ok((await p.getByRole('button', { name: /^(Edit|Save)/ }).count()) >= 1, 'Student record: Edit or Save (edit access)');
  await tab('Documents').click(); await wait(500);
  const docEdits = (await labels()).filter((l) => /^(Upload|Remove|Replace)/.test(l));
  ok(docEdits.length === 0, 'Student record › Documents: view only' + (docEdits.length ? ' (found ' + docEdits.join(', ') + ')' : ''));
  await nav('Course search').click(); await wait(800);
  await (await p.fill('#fc-q', 'mba uk'), await p.press('#fc-q', 'Enter')); await wait(1200);
  ok((await p.locator('main').getByRole('button', { name: /^Apply/ }).count()) > 0, 'Course search: results with Apply');
  ok(!(await p.locator('main').innerText()).includes('Base commission'), 'Course search: no commission');
  ok((await p.locator('#fc-view').count()) === 0, 'Course search: no Student view switch (no commission to hide)');

  // applications: view, with Commission to change
  await nav('Applications').click(); await wait(800);
  ok((await edits()).length === 0, 'Applications: view only ' + (await edits()).join(', '));
  await p.locator('main .arow, main tbody tr').first().click(); await wait(900);
  // QA round 3 (2 Dec, R211): Mail shows the mail Finance linked from its Inbox
  ok([...(await tabNames())].sort().join('|') === 'Commission|Documents|Logs|Mail', 'Application: Mail (linked mail, QA round 3), Commission, Documents (view and download, 18 Nov) and Logs (' + (await tabNames()).join(', ') + ')');
  // Jovial, 18 Nov: Finance edits Key details (fee, scholarship, census dates, campus): commission depends on them
  // E32 (Jovial, 2 Dec): Add lines on the application's Commission tab, for what the rules don't make
  const appEdits = (await edits()).filter((l) => !/^Edit the commission$/.test(l) && !/^Edit$/.test(l) && !/^Add the /.test(l) && !/^Add lines$/.test(l));
  ok(appEdits.length === 0, 'Application: Key details and commission to change, nothing else' + (appEdits.length ? ' (found ' + appEdits.join(', ') + ')' : ''));
  // 18 Nov (R173): the Commission tab's lines are checked in app-lines.cjs; the old Edit the commission sheet is gone

  // recruitment partners: view, Commission to change
  await nav('Recruitment partners').click(); await wait(800);
  ok((await edits()).length === 0, 'Recruitment partners: view only ' + (await edits()).join(', '));
  await p.locator('main tbody tr, main .irow__open').first().click(); await wait(800);
  ok((await tabNames()).includes('Commission'), 'Recruitment partner: a Commission tab');
  for (const t of await tabNames()) {
    if (t === 'Commission') continue;
    await tab(t).click(); await wait(350);
    const e = await edits();
    ok(e.length === 0, `Recruitment partner › ${t}: view only${e.length ? ' (found ' + e.join(', ') + ')' : ''}`);
  }
  // round 3 (README › Commission tabs): the RP's Commission tab reads its record; Finance changes it in Setup
  await tab('Commission').click(); await wait(400);
  const setupBtn = p.locator('main [role=tabpanel]').getByRole('button', { name: /^(Edit in Setup|Add RP record)$/ }).first();
  ok((await setupBtn.count()) === 1, 'Recruitment partner › Commission: Edit in Setup (or Add RP record)');
  await setupBtn.click(); await p.waitForSelector('[role=dialog]', { timeout: 30000 }).catch(() => {}); await wait(600);
  ok((await p.locator('.shell__side nav button[aria-current=page]').innerText()).trim() === 'Setup' && (await p.locator('[role=dialog]').count()) === 1, 'Recruitment partner › Commission: opens Setup with the RP’s record form');
  await p.keyboard.press('Escape'); await wait(400);
  await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((e) => /^(Discard|Leave)/.test(e.textContent.trim())); x && x.click(); }); await wait(300);

  // Master Partners: view, Commission to change
  await nav('Master Partners').click(); await wait(800);
  ok((await edits()).length === 0, 'Master Partners: view only ' + (await edits()).join(', '));
  await p.locator('main tbody tr, main .irow__open').first().click(); await wait(800);
  for (const t of await tabNames()) {
    await tab(t).click(); await wait(350);
    const e = await edits();
    // Jovial, 2 Dec: one source for an MP's terms, Finance's Setup › Master partner terms; the tab reads them
    if (t === 'Commission') ok(e.length === 0 && (await p.locator('main').innerText()).includes('Share of what GSP earns'), 'Master Partner › Commission: its terms, read only (changed in Setup)');
    else ok(e.length === 0, `Master Partner › ${t}: view only${e.length ? ' (found ' + e.join(', ') + ')' : ''}`);
  }

  // institution partners, universities, courses: view
  // Finance, 2 Dec: every university tab to look at (Scholarships, Territory, Submission and contacts too)
  for (const [page, shown] of [['Institution partners', []], ['Universities', ['Scholarships', 'Territory', 'Submission and contacts']], ['Courses', []]]) {
    await nav(page).click(); await wait(800);
    ok((await edits()).length === 0, `${page}: view only ${(await edits()).join(', ')}`);
    await p.locator('main .irow__open').first().click(); await wait(800);
    const names = await tabNames();
    if (shown.length) ok(shown.every((h) => names.some((n) => n.startsWith(h))), `${page} record: ${shown.join(', ')} to look at (${names.join(', ')})`);
    for (const t of names) {
      await tab(t).click(); await wait(300);
      // README › Commission tabs: Finance's way from a Commission tab to change the terms is Edit in Setup
      const e = (await edits()).filter((l) => !(t === 'Commission' && /^Edit in Setup$/.test(l)));
      ok(e.length === 0, `${page} › ${t}: view only${t === 'Commission' ? ' (Edit in Setup aside)' : ''}${e.length ? ' (found ' + e.join(', ') + ')' : ''}`);
    }
    if (page === 'Universities') {
      await tab('Overview').click(); await wait(300);
      ok(!(await p.locator('main').innerText()).includes('QS world ranking'), 'University: no QS ranking');
    }
  }
  await nav('Universities').click(); await wait(600);
  ok((await p.getByRole('button', { name: 'Update QS ranking' }).count()) === 0, 'Universities: no Update QS ranking');
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(`${pass} passed, ${fails.length} failed`);
  process.exit(fails.length ? 1 : 0);
})();
