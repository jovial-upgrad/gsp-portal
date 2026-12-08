// Suman, 19 Nov: Add lines' side follows the line it was opened from; a hand-added RP clawback is a recovery that says
// where it's going; Correct amount on a hand-entered line; a Ready to invoice line is only paid early (no Part paid: Q31, 8 Dec).
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const w = (p, ms) => p.waitForTimeout(ms);
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1600, height: 1000 } });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('i', '1'); } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await w(p, 1500);
  await p.locator('.shell__side nav button, .pnav__item', { hasText: /^\s*Commission lines\s*$/ }).first().click(); await w(p, 1200);
  const allTab = p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^All lines/ }); if (await allTab.count()) { await allTab.first().click(); await w(p, 800); }
  await p.locator('main button', { hasText: /^\s*RPs\s*\d/ }).first().click(); await w(p, 800);
  const search = p.locator('main input[type=search]').first(); await search.fill('GSP-23305'); await w(p, 800);
  // Jovial, 8 Dec: Add lines is at the top of the line's record (its own window)
  await p.locator('main table tbody tr').first().locator('button[aria-label^="More"]').first().click(); await w(p, 400);
  await p.getByRole('menuitem', { name: 'Open', exact: true }).click(); await w(p, 700);
  await p.locator('.lw-top').getByRole('button', { name: /Add lines/ }).click(); await w(p, 700);
  ok((await p.locator('#cadd-side-0').inputValue()) === 'rp', 'Add lines from an RP line starts on GSP → RP');
  await p.selectOption('#cadd-type-0', 'Clawback'); await p.fill('#cadd-amt-0', '500'); await p.fill('#cadd-why', 'Overpaid on the first payment');
  await p.getByRole('dialog').getByRole('button', { name: /^Add$/ }).click(); await w(p, 500);
  await p.getByRole('alertdialog').getByRole('button').last().click(); await w(p, 900);
  // the record comes back after the action: close it
  if (await p.locator('.lw').count()) { await p.keyboard.press('Escape'); await w(p, 500); }
  await search.fill(''); await w(p, 200); await search.fill('GSP-23305'); await w(p, 800);
  // UI review, 8 Dec (C5): where it's going is on the status's info mark
  const rec = (await p.locator('main table tbody tr').evaluateAll((trs) => trs.map((tr) => `${tr.innerText} ${[...tr.querySelectorAll('.clines__why')].map((x) => x.getAttribute('aria-label')).join(' ')}`))).find((r) => /Recovery/.test(r)) ?? '';
  ok(/−GBP 500/.test(rec) && /To recover/.test(rec) && /next invoice request with a GBP line/.test(rec), 'the hand-added clawback is a recovery that says where it’s going');
  const recRow = p.locator('main table tbody tr', { hasText: 'Recovery' }).first();
  await recRow.locator('button[aria-label^="More"]').first().click(); await w(p, 400);
  // Jovial, 8 Dec: one Edit in the three dots, which opens Correct amount on a line entered by hand
  ok((await p.getByRole('menuitem', { name: /^Edit$/ }).count()) === 1, 'a hand-entered line can be corrected');
  await p.getByRole('menuitem', { name: /^Edit$/ }).click(); await w(p, 500);
  await p.fill('#ccor-amt', '-450'); await p.fill('#ccor-why', 'The university took back 450, not 500');
  await p.getByRole('dialog').getByRole('button', { name: /^Correct$/ }).click(); await w(p, 400);
  await p.getByRole('alertdialog').getByRole('button').last().click(); await w(p, 900);
  ok((await p.locator('main table tbody tr', { hasText: 'Recovery' }).first().innerText()).includes('−GBP 450'), 'Correct amount changes the line itself');
  // paying a line before it's invoiced
  await p.locator('main button', { hasText: /^\s*Universities\s*\d/ }).first().click(); await w(p, 800);
  await search.fill('GSP-23663'); await w(p, 800);
  const ready = p.locator('main table tbody tr', { hasText: 'Ready to invoice' }).first();
  await ready.locator('button[aria-label^="More"]').first().click(); await w(p, 300);
  // 8 Dec: Mark paid replaces Record payment; a Ready to invoice line is only paid early, with its invoice number
  const pays = (await p.getByRole('menuitem').allInnerTexts()).map((x) => x.trim().split('\n')[0].trim()).filter((x) => /^Mark paid/.test(x));
  await p.keyboard.press('Escape');
  ok(pays.every((x) => x === 'Mark paid early'), `a Ready to invoice line isn’t paid as if invoiced (${pays.join(', ') || 'none'})`);
  ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
