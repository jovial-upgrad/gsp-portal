// Jovial, 19 Nov: an application's Key details say who it's allocated to at GSP and their queue, and My work's tasks for
// it follow a reassign. 8 Dec (R524): anyone can reassign it to anyone in any Admissions queue; why is optional.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const open = async (b, role) => {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await wait(1500);
  return { p, errs };
};
const nav = async (p, name) => { await p.locator('.shell__side nav button, .pnav__item', { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first().click(); await wait(900); };
// Jovial, 15 Dec: Queue is its own row above Allocated to; read together as "person · queue"
const row = async (p, k) => (await p.locator('dt', { hasText: new RegExp(`^${k}$`) }).locator('xpath=following-sibling::dd[1]').first().innerText()).trim();
const keyRow = async (p) => `${await row(p, 'Allocated to')} · ${await row(p, 'Queue')}`;
(async () => {
  const b = await chromium.launch();
  {
    const { p, errs } = await open(b, 'gsp-team');
    await nav(p, 'Applications');
    await p.fill('#ap-q', 'Priya Raman'); await wait(600);
    await p.locator('main tbody tr', { hasText: 'GSP-24097' }).first().click(); await wait(1000);
    await p.getByRole('tab', { name: 'Additional details' }).click(); await wait(300); // 3 Dec: Key details in tabs
    const before = await keyRow(p);
    ok(/Ramish/.test(before) && /India Admissions/.test(before), 'Key details: allocated to the queue leader, with the queue: ' + before);
    const pen = p.getByRole('button', { name: 'Reassign the application' });
    ok(await pen.count() === 1, 'a member of the queue can reassign it');
    await pen.click(); await wait(500);
    const sh = p.getByRole('dialog');
    await sh.getByRole('button', { name: 'Reassign' }).click(); await wait(300);
    const errsShown = await sh.locator('.field__msg--error').allInnerTexts();
    ok(errsShown.includes('Choose who it goes to.') && !errsShown.includes('Say why.'), 'who is required, why is optional: ' + errsShown.join(' | '));
    const opts = await p.locator('#aal-to option').allInnerTexts();
    const groups = await p.$$eval('#aal-to optgroup', (g) => g.map((x) => x.label));
    ok(opts.some((o) => /Ramish \(leader\)/.test(o)) && opts.some((o) => /Freddy Forrest \(you\)/.test(o)) && groups.length > 1 && /\(its queue\)$/.test(groups[0]), 'everyone in every Admissions queue is offered, its own queue first: ' + groups.join(' | '));
    // someone in its own queue (the first group), so the task stays in My team
    const inQueue = await p.$eval('#aal-to optgroup', (g) => [...g.querySelectorAll('option')].find((o) => /^Alfiya Khan/.test(o.textContent || ''))?.value || '');
    await p.selectOption('#aal-to', inQueue);
    await sh.getByRole('button', { name: 'Reassign' }).click(); await wait(700);
    const after = await keyRow(p);
    ok(/Alfiya Khan/.test(after) && /India Admissions/.test(after), 'the record shows the new person, in the same queue: ' + after.replace(/\s+/g, ' '));
    await nav(p, 'My work');
    await p.locator('.gw-views button', { hasText: 'My team' }).click(); await wait(600);
    // the team's tasks run over pages: look on each
    let row = '';
    for (let i = 0; i < 6 && !row; i++) {
      row = await p.locator('main tr', { hasText: 'GSP-24097' }).first().innerText({ timeout: 1500 }).catch(() => '');
      const next = p.getByRole('button', { name: 'Next page' }).first();
      if (row || !(await next.count()) || (await next.isDisabled())) break;
      await next.click(); await wait(400);
    }
    ok(/Alfiya Khan/.test(row), 'My work: the application’s task moved with it: ' + row.replace(/\s+/g, ' ').slice(0, 160));
    ok(errs.length === 0, 'Admissions: no page errors ' + errs.join(' | '));
  }
  {
    const { p, errs } = await open(b, 'institution-partner');
    await nav(p, 'Applications');
    await p.locator('main tbody tr').first().click(); await wait(1000);
    await p.getByRole('tab', { name: 'Additional details' }).click(); await wait(300);
    ok(/·/.test(await keyRow(p)), 'GSP · Institution sees who has it');
    ok(await p.getByRole('button', { name: 'Reassign the application' }).count() === 1, 'anyone can reassign it, GSP · Institution too (R524)');
    ok(errs.length === 0, 'Institution: no page errors ' + errs.join(' | '));
  }
  {
    const { p, errs } = await open(b, 'gsp-view');
    await nav(p, 'Applications');
    await p.locator('main tbody tr').first().click(); await wait(1000);
    await p.getByRole('tab', { name: 'Additional details' }).click(); await wait(300);
    ok(await p.getByRole('button', { name: 'Reassign the application' }).count() === 0 && await p.getByRole('button', { name: 'Change the application BDM' }).count() === 0, 'the View Only role only sees who has it and the BDM');
    ok(errs.length === 0, 'View Only: no page errors ' + errs.join(' | '));
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
