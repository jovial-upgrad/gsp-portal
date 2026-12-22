// GSP · Admin › Work (Jovial, 9 Nov, the PRD's "Queues and My work"; REVIEW.md › Admin): Task Rules. Queues and
// Working Days have no page in Phase 1 (Jovial, 22 Dec, R900): seeded settings the rules and SLAs still use. Then
// Admin's My Work, whose every task comes from a task rule at run time.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/index.html')).href;
let pass = 0, fail = 0;
const ok = (l, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${l}${x ? '  ' + x : ''}`); };
const wait = (p, ms = 400) => p.waitForTimeout(ms);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-admin'); localStorage.setItem('gsp-theme', 'light'); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); p.setDefaultTimeout(90000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.pnav__group'); await wait(p, 1800);
  const group = async (g) => { await p.locator('.pnav__group', { hasText: g }).click(); await wait(p, 400); return (await p.locator('.pfly__item').allInnerTexts()).map((x) => x.trim()); };
  const go = async (g, item, h1) => { await group(g); await p.locator('.pfly__item', { hasText: new RegExp('^\\s*' + item + '\\s*$') }).first().click(); await p.waitForFunction((t) => document.querySelector('main h1')?.textContent.trim() === t, h1); await wait(p, 700); };
  const main = () => p.locator('main').innerText();
  const sheet = () => p.locator('.sheet').last();
  const tab = (n) => p.getByRole('tab', { name: new RegExp(n) });
  const natives = () => p.$$eval('select', (l) => l.filter((s) => !s.classList.contains('dd__native') && !s.closest('.proto, .split') && s.getBoundingClientRect().width > 2).length);

  // the menu
  const groups = (await p.locator('.pnav__group .pnav__label').allInnerTexts()).map((x) => x.trim());
  ok('menu: Work after User Roles', groups.indexOf('Work') === groups.indexOf('User Roles') + 1, groups.join('|'));
  const roles = await group('User Roles'); await p.keyboard.press('Escape'); await wait(p, 200);
  ok('…User Roles has no Queues', !roles.includes('Queues'), roles.join('|'));
  const work = await group('Work'); await p.keyboard.press('Escape'); await wait(p, 200);
  ok('…Work: Task Rules only (R900: no Queues and Working Days page in Phase 1)', work.join('|') === 'Task Rules', work.join('|'));
  ok('…no Queues and Working Days page anywhere in the menu', !(await p.locator('.pnav, .pfly').allInnerTexts()).join(' ').includes('Working Days'));
  await p.goto(URL + '#queues'); await wait(p, 1200);
  ok('…its old address opens no Queues page', !(await main()).includes('Create Queue') && !(await main()).includes('Add Calendar'));

  // Task Rules: the only rules that make tasks, in tabs a group
  await go('Work', 'Task Rules', 'Task Rules');
  const chips = (await p.getByRole('tab').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
  // 3 Dec (stages v2, R257): T107, the post-deposit interview, beside T54's pre-deposit one
  ok('Task Rules: tabs All 37, Applications 6, RPs 3, Institution partners… 4, Email 3, Commission 21 (T106, 3 Dec)', chips.join('|') === 'All 37|Applications 6|RPs 3|Institution partners, universities, courses 4|Email 3|Commission 21', chips.join('|'));
  await tab('^Applications').click(); await wait(p, 400);
  const appRules = (await p.locator('main table tbody tr').allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
  ok('…Applications: T5, T54, T107, T16, T57, T20, each When the status as the application names it', ['T5', 'T54', 'T107', 'T16', 'T57', 'T20'].every((id, i) => appRules[i]?.startsWith(id)) && /Pre-deposit interview outcome awaited/.test(appRules[1]) && /Post-deposit interview outcome awaited/.test(appRules[2]) && /Awaiting confirmation letter from university/.test(appRules[3]), appRules.map((r) => r.slice(0, 70)).join(' | '));
  ok('…columns ID, When and the task, Goes to, Starts after, SLA, RP reminded, On', (await p.locator('main table').first().locator('thead th').allInnerTexts()).slice(0, 7).join('|') === 'ID|When, and the task|Goes to|Starts after|SLA|RP reminded|On');
  await tab('^RPs').click(); await wait(p, 400);
  const rps = (await p.locator('main table tbody tr').allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
  ok('…RPs: T32, T69, T37', rps.length === 3 && ['T32', 'T69', 'T37'].every((id, i) => rps[i].startsWith(id)), rps.map((r) => r.slice(0, 4)).join('|'));
  ok('T69: RP Ops, Fewest open, starts after 10 wd, SLA 18 wh, RP reminded after 3 and 7 wd', rps[1].includes('RP Ops Fewest open') && rps[1].includes('10 working days') && rps[1].includes('18 working hours') && rps[1].includes('3 working days and 7 working days'), rps[1]);
  await p.getByRole('button', { name: 'More for T69' }).click(); await wait(p, 200); await p.getByRole('menuitem', { name: 'Edit' }).click(); await wait(p, 700);
  const et = (await sheet().innerText()).replace(/\s+/g, ' ');
  ok('Edit T69: When, Task and Closes when read only, then Goes to, starts after, SLA, RP reminded, how it’s shared', ['When', 'Task', 'Closes when', 'Goes to', 'Task starts after', 'SLA', 'RP reminded after', 'How it’s shared', 'Empty: at once.', 'Empty: no reminder.'].every((x) => et.includes(x)));
  ok('…Save off until something changes', await sheet().getByRole('button', { name: /^Save/ }).first().isDisabled());
  await p.fill('#wt-sla', '12'); await wait(p, 200);
  await sheet().getByRole('button', { name: /^Save/ }).first().click(); await wait(p, 600);
  ok('…saved: SLA 12 wh', (await p.locator('main table tbody tr', { hasText: 'T69' }).first().innerText()).includes('12 working hours'));
  await p.locator('#wt-on-T37').click(); await wait(p, 400);
  ok('…T37 switched off greys its row', ((await p.locator('main table tbody tr', { hasText: 'T37' }).first().getAttribute('class')) || '').includes('is-off'));
  ok('…every change in Logs', /Logs\s*[1-9]\d*/.test(await main()), (await main()).match(/Logs\s*\d+/)?.[0]);

  ok('no native dropdowns', (await natives()) === 0);

  // My Work: every task from a rule, at run time
  await p.locator('.pnav__item', { hasText: 'My work' }).click(); await p.waitForFunction(() => document.querySelector('main h1')?.textContent.trim() === 'My work'); await wait(p, 800);
  const navs = (await p.locator('.pnav__label').allInnerTexts()).map((x) => x.trim());
  ok('menu: My Work under Inbox', navs.slice(0, 3).join('|') === 'Home|Inbox|My work', navs.slice(0, 4).join('|'));
  ok('My Work: title, a one-line lead, three tiles', (await p.locator('.stu__lead').first().boundingBox()).height < 34 && (await p.locator('.mw-tile').count()) === 3);
  const views = (await p.locator('main .ichip').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
  ok('…views: Assigned to me, All work, Waiting on others', /^Assigned to me \d+\|All work \d+\|Waiting on others \d+$/.test(views.join('|')), views.join('|'));
  await p.locator('main .ichip', { hasText: 'All work' }).click(); await wait(p, 600);
  ok('All work: 20 a page with a pager; Queues, SLA status and Assigned to filters', (await p.locator('.mw-tab tbody tr').count()) === 20 && (await p.locator('.cfg__pager').count()) === 1 && (await p.locator('.mw-filter').count()) === 3);
  // 3 Dec (R225, R226): a queue filter (one choice) and each task's assignee as a dropdown of its queue's people
  ok('…the queue filter is one choice: All queues', (await p.locator('#mw-queue').innerText()).includes('All queues'));
  ok('…14 Dec: every row has Reassign or Assign, Assigned to is the name', (await p.locator('.mw-tab tbody button.wka-re').count()) === 20 && (await p.locator('.mw-tab tbody .wka__btn').count()) === 0);
  const first = (await p.locator('.mw-tab tbody tr').first().innerText()).replace(/\s+/g, ' ');
  ok('…14 Dec: a task shows its rule’s name under its title, not its ID', !/\bT\d+\b/.test(first) && /No new application|Signed agreement|Onboarding documents|Gone dormant/.test(first), first.slice(0, 120));
  ok('Tick boxes: one a row, and one to tick all', (await p.locator('.mw-tab tbody .mw-tick .check').count()) === 20 && (await p.locator('#mw-tick-all').count()) === 1);
  await p.locator('.mw-tab tbody .mw-tick .check').nth(0).click(); await p.locator('.mw-tab tbody .mw-tick .check').nth(1).click(); await wait(p, 300);
  ok('…two ticked: the bar says so, with Assign 2', (await p.locator('.mw-bulk').innerText()).replace(/\s+/g, ' ').includes('2 ticked') && (await p.getByRole('button', { name: 'Assign 2' }).count()) === 1);
  await p.locator('main .ichip', { hasText: 'Waiting on others' }).click(); await wait(p, 600);
  ok('Waiting on others: records with the RP or the university', (await p.locator('.mw-tab tbody tr').count()) >= 1);
  ok('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
  console.log(`${pass} passed, ${fail} failed`);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
