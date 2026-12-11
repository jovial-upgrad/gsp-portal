// R103 / R421 / R423 (Jovial, 4 Dec): Finance or RP Ops creates a notice; picking its RPs issues it at once.
// The seeded New Zealand bonus 2027 has no RPs yet; RP Ops picks one in Commission setup › Notices and it's issued.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
async function as(b, role) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  // a loaded machine can take a while to open the page
  p.setDefaultTimeout(90000);
  await p.goto(URL + '#home'); await p.waitForSelector('.shell__side nav button', { timeout: 120000 }); await wait(800);
  return { ctx, p, errs };
}
(async () => {
  const b = await chromium.launch();
  {
    const { ctx, p, errs } = await as(b, 'gsp-finance');
    await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === 'Setup'); x && x.click(); }); await wait(800);
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Notices/ }).first().click(); await wait(500);
    const row = p.locator('main tbody tr', { hasText: 'New Zealand bonus 2027' });
    ok((await row.innerText()).includes('Not issued'), 'Finance › Setup › Notices: a notice with no RPs isn’t issued yet');
    ok(!errs.length, `Finance: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  // B9 (QA round 3): a notice's RPs are its listed RPs and every RP in its sales regions, as the engine counts them
  {
    const { ctx, p, errs } = await as(b, 'gsp-finance');
    await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === 'Setup'); x && x.click(); }); await wait(800);
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Notices/ }).first().click(); await wait(500);
    const name = 'New Zealand bonus 2027';
    const more = () => p.getByRole('button', { name: `More for ${name}` }).first();
    await more().click(); await wait(300);
    await p.getByRole('menuitem', { name: 'RPs' }).click(); await wait(600);
    const before = await p.getByRole('dialog').innerText();
    const listed = Number((before.match(/(\d+) RPs? may use it/) || [0, -1])[1]);
    await p.getByRole('dialog').getByRole('button', { name: 'Close' }).last().click(); await wait(400);
    await more().click(); await wait(300);
    await p.getByRole('menuitem', { name: 'Edit' }).click(); await wait(800);
    await p.locator('#cnt-regions').click(); await wait(300);
    await p.locator('.imp__opt', { hasText: /^\s*Nepal\s*$/ }).first().click(); await wait(200);
    await p.locator('.imp__acts').getByRole('button', { name: 'Done' }).click(); await wait(300);
    await p.locator('.sheet').getByRole('button', { name: /^Save/ }).last().click(); await wait(900);
    await more().click(); await wait(300);
    await p.getByRole('menuitem', { name: 'RPs' }).click(); await wait(600);
    const dlg = p.getByRole('dialog');
    const txt = await dlg.innerText();
    const all = Number((txt.match(/(\d+) RPs? may use it/) || [0, -1])[1]);
    ok(all > listed && new RegExp(`${listed} listed, ${all - listed} in Nepal`).test(txt), `B9 Finance › a notice's RPs count its sales region too (${txt.split('\n').find((l) => /may use it/.test(l))})`);
    const him = dlg.locator('.ilist__item', { hasText: 'Himalayan Study Centre' });
    ok((await him.count()) === 1 && /via its sales region, Nepal/.test(await him.innerText()), 'B9 Himalayan Study Centre (Nepal) is on it, via its sales region');
    ok((await him.getByRole('button', { name: /^Remove/ }).count()) === 0, 'B9 an RP there by its region has no Remove: the region decides');
    const ov = await p.evaluate(() => { const s = document.querySelector('.sheet'); const r = s.getBoundingClientRect(); return [...s.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > r.right + 1).length; });
    ok(ov === 0, 'B9 the RPs dialog: nothing wider than it');
    const doc = await dlg.locator('.cdocln').boundingBox();
    ok(!doc || doc.height < 60, `P13 the dialog's document is one line, not a card (${doc && Math.round(doc.height)}px)`);
    if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}-notice-rps-1440.png` });
    ok(!errs.length, `Finance B9: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  // QA r3b (N8): only RPs whose status can earn are on a notice, in its list, its count and the table; the others are named apart
  {
    const { ctx, p, errs } = await as(b, 'gsp-finance');
    await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === 'Setup'); x && x.click(); }); await wait(800);
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Notices/ }).first().click(); await wait(500);
    ok((await p.getByRole('button', { name: 'Add notice', exact: true }).count()) > 0 && !(await p.getByRole('button', { name: 'Add Notice', exact: true }).count()), 'P4: “Add notice”, in sentence case');
    ok(/every RP in its sales regions/.test(await p.locator('main').innerText()), 'P-b: the tab says regions add RPs too');
    const name = 'South Asia Australia bonus';
    const row = p.locator('main tbody tr', { hasText: name }).first();
    const idle = ['Chittagong Edu Point', 'Global Reach Education', 'Lanka Study Hub', 'Colombo EduConnect', 'Dhaka Global Education'];
    const rowTxt = await row.innerText();
    ok(idle.every((n) => !rowTxt.includes(n)) && /Horizon Overseas/.test(rowTxt), 'N8 the table’s RPs leave out agencies that can’t earn');
    await p.getByRole('button', { name: `More for ${name}` }).first().click(); await wait(300);
    await p.getByRole('menuitem', { name: 'RPs' }).click(); await wait(600);
    const dlg = p.getByRole('dialog');
    const items = await dlg.locator('.ilist__item').allInnerTexts();
    const n = Number(((await dlg.innerText()).match(/(\d+) RPs? may use it/) || [0, -1])[1]);
    ok(items.length > 0 && n === items.length, `N8 the count matches the list (${n} = ${items.length})`);
    ok(idle.every((x) => !items.some((t) => t.includes(x))), 'N8 Rejected, Dormant, Not activated and onboarding agencies aren’t listed');
    const note = await dlg.locator('.ntrps__note').first().innerText().catch(() => '');
    ok(/can’t use it until they can earn/.test(note) && /Chittagong Edu Point \(Rejected\)/.test(note) && /Global Reach Education \(Dormant\)/.test(note), 'N8 the ones listed that can’t earn are named apart, with their status');
    await p.locator('#cnt-add').click(); await wait(400);
    const opts = await p.locator('.imp__panel .imp__opt').allInnerTexts().catch(() => []);
    ok(idle.every((x) => !opts.some((t) => t.includes(x))), 'N8 Add RPs offers only RPs that can earn');
    await p.keyboard.press('Escape'); await wait(300);
    ok(!errs.length, `Finance N8: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  {
    const { ctx, p, errs } = await as(b, 'rp-ops');
    // Jovial, 4 Dec: no Notices page; RP Ops sets notices up in Commission setup › Notices
    const menu = await p.locator('.shell__side nav button').allInnerTexts();
    ok(menu.some((x) => /^\s*Notices\s*$/.test(x)), 'RP Ops: Notices in the menu (R529: the notice setup only)');
    await p.locator('.shell__side nav button', { hasText: /^Notices$/ }).first().click(); await wait(800);
    await p.locator('main [role=tab]', { hasText: /^Notices/ }).first().click(); await wait(800);
    // Jovial, 9 Dec: RP Ops only picks a notice's RPs; Finance creates and edits notices
    ok(!(await p.getByRole('button', { name: /Add notice/i }).count()), 'RP Ops › Notices: no Add notice (Finance creates notices)');
    const row = p.locator('main tbody tr', { hasText: 'New Zealand bonus 2027' });
    ok(await row.count() === 1 && (await row.innerText()).includes('Not issued'), 'RP Ops › Notices: the notice has no RPs yet');
    await row.getByRole('button', { name: /^More for/ }).click(); await wait(300);
    ok(!(await p.getByRole('menuitem', { name: 'Issue' }).count()), 'R423: no Issue step');
    ok(!(await p.getByRole('menuitem', { name: 'Edit' }).count()) && !(await p.getByRole('menuitem', { name: 'End now' }).count()), 'RP Ops: no Edit or End now on a notice, only Pick RPs');
    await p.getByRole('menuitem', { name: 'Select RPs' }).click(); await wait(600);
    await p.locator('#cnt-add').click(); await wait(300);
    await p.locator('.imp__opt', { hasText: 'Horizon Overseas' }).first().click(); await wait(200);
    await p.locator('.imp__acts').getByRole('button', { name: 'Done' }).click(); await wait(300);
    await p.getByRole('dialog').getByRole('button', { name: 'Add RPs and issue' }).click(); await wait(700);
    await p.getByRole('dialog').getByRole('button', { name: 'Close' }).last().click(); await wait(400);
    // UI review, 8 Dec (C21): who issued it and when is the status pill's tip
    const after = `${await row.innerText()} ${(await row.locator('[title]').evaluateAll((xs) => xs.map((x) => x.getAttribute('title')))).join(' ')}`;
    ok(/Upcoming|Active/.test(after) && after.includes('Issued by'), 'R423: picking the RPs issued it, with who and when: ' + after.replace(/\s+/g, ' ').slice(0, 160));
    ok(!errs.length, `RP Ops: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
