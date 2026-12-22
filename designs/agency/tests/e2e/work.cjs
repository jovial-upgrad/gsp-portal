// GSP · Admin › Work (Jovial, 9 Nov, the PRD's "Queues and My work"; REVIEW.md › Admin): Queues (22 Dec: no Working Days
// in Phase 1) and Task Rules; there are no kinds of work, reminders or escalation. Then Admin's My Work,
// whose every task comes from a task rule at run time.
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
  const qrow = (name) => p.locator('main tbody tr', { has: p.locator('td:first-child', { hasText: new RegExp(`^${name}$`) }) });

  // the menu
  const groups = (await p.locator('.pnav__group .pnav__label').allInnerTexts()).map((x) => x.trim());
  ok('menu: Work after User Roles', groups.indexOf('Work') === groups.indexOf('User Roles') + 1, groups.join('|'));
  const roles = await group('User Roles'); await p.keyboard.press('Escape'); await wait(p, 200);
  ok('…User Roles has no Queues', !roles.includes('Queues'), roles.join('|'));
  const work = await group('Work'); await p.keyboard.press('Escape'); await wait(p, 200);
  ok('…Work: Queues; Task Rules (no Working Days in Phase 1, R900, R936)', work.join('|') === 'Queues|Task Rules', work.join('|'));
  await go('Work', 'Queues', 'Queues');

  // Queues
  ok('title and a one-line lead', (await p.locator('h1').first().innerText()) === 'Queues' && (await p.locator('.stu__lead').first().boundingBox()).height < 34);
  ok('no tabs: no Working Days (R900, R936)', (await p.getByRole('tab').count()) === 0 && !(await main()).includes('Working Days'));
  ok('…one table: Queue, Type, Leader, Members, New work goes to (no Sales region, 22 Dec)', (await p.locator('main table').count()) === 1 && (await p.locator('main thead th').allInnerTexts()).slice(0, 5).join('|') === 'Queue|Type|Leader|Members|New work goes to');
  const india = (await qrow('India Admissions').innerText()).replace(/\s+/g, ' ');
  ok('India Admissions: Ramish leads, the members as a count (22 Dec), To the leader (18 Nov)', india.includes('Ramish') && /\d+ members/.test(india) && india.includes('To the leader'), india);
  const admin = (await qrow('Admin').innerText()).replace(/\s+/g, ' ');
  ok('Admin: Jovial Lejo, just the leader', admin.includes('Jovial Lejo') && admin.includes('Just the leader'), admin);
  await p.fill('#wk-q', 'kamrun'); await wait(p, 400);
  const kam = await p.locator('main tbody tr').allInnerTexts();
  ok('search by person: Kamrun’s queues', kam.length >= 2 && kam.every((r) => r.includes('Kamrun')), String(kam.length));
  await p.fill('#wk-q', ''); await wait(p, 300);
  // Create Queue
  await p.getByRole('button', { name: 'Create Queue' }).click(); await wait(p, 600);
  const st = await sheet().innerText();
  ok('Create Queue: name, type, region, part of, leader, members, shared by, backup queue; the leader’s hint', ['Queue name', 'Type', 'Sales region', 'Part of', 'Leader', 'Members', 'Shared by', 'Backup queue', 'Sees the queue’s tasks and can assign them.', 'The leader is always in it.'].every((x) => st.includes(x)));
  await sheet().getByRole('button', { name: 'Create Queue' }).click(); await wait(p, 300);
  ok('…name, type, sales region and leader are required', (await sheet().locator('.field__msg--error').allInnerTexts()).join('|') === 'Name the queue.|Choose its type.|Choose its sales region.|Choose a leader.');
  await p.fill('#wq-name', 'Compliance'); await p.selectOption('#wq-type', { label: 'Other' }); await p.selectOption('#wq-region', 'Global'); await p.selectOption('#wq-lead', { label: 'Ishaan Verma' }); await wait(p, 200);
  await p.selectOption('#wq-share', { label: 'To the leader' }); await wait(p, 200);
  ok('…the hint follows how work is shared', !(await sheet().innerText()).includes('fewest open tasks in this queue'));
  await sheet().getByRole('button', { name: 'Create Queue' }).click(); await wait(p, 600);
  ok('…created: Queues 42, Compliance led by Ishaan Verma', (await p.locator('.wk-queues tbody tr').count()) === 42 && (await qrow('Compliance').innerText()).includes('Ishaan Verma'));
  // Delete: blocked while a sales region or a task rule sends work to it, else asked first
  await p.getByRole('button', { name: 'More for India Admissions' }).click(); await wait(p, 300);
  ok('…each queue’s three dots: Edit Queue, Delete Queue', (await p.getByRole('menuitem').allInnerTexts()).join('|') === 'Edit Queue|Delete Queue');
  await p.getByRole('menuitem', { name: 'Delete Queue' }).evaluate((e) => e.click()); await wait(p, 600);
  ok('…India Admissions can’t be deleted: India goes to it', (await p.locator('.toast').last().innerText()).includes('India Admissions can’t be deleted: India goes to it.'));
  await p.getByRole('button', { name: 'More for Compliance' }).click(); await wait(p, 300);
  await p.getByRole('menuitem', { name: 'Delete Queue' }).evaluate((e) => e.click()); await wait(p, 500);
  ok('…a queue nothing uses is deleted, asked first', (await p.locator('.confirm').count()) === 1);
  await p.locator('.confirm').getByRole('button', { name: 'Delete Queue' }).click(); await wait(p, 600);
  ok('…deleted', (await qrow('Compliance').count()) === 0);

  ok('…Logs at the foot of the page', /Logs\s*\d+/.test(await main()));
  ok('no native dropdowns', (await natives()) === 0);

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
