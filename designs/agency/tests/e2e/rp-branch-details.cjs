// Jovial, 14 Dec: an application's Key details › Additional details in GSP's roles shows the RP, its branch and its
// counsellor, from the RP's own record (the student's counsellor on its team, and the branch).
const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  for (const role of ['gsp-team', 'gsp-finance']) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
    await ctx.addInitScript((r) => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('i', '1'); } }, role);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 90000 }); await wait(1500);
    await p.evaluate(() => [...document.querySelectorAll('.shell__side nav button')].find((x) => x.textContent.trim() === 'Applications')?.click()); await wait(1500);
    let seen = 0, named = 0;
    for (let i = 0; i < 3; i++) {
      await p.locator('main tbody tr').nth(i).click(); await wait(1500);
      await p.locator('#akeys-more').click(); await wait(300);
      const t = await p.locator('#akeys-panel-more').innerText();
      if (/RP branch/.test(t) && /RP counsellor/.test(t)) seen++;
      if (!/RP counsellor\s*Not set/.test(t)) named++;
      await p.goBack().catch(() => {}); await p.evaluate(() => [...document.querySelectorAll('.shell__side nav button')].find((x) => x.textContent.trim() === 'Applications')?.click()); await wait(1200);
    }
    ok(seen === 3, `${role}: Additional details shows RP branch and RP counsellor (${seen} of 3)`);
    ok(named > 0, `${role}: the counsellor is named from the RP's record (${named} of 3)`);
    ok(errs.length === 0, `${role}: no page errors (${errs.join('; ')})`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
