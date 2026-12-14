// Jovial and Suman, 8 Dec: an application's Commission tab opens with its commission by kind (University → GSP expected
// and received, GSP → RP payable and paid, a total); Key details' "Entered by" sits under its value; the stage's dots and
// its name never overlap in the Applications list; a university's applications by status open from their list and
// download as a CSV with a link to each.
const { chromium } = require('playwright');
const fs = require('fs');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const open = async (b, role, width = 1440) => {
  const ctx = await b.newContext({ viewport: { width, height: 1000 }, acceptDownloads: true });
  await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
  const p = await ctx.newPage(); p.setDefaultTimeout(30000);
  return p;
};
(async () => {
  const b = await chromium.launch();
  const errs = [];
  // 1. the summary and Key details
  let p = await open(b, 'gsp-finance');
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.shell__side nav button', { state: 'visible', timeout: 240000 }); await wait(800);
  await p.locator('.shell__side nav button', { hasText: /^Applications$/ }).first().click(); await wait(1200);
  // 3. the stage cell: dots and name apart, in every row
  for (const w of [1440, 1280]) {
    await p.setViewportSize({ width: w, height: 1000 }); await wait(500);
    const bad = await p.evaluate(() => [...document.querySelectorAll('td.arow__stage')].filter((td) => {
      const m = td.querySelector('.smeter')?.getBoundingClientRect(); const t = td.querySelector('.arow__sname')?.getBoundingClientRect();
      if (!m || !t) return false;
      const halo = 3;
      return m.left - halo < t.right && t.left < m.right + halo && m.top - halo < t.bottom && t.top < m.bottom + halo;
    }).length);
    const n = await p.locator('td.arow__stage').count();
    ok(n > 0 && bad === 0, `at ${w}px the stage's dots and its name don't overlap (${n} rows, ${bad} overlapping)`);
  }
  await p.setViewportSize({ width: 1440, height: 1000 });
  await p.locator('main input[type=search]').first().fill('Kavya Reddy'); await wait(900);
  await p.locator('main tbody tr').first().click(); await wait(1500);
  await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Commission/ }).first().click(); await wait(1000);
  const sum = p.locator('.capp-sum');
  ok(await sum.count() === 1, 'the Commission tab opens with Commission by kind');
  const st = (await sum.innerText()).replace(/\s+/g, ' ');
  ok(/University → GSP/.test(st) && /GSP → RP/.test(st) && /Expected/.test(st) && /Received/.test(st) && /Payable/.test(st) && /Paid/.test(st), 'both sides, with Expected, Received, Payable and Paid');
  ok(/Base commission/.test(st) && /Additional commission/.test(st) && /Total/.test(st), 'by kind (Base commission, Additional commission) with a total: ' + st.slice(0, 160));
  // the total matches the University → GSP lines on the tab
  const linesTotal = (await p.locator('.clines--app #clines-count, .clines--app .stools__count').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
  const exp = (await sum.locator('tfoot td').first().innerText()).trim();
  ok(!!exp && linesTotal.includes(exp), `the expected total (${exp}) is the university lines' total (${linesTotal})`);
  // Key details: Entered by sits under the value
  const keys = p.locator('section', { has: p.locator('.akeys__tabs') }).first();
  await keys.getByRole('tab', { name: 'Contract details' }).click(); await wait(400);
  const pos = await keys.evaluate((el) => {
    const v = [...el.querySelectorAll('.gedit__val')].find((x) => /Entered by/.test(x.textContent || ''));
    if (!v) return null;
    const n = v.querySelector('.num')?.getBoundingClientRect(); const s = v.querySelector('.iw-sub')?.getBoundingClientRect();
    return n && s ? { below: s.top >= n.bottom - 1 } : null;
  });
  ok(!!pos && pos.below, 'Key details: "Entered by …" is on its own line under the fee');
  await p.context().close();

  // 4. a university's applications by status: open and CSV
  p = await open(b, 'gsp-finance');
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.shell__side nav button', { state: 'visible', timeout: 240000 }); await wait(800);
  // 15 Dec: Universities sits under the sidebar's Partners group
  await p.locator('.shell__side .pnav__group', { hasText: 'Partners' }).first().click(); await wait(300);
  await p.locator('.pfly__item', { hasText: /^Universities$/ }).first().click(); await wait(1200);
  await p.locator('main tbody tr', { hasText: 'Flinders University' }).first().click(); await wait(1500);
  const btn = p.locator('.appstrip__btn:not([disabled])').first();
  const label = (await btn.innerText()).replace(/\s+/g, ' ');
  await btn.click(); await wait(600);
  const dlg = p.getByRole('dialog');
  ok(await dlg.getByRole('button', { name: 'Export CSV' }).count() === 1, `the list (${label}) has Export CSV`);
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }), dlg.getByRole('button', { name: 'Export CSV' }).click()]);
  const text = fs.readFileSync(await dl.path(), 'utf8');
  const rows = text.trim().split('\n');
  ok(/^Student,Application,Link,RP,Course,University,Intake,Status/.test(rows[0]) && rows.length > 1, `the CSV has a row per application with its link (${rows.length - 1} rows)`);
  ok(rows.slice(1).every((r) => /#home\/applications\/GSP-\d+/.test(r)), 'every row links to its application');
  const first = dlg.locator('a.appcounts__open').first();
  const href = await first.getAttribute('href');
  ok(/^#home\/applications\/GSP-\d+$/.test(href || ''), `each application in the list is a link (${href})`);
  const id = href.split('/').pop();
  await first.click(); await wait(2000);
  ok((await p.locator('main').innerText()).includes(id), `clicking it opens ${id}`);
  await p.context().close();
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  console.log(`${pass} passed, ${fail} failed`);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
