// % of tuition by university (Jovial, 30 Nov): a notice's % of tuition can differ per chosen university. Setup's
// Notices lists each university's %; Edit shows a % box for each chosen university, empty ones taking the notice's %;
// a changed % saves and reads back.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const SHOT = process.env.SHOT;
(async () => {
  const b = await chromium.launch();
  for (const width of [1440, 390]) {
    const ctx = await b.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: SHOT ? 2 : 1 });
    await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(URL + '#home'); await wait(1500);
    await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((y) => y.textContent.trim() === 'Setup'); x && x.click(); }); await wait(900);
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Notices/ }).first().click(); await wait(500);
    const row = p.locator('main tbody tr', { hasText: 'UK tuition offer, January 2027' }).first();
    const txt = await row.innerText();
    ok(/Coventry University 10%, University of Hertfordshire 8% of the tuition fee; 6% at every other university/.test(txt), `${width}px: the list reads each university’s %`);
    await row.locator('button').last().click(); await wait(300);
    await p.getByRole('menuitem', { name: /^Edit/ }).first().click(); await wait(800);
    const vals = await Promise.all(['coventry', 'herts', 'leeds'].map((u) => p.inputValue(`#cnt-tu-${u}`)));
    ok(vals.join() === '10,8,', `${width}px: a % box per chosen university (${vals.join()})`);
    ok((await p.getAttribute('#cnt-tu-leeds', 'placeholder')) === '6', `${width}px: an empty one shows the notice’s %`);
    ok((await p.inputValue('#cnt-tuition')) === '6', `${width}px: the other universities’ % is there`);
    const ov = await p.evaluate(() => { const s = document.querySelector('.sheet'); const r = s.getBoundingClientRect(); return [...s.querySelectorAll('*')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && q.right > r.right + 1; }).slice(0,4).map((e) => e.tagName + '.' + e.className + ' ' + (e.id||'')).join(' | '); });
    ok(!ov, `${width}px: nothing wider than the form ${ov}`);
    if (SHOT) { await p.locator('#cnt-tu-coventry').scrollIntoViewIfNeeded(); await wait(300); await p.screenshot({ path: `${SHOT}-${width}.png` }); }
    if (width === 1440) {
      // every chosen university given its own %: the notice's own % isn't asked for
      await p.fill('#cnt-tu-leeds', '7'); await wait(200);
      ok(!(await p.locator('#cnt-tuition').count()), 'every chosen university has its own %: no other-universities box');
      await p.fill('#cnt-tu-herts', '120'); await p.getByRole('button', { name: /^Save/ }).last().click(); await wait(400);
      ok(/Each university’s % is a number from 0 to 100/.test(await p.locator('.sheet').innerText()), 'a % over 100 is refused');
      await p.fill('#cnt-tu-herts', '9'); await p.getByRole('button', { name: /^Save/ }).last().click(); await wait(800);
      const after = await p.locator('main tbody tr', { hasText: 'UK tuition offer, January 2027' }).first().innerText();
      ok(/Coventry University 10%, University of Hertfordshire 9%, University of Leeds 7% of the tuition fee/.test(after) && !/every other/.test(after), 'saved: each university’s % reads back');
    }
    ok(!errs.length, `${width}px: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
