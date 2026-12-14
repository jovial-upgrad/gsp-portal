// Jovial, 14 Dec: the applications list's quick filters are the nine stages (plus Closed) in every role, Status is an
// advanced filter everywhere, and an application's Commission tab has no Tiers section.
const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  for (const role of ['rp-admin', 'gsp-team', 'institution-partner', 'gsp-finance']) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
    await ctx.addInitScript((r) => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('i', '1'); } }, role);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 90000 }); await wait(1500);
    await p.evaluate(() => [...document.querySelectorAll('.shell__side nav button, .shell__side nav a')].find((x) => x.textContent.trim() === 'Applications')?.click()); await wait(1500);
    const chips = await p.$$eval('.amiles .amile', (xs) => xs.map((x) => x.textContent.replace(/\s*\d+\s*$/, '').trim()));
    const k = await p.locator('.amiles__k').innerText().catch(() => '');
    ok(chips.length === 10 && chips[9] === 'Closed' && k === 'Stage', `${role}: Stage chips are the nine stages and Closed (${chips.join(' | ')})`);
    if (await p.locator('#ap-status').count() === 0) await p.locator('.aadv__btn, button:has-text("Advanced filters")').first().click();
    await wait(400);
    const opts = await p.$$eval('#ap-status option', (xs) => xs.map((x) => x.value).filter(Boolean));
    ok(opts.length > 1, `${role}: Status is an advanced filter (${opts.length} statuses)`);
    const before = await p.locator('main tbody tr').count();
    await p.selectOption('#ap-status', opts[0]); await wait(500);
    const st = await p.$$eval('main tbody tr .astat__text', (xs) => xs.map((x) => x.textContent.trim()));
    ok(st.length > 0 && st.every((x) => x === opts[0]), `${role}: picking a status keeps only that status (${st.length} of ${before})`);
    if (role.startsWith('gsp')) {
      await p.selectOption('#ap-status', ''); await wait(400);
      await p.locator('main tbody tr').first().click(); await wait(1500);
      const tab = p.locator('[role=tab]:has-text("Commission")').first();
      if (await tab.count()) { await tab.click(); await wait(800); }
      ok(await p.locator('#capp-standing').count() === 0, `${role}: no Tiers section on the application record`);
    }
    ok(errs.length === 0, `${role}: no page errors (${errs.join('; ')})`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
