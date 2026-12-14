// Jovial, 10 Dec, on Finance › Setup › University terms: 10 a page and a Destination filter; Gross / Net of scholarship;
// Flat / Tier on exceptions; Commission frequency, with Chargeable for following it; Invoice on and Weeks after level;
// a promotion's Amount sticks; every rule's value in one % / currency box; bonus schemes' Retrospective as a switch.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('i', '1'); } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 120000 }); await wait(800);
  await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Setup')?.click()); await wait(900);
  if (!(await p.locator('main [role=tab]').count())) { await p.goto(URL + '#home/setup'); await p.locator('main [role=tab]').first().waitFor({ timeout: 120000 }); await wait(600); } // Setup sits under Commissions (15 Dec): its address opens it
  await p.locator('main [role=tab]', { hasText: /^University terms/ }).first().click(); await wait(600);
  ok((await p.locator('main tbody tr').count()) === 10, 'list: 10 universities a page');
  ok(/Showing 1–10 of/.test(await p.locator('.ipager').innerText()), 'list: the pager says which');
  await p.locator('#cset-tm-dest').click(); await wait(300);
  await p.getByRole('option', { name: 'UK' }).first().click().catch(() => p.getByText('UK', { exact: true }).first().click()); await wait(300);
  await p.keyboard.press('Escape'); await wait(300);
  // 15 Dec (Nesil's layout): the country and currency sit under the university's name
  const subs = await p.locator('main tbody tr td:first-child').allInnerTexts();
  ok(subs.length > 0 && subs.every((c) => /\bUK · GBP$/.test(c.trim())), `list: Destination UK shows only UK universities (${subs.length})`);
  await p.reload(); await wait(1500);
  await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Setup')?.click()); await wait(900);
  if (!(await p.locator('main [role=tab]').count())) { await p.goto(URL + '#home/setup'); await p.locator('main [role=tab]').first().waitFor({ timeout: 120000 }); await wait(600); } // Setup sits under Commissions (15 Dec): its address opens it
  await p.locator('main [role=tab]', { hasText: /^University terms/ }).first().click(); await wait(600);
  await p.locator('main tbody tr').first().click(); await wait(900);
  const radios = await p.locator('#cut-basis [role=radio]').allInnerTexts();
  ok(radios.join('|') === 'Gross tuition|Net tuition', `Rates are on: ${radios.join(' / ')}`);
  ok((await p.locator('label[for=cut-unit]').innerText()).startsWith('Commission frequency'), 'Commission frequency');
  await p.locator('#cut-unit').selectOption('Per unit'); await wait(200);
  ok((await p.locator('#cut-charge option').allInnerTexts()).join('|') === 'Whole course|Units', 'Chargeable for follows the frequency (per unit: whole course, units)');
  await p.locator('#cut-unit').selectOption('Semester'); await wait(200);
  ok((await p.locator('#cut-charge option').allInnerTexts()).includes('Semesters'), 'and semester offers semesters');
  await p.locator('#cut-invoice').selectOption('Census date'); await wait(200);
  const y = await p.evaluate(() => ['cut-invoice', 'cut-invoice-weeks'].map((id) => Math.round(document.querySelector(`label[for="${id}"]`).getBoundingClientRect().bottom)));
  ok(Math.abs(y[0] - y[1]) <= 2, `Invoice on and Weeks after sit level (${y.join(', ')})`);
  await p.locator('#sec-rows').getByRole('button', { name: 'Add exception' }).first().click(); await wait(300);
  ok((await p.locator('#sec-rows [role=radiogroup][aria-label$="pays"] [role=radio]').allInnerTexts()).join('|') === 'Flat|Tier', 'exceptions: Flat / Tier');
  await p.locator('#sec-promos').getByRole('button', { name: 'Add promotion' }).first().click(); await wait(300);
  const amt = p.locator('#sec-promos .cunit').first().getByRole('radio').last();
  await amt.click(); await wait(200);
  ok((await amt.getAttribute('aria-checked')) === 'true', 'promotion: Amount sticks before a number is typed');
  await p.locator('#sec-promos input.cunit__in').first().fill('500'); await wait(100); await p.locator('#sec-promos input.cunit__in').first().fill(''); await wait(200);
  ok((await amt.getAttribute('aria-checked')) === 'true', 'promotion: and after the number is cleared');
  await p.locator('#sec-bonus').getByRole('button', { name: 'Add bonus scheme' }).first().click(); await wait(300);
  ok((await p.locator('#cut-schemes-retro-0').getAttribute('role')) === 'switch', 'bonus scheme: Retrospective is a switch');
  ok((await p.locator('#sec-bonus .cunit').count()) >= 1 && (await p.locator('.sheet select[id$="-k"]').count()) === 0, 'every rule: one % / currency box, no Paid as dropdown');
  ok(!errs.length, `no page errors ${errs.join(' | ')}`);
  console.log(`${pass} passed, ${fail} failed`);
  await b.close(); process.exit(fail ? 1 : 0);
})();
