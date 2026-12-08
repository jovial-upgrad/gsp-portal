const { chromium } = require('playwright');
const URL = 'file:///home/claude/prdwork/proto.html';
const OUT = '/home/claude/prdwork/shots2'; require('fs').mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms * 2));
const W = Number(process.env.W || 1440);
async function ctxFor(b, role) {
  const ctx = await b.newContext({ viewport: { width: W, height: W === 1440 ? 900 : 800 } });
  await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
  await ctx.route(/^https?:\/\//, (r) => r.abort()); const p = await ctx.newPage(); p.setDefaultTimeout(60000); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 200))); return p;
}
const shot = async (p, n) => { await wait(500); await p.screenshot({ path: `${OUT}/${n}-${W}.png` }); };
const tryDo = async (n, f) => { try { await f(); } catch (e) { console.log('skip', n, e.message.split('\n')[0]); } };
(async () => {
  const b = await chromium.launch();
  let p = await ctxFor(b, 'gsp-finance');
  await p.goto(URL + '#home'); await p.locator('.shell__side nav button').first().waitFor({ timeout: 90000 }); await wait(2000);
  await p.locator('.shell__side nav button', { hasText: /^Commission lines$/ }).first().click(); await wait(1500);
  await shot(p, 'cl-0');
  await tryDo('more filters', async () => { await p.getByRole('button', { name: /More filters/ }).click(); await shot(p, 'cl-morefilters'); await p.keyboard.press('Escape'); });
  await tryDo('dots', async () => { await p.locator('main tbody tr button[aria-label^="More for"]').first().click(); await shot(p, 'cl-dots'); await p.keyboard.press('Escape'); });
  const reload = async () => { await p.goto('about:blank'); await p.goto(URL + '#home'); await wait(1200); await p.locator('.shell__side nav button', { hasText: /^Commission lines$/ }).first().click(); await wait(1200); };
  await tryDo('record', async () => { await reload(); const r = p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: /^Ready to invoice$/ }) }).first(); await r.locator('button[aria-label^="More for"]').click(); await wait(300); await p.getByRole('menuitem', { name: 'Open' }).click(); await wait(800); await shot(p, 'cl-record');
    const d = p.locator('[role=dialog]').last(); await d.evaluate((e) => { const s = [...e.querySelectorAll('*')].find((x) => x.scrollHeight > x.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(x).overflowY)); if (s) s.scrollTop = 9999; }); await shot(p, 'cl-record-bottom');
    await d.locator('.lw-foot__acts').getByRole('button', { name: 'Edit' }).click(); await shot(p, 'cl-record-edit');
    await d.locator('.lw-pane').getByRole('button', { name: 'Cancel' }).click(); await wait(300);
    await d.locator('.lw-foot__acts').getByRole('button', { name: 'Credit note' }).click(); await shot(p, 'cl-record-cn');
    await d.locator('.lw-pane .sheet-inline__x').first().click().catch(() => {}); await wait(300);
    await d.locator('.lw-foot__acts').getByRole('button', { name: /^More/ }).click(); await shot(p, 'cl-record-more'); await p.keyboard.press('Escape');
    await d.locator('.lw-top').getByRole('button', { name: /^Raise invoice/ }).click(); await shot(p, 'cl-raise'); await p.keyboard.press('Escape'); await wait(300); await p.keyboard.press('Escape'); });
  await tryDo('rps', async () => { await reload(); await p.getByRole('button', { name: /^RPs/ }).first().click(); await wait(800); await shot(p, 'cl-rps');
    const r = p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: /^Invoice in review$/ }) }).first(); await r.locator('button[aria-label^="More for"]').click(); await wait(300); await p.getByRole('menuitem', { name: 'Open' }).click(); await wait(800); await shot(p, 'cl-rp-record'); await p.keyboard.press('Escape'); });
  await tryDo('xero', async () => { await reload(); await p.getByRole('button', { name: /Export for Xero/ }).click(); await shot(p, 'cl-xero'); await p.keyboard.press('Escape'); });
  await tryDo('withdrew', async () => { await reload(); await p.getByRole('button', { name: /Students withdrew/ }).click(); await shot(p, 'cl-withdrew'); await p.keyboard.press('Escape'); });
  // setup tabs
  await tryDo('setup', async () => { await reload(); await p.locator('.shell__side nav button', { hasText: /^Setup$/ }).first().click(); await wait(1200);
    for (const t of ['Agreements', 'Notices', 'University terms', 'Institution partners', 'Master partner terms', 'Settings']) { await p.getByRole('tab', { name: new RegExp('^' + t) }).click(); await wait(600); await shot(p, 'setup-' + t.replace(/ /g, '')); }
    await p.getByRole('tab', { name: /^University terms/ }).click(); await wait(500); await p.locator('main tbody tr').first().locator('td').first().click(); await wait(900); await shot(p, 'setup-uniterms-open');
    const d = p.locator('[role=dialog]').last(); await d.evaluate((e) => { const s = [...e.querySelectorAll('*')].find((x) => x.scrollHeight > x.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(x).overflowY)); if (s) s.scrollTop = 700; }); await shot(p, 'setup-uniterms-open2'); await p.keyboard.press('Escape'); await wait(300);
    await p.getByRole('tab', { name: /^Agreements/ }).click(); await wait(500); await p.locator('main tbody tr').first().click(); await wait(900); await shot(p, 'setup-agreement-open'); await p.keyboard.press('Escape'); await wait(300);
    await p.getByRole('tab', { name: /^Notices/ }).click(); await wait(500); await p.locator('main tbody tr').first().click(); await wait(900); await shot(p, 'setup-notice-open'); await p.keyboard.press('Escape'); });
  // application record (finance)
  await tryDo('app', async () => { await reload(); await p.locator('.shell__side nav button', { hasText: /^Applications$/ }).first().click(); await wait(1200); await shot(p, 'apps-list-fin');
    await p.locator('main tbody tr').first().click(); await wait(1500); await shot(p, 'app-fin-0');
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Commission/ }).first().click(); await wait(1000); await shot(p, 'app-fin-comm');
    await p.evaluate(() => { const c = [...document.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientHeight > 400); if (c) c.scrollTop = 800; }); await shot(p, 'app-fin-comm2');
    await p.evaluate(() => { const c = [...document.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientHeight > 400); if (c) c.scrollTop = 1700; }); await shot(p, 'app-fin-comm3'); });
  await p.context().close();
  // admissions: application page, documents, change status, close
  p = await ctxFor(b, 'gsp-team');
  await tryDo('adm', async () => { await p.goto(URL + '#home'); await wait(1500); await p.locator('.shell__side nav button', { hasText: /^Applications$/ }).first().click(); await wait(1200); await shot(p, 'apps-list-adm');
    await p.locator('main tbody tr').nth(2).click(); await wait(1500); await shot(p, 'app-adm-0');
    await p.evaluate(() => { const c = [...document.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientHeight > 400); if (c) c.scrollTop = 800; }); await shot(p, 'app-adm-1');
    await p.evaluate(() => { const c = [...document.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 50 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientHeight > 400); if (c) c.scrollTop = 0; });
    await p.locator('main [role=tab]', { hasText: /^Documents/ }).first().click(); await wait(1000); await shot(p, 'app-adm-docs');
    await p.locator('.gstat__change').click(); await wait(500); await shot(p, 'app-adm-status');
    await p.locator('#gstat-stage').click(); await wait(300); await shot(p, 'app-adm-status-stage'); await p.keyboard.press('Escape'); });
  await p.context().close();
  p = await ctxFor(b, 'rp-admin');
  await tryDo('earn', async () => { await p.goto(URL + '#home'); await wait(1500); await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === 'Commission' || e.textContent.trim() === 'Earnings'); x && x.click(); }); await wait(1200); await shot(p, 'rp-earn-0');
    for (const t of ['Invoices to send', 'Commission lines']) { await p.getByRole('tab', { name: t }).click(); await wait(600); await shot(p, 'rp-earn-' + t.replace(/ /g, '')); } });
  await b.close();
})();
