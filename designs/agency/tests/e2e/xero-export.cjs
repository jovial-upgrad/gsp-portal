// R202 (Jovial and Suman, 27 Nov): Change amount posts only the difference (the invoiced line stays; the difference is
// its own Adjustment on a new invoice); a payment for less for good goes to Write off the rest (Not owed or Won't be
// collected) with the bank account it landed in; Export for Xero shows the month's lines with their reference, account,
// tax type and tracking, and marks them exported; RP lines carry their bill number; no page errors.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.shell__side', { timeout: 240000 }); await wait(1500);
  // 2 Dec (F44): the stages are on My work's Where everything is
  await p.locator('.shell__side nav button', { hasText: /^My work$/ }).first().click(); await wait(1000); 
  await p.locator('main .cov .itile', { hasText: /Overdue/ }).first().click();
  await p.waitForSelector('main tbody tr .dpill', { timeout: 60000 }); await wait(1500);
  const rows = p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: /^(Invoiced|Overdue)$/ }) });
  ok(await rows.count() > 1, 'two invoiced university lines');
  // 1. Change amount: +100 on the first
  const row = rows.first();
  const id = (await row.locator('td').nth(1).locator('.iw-strong').innerText()).trim();
  const app = (await row.locator('td').nth(2).innerText()).match(/GSP-\d+/)[0];
  const id2 = (await rows.nth(1).locator('td').nth(1).locator('.iw-strong').innerText()).trim();
  await row.locator('button[aria-label^="More for"]').click(); await wait(300);
  await p.getByRole('menuitem', { name: 'Change amount' }).click(); await wait(500);
  const now = Number((await p.inputValue(`#ccn-${id}`)).replace(/,/g, ''));
  await p.fill(`#ccn-${id}`, String(now + 100));
  await p.fill('#ccn-xero', '90001');
  await p.fill('#ccn-why', 'Fee revised (statement of 27 Nov)');
  await p.getByRole('button', { name: 'Post the difference', exact: true }).click(); await wait(500);
  await p.getByRole('alertdialog').getByRole('button', { name: 'Change amount' }).click(); await wait(1000);
  await p.getByRole('button', { name: 'Clear filters' }).click(); await wait(500);
  await p.fill('#clines-q', app); await wait(500);
  const t = await p.locator('main tbody').innerText(); if (process.env.DBG) console.log(t);
  ok(/Adjustment/.test(t) && /INV-90001/.test(t), `the difference is an Adjustment on INV-90001 (${id})`);
  ok(!/Credited/.test(t) && !/Credit note/.test(t), 'nothing is credited and invoiced again');
  // 2. Record payment for less, for good (Suman, 1 Dec): the bank account, then credit the invoice in full and invoice what came in
  await p.fill('#clines-q', id2); await wait(500);
  const r2 = p.locator('main tbody tr').filter({ hasText: id2 }).first();
  const inv2 = ((await r2.innerText()).match(/GSP-[A-Z]+-\d{4}-\d{3}/) || [''])[0];
  await r2.locator('button[aria-label^="More for"]').click(); await wait(300);
  await p.getByRole('menuitem', { name: 'Record payment' }).click(); await wait(500);
  const owed = Number((await p.inputValue(`#cpay-${id2}`)).replace(/,/g, ''));
  await p.fill(`#cpay-${id2}`, String(Math.round(owed / 2)));
  ok(await p.locator('#cpay-bank').count() === 1, 'Record payment asks the bank account');
  const opts = await p.locator('#cpay-bank option').allInnerTexts();
  const pick = opts.find((o) => /\(\d{6}, /.test(o));
  await p.selectOption('#cpay-bank', { label: pick });
  await p.fill('#cpay-got', String(Math.round(owed / 2)));
  await p.getByRole('dialog').getByRole('button', { name: 'Record payment' }).last().click(); await wait(400);
  await p.getByRole('alertdialog').getByRole('button', { name: 'Record payment' }).click(); await wait(900);
  ok(await p.locator('#cspay-no').count() === 1 && await p.locator('#cwo-kind').count() === 0, 'paid less: Credit and re-invoice opens next (not Write off the rest)');
  const sheetTxt = await p.getByRole('dialog').innerText();
  ok(new RegExp(`CN-${inv2}`).test(sheetTxt), `it shows the full credit note CN-${inv2}`);
  await p.getByRole('dialog').getByRole('button', { name: 'Credit and re-invoice' }).click(); await wait(300);
  ok(/Enter the new invoice number/.test(await p.getByRole('dialog').innerText()), 'the new invoice number is required');
  await p.fill('#cspay-no', '90002');
  await p.fill('#cspay-why', 'Paid on the lower fee in their statement');
  await p.getByRole('dialog').getByRole('button', { name: 'Credit and re-invoice' }).click(); await wait(400);
  await p.getByRole('alertdialog').getByRole('button', { name: 'Credit and re-invoice' }).click(); await wait(1200);
  await p.fill('#clines-q', ''); await wait(300);
  await p.fill('#clines-q', 'INV-90002'); await wait(600);
  const t2 = await p.locator('main tbody').innerText(); if (process.env.DBG) console.log(t2);
  ok(/INV-90002/.test(t2) && /Paid/.test(t2), 'the new invoice INV-90002 is Paid at what came in');
  // 3. Export for Xero
  await p.fill('#clines-q', ''); await wait(300);
  await p.getByRole('button', { name: 'Export for Xero' }).click(); await wait(800);
  const sheet = await p.getByRole('dialog').innerText(); if (process.env.DBG) console.log(sheet);
  ok(/Sales file/.test(sheet) && /Bills file/.test(sheet), 'the export shows the Sales and Bills files');
  ok(/ADJ1\//.test(sheet), 'the difference goes out with /ADJ1 on the original’s reference');
  ok(new RegExp(`CN-${inv2}`).test(sheet) && /INV-90002/.test(sheet), 'the full credit note and the new invoice go out');
  ok(/240101|240109/.test(sheet) && /(GST on Income|GST Free Income)/.test(sheet), 'each line shows its account and tax type');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Download and mark exported' }).click()]);
  ok(/^xero-sales-\d{4}-\d{2}\.csv$/.test(dl.suggestedFilename()), `downloads ${dl.suggestedFilename()}`);
  await wait(800);
  await p.getByRole('button', { name: 'Export for Xero' }).click(); await wait(800);
  const again = await p.getByRole('dialog').innerText();
  ok(/Sales file: 0 lines/.test(again) && /Earlier exports/.test(again), 'exported lines don’t go out again');
  await p.keyboard.press('Escape'); await wait(300);
  // RP side: the bill number for the Airwallex reference
  await p.locator('main .clines__switch button', { hasText: /^RPs/ }).first().click(); await wait(500);
  ok(/BIL-/.test(await p.locator('main tbody').innerText()), 'RP lines show a BIL- bill number');
  ok(!errs.length, `no page errors ${errs.join(' | ')}`);
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
