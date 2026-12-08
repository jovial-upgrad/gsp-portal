const { chromium } = require('playwright');
const URL = 'file:///home/claude/prdwork/proto.html';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/^https?:\/\//, (r) => r.abort());
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-admin'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); p.setDefaultTimeout(90000);
  await p.goto(URL + '#home/commlines'); await p.locator('main').first().waitFor(); await wait(4000);
  await p.locator('main h1').first().click();
  const seen = [];
  for (let i = 0; i < 40; i++) { await p.keyboard.press('Tab'); await wait(120);
    seen.push(await p.evaluate(() => { const e = document.activeElement; const cs = getComputedStyle(e); return `${e.tagName}.${(e.className||'').toString().split(' ')[0]} "${(e.getAttribute('aria-label')||e.textContent||'').trim().slice(0,25)}" outline=${cs.outlineStyle}/${cs.outlineWidth} shadow=${cs.boxShadow !== 'none'}`; })); }
  console.log(seen.join('\n'));
  await p.locator('main tbody tr').first().focus().catch(()=>{});
  await p.screenshot({ path: '/home/claude/prdwork/shots2/focus.png' });
  // dark theme quick look
  await p.evaluate(() => { localStorage.setItem('gsp-theme', 'dark'); }); await p.reload(); await wait(4000);
  await p.screenshot({ path: '/home/claude/prdwork/shots2/dark-commlines.png' });
  await p.goto(URL + '#home/dlead'); await wait(4000); await p.screenshot({ path: '/home/claude/prdwork/shots2/dark-dlead.png' });
  await b.close();
})();
