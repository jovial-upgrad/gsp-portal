// Jovial, 14 Dec: the dashboards' Advanced filters include Institution partners (from the platform's partner records), and
// Application fee waivers' course counts open the courses behind them, downloadable as a CSV.
const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  await ctx.addInitScript(() => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-admin'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('i', '1'); } });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 90000 }); await wait(1500);
  const sec = async (s) => {
    await p.evaluate(() => [...document.querySelectorAll('.shell__side nav button')].find((x) => /^Dashboards?$/.test(x.textContent.trim()))?.click()); await wait(500);
    await p.evaluate((s) => [...document.querySelectorAll('[role=menu] [role=menuitem], .nav-pop button, .gmenu button')].find((x) => x.textContent.trim() === s)?.click(), s); await wait(1500);
  };
  await sec('Overview');
  await p.locator('button.dov__adv').first().click(); await wait(400);
  const ip = p.locator('[id$="-ip"]').first();
  ok(await ip.count() === 1, 'Overview: Advanced filters has Institution partners');
  await ip.click(); await wait(300);
  const opts = await p.$$eval('.imp__panel .imp__opt:not(.imp__opt--all)', (xs) => xs.map((x) => x.textContent.trim()).filter(Boolean));
  ok(opts.length > 1, `Institution partners: the platform's partners (${opts.join(' | ')})`);
  await p.keyboard.press('Escape');
  await sec('Admissions');
  await p.evaluate(() => [...document.querySelectorAll('main [role=tab]')].find((x) => /^Reports/.test(x.textContent.trim()))?.click()); await wait(800);
  await p.evaluate(() => [...document.querySelectorAll('main button, main [role=tab], main [role=radio]')].find((x) => /Application fee waivers/.test(x.textContent))?.click()); await wait(800);
  const n = p.locator('#dad-fw-tab .dov__nlink').first();
  ok(await n.count() === 1, 'Fee waivers: the course counts can be clicked');
  const label = await n.getAttribute('aria-label');
  await n.click(); await wait(600);
  const rows = await p.locator('#dad-fw-courses tbody tr').count();
  ok(rows > 0, `Fee waivers: a count opens its course list (${label}: ${rows} rows)`);
  const dl = p.waitForEvent('download', { timeout: 5000 }).catch(() => null);
  await p.locator('[role=dialog] button:has-text("Download CSV")').click();
  const d = await dl;
  ok(!!d && /\.csv$/.test(d.suggestedFilename()), `Fee waivers: the course list downloads (${d && d.suggestedFilename()})`);
  // Jovial, 15 Dec 09:17: a number opens a pop-up of its applications (not the Applications page); Download CSV;
  // an ID opens that application's record
  await sec('Overview');
  const nl = p.locator('main .dov__nlink').first();
  const want = Number((await nl.innerText()).replace(/\D/g, ''));
  await nl.click(); await wait(1000);
  const sheet = p.locator('[role=dialog].dov-sheet');
  ok(await sheet.count() === 1 && await sheet.locator('tbody tr').count() > 0, `a number opens a pop-up of its applications (${want})`);
  ok(await sheet.locator('button:has-text("Open in Applications")').count() === 0, 'no redirect to the Applications list');
  const dl2 = p.waitForEvent('download', { timeout: 5000 }).catch(() => null);
  await sheet.locator('button:has-text("Download CSV")').click();
  ok(!!(await dl2), 'the pop-up exports its applications');
  const id = (await sheet.locator('.dov__idlink').first().innerText()).trim();
  await sheet.locator('.dov__idlink').first().click(); await wait(1500);
  ok(await p.locator('[role=dialog].dov-sheet').count() === 0 && (await p.locator('main').innerText()).includes(id), `the ID opens ${id}'s record`);
  ok(errs.length === 0, `no page errors (${errs.join('; ')})`);
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
