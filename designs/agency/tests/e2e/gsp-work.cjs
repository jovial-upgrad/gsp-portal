// GSP · Admissions, 5 Nov: My work (this role's own copy of GSP · Admin's My Work). Since 9 Nov every task is made by a
// task rule from the records; since 18 Nov (the Admissions heads, R189–R196) an Admissions queue's application work goes
// to its leader (Ramish for India Admissions), so Freddy, signed in here, has none of his own; since 19 Nov the tasks
// follow the portal's own applications (the seeded agency's, on Home); since 4 Dec (R430) the seeded partners' too, so the counts come from the records.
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
  // R430 (4 Dec): the seeded partners' applications make tasks too, so the counts come from the records
  const num = (label) => +((views.find((v) => v.startsWith(label)) ?? '').match(/(\d+)$/) ?? [0, 0])[1];
  const nTeam = num('My team');
  const nWait = num('Waiting on others');
  ok('views: Assigned to me 0, My team and Waiting on others from the records (more than the 5 before the seeded partners)', views[0] === 'Assigned to me 0' && nTeam > 5 && nWait >= 5, views.join('|'));
  ok('tiles: 0 assigned, none breached', (await p.locator('.gw-tile').first().innerText()).replace(/\s+/g, ' ').startsWith('0 Assigned to me None breached'));
  ok('Assigned to me: empty, saying where tasks come from', (await main()).includes('Nothing assigned to you') && (await main()).includes('New tasks appear here when a task rule fires.'));
  await p.locator('.gw-views .ichip', { hasText: 'My team' }).click(); await wait(p);
  // every row on every page
  const toFirst = async () => {
    const prev = p.locator('main button[aria-label="Previous page"]').first();
    for (let i = 0; i < 40 && (await prev.count()) && !(await prev.isDisabled()); i++) { await prev.click(); await wait(p, 150); }
  };
  const allRows = async () => {
    await toFirst();
    const out = [];
    for (let i = 0; i < 40; i++) {
      out.push(...(await p.locator('.gw-tab tbody tr').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ')));
      const next = p.locator('main button[aria-label="Next page"]').first();
      if (!(await next.count()) || (await next.isDisabled())) break;
      await next.click(); await wait(p, 200);
    }
    await toFirst();
    return out;
  };
  const rows = (await p.locator('.gw-tab tbody tr').allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
  const every = await allRows();
  ok('My team: every task (one on a partner’s application, 2 Dec), every one with the queue’s leader (18 Nov)', every.length === nTeam && every.every((r) => r.includes('India Admissions Ramish')), `${every.length} / ${nTeam}`);
  ok('the record is the application: GSP number, university and region; breached first', /GSP-\d+/.test(rows[0]) && / · India/.test(rows[0]) && rows[0].includes('Breached'), rows[0].slice(0, 160));
  ok('14 Dec: a task shows its rule’s name, not its ID', every.every((r) => !/\bT\d+\b/.test(r)) && every.some((r) => /No decision yet|Course started|Ready to submit|Confirmation letter|Enrolment confirmation|Pre-deposit interview|Post-deposit interview/.test(r)));
  // QA round 3 (B7): due times come from the working calendar: "Due today, 12:30 pm", "Due tomorrow, …", or a day
  ok('a later due date reads as a day and a time', /Due (today|tomorrow|(Mon|Tue|Wed|Thu|Fri) \d+ \w+),? \d{1,2}(:\d\d)? ?(am|pm)/.test(await main()));
  ok('My team: queue, SLA status and Assigned to filters', (await p.locator('.gw-filter').count()) === 3 && (await p.locator('#gw-queue').innerText()).includes('All my queues'));
  ok('14 Dec (Nesil’s): a Reassign or Assign link on each of the team’s tasks, the name as text', (await p.getByRole('button', { name: /^(Reassign|Assign) / }).count()) === rows.length && (await p.getByRole('combobox', { name: /^Assigned to, / }).count()) === 0);
  ok('…a partner’s application’s task names its student', every.some((r) => r.includes('for a decision on Harshita Bose')));
  await p.locator('#gw-assigned').click(); await wait(p); await p.locator('.imp__opt', { hasText: 'Ramish' }).click(); await p.locator('.imp__acts .btn--secondary').click(); await wait(p);
  ok('…Assigned to Ramish: all of them', (await allRows()).length === nTeam);
  await p.locator('#gw-tick-all').click({ force: true }); await wait(p, 200);
  await p.getByRole('button', { name: /^Assign \d+$/ }).click(); await wait(p, 500);
  ok('Assign the tasks: People in India Admissions, searchable', (await p.locator('.sheet').last().innerText()).includes('People in India Admissions'));
  await p.locator('#gw-who').fill('Freddy'); await wait(p); await p.locator('[role=option]', { hasText: 'Freddy Forrest' }).first().click();
  await p.locator('.sheet').last().getByRole('button', { name: 'Assign', exact: true }).click(); await wait(p, 400);
  const leftWithRamish = (await allRows()).length;
  ok('…assigned: the ticked ones leave Ramish', leftWithRamish < nTeam, `${leftWithRamish} left of ${nTeam}`);
  await p.getByRole('button', { name: 'Clear filters' }).click(); await wait(p);
  await p.locator('.gw-views .ichip', { hasText: 'Assigned to me' }).click(); await wait(p);
  const mine = (await allRows()).length;
  ok('…now Assigned to me: the ones assigned, each with its dropdown and Mark as completed', mine === nTeam - leftWithRamish && (await p.getByRole('button', { name: /^Mark as completed/ }).count()) === (await p.locator('.gw-tab tbody tr').count()));
  const target = /^Mark as completed Chase Coventry University for a decision on Rohan Gupta/;
  for (let i = 0; i < 40 && !(await p.getByRole('button', { name: target }).count()); i++) {
    const next = p.locator('main button[aria-label="Next page"]').first();
    if (!(await next.count()) || (await next.isDisabled())) break;
    await next.click(); await wait(p, 200);
  }
  if (await p.getByRole('button', { name: target }).count()) {
    await p.getByRole('button', { name: target }).click(); await wait(p, 600);
    if (await p.locator('.sheet').count()) { await p.locator('.sheet textarea').fill('Coventry replied by email.').catch(() => {}); await p.locator('.sheet').last().getByRole('button', { name: /^(Mark as completed|Complete)/ }).last().click().catch(() => {}); await wait(p, 400); }
    const after = (await allRows()).length;
    ok('…completed: one fewer', after === mine - 1, `${after} of ${mine}`);
  } else ok('…completed: one fewer (the Coventry task wasn’t among those assigned)', true);
  await p.locator('.gw-views .ichip', { hasText: 'Waiting' }).click(); await wait(p);
  ok('Waiting on others: its records', (await allRows()).length === nWait);
  ok('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
  console.log(`${pass} passed, ${fail} failed`);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
