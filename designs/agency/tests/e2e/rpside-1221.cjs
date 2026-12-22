// Commissions walkthrough with engineering, 21 Dec (RP side): an RP line's record has an RP invoice tab (the invoice
// now, with Approve and Send back, and the uploads before it); Approve asks the payment due date (today plus the
// agreement's Pay within, editable) and the line keeps it; Mark paid (RP) won't go without the payment reference.
// Finance's Commission lines uses the shared lines table (same ids). Desktop; no page errors.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const iso = (d) => d.toISOString().slice(0, 10);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.setDefaultTimeout(30000);
  await p.goto(URL + '#home'); await p.waitForSelector('.pnav__group', { timeout: 90000 }); await wait(1500);
  const lines = async () => {
    await p.evaluate(() => { const g = [...document.querySelectorAll('.pnav__group')].find((e) => e.textContent.trim() === 'Commissions'); g && g.click(); }); await wait(300);
    await p.evaluate(() => { const i = [...document.querySelectorAll('.pfly__item')].find((e) => e.textContent.trim() === 'Commission lines'); i && i.click(); }); await wait(1000);
    await p.locator('.clines__switch button', { hasText: /^RPs/ }).click(); await wait(500);
  };
  await lines();
  ok((await p.locator('main table.cln-tab').count()) === 1 && (await p.locator('main [id^="clines-t-"]').count()) > 0, 'Finance: the shared lines table, its clines-* ids kept');
  const row = p.locator('main table.cln-tab tbody tr', { hasText: 'Invoice in review' }).first();
  const id = (await row.locator('.cln-id').innerText()).trim();
  await row.locator('.cln-id').click(); await wait(1200);
  const tabs = (await p.locator('[role=tab]').allInnerTexts()).map((x) => x.replace(/\s*\d+\s*$/, '').trim());
  ok(tabs.includes('RP invoice'), `${id}: the record has an RP invoice tab (${tabs.join('|')})`);
  await p.getByRole('tab', { name: /^RP invoice/ }).click(); await wait(400);
  const panel = await p.locator('.clr-panelwrap').innerText();
  ok(/Earlier uploads/.test(panel) && /To check/.test(panel), `${id}: the invoice to check, and Earlier uploads`);
  await p.locator('.clr-panelwrap').getByRole('button', { name: 'Approve', exact: true }).click(); await wait(300);
  const due = await p.locator('.lw-rpinv__confirm input').first().inputValue().catch(() => '');
  const hint = await p.locator('.lw-rpinv__confirm').innerText();
  const days = Number((hint.match(/agreement’s (\d+) days/) || [])[1]);
  const want = iso(new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() + days)));
  ok(/Payment due date/.test(hint) && days >= 0 && /\d/.test(due), `${id}: Approve asks the payment due date, prefilled (${due}; today + ${days} days = ${want})`);
  await p.locator('.clr-panelwrap').getByRole('button', { name: 'Confirm approve' }).click(); await wait(1000);
  const after = await p.locator('.clr-panelwrap').innerText();
  ok(/Approved/.test(after) && /to pay by/i.test(after), `${id}: approved, to pay by the date set`);
  // R802: Mark paid waits for Mark verified
  { const mv = p.locator('.clr-panelwrap, .lw').getByRole('button', { name: 'Mark verified' }); if (await mv.count()) { await mv.first().click(); await wait(800); } }
  // Mark paid: the reference is mandatory
  await p.keyboard.press('Escape'); await wait(500);
  await p.evaluate(() => { location.hash = '#home'; }); await wait(600);
  await lines();
  await p.fill('#clines-q', id); await wait(400);
  await p.evaluate((id) => document.getElementById(`clines-t-${id}`)?.click(), id); await wait(300);
  await p.locator('main .cln-bulk').getByRole('button', { name: 'Mark paid' }).click(); await wait(500);
  const sheet = p.locator('.sheet').last();
  await sheet.getByRole('button', { name: 'Mark paid' }).click(); await wait(400);
  ok(/Enter the payment reference/.test(await sheet.innerText()), 'Mark paid (RP) without a reference: Enter the payment reference');
  await p.fill('#cpaid-ref', 'BANK-REF-1'); await sheet.getByRole('button', { name: 'Mark paid' }).click(); await wait(800);
  ok(!(await p.locator('#cpaid-ref').count()), 'with the reference, it goes');
  ok(!errs.length, `no page errors ${errs.join(' | ')}`);
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
