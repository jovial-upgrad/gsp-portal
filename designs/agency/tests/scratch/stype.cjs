const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role','gsp-finance'); localStorage.setItem('gsp-theme','light'); localStorage.setItem('gsp-proto-link', JSON.stringify({mode:'off',app:''})); sessionStorage.setItem('i','1'); } });
  const p = await ctx.newPage(); await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 120000 }); await wait(800);
  await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Commission lines')?.click()); await wait(900);
  // an Australian line, so Student type shows
  const row = p.locator('main tbody tr').filter({ hasText: /AUD/ }).first();
  await row.locator('button[aria-label^="Open "]').click(); await wait(800);
  await p.locator('.lw-panel').screenshot({ path: '/tmp/ut/lw.png' });
  await p.locator('.lw-foot__acts').getByRole('button', { name: /^Edit/ }).click(); await wait(700);
  const pen = p.locator('.lw-pane button[aria-label*="Student type"], .lw-pane button[aria-label*="student type"]').first();
  if (await pen.count()) { await pen.click(); await wait(400); await p.locator('.lw-pane .gedit__form').first().screenshot({ path: '/tmp/ut/stype.png' }); console.log('stype shot'); } else console.log('no stype pencil', await p.locator('.lw-pane button[aria-label]').evaluateAll((x) => x.map((e) => e.getAttribute('aria-label')).slice(0, 12)));
  await b.close();
})();
