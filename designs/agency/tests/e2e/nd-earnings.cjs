// RP Admin › Commission in Nesil's layout (15 Dec): Statement in the page head (a month's CSV); 21 Dec (R820, R821):
// Finance's lines table, the lines GSP asked for ticked in it with the "n ticked · amount" bar, Upload invoice with no
// invoice number; the master partner's page in the same frame. Desktop and phone; no page errors.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const open = async (b, role, width) => {
  const ctx = await b.newContext({ viewport: { width, height: 1000 }, acceptDownloads: true });
  await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 90000 }); await wait(1200);
  await p.evaluate(() => { const x = [...document.querySelectorAll('.shell__side nav button, button.pnav__item, button')].find((e) => e.textContent.trim() === 'Commission'); x && x.click(); }); await wait(1000);
  return { ctx, p, errs };
};
(async () => {
  const b = await chromium.launch();
  for (const width of [1440, 390]) {
    const { ctx, p, errs } = await open(b, 'rp-admin', width);
    const tab = (n) => p.locator('main [role=tab]', { hasText: new RegExp('^' + n) }).first();
    await p.locator('main .ihead #ern-stmt').waitFor({ timeout: 20000 }).catch(() => {});
    ok(await p.locator('main .ihead #ern-stmt').isVisible(), `${width}px: Statement in the page head`);
    // Jovial, 21 Dec (R820): one lines table (Finance's); the lines GSP asked for are ticked there, and the bar counts them
    await tab('Commission lines').click(); await wait(400);
    ok(!(await p.locator('main .ern-card').count()) && !(await tab('Invoices to send').count()), `${width}px R820: no student cards, no Invoices to send tab`);
    const boxes = p.locator('main table.cln-tab tbody .cln-tick input[type=checkbox]');
    const n = await boxes.count();
    ok(n > 0, `${width}px: the lines GSP asked to invoice can be ticked (${n})`);
    await p.evaluate(() => document.getElementById('cearn-all').click()); await wait(300);
    let bar = await p.locator('main .cln-bulk').innerText();
    ok(new RegExp(`^${n} ticked · [A-Z]{3} [\\d,.]+`).test(bar.trim()), `${width}px: the bar "${bar.split('\n')[0]}"`);
    ok(await p.locator('main .cln-bulk').getByRole('button', { name: 'Upload invoice' }).count() === 1 && await p.locator('main .cln-bulk').getByRole('button', { name: /Download GSP/ }).count() === 1, `${width}px: Upload invoice and Download GSP’s invoice on the ticked lines`);
    // R821: Upload invoice asks no invoice number
    await p.locator('main .cln-bulk').getByRole('button', { name: 'Upload invoice' }).click(); await wait(400);
    const sh = await p.locator('.sheet').last().innerText();
    ok(/Upload invoice/.test(sh) && !/Invoice number/.test(sh) && !(await p.locator('#cup-no').count()) && (await p.locator('#cup-lines input:checked').count()) === n, `${width}px R821: no invoice number; the ticked lines are on it`);
    await p.keyboard.press('Escape'); await wait(300);
    // the row's own menu has Upload invoice
    const id = (await p.locator('main table.cln-tab tbody tr').filter({ has: p.locator('.cln-tick input') }).first().locator('.cln-id').innerText()).trim();
    await p.locator(`#cearn-m-${id}`).click().catch(async () => { await p.locator(`[id="cearn-m-${id}"] button, button[aria-label="More for ${id}"]`).first().click(); }); await wait(300);
    const items = (await p.getByRole('menuitem').allInnerTexts()).map((x) => x.trim());
    ok(items.some((x) => /^Upload invoice/.test(x)), `${width}px: ${id}'s menu: ${items.join(', ')}`);
    await p.keyboard.press('Escape'); await wait(200);
    ok(/Invoice in review|In review/.test(await p.locator('main').innerText()), `${width}px: a line on a sent invoice shows In review`);
    if (width > 900) {
      const cols = (await p.locator('main .ern-lines thead th').allInnerTexts()).map((x) => x.split('\n')[0].trim()).filter((x) => x && !/^(Tick every|Actions)/.test(x));
      ok(cols.join('|') === 'Line|Student|University and course|Your invoice|Amount|Due and dated|Status', `${width}px: lines columns ${cols.join('|')}`);
    }
    // the statement: a month's CSV, from our lines
    await p.locator('#ern-stmt').click(); await wait(400);
    ok(/Commission statement/.test(await p.locator('.sheet').innerText()), `${width}px: Statement opens the month's statement`);
    const dl = p.waitForEvent('download', { timeout: 5000 }).catch(() => null);
    await p.locator('#ern-stmt-go').click();
    const d = await dl;
    ok(d && /commission statement \d{4}-\d{2}\.csv$/.test(d.suggestedFilename()), `${width}px: it downloads ${d && d.suggestedFilename()}`);
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(ov <= 1, `${width}px: nothing wider than the page (${ov}px)`);
    ok(!errs.length, `${width}px: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  {
    const { ctx, p, errs } = await open(b, 'master-partner', 1440);
    await p.locator('main [role=tab]', { hasText: /^Commission lines/ }).first().click().catch(() => {}); await wait(400);
    ok(/^Commission$/.test((await p.locator('main h1').first().innerText()).trim()) && (await p.locator('main .ern-lines').count()) === 1, 'MP: Commission in her frame, the lines in a card');
    ok((await p.locator('main .ern-lines tbody tr').count()) > 0 && /RP/.test(await p.locator('main .ern-lines thead').innerText()), 'MP: its lines with the RP each is for');
    ok(!errs.length, `MP: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
