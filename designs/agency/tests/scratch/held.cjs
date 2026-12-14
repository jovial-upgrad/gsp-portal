const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role','gsp-finance'); localStorage.setItem('gsp-theme','light'); localStorage.setItem('gsp-proto-link', JSON.stringify({mode:'off',app:''})); sessionStorage.setItem('i','1'); } });
  const p = await ctx.newPage(); await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 120000 }); await wait(800);
  await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Commission lines')?.click()); await wait(900);
  await p.locator('.clines__switch').first().getByRole('button', { name: /RPs/ }).click(); await wait(700);
  await p.fill('#clines-q', 'T00492059'); await wait(500);
  await p.locator('main tbody tr').first().locator('button[aria-label^="Open "]').click(); await wait(800);
  const c = p.locator('.lw-card', { hasText: 'What it is' }); await c.scrollIntoViewIfNeeded(); await p.locator('.lw').first().screenshot({ path: '/tmp/ut/held0.png' }); await c.screenshot({ path: '/tmp/ut/held.png' });
  await b.close();
})();
