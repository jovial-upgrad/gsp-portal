// Jovial, 14 Dec (final list), GSP · Admin: the sidebar's order, Commissions › Setup / Commission overview / Commission
// lines, Currency Exchange's Add currency, Logs with exports only, a university's territory and submission as dropdowns
// (StudyLink's address fixed), and a course's Academic with Board as free text, no Backlogs, a bigger note.
const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-admin'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('i', '1'); } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 90000 }); await wait(1500);
  const go = async (g, item) => { await p.locator('.pnav__group', { hasText: g }).click(); await wait(300); await p.locator('.pfly__item', { hasText: new RegExp('^\\s*' + item + '\\s*$') }).first().click(); await wait(900); };
  const side = (await p.locator('.shell__side .pnav > li .pnav__label').allInnerTexts()).map((x) => x.trim());
  const want = ['Home', 'My work', 'User Modules', 'Partners', 'Inbox', 'Dashboards', 'Commissions', 'User Roles', 'Work', 'Recruitment', 'Course Configuration', 'Application Configuration', 'Other Configurations'];
  ok(side.join('|') === want.join('|'), `sidebar order: ${side.join(', ')}`);
  await p.locator('.pnav__group', { hasText: 'Commissions' }).click(); await wait(300);
  const comm = (await p.locator('.pfly__item').allInnerTexts()).map((x) => x.trim());
  ok(comm.join('|') === 'Setup|Commission overview|Commission lines', `Commissions: ${comm.join(', ')}`);
  await p.locator('.pfly__item', { hasText: 'Commission overview' }).click(); await wait(1500);
  ok((await p.locator('main').innerText()).length > 200 && !errs.length, 'Commission overview opens');
  // currency
  await go('Course Configuration', 'Currency Exchange');
  const before = await p.locator('.fx__tab tbody tr').count();
  await p.getByRole('button', { name: /^Edit/ }).first().click(); await wait(300);
  await p.getByRole('button', { name: 'Add currency' }).click(); await wait(400);
  // 15 Dec: the currency is picked from the world's currencies (code and name together)
  ok(!(await p.locator('#fx-new-name').count()), 'Add currency: no typed name');
  await p.fill('#fx-new-code', 'Singapore'); await wait(300); await p.locator('[role=option]', { hasText: 'SGD' }).first().click(); await wait(200);
  await p.fill('#fx-new-aud', '1.13');
  await p.locator('[role=dialog]').getByRole('button', { name: 'Add', exact: true }).click(); await wait(400);
  await p.getByRole('button', { name: /^Save/ }).first().click(); await wait(600);
  const rows = await p.locator('.fx__tab tbody tr').allInnerTexts();
  ok(rows.length === before + 1 && rows.some((r) => /SGD[\s\S]*Singapore dollar[\s\S]*1\.13/i.test(r)), `Add currency: SGD saved (${rows.length} rows)`);
  ok(!(await p.locator('select').filter({ hasText: /week/i }).count()), 'Currency: no week dropdown');
  // logs
  await go('Other Configurations', 'Logs');
  const kinds = await p.locator('main tbody tr').allInnerTexts();
  ok(kinds.length > 0 && !kinds.some((r) => /Currency exchange/.test(r) && /Added SGD/.test(r)), `Logs: exports only (${kinds.length} rows; the currency change isn't one)`);
  // university
  await go('Partners', 'Universities');
  await p.locator('main tbody tr').first().click(); await wait(1500);
  const tabNames = await p.locator('[role=tab]').allInnerTexts();
  const sub = tabNames.find((t) => /Submission/.test(t));
  if (sub) { await p.locator('[role=tab]', { hasText: 'Submission' }).first().click(); await wait(700); }
  const ch = p.locator('#ius-channel');
  ok(await ch.count() === 1 && (await ch.evaluate((e) => e.tagName)) === 'SELECT', 'How applications are sent: a dropdown');
  if (await ch.count()) {
    await ch.selectOption('StudyLink'); await wait(300);
    const link = p.locator('#ius-link');
    ok((await link.inputValue()) === 'studylink.com' && (await link.isDisabled()), 'StudyLink: its address filled in, not editable');
  }
  const terrTab = p.locator('[role=tab]', { hasText: /Territory/ });
  if (await terrTab.count()) { await terrTab.first().click(); await wait(700); }
  const edit = p.locator('#iu-territory button, section:has(h2:text("Territory")) button').filter({ hasText: /^Edit/ });
  if (await edit.count()) { await edit.first().click(); await wait(400); }
  const mode = p.locator('select[id^="iut-mode-"]');
  ok(await mode.count() === 1, `Which countries can apply: a dropdown (${await mode.locator('option').allInnerTexts().then((x) => x.join(' / ')).catch(() => '')})`);
  // course
  await go('Partners', 'Courses');
  await p.locator('main tbody tr').first().click(); await wait(1500);
  const ac = p.locator('[role=tab]', { hasText: 'Academic' });
  if (await ac.count()) { await ac.first().click(); await wait(600); }
  const t = await p.locator('#ic-academic').innerText();
  // 14 Dec (late): Backlogs allowed on the base criteria (optional), none on the regional rules
  const heads = (await p.locator('main thead th').allInnerTexts()).join('|'); const t2 = await p.locator('main').innerText();
  ok(/Backlogs allowed in it/.test(t2) && !/Backlogs/.test(heads), `Course Academic: backlogs on the base criteria only (${heads}) ${t.slice(0, 400).replace(/\s+/g, ' ')}`);
  await p.getByRole('button', { name: 'Edit academic' }).first().click(); await wait(400);
  const addRow = p.getByRole('button', { name: 'Add a row' }).first();
  await addRow.click(); await wait(300);
  const board = p.locator('input[aria-label^="Board, rule"]').last();
  ok(await board.isVisible(), 'Course Academic: Board is free text on any rule');
  const note = p.locator('textarea[aria-label^="Note, rule"]').last();
  const h = await note.evaluate((e) => e.getBoundingClientRect().height);
  ok(h >= 70, `Course Academic: the note is a bigger box (${Math.round(h)}px)`);
  ok(errs.length === 0, `no page errors (${errs.join('; ')})`);
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
