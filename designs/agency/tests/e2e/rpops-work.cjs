// GSP · RP Ops, 5 Nov: My work (this role's own copy). Since 9 Nov every task is made by a task rule from the records
// (T32 verify an RP, T69 chase a signed agreement, T98 issue a notice), shared by Fewest open across RP Ops.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/index.html')).href;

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
const ok = (l, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${l}${x ? '  ' + x : ''}`); };
const wait = (p, ms = 300) => p.waitForTimeout(ms);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'rp-ops'); localStorage.setItem('gsp-theme', 'light'); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); p.setDefaultTimeout(90000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.pnav__label'); await wait(p, 1800);
  const navs = (await p.locator('.pnav__label').allInnerTexts()).map((x) => x.trim());
  ok('menu: My work under Inbox', navs.indexOf('My work') === navs.indexOf('Inbox') + 1, navs.join('|'));
  await p.locator('.pnav__item', { hasText: 'My work' }).click(); await p.waitForSelector('.rw-views .ichip'); await wait(p, 600);
  const main = () => p.locator('main').innerText();
  const views = (await p.locator('.rw-views .ichip').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
  ok('views: Assigned to me 1, My team 5, Waiting on others 0', views.join('|') === 'Assigned to me 1|My team 5|Waiting on others 0', views.join('|'));
  const mine = (await p.locator('.rw-tab tbody tr').allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
  ok('Assigned to me: Rohan’s one task, chase BrightPath’s signed agreement (T69)', mine.length === 1 && mine[0].includes('Chase BrightPath Overseas for its signed agreement') && mine[0].includes('Signed agreement') && mine[0].includes('Me'), mine.join(' / ').slice(0, 200));
  await p.locator('.rw-views .ichip', { hasText: 'My team' }).click(); await wait(p);
  ok('My team: 5 tasks, Queues, SLA status and Assigned to filters', (await p.locator('.rw-tab tbody tr').count()) === 5 && (await p.locator('.rw-filter').count()) === 3);
  const first = (await p.locator('.rw-tab tbody tr').first().innerText()).replace(/\s+/g, ' ');
  ok('…most breached first: Pick the RPs for the notice New Zealand bonus 2027 (T98), Global', first.includes('Select the RPs for the notice New Zealand bonus 2027') && first.includes('Notice with no RPs') && first.includes('Global') && first.includes('Breached'), first.slice(0, 160));
  // 3 Dec (R226): one queue filter, All my queues and the queues Rohan is in
  await p.locator('#rw-queue').click(); await wait(p);
  ok('…the queue filter offers All my queues and RP Ops', (await p.locator('[role=listbox] [role=option] .cbx__name').allInnerTexts()).map((x) => x.trim()).join('|') === 'All my queues|RP Ops');
  await p.keyboard.press('Escape'); await wait(p);
  // 3 Dec (R225): Rohan, a member, sets a team task's assignee to anyone in RP Ops from the row
  const row2 = p.locator('.rw-tab tbody tr').nth(1);
  const opts = (await reassignIn(p, row2, 'Nisha Kapoor')).map((x) => x.trim());
  ok('…the row’s Reassign window: Unassigned, then RP Ops’ people', opts[0] === 'Unassigned' && opts.some((x) => /Leena Thomas/.test(x)) && opts.some((x) => /Nisha Kapoor/.test(x)), opts.join('|'));
  ok('…set to Nisha Kapoor, with a toast', (await row2.innerText()).includes('Nisha Kapoor') && (await p.locator('.toast').last().innerText()).includes('Assigned to Nisha Kapoor'));
  await p.locator('#rw-tick-all').click({ force: true }); await wait(p, 200);
  ok('tick all: 5 ticked, Assign 5', (await p.getByRole('button', { name: 'Assign 5' }).count()) === 1);
  await p.getByRole('button', { name: 'Assign 5' }).click(); await wait(p, 500);
  await p.locator('#rw-who').click(); await wait(p);
  await p.locator('[role=option]', { hasText: 'Rohan Desai' }).first().click();
  await p.locator('.sheet').last().getByRole('button', { name: 'Assign', exact: true }).click(); await wait(p, 400);
  ok('…assigned to me: Assigned to me now 5', (await p.locator('.rw-views .ichip').first().innerText()).replace(/\s+/g, ' ').includes('5'));
  await p.locator('.rw-views .ichip', { hasText: 'Waiting' }).click(); await wait(p);
  ok('Waiting on others: empty, saying what shows there', (await main()).includes('Nothing is waiting on others'));
  ok('no page errors', errs.length === 0, errs.slice(0, 2).join(' | '));
  console.log(`${pass} passed, ${fail} failed`);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
