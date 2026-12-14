// Jovial, 14 Dec (Deepesh's commission demo): Finance's Commission overview; University terms with every program level,
// a rate by year and a start date for first terms; a notice with no combine dropdown (a tiered share asks whether its
// students count toward the RP's tier); a line's AUD at Admin's rate; no Who sees what on an application (removed the same evening).
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const SHOTS = process.env.SHOTS || '';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('i', '1'); } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const shot = async (n) => SHOTS && p.screenshot({ path: `${SHOTS}/${n}.png`, fullPage: false });
  // 14 Dec: Finance's Commissions and Partners pages sit in groups: open the group first when the page isn't in the menu
  const GROUP = { 'Commission overview': 'Commissions', 'Commission lines': 'Commissions', Setup: 'Commissions', 'Recruitment partners': 'Partners', 'Master Partners': 'Partners', 'Institution partners': 'Partners', Universities: 'Partners' };
  const menu = async (label) => {
    const direct = await p.evaluate((l) => { const x = [...document.querySelectorAll('.shell__side .pnav__item')].find((e) => e.textContent.trim() === l); x?.click(); return !!x; }, label);
    if (!direct && GROUP[label]) {
      await p.locator('.shell__side .pnav__group', { hasText: GROUP[label] }).click(); await wait(300);
      await p.locator('.pfly [role=menuitem]', { hasText: label }).first().click();
    } else if (!direct) await p.evaluate((l) => [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === l)?.click(), label);
    await wait(900);
  };
  await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 120000 }); await wait(800);

  /* ---------- Commission overview ---------- */
  await menu('Commission overview');
  ok(await p.locator('#cl-in').isVisible(), 'overview: Money in, from universities');
  ok(await p.locator('#cl-out').isVisible(), 'overview: Money out, to RPs');
  // 14 Dec (late): redrawn: three figures, two ledgers, a chart of the next six months (a table one click away)
  const kpis = await p.locator('.ovn-fig').allInnerTexts();
  ok(kpis.length === 3 && kpis.every((k) => /AUD/.test(k)) && /Difference/.test(kpis[2]), `overview: owed to GSP, owed by GSP, the difference (${kpis.map((k) => k.split('\n')[0]).join(', ')})`);
  ok(await p.locator('.ovn-month').count() === 6, 'overview: the next six months as a chart');
  await p.getByRole('button', { name: 'Table', exact: true }).click(); await wait(300);
  const six = await p.locator('.ovn-sixtab tbody tr').count();
  ok(six === 6, `overview: …and as a table (${six} rows)`);
  await p.getByRole('button', { name: 'Chart', exact: true }).click(); await wait(300);
  await shot('overview');
  await p.locator('.ovn-row', { hasText: 'Ready to invoice' }).first().click(); await wait(900);
  ok(/commission-lines/.test(await p.evaluate(() => location.hash)), 'overview: a figure opens Commission lines');

  /* ---------- University terms ---------- */
  await menu('Setup');
  await p.locator('main [role=tab]', { hasText: /^University terms/ }).first().click(); await wait(600);
  await p.locator('main tbody tr', { hasText: 'Coventry' }).first().click().catch(async () => { await p.locator('main input[type=search]').first().fill('Coventry'); await wait(400); await p.locator('main tbody tr', { hasText: 'Coventry' }).first().click(); });
  await wait(900);
  const levels = await p.locator('.ced__level .ced__lname').allInnerTexts();
  const L7 = ['School', 'English', 'Certificate / Diploma', 'Foundation', 'Undergraduate', 'Postgraduate', 'Doctorate'];
  ok(L7.every((l) => levels.some((x) => x.startsWith(l))), `terms: all seven program levels (${levels.length})`);
  ok(!levels.some((x) => /VET|Study Abroad/.test(x)), 'terms: no VET or Study Abroad');
  ok(await p.locator('.ced__level--years').count() === 1, 'terms: Coventry’s Undergraduate is set by year');
  ok((await p.locator('.ced__level--years .ced__year').count()) === 1 && (await p.locator('.ced__level--years input.cunit__in').nth(1).inputValue()) === '12', 'terms: year 2 at 12%');
  await p.locator('.ced__level--years').scrollIntoViewIfNeeded(); await wait(200);
  await shot('terms-by-year');
  await p.locator('.ced__level--years').getByRole('button', { name: /Add year 3/ }).click(); await wait(200);
  ok((await p.locator('.ced__level--years .ced__year').count()) === 2, 'terms: Add year 3');
  await p.locator('.ced__level--years').getByRole('button', { name: /Remove Undergraduate year 3/ }).click(); await wait(200);
  const pg = p.locator('.ced__level', { hasText: 'Postgraduate' }).first();
  ok(await pg.getByRole('button', { name: 'Set rate by year' }).isVisible(), 'terms: another level can be set by year');
  await p.keyboard.press('Escape'); await wait(500);
  if (await p.getByRole('button', { name: /Discard|Leave/ }).first().isVisible().catch(() => false)) { await p.getByRole('button', { name: /Discard|Leave/ }).first().click(); await wait(400); }
  // first terms ask for a start date
  await p.getByRole('button', { name: /Add university terms|Add terms/ }).first().click().catch(() => {}); await wait(800);
  ok(await p.locator('#cut-from').isVisible().catch(() => false), 'first terms: Applies to intakes from');
  await shot('terms-new');
  await p.keyboard.press('Escape'); await wait(500);
  if (await p.getByRole('button', { name: /Discard|Leave/ }).first().isVisible().catch(() => false)) { await p.getByRole('button', { name: /Discard|Leave/ }).first().click(); await wait(400); }

  /* ---------- a notice ---------- */
  await p.locator('main [role=tab]', { hasText: /^Notices/ }).first().click(); await wait(600);
  await p.getByRole('button', { name: /^Add notice|New notice|Add Notice/ }).first().click().catch(() => {}); await wait(800);
  ok((await p.locator('#cnt-combine').count()) === 0, 'notice: no “how it combines” dropdown');
  await p.locator('#cnt-benefit').selectOption('Share').catch(() => {}); await wait(200);
  ok((await p.locator('#cnt-tier').count()) === 0, 'notice: a Share asks nothing about tiers');
  await p.locator('#cnt-benefit').selectOption('Tiered share').catch(() => {}); await wait(300);
  ok(await p.locator('#cnt-tier').isVisible(), 'notice: a Tiered share asks whether its students count toward the RP’s tier');
  ok(/tiered/.test(await p.locator('#cnt-tier').locator('xpath=ancestor::*[contains(@class,"field") or contains(@class,"ced__toggle")][1]').innerText().catch(async () => (await p.locator('main, [role=dialog]').last().innerText()))), 'notice: it says which RPs it affects');
  await p.locator('#cnt-tier').scrollIntoViewIfNeeded(); await wait(200);
  await shot('notice-tiered');
  await p.keyboard.press('Escape'); await wait(500);
  if (await p.getByRole('button', { name: /Discard|Leave/ }).first().isVisible().catch(() => false)) { await p.getByRole('button', { name: /Discard|Leave/ }).first().click(); await wait(400); }

  /* ---------- an application: no Who sees what (Jovial, 14 Dec, evening: removed) ---------- */
  await menu('Applications');
  await p.locator('main input[type=search]').first().fill('GSP-23510').catch(() => {}); await wait(600);
  await p.locator('main tbody tr', { hasText: 'Simran' }).first().click(); await wait(1200);
  await p.locator('[role=tab]', { hasText: /^Commission/ }).first().click(); await wait(1200);
  ok((await p.getByText('Who sees what').count()) === 0 && (await p.locator('.cwho').count()) === 0, 'application: no Who sees what');

  ok(errs.length === 0, `no page errors ${errs.slice(0, 2).join(' | ')}`);
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
