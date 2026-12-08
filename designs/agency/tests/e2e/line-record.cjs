// Finance, 1 Dec (the commissions working session): every line opens as a record in a pop-up; a university line paid
// early (Expected or Ready to invoice) is recorded with its invoice number in one go; Credit note credits an invoiced
// line on its own (no new invoice, Why required) and its line shows no due date; Override changes a line's amount,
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
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^All lines/ }).first().click({ timeout: 1500 }).catch(() => {}); await wait(800);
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
    ok(rec.includes(id0) && /What it is/.test(rec) && /Invoice and payment/.test(rec) && /Documents/.test(rec) && /University terms/.test(rec) && /Working/.test(rec) && /Log/.test(rec), `clicking ${id0} opens its record`);
    ok(await p.getByRole('dialog').getByRole('button', { name: /^Actions/ }).count() === 1, 'the record has the line’s actions');
    await p.keyboard.press('Escape'); await wait(400);
    ok(await menu(p, id0, /^Open$/) && /What it is/.test(await p.getByRole('dialog').innerText()), 'Open in the ⋯ menu opens it too');
    await p.keyboard.press('Escape'); await wait(400);
    // 4. Override changes a Ready to invoice line's amount
    const ready = rowOf(p, 'Ready to invoice');
    const idR = await idOf(ready.first()); const idR2 = await idOf(ready.nth(1));
    await menu(p, idR, 'Override');
    await p.fill('#cov-amount', '777'); await p.fill('#cov-reason', 'Rate agreed by email'); await p.getByRole('dialog').getByRole('button', { name: 'Save' }).click(); await wait(800);
    await search(p, idR);
    ok(/777/.test(await p.locator('main tbody tr').filter({ hasText: idR }).first().innerText()), `Override changes ${idR}’s amount to 777`);
    // 2. early payment on a Ready to invoice line: invoice number, then Paid
    await menu(p, idR, /Record payment/);
    ok(await p.locator('#cpay-inv').count() === 1, 'paid early: Record payment asks the invoice number');
    await p.getByRole('dialog').getByRole('button', { name: 'Record payment' }).last().click(); await wait(300);
    ok(/Enter the invoice number/.test(await p.getByRole('dialog').innerText()), 'the invoice number is required');
    await p.fill('#cpay-inv', '77001');
    const opts = await p.locator('#cpay-bank option').allInnerTexts(); await p.selectOption('#cpay-bank', { label: opts.find((o) => /\(\d{6}, /.test(o)) });
    if (!(await p.inputValue('#cpay-got'))) await p.fill('#cpay-got', '777');
    await p.getByRole('dialog').getByRole('button', { name: 'Record payment' }).last().click(); await wait(400);
    await p.getByRole('alertdialog').getByRole('button', { name: 'Record payment' }).click(); await wait(900);
    const paidRow = await p.locator('main tbody tr').filter({ hasText: idR }).first().innerText();
    ok(/Paid/.test(paidRow) && /77001/.test(paidRow), `${idR} is Paid on invoice …77001`);
    // 3. Credit note on an Overdue line: credited in full, no new invoice
    await search(p, '');
    // 2 Dec (F44): the stages are on My work's Where everything is
    await p.locator('.shell__side nav button', { hasText: /^My work$/ }).first().click(); await wait(1000); await p.locator('main .cov .itile', { hasText: /Overdue/ }).first().click(); await wait(800);
    const idO = await idOf(rowOf(p, 'Overdue').first());
    const app = ((await rowOf(p, 'Overdue').first().locator('td').nth(2).innerText()).match(/GSP-\d+/) || [])[0];
    await menu(p, idO, /^Record payment$/);
    ok(/invoice GSP-/.test(await p.getByRole('dialog').innerText()), 'Record payment shows the line’s invoice number');
    await p.keyboard.press('Escape'); await wait(400);
    ok(await menu(p, idO, /^Credit note$/), `${idO}: Credit note in the menu`);
    ok(await p.locator('#ccn-xero').count() === 0 && (await p.inputValue(`#ccn-${idO}`)) === '0', 'credit note: whole line, no new invoice number');
    await p.getByRole('dialog').getByRole('button', { name: 'Raise credit note' }).click(); await wait(300);
    ok(/Say why|required|Enter/i.test(await p.getByRole('dialog').innerText()), 'Why is required');
    await p.fill('#ccn-why', 'Student withdrew, no commission due'); await p.fill('#ccn-no', '4401'); await p.getByRole('dialog').getByRole('button', { name: 'Raise credit note' }).click(); await wait(400);
    await p.getByRole('alertdialog').getByRole('button', { name: 'Raise credit note' }).click(); await wait(1000);
    await p.getByRole('button', { name: 'Clear filters' }).click().catch(() => {}); await wait(400); await search(p, app);
    // the credit-note line is on its own CN number (its Invoice cell); the line it credits in full now reads Paid, settled by it (R491)
    const invCol = (await p.locator('main thead th').allInnerTexts()).findIndex((h) => /^Invoice/.test(h.trim()));
    const cnRows = p.locator('main tbody tr').filter({ has: p.locator(`td:nth-child(${invCol + 1})`, { hasText: /^CN-/ }) });
    const cnRow = cnRows.first();
    ok(await cnRows.count() === 1, 'the credit note line is there');
    const orig = (await p.locator('main tbody tr').filter({ hasText: idO }).allInnerTexts()).find((x) => x.replace(/^\s*Tick\s+/, '').startsWith(idO)) ?? '';
    ok(/\bPaid\b/.test(orig) && /Settled by credit note CN-4401/.test(orig) && !/\bInvoiced\b|Overdue/.test(orig.replace(/Settled by credit note.*/, '')), `QA r3 B5, R491: ${idO}, credited in full, reads Paid, settled by CN-4401 (${orig.replace(/\s+/g, ' ').slice(0, 90)})`);
    ok((await cnRow.locator('td').nth((await p.locator('main thead th').allInnerTexts()).findIndex((h) => /^Due/.test(h.trim()))).innerText()).trim() === '—', 'a credit note line has no due date');
    // Finance, 1 Dec: Record payment shows each line's invoice number
    // Change status: from the ⋯ menu, Why required, kept
    await search(p, idR2); await menu(p, idR2, 'Change status');
    await p.getByRole('dialog').getByRole('button', { name: 'Change status' }).click(); await wait(300);
    ok(/Choose the status/.test(await p.getByRole('dialog').innerText()) && /Say why/.test(await p.getByRole('dialog').innerText()), 'Change status: the status and why are required');
    await p.selectOption('#cst-status', { label: 'Held' }); await p.fill('#cst-why', 'Waiting for the university’s statement');
    await p.getByRole('dialog').getByRole('button', { name: 'Change status' }).click(); await wait(900);
    const st = await p.locator('main tbody tr').filter({ hasText: idR2 }).first().innerText();
    ok(/Held/.test(st) && /Status set to Held by/.test(st), `${idR2}: status set by hand to Held, and says by whom and why`);
    // 4. on an invoiced line, Override is only its due date or hold, and says the amount doesn't change
    await search(p, ''); await p.getByRole('button', { name: 'Clear filters' }).first().click().catch(() => {}); await wait(400);
    await p.locator('main .clines__switch[aria-label="Status"] .ichip', { hasText: /^Invoiced/ }).click(); await wait(500);
    const idK = await idOf(rowOf(p, '(Invoiced|Overdue)').first());
    await menu(p, idK, 'Due date or hold');
    ok(await p.locator('#cov-amount').isDisabled() && /doesn’t change here/.test(await p.getByRole('dialog').innerText()), 'Override on an invoiced line: the amount doesn’t change there, and says so');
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
