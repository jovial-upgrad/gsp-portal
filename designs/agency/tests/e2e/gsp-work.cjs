// GSP · Admissions, 5 Nov: My work (this role's own copy of GSP · Admin's My Work). Since 9 Nov every task is made by a
// task rule from the records; since 18 Nov (the Admissions heads, R189–R196) an Admissions queue's application work goes
// to its leader (Ramish for India Admissions), so Freddy, signed in here, has none of his own; since 19 Nov the tasks
// follow the portal's own applications (the seeded agency's, on Home).
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/index.html')).href;
let pass = 0, fail = 0;
const ok = (l, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${l}${x ? '  ' + x : ''}`); };
const wait = (p, ms = 300) => p.waitForTimeout(ms);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-team'); localStorage.setItem('gsp-theme', 'light'); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); p.setDefaultTimeout(90000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.pnav__label'); await wait(p, 1800);
  const navs = (await p.locator('.pnav__label').allInnerTexts()).map((x) => x.trim());
  ok('menu: My work under Inbox', navs.indexOf('My work') === navs.indexOf('Inbox') + 1, navs.join('|'));
  await p.locator('.pnav__item', { hasText: 'My work' }).click(); await p.waitForSelector('.gw-views .ichip'); await wait(p, 600);
  const main = () => p.locator('main').innerText();
  ok('title in sentence case, a one-line lead', (await p.locator('h1').first().innerText()) === 'My work' && (await main()).includes('Tasks waiting on you and your team'));
  const views = (await p.locator('.gw-views .ichip').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
  ok('views: Assigned to me 0, My team 5, Waiting on others 5', views.join('|') === 'Assigned to me 0|My team 5|Waiting on others 5', views.join('|'));
  ok('tiles: 0 assigned, none breached', (await p.locator('.gw-tile').first().innerText()).replace(/\s+/g, ' ').startsWith('0 Assigned to me None breached'));
  ok('Assigned to me: empty, saying where tasks come from', (await main()).includes('Nothing assigned to you') && (await main()).includes('New tasks appear here when a task rule fires.'));
  await p.locator('.gw-views .ichip', { hasText: 'My team' }).click(); await wait(p);
  const rows = (await p.locator('.gw-tab tbody tr').allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
  ok('My team: 5 tasks (one on a partner’s application, 2 Dec), every one with the queue’s leader (18 Nov)', rows.length === 5 && rows.every((r) => r.includes('India Admissions Ramish')), String(rows.length));
  ok('the record is the application: GSP number, university and region; breached first', rows[0].includes('GSP-23666') && rows[0].includes('RMIT University · India') && rows[0].includes('Breached'));
  ok('a task shows its rule’s ID', rows[0].includes('T20') && rows.some((r) => r.includes('T5')) && rows.some((r) => r.includes('T16')));
  // QA round 3 (B7): due times come from the working calendar: "Due today, 12:30 pm", "Due tomorrow, …", or a day
  ok('a later due date reads as a day and a time', /Due (today|tomorrow|(Mon|Tue|Wed|Thu|Fri) \d+ \w+),? \d{1,2}(:\d\d)? ?(am|pm)/.test(await main()));
  ok('My team: queue, SLA status and Assigned to filters', (await p.locator('.gw-filter').count()) === 3 && (await p.locator('#gw-queue').innerText()).includes('All my queues'));
  ok('an assignee dropdown on each of the team’s tasks (3 Dec, R225)', (await p.getByRole('combobox', { name: /^Assigned to, / }).count()) === 5 && (await p.getByRole('button', { name: /^Reassign / }).count()) === 0);
  ok('…a partner’s application’s task names its student', rows.some((r) => r.includes('for a decision on Harshita Bose')));
  await p.locator('#gw-assigned').click(); await wait(p); await p.locator('.imp__opt', { hasText: 'Ramish' }).click(); await p.locator('.imp__acts .btn--secondary').click(); await wait(p);
  ok('…Assigned to Ramish: all 5', (await p.locator('.gw-tab tbody tr').count()) === 5);
  await p.locator('#gw-tick-all').click({ force: true }); await wait(p, 200);
  await p.getByRole('button', { name: 'Assign 5' }).click(); await wait(p, 500);
  ok('Assign 5 tasks: People in India Admissions, searchable', (await p.locator('.sheet').last().innerText()).includes('People in India Admissions'));
  await p.locator('#gw-who').fill('Freddy'); await wait(p); await p.locator('[role=option]', { hasText: 'Freddy Forrest' }).first().click();
  await p.locator('.sheet').last().getByRole('button', { name: 'Assign', exact: true }).click(); await wait(p, 400);
  ok('…assigned: none left with Ramish', (await main()).includes('No tasks match these filters.'));
  await p.getByRole('button', { name: 'Clear filters' }).click(); await wait(p);
  await p.locator('.gw-views .ichip', { hasText: 'Assigned to me' }).click(); await wait(p);
  ok('…now Assigned to me: 5, each with its dropdown and Mark as completed', (await p.locator('.gw-tab tbody tr').count()) === 5 && (await p.getByRole('button', { name: /^Mark as completed/ }).count()) === 5);
  await p.getByRole('button', { name: /^Mark as completed Chase Coventry University for a decision on Rohan Gupta/ }).click(); await wait(p, 600);
  if (await p.locator('.sheet').count()) { await p.locator('.sheet textarea').fill('Coventry replied by email.').catch(() => {}); await p.locator('.sheet').last().getByRole('button', { name: /^(Mark as completed|Complete)/ }).last().click().catch(() => {}); await wait(p, 400); }
  ok('…completed: 4 left', (await p.locator('.gw-tab tbody tr').count()) === 4);
  await p.locator('.gw-views .ichip', { hasText: 'Waiting' }).click(); await wait(p);
  ok('Waiting on others: 5 records', (await p.locator('.gw-tab tbody tr').count()) === 5);
  ok('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
  console.log(`${pass} passed, ${fail} failed`);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
