// Finance, 1 Dec (the commissions working session): every line opens as a record in a pop-up; a university line paid
// early (Expected or Ready to invoice) is recorded with its invoice number in one go; Credit note credits an invoiced
// line on its own (no new invoice, Why optional since 8 Dec) and its line shows no due date; Override changes a line's amount,
// and on an invoiced line says the amount doesn't change there.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const open = async (width) => {
    const ctx = await b.newContext({ viewport: { width, height: 900 } });
    await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    p.setDefaultTimeout(90000);
    await p.goto(URL + '#home', { timeout: 120000 }); await p.locator('main').first().waitFor({ timeout: 120000 }); await wait(1500);
    if (width > 800) await p.locator('.shell__side nav button', { hasText: /^Commission lines$/ }).first().click();
    else await p.evaluate(() => [...document.querySelectorAll('button,a')].find((x) => x.textContent.trim() === 'Commission lines')?.click());
    await wait(1000);
    const allTab = p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^All lines/ }); if (await allTab.count()) { await allTab.first().click(); await wait(800); }
    return { ctx, p, errs };
  };
  const menu = async (p, id, item) => { await p.locator('main tbody tr').filter({ hasText: id }).first().locator('button[aria-label^="More for"]').click(); await wait(300); const m = p.getByRole('menuitem', { name: item }); if (!(await m.count())) { await p.keyboard.press('Escape'); return false; } await m.first().click(); await wait(600); return true; };
  const search = async (p, q) => { await p.fill('#clines-q', q); await wait(600); };
  const rowOf = (p, status) => p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: new RegExp(`^${status}$`) }) });
  const idOf = async (r) => (await r.locator('td').nth(1).locator('.iw-strong').innerText()).trim();
  {
    const { ctx, p, errs } = await open(1440);
    // 1. the record
    const r0 = p.locator('main tbody tr').first(); const id0 = await idOf(r0);
    await r0.getByRole('button', { name: `Open ${id0}` }).click(); await wait(600);
    const rec = await p.getByRole('dialog').innerText();
    ok(rec.includes(id0) && /The line/.test(rec) && /Invoice and payment/.test(rec) && /Documents/.test(rec) && /Terms/.test(rec) && /How the amount was worked out/.test(rec) && /Log/.test(rec), `clicking ${id0} opens its record`);
    // Jovial, 8 Dec: the record's footer has the line's few actions as buttons, and the rest under More
    ok(await p.getByRole('dialog').locator('.lw-foot__acts').getByRole('button', { name: /^(More|Edit|Raise invoice|Mark paid|Credit note|View invoice)/ }).count() >= 1, 'the record has the line’s actions');
    await p.keyboard.press('Escape'); await wait(400);
    ok(await menu(p, id0, /^Open$/) && /What it is/.test(await p.getByRole('dialog').innerText()), 'Open in the ⋯ menu opens it too');
    await p.keyboard.press('Escape'); await wait(400);
    // 4. Override changes a Ready to invoice line's amount
    const ready = rowOf(p, 'Ready to invoice');
    const idR = await idOf(ready.first()); const idR2 = await idOf(ready.nth(1));
    await menu(p, idR, /^Edit$/);
    await p.fill('#cov-amount', '777'); await p.fill('#cov-reason', 'Rate agreed by email'); await p.getByRole('dialog').getByRole('button', { name: 'Save' }).click(); await wait(800);
    await search(p, idR);
    ok(/777/.test(await p.locator('main tbody tr').filter({ hasText: idR }).first().innerText()), `Override changes ${idR}’s amount to 777`);
    // 2. early payment on a Ready to invoice line: invoice number, then Paid
    // Jovial, 8 Dec: Mark paid replaces Record payment: no bank account or date (Xero has them), no second window to confirm
    await menu(p, idR, /Mark paid/);
    ok(await p.locator('#cmp-inv').count() === 1, 'paid early: Mark paid asks the invoice number');
    await p.getByRole('dialog').getByRole('button', { name: 'Mark paid' }).last().click(); await wait(300);
    ok(/Enter the invoice number/.test(await p.getByRole('dialog').innerText()), 'the invoice number is required');
    await p.fill('#cmp-inv', '77001');
    await p.getByRole('dialog').getByRole('button', { name: 'Mark paid' }).last().click(); await wait(900);
    const paidRow = await p.locator('main tbody tr').filter({ hasText: idR }).first().innerText();
    ok(/Paid/.test(paidRow) && /77001/.test(paidRow), `${idR} is Paid on invoice …77001`);
    // 3. Credit note on an Overdue line: credited in full, no new invoice
    await search(p, '');
    // 2 Dec (F44): the stages are on My work's Where everything is
    await p.locator('.shell__side nav button', { hasText: /^My work$/ }).first().click(); await wait(1000); await p.locator('main .cov .ovn-stage', { hasText: /Overdue/ }).first().click(); await wait(800);
    const idO = await idOf(rowOf(p, 'Overdue').first());
    const app = ((await rowOf(p, 'Overdue').first().locator('td').nth(2).innerText()).match(/GSP-\d+/) || [])[0];
    await menu(p, idO, /^Mark paid$/);
    ok(/on (GSP|INV)-/.test(await p.getByRole('dialog').innerText()), 'Mark paid shows the line’s invoice number');
    await p.keyboard.press('Escape'); await wait(400);
    ok(await menu(p, idO, /^Credit note$/), `${idO}: Credit note in the menu`);
    // Jovial and Suman, 8 Dec: the amount to credit (the whole line by default), no new invoice number; Why is optional, no confirm window
    ok(await p.locator('#ccn-xero').count() === 0 && Number((await p.inputValue(`#ccn2-${idO}`)).replace(/,/g, '')) > 0 && (await p.inputValue('#ccn2-no')) !== '', 'credit note: whole line by default, its number filled in, no new invoice number');
    await p.fill('#ccn2-no', '4401'); await p.getByRole('dialog').getByRole('button', { name: 'Raise credit note' }).click(); await wait(1000);
    await p.getByRole('button', { name: 'Clear filters' }).click().catch(() => {}); await wait(400); await search(p, app);
    // the credit-note line is on its own CN number (its Invoice cell); the line it credits in full now reads Paid, settled by it (R491)
    const invCol = (await p.locator('main thead th').allInnerTexts()).findIndex((h) => /^Invoice/.test(h.trim()));
    const cnRows = p.locator('main tbody tr').filter({ has: p.locator(`td:nth-child(${invCol + 1})`, { hasText: /^CN-/ }) });
    const cnRow = cnRows.first();
    ok(await cnRows.count() === 1, 'the credit note line is there');
    // UI review, 8 Dec (C5): a status's why is on its info mark (its label), not cut short under the pill
    const whyOf = async (row) => ((await row.locator('.clines__why').count()) ? await row.locator('.clines__why').first().getAttribute('aria-label') : '') ?? '';
    const origRow = p.locator('main tbody tr').filter({ hasText: idO }).filter({ hasNot: p.locator('td', { hasText: /^CN-/ }) }).first();
    const orig = `${await origRow.innerText()} ${await whyOf(origRow)}`;
    ok(/\bPaid\b/.test(orig) && /Settled by credit note CN-4401/.test(orig) && !/\bInvoiced\b|Overdue/.test(orig.replace(/Settled by credit note.*/, '')), `QA r3 B5, R491: ${idO}, credited in full, reads Paid, settled by CN-4401 (${orig.replace(/\s+/g, ' ').slice(0, 90)})`);
    ok((await cnRow.locator('td').nth((await p.locator('main thead th').allInnerTexts()).findIndex((h) => /^Due/.test(h.trim()))).innerText()).trim().split('\n')[0].trim() === '—', 'a credit note line has no due date');
    // Finance, 1 Dec: Record payment shows each line's invoice number
    // Change status: part of Edit, inside the record (Jovial, 8 Dec: one window; no Change status of its own)
    await search(p, idR2); await menu(p, idR2, /^Open$/);
    await p.getByRole('dialog').locator('.lw-foot').getByRole('button', { name: /^Edit/ }).click(); await wait(600);
    const pane = p.getByRole('dialog').locator('.lw-pane');
    ok(await p.getByRole('dialog').count() === 1 && await pane.locator('#cov-status').count() === 1, 'Edit opens inside the record, with the status in it');
    ok(/Reason \(optional\)/.test(await pane.innerText()), 'Edit: the reason is optional (Jovial, 10 Dec)');
    // Jovial, 17 Dec (U22, rule 17): Held is never set by hand; set the first status it offers
    const offered = (await pane.locator('#cov-status option').allInnerTexts()).map((x) => x.trim()).filter((x) => x && x !== 'No change');
    ok(!offered.includes('Held') && offered.length > 0, `Edit's status offers no Held (${offered.join(', ')})`);
    const setTo = offered[0];
    await p.selectOption('#cov-status', { label: setTo }); await p.fill('#cov-reason', 'Waiting for the university’s statement');
    await pane.getByRole('button', { name: 'Save' }).click(); await wait(900);
    ok(await p.locator('.lw').count() === 1 && !(await p.locator('.lw-pane').count()), 'the record stays open, the form closed');
    await p.keyboard.press('Escape'); await wait(500);
    const stRow = p.locator('main tbody tr').filter({ hasText: idR2 }).first();
    const st = `${await stRow.innerText()} ${await whyOf(stRow)}`;
    ok(st.includes(setTo) && st.includes(`Status set to ${setTo} by`), `${idR2}: status set by hand to ${setTo}, and says by whom and why`);
    // 4. on an invoiced line, Override is only its due date or hold, and says the amount doesn't change
    await search(p, ''); await p.getByRole('button', { name: 'Clear filters' }).first().click().catch(() => {}); await wait(400);
    await p.locator('main .cln-pipe .cln-stage', { hasText: /^Invoiced/ }).click(); await wait(500);
    const idK = await idOf(rowOf(p, '(Invoiced|Overdue)').first());
    // Jovial, 8 Dec: Edit on an invoiced line goes where its state allows: edited in place until exported (E38) or this
    // month (R493); otherwise its due date or hold only, the amount locked
    await menu(p, idK, /^Edit/);
    const ed = await p.getByRole('dialog').innerText();
    ok(/Edit amount|this month/.test(ed) || ((await p.locator('#cov-amount').count()) && (await p.locator('#cov-amount').isDisabled()) && /doesn’t change here/.test(ed)), `Edit on an invoiced line: ${ed.split('\n')[0]}`);
    await p.keyboard.press('Escape');
    ok(!errs.length, `no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  {
    const { ctx, p, errs } = await open(390);
    const r0 = p.locator('main tbody tr').first(); const id0 = await idOf(r0);
    await r0.getByRole('button', { name: `Open ${id0}` }).click(); await wait(700);
    const ov = await p.evaluate(() => { const s = document.querySelector('.sheet'); const r = s.getBoundingClientRect(); return [...s.querySelectorAll('*')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && q.right > r.right + 1 && !(e.closest('[role=tablist]') && e.closest('[role=tablist]') !== e); }).slice(0, 3).map((e) => e.tagName + '.' + e.className).join(' | '); });
    ok(!ov, `390px: the record fits (its tab strip scrolls sideways) ${ov}`);
    ok(!errs.length, `390px: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
