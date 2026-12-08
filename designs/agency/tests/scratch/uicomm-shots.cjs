// Before/after shots for the commission UI fixes. node uicomm-shots.cjs <tag>
const { chromium } = require('playwright');
const URL = process.env.GSP_URL;
const OUT = '/home/claude/prdwork/uicomm/' + (process.argv[2] || 'x');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
require('fs').mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const ctxFor = async (role, w) => { const ctx = await b.newContext({ viewport: { width: w, height: 900 } }); await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role); const p = await ctx.newPage(); p.setDefaultTimeout(60000); p.on('pageerror', (e) => console.log('ERR', e.message)); return p; };
  const nav = async (p, label) => { await p.evaluate((l) => { const x = [...document.querySelectorAll('.shell__side nav button, nav button')].find((e) => e.textContent.trim() === l); x && x.click(); }, label); await wait(1200); };
  for (const w of [1280, 1440]) {
    const p = await ctxFor('gsp-finance', w);
    await p.goto(URL + '#home', { timeout: 120000 }); await p.locator('main').first().waitFor(); await wait(1500);
    await nav(p, 'Commission lines');
    await p.screenshot({ path: `${OUT}/lines-${w}.png` });
    const more = p.locator('#clines-more'); if (await more.count()) { await more.click(); await wait(500); await p.screenshot({ path: `${OUT}/lines-more-${w}.png` }); await more.click(); await wait(300); }
    // record of a Ready to invoice line
    const row = p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: /^Ready to invoice$/ }) }).first();
    if (await row.count()) { await row.locator('td').nth(1).locator('button').first().click(); await wait(900); await p.screenshot({ path: `${OUT}/record-${w}.png` });
      const edit = p.getByRole('dialog').getByRole('button', { name: /^Edit/ }).first(); if (await edit.count()) { await edit.click(); await wait(700); await p.screenshot({ path: `${OUT}/record-edit-${w}.png` }); }
      await p.keyboard.press('Escape'); await wait(400); await p.keyboard.press('Escape'); await wait(400); }
    await p.locator('main tbody tr').first().locator('button[aria-label^="More for"]').click(); await wait(400); await p.screenshot({ path: `${OUT}/lines-menu-${w}.png` }); await p.keyboard.press('Escape'); await wait(300);
    if (w === 1440) {
      await nav(p, 'Setup'); await p.screenshot({ path: `${OUT}/setup-${w}.png` });
      for (const t of ['University terms', 'Notices', 'Agreements', 'Settings']) { const tb = p.locator('main [role=tab]', { hasText: new RegExp('^' + t) }).first(); if (await tb.count()) { await tb.click(); await wait(800); await p.screenshot({ path: `${OUT}/setup-${t.replace(/ /g, '')}-${w}.png` }); } }
    }
    await p.context().close();
    const r = await ctxFor('rp-admin', w);
    await r.goto(URL + '#home', { timeout: 120000 }); await r.locator('main').first().waitFor(); await wait(1500);
    await nav(r, 'Commission'); await r.screenshot({ path: `${OUT}/rp-${w}.png`, fullPage: true });
    for (const t of ['Invoices to send', 'Commission lines', 'Students']) { const tb = r.locator('main [role=tab]', { hasText: new RegExp('^' + t) }).first(); if (await tb.count()) { await tb.click(); await wait(800); await r.screenshot({ path: `${OUT}/rp-${t.replace(/ /g, '')}-${w}.png`, fullPage: true }); } }
    await r.context().close();
  }
  await b.close();
})();
