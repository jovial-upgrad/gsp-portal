const { chromium } = require('playwright');
const URL = 'file://' + process.cwd() + '/dist-artifact/gsp-partner-portal.html';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = (s) => s.replace(/\s+/g, ' ').slice(0, 300);
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-admin'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); p.setDefaultTimeout(10000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await wait(1500);
  await p.locator('.pnav__group', { hasText: 'Dashboards' }).first().click(); await wait(300);
  await p.locator('.pfly__item', { hasText: /^\s*Targets\s*$/ }).first().click(); await wait(1200);
  await p.getByRole('button', { name: /Upload targets/ }).first().click(); await wait(500);
  const d = p.locator('[role=dialog]').last();
  await d.locator('#tu-name').fill('Revised 8 Dec');
  await d.locator('input[type=file]').setInputFiles('/tmp/rp/t.csv'); await wait(800);
  await d.getByRole('button', { name: /Upload|Save/ }).last().click(); await wait(1000);
  console.log('toast:', T((await p.locator('[role=status]').allInnerTexts()).join(' | ')).slice(-160));
  // inline edit the first row
  const row0 = p.locator('.ins-tab tbody tr').first(); const before = T(await row0.innerText());
  await row0.getByRole('button', { name: /^Change/ }).click(); await wait(300);
  console.log('dialogs after Change:', await p.locator('[role=dialog]').count(), 'inputs', await row0.locator('input').count());
  await row0.locator('input').first().fill('999'); await row0.getByRole('button', { name: 'Save' }).click(); await wait(600);
  console.log('row0 before:', before, '\n row0 after:', T(await p.locator('.ins-tab tbody tr').first().innerText()));
  // publish from today
  await p.getByRole('button', { name: /^Publish$/ }).first().click(); await wait(500);
  const pd = p.locator('[role=dialog]').last(); console.log('publish dialog:', T(await pd.innerText()).slice(0, 200));
  await pd.getByRole('button', { name: /Publish/ }).last().click(); await wait(800);
  console.log('toast:', T((await p.locator('[role=status]').allInnerTexts()).join(' | ')).slice(-160));
  console.log('in use card:', T(await p.locator('.tg-use').innerText()));
  await p.locator('.pnav__group', { hasText: 'Dashboards' }).first().click(); await wait(300);
  await p.locator('.pfly__item', { hasText: /^\s*Leadership\s*$/ }).first().click(); await wait(1500);
  console.log('picker:', T(await p.locator('#tg-ver').innerText()), '| value', await p.locator('#tg-ver').inputValue());
  await p.screenshot({ path: '/tmp/rp/lead.png' });
  console.log(errs); await b.close();
})();
