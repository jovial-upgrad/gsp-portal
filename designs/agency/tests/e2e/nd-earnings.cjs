// RP Admin › Commission in Nesil's layout (15 Dec): Statement in the page head (a month's CSV), Invoices to send with
// Asked on and the "n ticked · amount" footer, her lines table (Fee, Paid, Invoice) and her student cards; the
// master partner's page in the same frame. Desktop and phone; no page errors.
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
    // Invoices to send: Asked on, and the footer counts the ticked lines and their total
    await tab('Invoices to send').click(); await wait(400);
    const head = await p.locator('main .ern-sendtab thead').innerText();
    ok(/Asked on/.test(head), `${width}px: Invoices to send has Asked on`);
    const asked = await p.locator('main .ern-sendtab tbody tr:not(.is-review) td.ern-date').allInnerTexts();
    ok(asked.length > 0 && asked.every((x) => /\d{1,2} \w{3} \d{4}/.test(x)), `${width}px: each line to send says when GSP asked (${asked.join(', ')})`);
    const n = asked.length;
    let foot = await p.locator('main .ern-send__foot').innerText();
    ok(new RegExp(`^${n} ticked · [A-Z]{3} [\\d,.]+`).test(foot), `${width}px: footer "${foot}"`);
    await p.locator('main .ern-sendtab tbody tr:not(.is-review) .ern-tick .check__label').first().click(); await wait(200);
    foot = await p.locator('main .ern-send__foot').innerText();
    ok(new RegExp(`^${n - 1} ticked`).test(foot) || (n === 1 && /Tick the lines/.test(foot)), `${width}px: unticking one updates the footer (${foot})`);
    ok(await p.getByRole('button', { name: 'Upload invoice' }).count() > 0 && await p.getByRole('button', { name: /Download GSP/ }).count() > 0, `${width}px: Download GSP’s invoice and Upload invoice kept`);
    ok(/In review|Invoice in review/.test(await p.locator('main').innerText()), `${width}px: a line on a sent invoice shows In review`);
    // Commission lines: her columns
    await tab('Commission lines').click(); await wait(400);
    if (width > 900) {
      const cols = (await p.locator('main .ern-lines thead th').allInnerTexts()).map((x) => x.split('\n')[0].trim());
      ok(cols.join('|') === 'Student and course|What it’s for|Fee|Amount|Status|Paid|Invoice', `${width}px: lines columns ${cols.join('|')}`);
    }
    ok((await p.locator('main .ern-card').count()) > 0, `${width}px: a card for each student`);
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
    ok(/^Commission$/.test((await p.locator('main h1').first().innerText()).trim()) && (await p.locator('main .ern-lines').count()) === 1, 'MP: Commission in her frame, the lines in a card');
    ok((await p.locator('main .ern-lines tbody tr').count()) > 0 && /RP/.test(await p.locator('main .ern-lines thead').innerText()), 'MP: its lines with the RP each is for');
    ok(!errs.length, `MP: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
