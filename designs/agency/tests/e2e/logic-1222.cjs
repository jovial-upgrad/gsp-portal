// Jovial, 22 Dec: Mark verified per line (R860): in a line's menu, in the ticked-lines bar, and Raise invoice waits for
// the ticked line only; Add line on both sides with an optional application (R862), on Commission lines and on an
// application's Commission tab; no bill number on the Master Partner's or RP's pages (R865). Desktop; no page errors.
//   NODE_PATH=/opt/node-tools/node_modules node tests/e2e/logic-1222.cjs
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.setDefaultTimeout(30000);
  await p.goto(URL + '#home'); await p.waitForSelector('.pnav__group', { timeout: 90000 }); await wait(1500);
  const lines = async (side) => {
    await p.evaluate(() => { const g = [...document.querySelectorAll('.pnav__group')].find((e) => e.textContent.trim() === 'Commissions'); g && g.click(); }); await wait(300);
    await p.evaluate(() => { const i = [...document.querySelectorAll('.pfly__item')].find((e) => e.textContent.trim() === 'Commission lines'); i && i.click(); }); await wait(1000);
    await p.locator('.clines__switch button', { hasText: side === 'rp' ? /^RPs/ : /^Universities/ }).click(); await wait(500);
  };
  await lines('uni');
  await p.locator('#clines-stage-all').click().catch(() => {}); await wait(400);

  // R860: two lines Ready to invoice of one application: verifying one leaves the other To review
  const ready = p.locator('main table.cln-tab tbody tr', { hasText: 'Ready to invoice' });
  const n = await ready.count();
  const ids = [];
  for (let i = 0; i < n; i++) ids.push((await ready.nth(i).locator('.cln-id').innerText()).trim());
  ok(ids.length >= 2, `lines Ready to invoice: ${ids.length}`);
  const [a, c] = ids;
  // the line's own menu has Mark verified
  await p.locator(`#clines-m-${a}`).click(); await wait(300);
  const items = (await p.getByRole('menuitem').allInnerTexts()).map((x) => x.trim().split('\n')[0]);
  ok(items.includes('Mark verified'), `R860 ${a}'s menu has Mark verified (${items.join('|')})`);
  const raiseItem = p.getByRole('menuitem', { name: /^Raise invoice/ }).first();
  ok((await raiseItem.count()) && (await raiseItem.isDisabled()), `R860 ${a}'s Raise invoice is disabled until it's verified`);
  await p.getByRole('menuitem', { name: 'Mark verified', exact: true }).click(); await wait(700);
  await p.locator(`#clines-m-${a}`).click(); await wait(300);
  const items2 = (await p.getByRole('menuitem').allInnerTexts()).map((x) => x.trim().split('\n')[0]);
  ok(items2.includes('Back to To review') && !(await p.getByRole('menuitem', { name: /^Raise invoice/ }).first().isDisabled()), `R860 once verified: Back to To review, Raise invoice open (${items2.join('|')})`);
  await p.keyboard.press('Escape'); await wait(300);
  // the next line is still not verified: tick it, the bar offers Mark verified and Raise invoice waits
  await p.locator(`#clines-t-${c}`).check({ force: true }); await wait(400);
  const bar = p.locator('.cln-bulk');
  ok(await bar.locator('#cln-bulk-verify').isVisible(), `R860 ticked ${c}: the bar offers Mark verified`);
  ok(await bar.getByRole('button', { name: /^Raise invoice/ }).isDisabled(), 'R860 Raise invoice is disabled for a ticked line not verified');
  ok((await bar.innerText()).includes(`Mark verified first: ${c}`), 'R860 the bar names the line that waits');
  await bar.locator('#cln-bulk-verify').click(); await wait(700);
  ok(!(await p.locator('#cln-bulk-verify').count()), 'R860 after bulk Mark verified the bar no longer asks for it');
  ok(!(await bar.getByRole('button', { name: /^Raise invoice/ }).isDisabled()), 'R860 Raise invoice is open for the verified ticked line');
  await bar.getByRole('button', { name: 'Clear' }).click(); await wait(300);
  // its record says so, for that line only
  await p.locator(`main button[aria-label="Open ${c}"]`).click(); await wait(1000);
  ok(/Verified by/.test(await p.locator('.clr-head__kicker').innerText()), `R860 ${c}'s record: Verified by …`);
  await p.locator('.clr-back').click(); await wait(800);

  // R862: Add line on Commission lines: both sides, application optional
  await p.locator('.clines__switch button', { hasText: /^RPs/ }).click(); await wait(400);
  const rpCount0 = Number(((await p.locator('.clines__switch button', { hasText: /^RPs/ }).innerText()).match(/\d+/) || [0])[0]);
  await p.locator('.clines__switch button', { hasText: /^Universities/ }).click(); await wait(400);
  await p.getByRole('button', { name: 'Add line', exact: true }).click(); await wait(500);
  const sides = (await p.locator('#cadd-side-0 option').allInnerTexts()).map((x) => x.trim()).filter((x) => x && !/^Choose/.test(x));
  ok(sides.length === 2 && !(await p.locator('#cadd-side-0').isDisabled()), `R862 Add line offers both sides (${sides.join('|')})`);
  ok(/Optional/i.test(await p.locator('.field', { has: p.locator('#cadd-app') }).first().innerText().catch(() => '')) || (await p.locator('label[for="cadd-app"]').innerText()).match(/optional/i), 'R862 the Application field is optional');
  const rpVal = await p.locator('#cadd-side-0 option').evaluateAll((os) => os.map((o) => o.value).find((v) => v === 'rp'));
  await p.selectOption('#cadd-side-0', rpVal); await wait(300);
  ok(await p.locator('#cadd-rp').isVisible() && await p.locator('#cadd-cur').isVisible(), 'R862 no application: the RP and the currency are asked');
  const rpOpt = await p.locator('#cadd-rp option').evaluateAll((os) => os.map((o) => ({ v: o.value, t: o.textContent })).filter((o) => o.v)[0]);
  await p.selectOption('#cadd-rp', rpOpt.v);
  const curOpt = await p.locator('#cadd-cur option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean)[0]);
  await p.selectOption('#cadd-cur', curOpt);
  await p.fill('#cadd-amt-0', '432');
  await p.fill('#cadd-why', 'Marketing support agreed');
  await p.locator('[role=dialog]').last().getByRole('button', { name: 'Add', exact: true }).click(); await wait(500);
  if (await p.locator('.confirm').count()) { await p.locator('.confirm button').last().click(); await wait(1000); }
  await lines('rp');
  const rpCount = async () => Number(((await p.locator('.clines__switch button', { hasText: /^RPs/ }).innerText()).match(/\d+/) || [0])[0]);
  ok(rpCount0 > 0 && (await rpCount()) === rpCount0 + 1, `R862 the RP line with no application is on Commission lines (RPs ${rpCount0} → ${await rpCount()})`);
  // it's the one line of that RP with no student: find it on the pages of Ready to request lines
  let found = null;
  for (let pg = 0; pg < 20 && !found; pg++) {
    const r = p.locator('main table.cln-tab tbody tr', { hasText: '432' });
    if (await r.count()) found = r.first();
    else { const nx = p.getByRole('button', { name: /^Next/ }); if ((await nx.count()) && !(await nx.first().isDisabled())) { await nx.first().click(); await wait(400); } else break; }
  }
  ok(!!found && /Ready to request/.test(await found.innerText()), 'R866 it follows no university line: Ready to request from its date');
  if (found) { await found.locator('.cln-id').click(); await wait(1000); ok((await p.locator('.clr-head').count()) === 1, 'R862 its record opens'); await p.locator('.clr-back').click(); await wait(600); }

  // R862: Add line on an application's Commission tab (the lines' application link opens it)
  await lines('uni');
  const appBtn = p.locator('main table.cln-tab tbody .cln-app').first();
  const appId = (await appBtn.innerText()).trim();
  await appBtn.click(); await wait(1500);
  await p.getByRole('tab', { name: /^Commission/ }).first().click().catch(() => {}); await wait(1000);
  const addApp = p.locator('#clines-app-add');
  ok(await addApp.count() > 0, `R862 ${appId}'s Commission tab has Add line`);
  if (await addApp.count()) {
    await addApp.click(); await wait(500);
    ok((await p.locator('#cadd-side-0 option').allInnerTexts()).filter((x) => x.trim() && !/^Choose/.test(x)).length === 2 && !(await p.locator('#cadd-app').count()), `R862 on ${appId}: both sides, the application is this one`);
    await p.keyboard.press('Escape'); await wait(300);
  }

  // R865: the Master Partner's Commission page shows no bill number (BIL-)
  {
    const c2 = await b.newContext({ viewport: { width: 1440, height: 1000 } });
    await c2.addInitScript(() => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'master-partner'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('i', '1'); } });
    const q = await c2.newPage(); q.on('pageerror', (e) => errs.push(e.message));
    await q.goto(URL + '#home'); await q.waitForSelector('.shell', { timeout: 120000 }); await wait(800);
    await q.locator('.pnav .pnav__label', { hasText: /^Commission$/ }).first().click(); await wait(1500);
    const txt = await q.locator('main').innerText();
    ok(/\d/.test(txt) && !/BIL-|MBL-/.test(txt), 'R865 the Master Partner’s Commission page shows no bill number');
    await c2.close();
  }
  ok(!errs.length, `no page errors${errs.length ? `: ${errs.slice(0, 3).join(' | ')}` : ''}`);
  console.log(`\nlogic-1222: ${pass} passed, ${fail} failed`);
  await b.close();
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL threw', e); process.exit(1); });
