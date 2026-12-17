// R202 (Jovial and Suman, 27 Nov; 8 Dec): a credit note, more or less, posts only the difference (the invoiced line stays;
// the difference is its own line on the credit note's number), on a paid line too; Export for Xero shows the month's lines with their reference, account,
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
  await p.locator('main .cov .ovn-stage', { hasText: /Overdue/ }).first().click();
  await p.waitForSelector('main tbody tr .dpill', { timeout: 60000 }); await wait(1500);
  const rows = p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: /^(Invoiced|Overdue)$/ }) });
  ok(await rows.count() > 1, 'two invoiced university lines');
  // Jovial and Suman, 8 Dec: Change amount and Record payment's paid-less path are gone. More than invoiced is a positive
  // credit note, less (here after it's paid) a credit note; each is its own line on its own number, the line itself stays.
  // 1. a positive credit note: +100 on the first
  const row = rows.first();
  const id = (await row.locator('td').nth(1).locator('.iw-strong').innerText()).trim();
  const app = (await row.locator('td').nth(2).innerText()).match(/GSP-\d+/)[0];
  const id2 = (await rows.nth(1).locator('td').nth(1).locator('.iw-strong').innerText()).trim();
  await row.locator('button[aria-label^="More for"]').click(); await wait(300);
  await p.getByRole('menuitem', { name: 'Credit note' }).click(); await wait(500);
  await p.getByRole('dialog').getByRole('button', { name: /^More: the university owes more/ }).click(); await wait(200);
  await p.fill(`#ccn2-${id}`, '100');
  await p.fill('#ccn2-no', '90001');
  await p.fill('#ccn2-why', 'Fee revised (statement of 27 Nov)');
  await p.getByRole('button', { name: 'Raise credit note', exact: true }).click(); await wait(1000);
  await p.getByRole('button', { name: 'Clear filters' }).click(); await wait(500);
  await p.fill('#clines-q', app); await wait(500);
  const t = await p.locator('main tbody').innerText(); if (process.env.DBG) console.log(t);
  ok(/90001/.test(t) && /100/.test(t), `the 100 more is its own line on credit note …90001 (${id})`);
  ok(!/Credited/.test(t), 'the invoiced line isn’t credited and invoiced again');
  // 2. paid, then less for good: Mark paid, then a credit note for half
  await p.fill('#clines-q', id2); await wait(500);
  const r2 = p.locator('main tbody tr').filter({ hasText: id2 }).first();
  await r2.locator('button[aria-label^="More for"]').click(); await wait(300);
  await p.getByRole('menuitem', { name: 'Mark paid' }).click(); await wait(500);
  ok(await p.locator('#cpay-bank').count() === 0, 'Mark paid asks no bank account (Xero has it)');
  await p.getByRole('dialog').getByRole('button', { name: 'Mark paid' }).last().click(); await wait(900);
  await p.fill('#clines-q', id2); await wait(500);
  await p.locator('main tbody tr').filter({ hasText: id2 }).first().locator('button[aria-label^="More for"]').click(); await wait(300);
  await p.getByRole('menuitem', { name: 'Credit note' }).click(); await wait(500);
  // Jovial, 17 Dec (Nesil's form): the amount to credit starts empty; the line's amount is in the form's lead
  const owed = Number(((await p.getByRole('dialog').innerText()).match(/· [A-Z]{3} ([\d,.]+)/) || [])[1].replace(/,/g, ''));
  await p.fill(`#ccn2-${id2}`, String(Math.round(owed / 2)));
  await p.fill('#ccn2-no', '90002');
  await p.getByRole('dialog').getByRole('button', { name: 'Raise credit note' }).click(); await wait(1200);
  await p.fill('#clines-q', ''); await wait(300);
  await p.fill('#clines-q', '90002'); await wait(600);
  const t2 = await p.locator('main tbody').innerText(); if (process.env.DBG) console.log(t2);
  ok(/90002/.test(t2) && /−/.test(t2), 'the credit note …90002 is its own minus line');
  // 3. Export for Xero
  await p.fill('#clines-q', ''); await wait(300);
  await p.locator('#clines-export').click().then(() => p.getByRole('menuitem', { name: 'Export for Xero' }).click()); await wait(800);
  const sheet = await p.getByRole('dialog').innerText(); if (process.env.DBG) console.log(sheet);
  ok(/Sales file/.test(sheet) && /Bills file/.test(sheet), 'the export shows the Sales and Bills files');
  ok(/ADJ1\//.test(sheet), 'the difference goes out with /ADJ1 on the original’s reference');
  // a line with a gap (here, no university student ID on Waikato's application) is listed as left out until fixed
  ok(/90002/.test(sheet) && (/90001/.test(sheet) || /left out until fixed[\s\S]*ADJ1/.test(sheet)), 'both credit notes go out, or are listed as left out until a gap is fixed');
  ok(/240101|240109/.test(sheet) && /(GST on Income|GST Free Income)/.test(sheet), 'each line shows its account and tax type');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Download and mark exported' }).click()]);
  ok(/^xero-sales-\d{4}-\d{2}\.csv$/.test(dl.suggestedFilename()), `downloads ${dl.suggestedFilename()}`);
  await wait(800);
  await p.locator('#clines-export').click().then(() => p.getByRole('menuitem', { name: 'Export for Xero' }).click()); await wait(800);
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
