// The Finance sign-off checklist (30 Nov), in the browser, as GSP · Finance: the screens of the commission test case
// list (CM-xxx) that the other browser tests don't already cover. Writes tests/e2e/finance-checklist.json.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const URL = process.env.GSP_URL || require('url').pathToFileURL(path.resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const out = [];
let pass = 0, fail = 0;
const ok = (ids, c, m) => { c ? pass++ : fail++; out.push({ ids, name: m, pass: !!c }); console.log(`${c ? 'PASS' : 'FAIL'} [${ids}] ${m}`); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const dialog = () => p.locator('[role=dialog]:visible').last();
  const confirm = async (name) => { await p.getByRole('alertdialog').getByRole('button', { name }).click(); await wait(900); };
  const close = async () => { await p.keyboard.press('Escape'); await wait(400); };
  const menu = async (row, item) => { await row.locator('button[aria-label^="More for"]').click(); await wait(300); const mi = p.getByRole('menuitem', { name: item }); const n = await mi.count(); if (n) { await mi.first().click(); await wait(600); } else await p.keyboard.press('Escape'); return n > 0; };
  const search = async (q) => { await p.fill('#clines-q', q); await wait(500); };
  // Jovial, 8 Dec: the three dots keep the few common actions; the rest are in the line's record (a footer button or More)
  const recMenu = async (row, item) => { if (!(await menu(row, /^Open$/))) return false; const bt = p.locator('.lw-foot__acts > button').filter({ hasText: item }); if (await bt.count()) { await bt.first().click(); await wait(600); return true; } await p.locator('.lw-foot').getByRole('button', { name: /^More/ }).click(); await wait(300); const mi = p.getByRole('menuitem', { name: item }); if (await mi.count()) { await mi.first().click(); await wait(600); return true; } await p.keyboard.press('Escape'); await close(); return false; };
  try {
    await p.goto(URL + '#home'); await p.waitForSelector('.shell__side nav button', { timeout: 120000 }); await wait(1500);
    // CM-019 (2 Dec, F44/F47): My work opens with Where everything is, and setup problems are tasks there
    await p.locator('.shell__side nav button', { hasText: /^My work$/ }).first().click(); await wait(1200);
    const todo = await p.locator('main').innerText();
    ok('CM-019', /Where everything is/.test(todo) && /Ready to invoice/.test(todo), 'My work opens with Where everything is');

    // CM-065–CM-069: Raise invoice (from My work's Ready to invoice stage)
    await p.locator('main .cov .ovn-stage', { hasText: /Ready to invoice/ }).first().click(); await wait(800);
    const rows = p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: /^Ready to invoice$/ }) });
    const r1 = rows.first();
    const id1 = (await r1.locator('td').nth(1).locator('.iw-strong').innerText()).trim();
    await p.locator(`#clines-t-${id1}`).check({ force: true }); await wait(300);
    await p.getByRole('button', { name: 'Raise invoice' }).first().click(); await wait(600);
    const sheet = await dialog().innerText();
    ok('CM-065', /Invoice number/.test(sheet) && !/from Xero/.test(sheet), 'Raise invoice asks the invoice number Finance types (no “from Xero”)');
    await dialog().getByRole('button', { name: 'Raise invoice' }).click(); await wait(300);
    ok('CM-066', /Enter the invoice number/.test(await dialog().innerText()), 'no number: “Enter the invoice number.”');
    await p.fill('#cxero-no', '77001');
    await dialog().getByRole('button', { name: 'Raise invoice' }).click(); await wait(400);
    if (await p.getByRole('alertdialog').count()) await confirm(/Raise/);
    await wait(500);
    const toast = await p.locator('body').innerText();
    ok('CM-065', /INV-77001/.test(toast), 'saved with the prefix: INV-77001');
    await p.getByRole('button', { name: 'Clear filters' }).click().catch(() => {}); await wait(400);
    await search(id1);
    const r1b = p.locator('main tbody tr').filter({ hasText: id1 }).first();
    ok('CM-065', /Invoiced|Overdue/.test(await r1b.innerText()), `${id1} is Invoiced`);
    // the same number again
    await search('');
    await p.locator('main .clines__switch button, main button', { hasText: /^All lines/ }).first().click({ timeout: 1500 }).catch(() => {}); await wait(400);
    await p.locator('#clines-status').selectOption({ label: 'Ready to invoice' }).catch(() => {}); await wait(500);
    const r2 = p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: /^Ready to invoice$/ }) }).first();
    if (await r2.count()) {
      const id2 = (await r2.locator('td').nth(1).locator('.iw-strong').innerText()).trim();
      await p.locator(`#clines-t-${id2}`).check({ force: true }); await wait(300);
      await p.getByRole('button', { name: 'Raise invoice' }).first().click(); await wait(600);
      await p.fill('#cxero-no', '77001');
      await dialog().getByRole('button', { name: 'Raise invoice' }).click(); await wait(300);
      ok('CM-066', /already used/.test(await dialog().innerText()), 'the same number again: “That number is already used.”');
      await close();
      await p.locator(`#clines-t-${id2}`).uncheck({ force: true }).catch(() => {});
    }
    // CM-068, CM-069: View invoice: GST shown where it applies, no Send again
    await p.locator('#clines-status').selectOption({ index: 0 }).catch(() => {});
    await search(id1);
    if (await menu(p.locator('main tbody tr').filter({ hasText: id1 }).first(), 'View invoice')) {
      const inv = (await dialog().innerText()) + (await p.frameLocator('.cinvoice__frame').locator('body').innerText().catch(() => '')); 
      
      ok('CM-068', /Total/.test(inv) && inv.includes(id1), `View invoice shows the invoice with ${id1} and its total`);
      ok('CM-069', !(await dialog().getByRole('button', { name: /Send again/ }).count()), 'no Send again (Xero sends it after the import)');
      await close();
    } else ok('CM-068, CM-069', false, 'View invoice in the line’s menu');

    // CM-071, CM-076, CM-086 (Jovial and Suman, 8 Dec): Record payment's bank account and date, and Change amount, are gone:
    // Mark paid asks neither (Xero has them), and a credit note with no amount says so
    if (await menu(p.locator('main tbody tr').filter({ hasText: id1 }).first(), /^Mark paid/)) {
      const t = await dialog().innerText();
      ok('CM-071', !(await p.locator('#cpay-bank').count()) && !(await p.locator('#cpay-date').count()), 'Mark paid asks no bank account or date');
      await close();
    } else ok('CM-071', false, 'Mark paid in the line’s menu');
    if (await menu(p.locator('main tbody tr').filter({ hasText: id1 }).first(), /^Credit note$/)) {
      await p.fill(`#ccn2-${id1}`, '');
      await dialog().getByRole('button', { name: 'Raise credit note' }).click(); await wait(300);
      ok('CM-086', /Enter the amount to credit/.test(await dialog().innerText()), 'a credit note with no amount: “Enter the amount to credit.”');
      ok('CM-083', !(await p.locator('#ccn-xero').count()), 'no new invoice number asked');
      await close();
    } else ok('CM-086', false, 'Credit note in the line’s menu');

    // CM-143 Override, CM-144 Hold, CM-145 History on an unkept line
    await search('');
    await p.locator('#clines-status').selectOption({ label: 'Expected' }).catch(() => {}); await wait(500);
    const ex = p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: /^Expected$/ }) }).first();
    const exId = (await ex.locator('td').nth(1).locator('.iw-strong').innerText()).trim();
    if (await menu(ex, /^Edit$/)) {
      const amt = Number((await p.inputValue('#cov-amount')).replace(/,/g, '')) || 100;
      await p.fill('#cov-amount', String(Math.round(amt + 50)));
      if (!(await p.inputValue('#cov-due'))) await p.fill('#cov-due', '2027-01-15');
      await p.fill('#cov-reason', 'Checklist: agreed with the university');
      await dialog().getByRole('button', { name: /^(Save|Override)/ }).last().click(); await wait(400);
      if (await p.getByRole('alertdialog').count()) await confirm(/Override|Save/);
      await p.locator('#clines-status').selectOption({ index: 0 }).catch(() => {});
      await search(exId);
      // UI review, 8 Dec (C5): what's behind a status is on its info mark
      ok('CM-143', /Overridden/.test(`${await p.locator('main tbody').innerText()} ${(await p.locator('main tbody .clines__why').evaluateAll((xs) => xs.map((x) => x.getAttribute('aria-label')))).join(' ')}`), `Override: ${exId} shows Overridden`);
    } else ok('CM-143', false, 'Edit (Override) in the line’s menu');
    // the record comes back after an action: close it; History is the record's Log tab (8 Dec)
    if (await p.locator('.lw').count()) await close();
    if (await menu(p.locator('main tbody tr').filter({ hasText: exId }).first(), /^Open$/)) {
      await p.locator('.lw [role=tab]', { hasText: /^Log/ }).first().click(); await wait(300);
      const h = await dialog().innerText(); 
      ok('CM-145', /Rhythm Jain/.test(h) && /overr/i.test(h), 'History: who and what (the override)');
      await close();
    } else ok('CM-145', false, 'the record’s Log');

    // CM-094: Not payable lines can't be ticked
    await search('');
    await p.locator('#clines-status').selectOption({ label: 'Not payable' }).catch(() => {}); await wait(500);
    const np = p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: /^Not payable$/ }) }).first();
    if (await np.count()) ok('CM-094', (await np.locator('input[type=checkbox], [id^=clines-t-]').count()) === 0, 'a Not payable line has no tick box');
    await p.locator('#clines-status').selectOption({ index: 0 }).catch(() => {});

    // CM-092: bulk withdrawals sheet
    await p.getByRole('button', { name: 'Upload withdrawals' }).click(); await wait(600);
    ok('CM-092', /CSV|file/i.test(await dialog().innerText()), 'Students withdrew takes the university’s CSV');
    await close();

    // CM-146: Export CSV downloads
    // Jovial, 8 Dec: Export CSV picks its columns first (every one ticked), then Download CSV
    await p.locator('#clines-export').click().then(() => p.getByRole('menuitem', { name: 'Export CSV' }).click()); await new Promise((r) => setTimeout(r, 500));
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).catch(() => null), p.getByRole('dialog').getByRole('button', { name: 'Download CSV' }).click()]);
    ok('CM-146', !!dl && /\.csv$/.test(dl?.suggestedFilename() ?? ''), `Export CSV downloads ${dl?.suggestedFilename() ?? 'nothing'}`);

    // CM-097: a clawback more than was paid is refused
    await p.locator('#clines-status').selectOption({ label: 'Paid' }).catch(() => {}); await wait(500);
    const pd = p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: /^Paid$/ }) }).filter({ hasText: /Course commission/ }).first();
    if ((await pd.count()) && (await recMenu(pd, 'Record clawback'))) {
      await p.fill('#ccb-amount', '99999999');
      await p.fill('#ccb-why', 'test').catch(() => {});
      await dialog().getByRole('button', { name: /Record clawback/ }).last().click(); await wait(300);
      ok('CM-097', /at most|more than|up to/i.test(await dialog().innerText()), 'a clawback above what was paid is refused');
      await close();
    } else ok('CM-097', false, 'Record clawback on a paid line');
    // the line's record comes back once the clawback window closes (8 Dec): close it
    await wait(400); if (await p.locator('.lw').count()) await close();
    await p.locator('#clines-status').selectOption({ index: 0 }).catch(() => {});

    // CM-006: University terms: GST per university
    await p.locator('.shell__side nav button', { hasText: /^Setup$/ }).first().click().catch(() => {}); await wait(900);
    
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^University terms/ }).first().click(); await wait(600);
    await p.locator('main tbody tr').first().locator('button[aria-label^="More"]').click().catch(() => {}); await wait(300);
    const edit = p.getByRole('menuitem', { name: /^Edit/ }).first();
    if (await edit.count()) {
      await edit.click(); await wait(800);
      ok('CM-006', (await p.locator('#cut-gst').count()) === 1, 'University terms: its own GST %');
      await close();
    } else ok('CM-006', false, 'Setup › University terms › Edit');
    ok('All', !errs.length, `no page errors ${errs.slice(0, 2).join(' | ')}`);
  } catch (e) {
    ok('All', false, `the walk stopped: ${String(e.message).split('\n')[0]}`);
  }
  await b.close();
  fs.writeFileSync(path.join(__dirname, 'finance-checklist.json'), JSON.stringify(out, null, 1));
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
