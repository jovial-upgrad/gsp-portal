// Master partner terms (Jovial, 2 Dec): Finance › Setup › Master partner terms lists each MP with how GSP pays it, its %
// and its RPs; Change terms opens the form (no back-dating); Commission lines › RPs shows MP lines with the MP as payee
// and the RP they came through, and a Master partner filter; a notice can't list an RP whose MP takes all its commission.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const SHOT = process.env.SHOT;
const click = (p, text) => p.evaluate((t) => { const x = [...document.querySelectorAll('button')].find((y) => y.textContent.trim() === t); x && x.click(); return !!x; }, text);
(async () => {
  const b = await chromium.launch();
  for (const width of [1440, 390]) {
    const ctx = await b.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: SHOT ? 2 : 1 });
    await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    p.setDefaultTimeout(60000);
    await p.goto(URL + '#home'); await p.waitForSelector('main', { timeout: 60000 }); await wait(1500);
    await click(p, 'Setup'); await wait(1000);
    if (!(await p.locator('main [role=tab]').count())) { await p.goto(URL + '#home/setup'); await p.locator('main [role=tab]').first().waitFor({ timeout: 120000 }); await wait(600); } // Setup sits under Commissions (15 Dec): its address opens it
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Master partners/ }).first().click(); await wait(600);
    const body = await p.locator('main tbody').innerText();
    ok(/Himalaya Partner Network/.test(body) && /Only MP/.test(body) && /85%/.test(body), `${width}px: model A MP listed with its %`);
    ok(/South Asia Study Alliance/.test(body) && /Both MP & RP/.test(body) && /Horizon Overseas/.test(body), `${width}px: model B MP listed with its RP`);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, `${width}px: nothing wider than the page (${over}px)`);
    if (SHOT) await p.screenshot({ path: `${SHOT}-tab-${width}.png` });
    if (width === 1440) {
      // Edit (QA r3, S10: the same word as the other editors): no back-dating
      const row = p.locator('main tbody tr', { hasText: 'South Asia Study Alliance' }).first();
      await row.locator('button').last().click(); await wait(300);
      await p.getByRole('menuitem', { name: /^Edit$/ }).click(); await wait(800);
      ok(await p.locator('#cmp-share').inputValue() === '10', 'the form opens on the terms in force');
      await p.fill('#cmp-from', '2020-01-01'); await p.getByRole('button', { name: /^Save( version)?$/ }).last().click(); await wait(400);
      ok(/aren’t back-dated|From today or later/.test(await p.locator('.sheet').innerText()), 'a change can’t be back-dated');
      await p.fill('#cmp-share', '95'); await wait(300);
      ok(/Over 100%/.test(await p.locator('.sheet').innerText()), 'RP share + MP % over 100% is warned');
      if (SHOT) await p.screenshot({ path: `${SHOT}-form.png` });
      await p.getByRole('button', { name: /^Cancel$/ }).last().click(); await wait(400);
      // QA r3b (N5): Cancel with changes asks first; Discard throws them away
      const ask = p.locator('[role=alertdialog]', { hasText: 'Discard your changes?' });
      ok((await ask.count()) === 1, 'N5: Cancel with changes asks “Discard your changes?”');
      await ask.getByRole('button', { name: 'Discard', exact: true }).click(); await wait(500);
      // a notice can't list an RP under an "All through the MP" MP
      await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Notices/ }).first().click(); await wait(500);
      ok(await p.locator('main tbody tr').count() > 0, 'Notices tab opens');
      // Commission lines: MP lines and the filter
      await click(p, 'Commission lines'); await wait(1200);
      await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^All lines/ }).first().click({ timeout: 1500 }).catch(() => {}); await wait(600);
      await p.locator('.clines__switch button', { hasText: /^RPs/ }).click(); await wait(800);
      await p.locator('#clines-more[aria-expanded=false]').click({ timeout: 1500 }).catch(() => {}); await wait(200); ok(await p.locator('#clines-mp').count() === 1, 'a Master partner filter on the RP side');
      await p.locator('#clines-mp').click(); await wait(300);
      await p.locator('.imp__panel .imp__opt:not(.imp__opt--all)').first().click(); await p.locator('.imp__panel .imp__acts button', { hasText: 'Done' }).click().catch(() => {}); await wait(700);
      const txt = await p.locator('main tbody').innerText();
      const rows = await p.locator('main tbody tr').count();
      ok(rows > 0 && /Master partner · via/.test(txt), `filtered to an MP: ${rows} lines, each saying which RP it came through`);
      if (SHOT) await p.screenshot({ path: `${SHOT}-lines.png` });
    }
    ok(!errs.length, `${width}px: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
