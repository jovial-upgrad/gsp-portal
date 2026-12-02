// The line window (Suman with Jovial, 2 Dec; replaces the Review tab of 1 Dec): every commission line opens as one
// window with tabs (Line, Documents, University terms, RP terms, Application, Working, Log), from its transaction ID or
// from its own link (#line/<ID>); Copy link; Mark verified there, with Verified as a filter on All lines. All lines has the
// quick filters Not ready yet, Ready to invoice, Invoiced, Paid and All.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const SHOT = process.env.SHOT;
const ID = 'T00492014';
const TABS = ['Line', 'Documents', 'University terms', 'RP terms', 'Application', 'Working', 'Log'];
(async () => {
  const b = await chromium.launch();
  for (const width of [1440, 390]) {
    const ctx = await b.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: SHOT ? 2 : 1 });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    // the line's own link opens Commission lines with its window on top
    await p.goto(URL + `#line/${ID}`);
    // the first open works out every line: give a busy machine time
    await p.waitForSelector('.lw', { timeout: 300000 }); await wait(600);
    await p.addStyleTag({ content: '.proto{display:none!important}' });
    const head = await p.locator('.lw .sheet__title').innerText();
    ok(head.startsWith(ID), `${width}px: #line/${ID} opens that line’s window (${head})`);
    const hero = await p.locator('.lw-hero').innerText();
    ok(/AUD/.test(hero) && /Calculation ID/.test(hero) && /Earned on/.test(hero), `${width}px: the top shows the amount, status path and key facts`);
    ok((await p.locator('.lw-path li').count()) === 4, `${width}px: the path has the four steps`);
    const tabs = (await p.locator('.lw [role=tab]').allInnerTexts()).map((x) => x.replace(/\s*\d+$/, '').trim());
    ok(TABS.every((t) => tabs.includes(t)), `${width}px: the tabs (${tabs.join(', ')})`);
    for (const t of TABS) {
      await p.locator('.lw [role=tab]', { hasText: new RegExp(`^${t}`) }).first().click(); await wait(250);
      const txt = await p.locator('.lw-panel').innerText();
      const want = { Line: /What it is/, Documents: /Proof of enrolment|No GSP documents/, 'University terms': /How and when it pays/, 'RP terms': /Agreement/, Application: /Fees and dates/, Working: /How the amount was worked out/, Log: /Nothing done to this line yet|\d/ }[t];
      ok(want.test(txt), `${width}px: ${t} shows its content`);
      if (t === 'Documents') ok((await p.locator('.lw-docs .dpaper').count()) === 1, `${width}px: a GSP document shows as a preview`);
      if (SHOT) await p.screenshot({ path: `${SHOT}-${width}-${t.replace(/\W+/g, '')}.png` });
    }
    const sov = await p.evaluate(() => { const s = document.querySelector('.lw'); const r = s.getBoundingClientRect(); return [...s.querySelectorAll('*')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && q.right > r.right + 1; }).slice(0, 3).map((e) => e.className).join(' | '); });
    ok(!sov, `${width}px: nothing wider than the window ${sov}`);
    // Copy link puts the line's own address on the clipboard
    await p.locator('.lw-foot button', { hasText: /Copy link/ }).first().click().catch(() => p.locator('.lw-foot__left button').first().click()); await wait(400);
    const clip = await p.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    ok(clip.endsWith(`#line/${ID}`) || /Copy this link/.test(await p.locator('body').innerText()), `${width}px: Copy link gives the line’s address (${clip.slice(-20)})`);
    if (width === 1440) {
      // Mark verified in the window, then Verified as a filter on All lines
      await p.getByRole('dialog').getByRole('button', { name: 'Mark verified' }).click(); await wait(500);
      ok(/Verified by/.test(await p.locator('.lw-foot').innerText()), 'Mark verified sticks in the window');
      await p.keyboard.press('Escape'); await wait(500);
      ok((await p.evaluate(() => location.hash)) === '#home', 'closing the window clears the line from the address');
      ok(!(await p.locator('main [role=tab]', { hasText: /^Review/ }).count()), 'no Review tab any more');
      const quick = (await p.locator('main .clines__switch[aria-label="Status"] .ichip').allInnerTexts()).map((x) => x.replace(/\s*\d+$/, '').trim());
      ok(quick.join('|') === 'Not ready yet|Ready to invoice|Invoiced|Paid|All', `quick filters ${quick.join(', ')}`);
      await p.locator('main .clines__switch[aria-label="Status"] .ichip', { hasText: /^All/ }).click(); await wait(300);
      await p.locator('#clines-review').click(); await wait(300);
      await p.locator('.imp__panel .imp__opt', { hasText: /^Verified$/ }).first().click(); await p.locator('.imp__panel .imp__acts button', { hasText: 'Done' }).click().catch(() => {}); await wait(600);
      const ids = await p.locator('main tbody tr td .iw-strong.num').allInnerTexts().catch(() => []);
      const body = await p.locator('main tbody').innerText();
      ok(body.includes(ID) && body.includes('GSP-23318') && !/GSP-23305/.test(body), `Verified filter shows the verified application’s lines (${ids.length})`);
      // the Invoiced quick filter holds invoiced lines not paid yet
      await p.getByRole('button', { name: 'Clear filters' }).click().catch(() => {}); await wait(300);
      await p.locator('main .clines__switch[aria-label="Status"] .ichip', { hasText: /^Invoiced/ }).click(); await wait(400);
      const st = await p.locator('main tbody .dpill').allInnerTexts();
      ok(st.length > 0 && st.every((x) => /Invoiced|Overdue|Part paid|Held/.test(x)), `Invoiced shows invoiced lines not paid yet (${[...new Set(st)].join(', ')})`);
      // the CSV carries each line's working as its own column
      const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }).catch(() => null), p.getByRole('button', { name: 'Export CSV' }).first().click()]);
      if (dl) {
        const csv = require('fs').readFileSync(await dl.path(), 'utf8');
        ok(csv.split('\n')[0].includes('Working') && /Terms: /.test(csv), 'the CSV has a Working column with each line’s steps');
      } else ok(false, 'Export CSV downloads');
      // opening a line from its ID puts it in the address
      await p.locator('main tbody button[aria-label^="Open T"]').first().click(); await wait(600);
      const h = await p.evaluate(() => location.hash);
      ok(/^#line\/T\d+$/.test(h), `opening a line shows its link in the address (${h})`);
    }
    ok(!errs.length, `${width}px: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
