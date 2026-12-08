// Jovial, 3 Dec (in Suman's doc; R281, R282): a university pays less, nothing more coming. As GSP · Finance on
// Commission lines: a line invoiced this month (not in an Export for Xero yet) is edited down to what was paid and Paid,
// no credit note; a line already exported (an earlier month) is credited in full and invoiced again. Record payment's
// next sheet says which path each line takes and why. The RP's line, and a notice line on top, shrink in proportion and
// say so. Then the RP's Commission page. SHOT=<prefix> saves screenshots. No page errors.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const SHOT = process.env.SHOT || '';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: SHOT ? 2 : 1 });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.setDefaultTimeout(90000);
  await p.goto(URL + '#home', { timeout: 240000 }); await p.locator('.shell__side').waitFor({ timeout: 240000 }); await wait(1500);
  await p.locator('.shell__side nav button', { hasText: /^Commission lines$/ }).first().click(); await wait(1000);
  await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^All lines/ }).first().click({ timeout: 1500 }).catch(() => {}); await wait(800);
  const idOf = async (r) => (await r.locator('td').nth(1).locator('.iw-strong').innerText()).trim();
  const menu = async (r) => { await r.locator('button[aria-label^="More for"]').evaluate((e) => { e.scrollIntoView({ block: 'center' }); e.click(); }); await wait(400); };
  const pay = async (row, id, share, bankNo) => {
    await menu(row);
    await p.getByRole('menuitem', { name: 'Record payment' }).click(); await wait(500);
    const owed = Number((await p.inputValue(`#cpay-${id}`)).replace(/,/g, ''));
    await p.fill(`#cpay-${id}`, String(Math.round(owed * share * 100) / 100));
    const opts = await p.locator('#cpay-bank option').allInnerTexts();
    await p.selectOption('#cpay-bank', { label: opts.find((o) => /\(\d{6}, /.test(o)) });
    await p.fill('#cpay-got', String(Math.round(owed * share)));
    await p.getByRole('dialog').getByRole('button', { name: 'Record payment' }).last().click(); await wait(400);
    await p.getByRole('alertdialog').getByRole('button', { name: 'Record payment' }).click(); await wait(900);
  };

  // 1. The same month: a study period 1 line with a notice line on top (GSP-23610), invoiced now, then paid 80%
  const app = 'GSP-23610';
  await p.fill('#clines-q', app); await wait(700);
  const ready = p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: /^Ready to invoice$/ }) }).filter({ hasText: 'Year 1, S1' }).first();
  const id = await idOf(ready);
  await menu(ready);
  await p.getByRole('menuitem', { name: /^Raise invoice/ }).first().click(); await wait(700);
  await p.locator('[role=dialog] input').first().fill('SAME-0001');
  await p.getByRole('dialog').getByRole('button', { name: /Raise invoice|Record|Raise/ }).last().click(); await wait(600);
  const c1 = p.getByRole('alertdialog').getByRole('button').last(); if (await c1.count()) { await c1.click(); await wait(900); }
  await p.fill('#clines-q', id); await wait(700);
  await pay(p.locator('main tbody tr').filter({ hasText: id }).first(), id, 0.8);
  const sheet1 = await p.getByRole('dialog').innerText();
  ok(/Paid less, nothing more coming/.test(sheet1) && /Edit the invoice line/.test(sheet1) && /Not in an Export for Xero yet/.test(sheet1) && /No credit note/.test(sheet1), 'same month: the sheet says it edits the invoice line, and why (not exported yet)');
  ok(await p.locator('#cspay-no').count() === 0, 'same month: no new invoice number asked');
  ok(/reduced to 80%/.test(sheet1), 'same month: the RP lines are reduced to 80%');
  if (SHOT) await p.screenshot({ path: `${SHOT}-same-month-sheet.png` });
  await p.fill('#cspay-why', 'Statement shows the lower fee');
  await p.getByRole('dialog').getByRole('button', { name: 'Edit and record' }).click(); await wait(400);
  if (SHOT) await p.screenshot({ path: `${SHOT}-same-month-confirm.png` });
  await p.getByRole('alertdialog').getByRole('button', { name: 'Edit and record' }).click(); await wait(1200);
  await p.fill('#clines-q', app); await wait(800);
  const t1 = await p.locator('main tbody').innerText();
  ok(/SAME-0001/.test(t1) && /Paid less: .+ edited down before export/.test(t1) && !/CN-SAME-0001/.test(t1), 'same month: the line is Paid on SAME-0001, edited down, no credit note');
  if (SHOT) await p.screenshot({ path: `${SHOT}-same-month-uni-lines.png`, fullPage: true });
  await p.locator('main button', { hasText: /^RPs\s*\d/ }).first().click(); await wait(800);
  await p.fill('#clines-q', app); await wait(800);
  const t1r = await p.locator('main tbody').innerText();
  ok((t1r.match(/Reduced to 80% because the university paid/g) || []).length >= 2, 'same month: the RP share line and the notice line on top both read "Reduced to 80% because the university paid …"');
  if (SHOT) await p.screenshot({ path: `${SHOT}-same-month-rp-lines.png`, fullPage: true });

  // 2. An earlier month, already exported: an Overdue line paid 50%
  await p.locator('main button', { hasText: /^Universities\s*\d/ }).first().click(); await wait(800);
  await p.fill('#clines-q', ''); await wait(600);
  await p.locator('main button', { hasText: /^Invoiced\s*\d/ }).first().click(); await wait(800);
  const od = p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: /^(Overdue|Invoiced)$/ }) }).filter({ hasNotText: 'SAME-0001' }).first();
  const id2 = await idOf(od);
  await p.fill('#clines-q', id2); await wait(700);
  await pay(p.locator('main tbody tr').filter({ hasText: id2 }).first(), id2, 0.5);
  const sheet2 = await p.getByRole('dialog').innerText();
  ok(/Credit note and new invoice/.test(sheet2) && /Exported to Xero in \w+ \d{4}/.test(sheet2) && /CN-/.test(sheet2), 'earlier month: the sheet says credit note and new invoice, because it was exported');
  ok(await p.locator('#cspay-no').count() === 1, 'earlier month: the new invoice number is asked');
  if (SHOT) await p.screenshot({ path: `${SHOT}-earlier-month-sheet.png` });
  await p.fill('#cspay-no', '90777');
  await p.fill('#cspay-why', 'Paid on the lower fee');
  await p.getByRole('dialog').getByRole('button', { name: 'Credit and re-invoice' }).click(); await wait(400);
  await p.getByRole('alertdialog').getByRole('button', { name: 'Credit and re-invoice' }).click(); await wait(1200);
  await p.locator('main button', { hasText: /^All\s*\d/ }).first().click(); await wait(600);
  await p.fill('#clines-q', '90777'); await wait(700);
  const t2 = await p.locator('main tbody').innerText();
  ok(/INV-90777/.test(t2) && /Paid/.test(t2) && /credited on CN-/.test(t2), 'earlier month: INV-90777 Paid, credited on CN-…');
  if (SHOT) await p.screenshot({ path: `${SHOT}-earlier-month-lines.png`, fullPage: true });
  ok(!errs.length, `no page errors ${errs.join(' | ')}`);
  await ctx.close();

  // 3. The RP's Commission page, 1440 and 390
  for (const width of [1440, 390]) {
    const c = await b.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: SHOT ? 2 : 1 });
    await c.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.setItem('gsp-proto-role', 'rp-admin'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
    const q = await c.newPage(); const e2 = []; q.on('pageerror', (e) => e2.push(e.message));
    await q.goto(URL + '#home', { timeout: 240000 }); await wait(2500);
    await q.evaluate(() => { const x = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === 'Commission'); x && x.click(); }); await wait(1200);
    ok(/^Commission$/.test((await q.locator('main h1').first().innerText()).trim()), `${width}px: the RP's page is Commission`);
    const nav = await q.evaluate(() => document.body.innerText);
    ok(!/Earnings/.test(nav), `${width}px: nothing on the RP's screen reads Earnings`);
    ok((await q.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `${width}px: nothing off the page`);
    if (SHOT) await q.screenshot({ path: `${SHOT}-rp-commission-${width}.png`, fullPage: true });
    await q.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Commission lines/ }).first().click(); await wait(600);
    if (SHOT) await q.screenshot({ path: `${SHOT}-rp-commission-lines-${width}.png`, fullPage: true });
    ok(!e2.length, `${width}px: no page errors ${e2.join(' | ')}`);
    await c.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
