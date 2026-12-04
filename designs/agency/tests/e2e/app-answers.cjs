// Jovial, 4 Dec 15:44 (R470–R473): the chat dot in every role that opens applications (GSP roles' lists and the
// chat tab; RP roles' lists), bulk reassign to anyone who works applications (a move to another queue), the
// Institution ID GSP fills and the RP only reads, and Contract details for every GSP role.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const open = async (b, role) => {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
  const p = await ctx.newPage(); p.setDefaultTimeout(60000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await wait(1500);
  return { ctx, p, errs };
};
const nav = async (p, t) => {
  const hit = await p.evaluate((t) => { const x = [...document.querySelectorAll('.pnav__item, .tabbar__item, .mnav__item')].find((x) => x.textContent.trim() === t); if (x) x.click(); return !!x; }, t);
  if (!hit) {
    // GSP · Admin keeps Applications in a menu group (User Modules)
    for (const g of await p.locator('.pnav__group').all()) {
      await g.click(); await wait(250);
      const it = p.locator('.pfly__item', { hasText: new RegExp(`^\\s*${t}\\s*$`) });
      if (await it.count()) { await it.first().click(); break; }
    }
  }
  await wait(1500);
};
const tabs = async (p) => (await p.locator('.akeys__tabs [role=tab]').allInnerTexts()).map((x) => x.trim());

(async () => {
  const b = await chromium.launch();
  // every GSP role that opens applications (GSP · Institution's list): the chat dot, the chat tab's count, three Key details tabs
  // (GSP · Institution Ops has no Applications page)
  for (const role of ['gsp-admin', 'gsp-finance', 'gsp-globalops', 'rp-ops', 'gsp-recruitment', 'institution-partner']) {
    const { ctx, p, errs } = await open(b, role);
    await nav(p, 'Applications');
    const rows = p.locator('main tbody tr');
    if (!(await rows.count())) { ok(true, `${role}: no applications list rows (skipped)`); await ctx.close(); continue; }
    if (role === 'gsp-finance') {
      // Finance doesn't see the application chat, so its list has no chat dot
      ok((await p.locator('main thead th', { hasText: 'New chat messages' }).count()) === 0 && !(await p.locator('main tbody .achatdot').count()), `${role}: no chat, so no chat dot`);
      await ctx.close(); continue;
    }
    ok((await p.locator('main thead th', { hasText: 'New chat messages' }).count()) === 1, `${role}: the list has the chat column`);
    const dots = await p.locator('main tbody .achatdot').count();
    ok(dots >= 1, `${role}: rows with the RP's new messages have the chat dot (${dots})`);
    const row = p.locator('main tbody tr', { has: p.locator('.achatdot') }).first();
    const n = Number(((await row.locator('.achatdot').getAttribute('aria-label')) || '').match(/^(\d+)/)?.[1] ?? 0);
    await row.click(); await wait(1500);
    ok((await tabs(p)).join() === 'Course details,Additional details,Contract details', `${role}: Contract details for every GSP role (${(await tabs(p)).join(', ')})`);
    const chatTab = p.locator('.atabs__tab', { hasText: /^\s*Chat/ }).first();
    const sel = (await chatTab.getAttribute('aria-selected')) === 'true';
    const badge = (await chatTab.locator('.atabs__badge').count()) ? (await chatTab.locator('.atabs__badge').innerText()).trim() : '';
    ok(sel || badge === String(n), `${role}: the chat tab counts the new messages (${badge || 'chat open'}, list said ${n})`);
    ok(!errs.length, `${role}: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  // RP roles: the chat column; the Institution ID read only
  for (const role of ['rp-admin', 'rp-branch', 'rp-counsellor']) {
    const { ctx, p, errs } = await open(b, role);
    await nav(p, 'Applications');
    if (await p.locator('main tbody tr').count()) {
      ok((await p.locator('main tbody .achatdot').count()) >= 0 && (await p.locator('main tbody td.arow__chat').count()) > 0, `${role}: the list has the chat column`);
      await p.locator('main tbody tr').first().click(); await wait(1500);
      await p.getByRole('tab', { name: 'Additional details' }).click(); await wait(300);
      const panel = p.locator('.akeys__panel:not([hidden])');
      ok(/Institution ID/.test(await panel.innerText()) && (await panel.locator('.gedit__pen, button[aria-label*="Institution ID" i]').count()) === 0, `${role}: sees the Institution ID, can't change it`);
    }
    ok(!errs.length, `${role}: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  // GSP · Admissions: the Institution ID is filled by hand; bulk reassign to someone in another queue moves it there
  {
    const { ctx, p, errs } = await open(b, 'gsp-team');
    await nav(p, 'Applications');
    await p.locator('main tbody tr').first().click(); await wait(1500);
    await p.getByRole('tab', { name: 'Additional details' }).click(); await wait(300);
    ok((await p.locator('#gkey-row-inst').count()) === 1 && (await p.locator('#gkey-row-inst button').count()) >= 1, 'GSP · Admissions: Institution ID can be filled by hand');
    await nav(p, 'Applications');
    await p.getByRole('button', { name: 'Reassign applications' }).click(); await wait(400);
    const free = p.locator('tbody .check__input:not([disabled])');
    const row = free.first().locator('xpath=ancestor::tr[1]');
    const id = (await row.locator('.arow__open').innerText()).trim();
    await free.first().check({ force: true }); await wait(300);
    await p.getByRole('button', { name: 'Reassign (1)' }).click(); await wait(500);
    const sh = p.getByRole('dialog');
    const groups = await p.$$eval('#greas-to optgroup', (g) => g.map((x) => ({ label: x.label, opts: [...x.querySelectorAll('option')].map((o) => ({ v: o.value, t: o.textContent })) })));
    ok(groups.length > 1 && /\(their queue\)$/.test(groups[0].label), 'the picker groups everyone who works applications by queue, theirs first: ' + groups.map((g) => g.label).join(' | '));
    const other = groups[1];
    const pick = other.opts[0];
    await p.selectOption('#greas-to', pick.v); await p.fill('#greas-why', 'Routed to the wrong region');
    await sh.getByRole('button', { name: 'Continue' }).click(); await wait(400);
    const conf = await sh.innerText();
    ok(new RegExp(`→ ${other.label.replace(/[()]/g, '.')}`).test(conf), 'the confirm step says it moves to the other queue: ' + conf.replace(/\s+/g, ' ').slice(0, 200));
    await sh.getByRole('button', { name: 'Confirm reassign' }).click(); await wait(800);
    const who = pick.t.replace(/ \((leader|you)\)/g, '');
    await p.locator('tbody tr', { hasText: id }).first().click(); await wait(1500);
    await p.getByRole('tab', { name: 'Additional details' }).click(); await wait(300);
    const panel = await p.locator('.akeys__panel:not([hidden])').innerText();
    ok(panel.includes(who) && panel.includes(other.label), `Allocated to: ${who}, in ${other.label}`);
    await p.getByRole('tab', { name: /Logs|Activity/ }).first().click().catch(() => {}); await wait(600);
    ok(new RegExp(`Reassigned from .* to ${who} \\(.* → ${other.label}\\): Routed to the wrong region`).test(await p.locator('main').innerText()), 'its Logs name both queues and why');
    ok(!errs.length, `GSP · Admissions: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
