// Commission review (Jovial with the Finance commissions team, 1 Dec): Commission lines › Review lists every
// application past the visa stage; opening one shows the COI, the lines the portal worked out, the university's terms
// and the promotions in one window; Mark verified sticks (Verified, logged); Raise invoice takes its Ready lines.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const SHOT = process.env.SHOT;
(async () => {
  const b = await chromium.launch();
  for (const width of [1440, 390]) {
    const ctx = await b.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: SHOT ? 2 : 1 });
    await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(URL + '#home'); await wait(1500); await p.addStyleTag({ content: '.proto{display:none!important}' });
    await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Commission lines')?.click()); await wait(1000);
    await p.locator('main [role=tab]', { hasText: /^Review/ }).first().click(); await wait(700);
    const n = await p.locator('main table.crev tbody tr').count();
    ok(n > 0, `${width}px: Review lists applications past the visa stage (${n} on the page)`);
    const count = await p.locator('#crev-count').innerText();
    ok(/past the visa stage/.test(count), `${width}px: the count says past the visa stage (${count})`);
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(ov <= 1, `${width}px: no sideways scroll (${ov})`);
    // open the first one with a COI if there is one: search the portal's own applications first
    const row = p.locator('main table.crev tbody tr').first();
    const app = (await row.locator('td').first().locator('button').innerText()).trim();
    await row.locator('td').first().locator('button').click(); await wait(800);
    const sheet = await p.getByRole('dialog').innerText();
    ok(/COI/.test(sheet) && /Lines the portal worked out/.test(sheet) && /The university’s terms/.test(sheet) && /Promotions, additional commission and notices/.test(sheet), `${width}px: ${app} opens with the COI, lines, terms and promotions`);
    const sov = await p.evaluate(() => { const s = document.querySelector('.sheet'); const r = s.getBoundingClientRect(); return [...s.querySelectorAll('*')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && q.right > r.right + 1; }).slice(0, 3).map((e) => e.tagName + '.' + e.className).join(' | '); });
    ok(!sov, `${width}px: nothing wider than the window ${sov}`);
    if (SHOT) await p.screenshot({ path: `${SHOT}-${width}.png` });
    if (width === 1440) {
      await p.fill('#crev-note', 'COI fee matches the line');
      await p.getByRole('dialog').getByRole('button', { name: 'Mark verified' }).click(); await wait(600);
      await p.locator('main .itile', { hasText: /Verified/ }).first().click(); await wait(500);
      const v = await p.locator('main table.crev tbody').innerText().catch(() => '');
      ok(v.includes(app) && /Verified/.test(v), `Mark verified sticks: ${app} is in Verified`);
      // Raise invoice: an application with Ready to invoice lines
      await p.locator('main .itile', { hasText: /To review/ }).first().click(); await wait(400);
      await p.locator('main .itile', { hasText: /To review/ }).first().click(); await wait(400); // off: every state
      let raised = false;
      const rows = p.locator('main table.crev tbody tr');
      const total = await rows.count();
      for (let i = 0; i < total && !raised; i++) {
        await rows.nth(i).locator('td').first().locator('button').click(); await wait(500);
        const btn = p.getByRole('dialog').getByRole('button', { name: /^Raise invoice/ });
        if (await btn.isEnabled()) {
          await btn.click(); await wait(600);
          await p.fill('#cxero-no', 'RV-9001');
          await p.getByRole('dialog').getByRole('button', { name: 'Raise invoice' }).last().click(); await wait(800);
          raised = /Invoice .*RV-9001.* recorded/.test(await p.locator('body').innerText());
        } else { await p.keyboard.press('Escape'); await wait(300); }
      }
      ok(raised, 'Raise invoice from the review takes the application’s Ready to invoice lines');
    } else { await p.keyboard.press('Escape'); await wait(300); }
    ok(!errs.length, `${width}px: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
