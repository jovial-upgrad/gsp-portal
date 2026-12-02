// Q10 (Jovial, 2 Dec): deferring. An application with the university is deferred, not edited: Defer (from More, from
// Key details' Intake row, or Deferred in Change status) picks a later intake of its course and why, says what will
// happen, then closes the application as Deferred and starts a linked copy for the new intake at Submitted to
// university. Both pages show the chain and open each other; the copy's Logs say where it came from.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const SHOT = process.env.SHOT;
(async () => {
  const b = await chromium.launch();
  for (const width of [1440, 390]) {
    const ctx = await b.newContext({ viewport: { width, height: 1000 }, deviceScaleFactor: SHOT ? 2 : 1 });
    await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-team'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
    const p = await ctx.newPage(); p.setDefaultTimeout(120000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(URL + '#home'); await p.waitForSelector('.pnav__item', { timeout: 240000, state: 'attached' }); await wait(800);
    await p.evaluate(() => [...document.querySelectorAll('.pnav__item')].find((x) => x.textContent.trim() === 'Applications').click()); await wait(1200);
    // GSP-24102: Deakin, Feb 2027, with the university (conditions pending); the course has a Jul 2027 intake
    await p.getByText('GSP-24102', { exact: true }).first().click(); await p.waitForSelector('.ahead', { timeout: 60000 }); await wait(800);
    if (width === 1440) {
      // Change status › Deferred hands over to Defer
      await p.locator('.gstat__change').first().click(); await wait(500);
      await p.locator('#gstat-status').click(); await wait(300);
      const opt = p.locator('[role=option]', { hasText: /^Deferred/ }).first();
      ok(/Picks the new intake/.test(await opt.innerText()), 'Change status: Deferred says it picks the new intake');
      await opt.click(); await wait(200);
      await p.locator('.gstat').getByRole('button', { name: 'Change status' }).click(); await wait(700);
      ok(await p.locator('.defer').isVisible(), 'Deferred in Change status opens Defer');
      await p.locator('.defer').getByRole('button', { name: 'Cancel' }).click(); await wait(500);
    }
    // from Key details' Intake row
    await p.locator('.defer-row__go').first().click(); await wait(700);
    const sheet = p.locator('.defer');
    ok(await sheet.isVisible(), `${width}px: Defer opens from Key details' Intake row`);
    const intakes = await sheet.locator('.naintake__m').allInnerTexts();
    ok(intakes.length >= 1 && !intakes.includes('Feb 2027'), `${width}px: only later intakes of the course are offered (${intakes.join(', ')})`);
    ok(/Defer to Jul 2027/.test(await sheet.locator('.asf').innerText()), `${width}px: the button names the intake`);
    const steps = await sheet.locator('.defer__step').allInnerTexts();
    ok(steps.length === 4 && /GSP-24102 closes as Deferred/.test(steps[0]) && /starts for Jul 2027/.test(steps[1]), `${width}px: what happens, before it happens`);
    // why is required
    await sheet.getByRole('button', { name: /^Defer to/ }).click(); await wait(400);
    ok(/Choose why it’s deferred/.test(await sheet.innerText()), `${width}px: why is required`);
    const ov = await p.evaluate(() => { const s = document.querySelector('.defer'); if (!s) return 'none'; const r = s.getBoundingClientRect(); return [...s.querySelectorAll('*')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && q.right > r.right + 1; }).length; });
    ok(ov === 0, `${width}px: nothing wider than the sheet`);
    if (SHOT) { await sheet.screenshot({ path: `${SHOT}-sheet-${width}.png` }); }
    await p.selectOption('#defer-why', { index: 1 }); await wait(200);
    const reason = await p.locator('#defer-why').inputValue();
    await sheet.getByRole('button', { name: /^Defer to/ }).click(); await wait(1200);
    // lands on the copy
    const kicker = await p.locator('.ahead__kicker').first().innerText();
    const newId = (kicker.match(/GSP-\d+/) || [''])[0];
    ok(newId && newId !== 'GSP-24102', `${width}px: lands on the copy (${newId})`);
    ok(/Submitted to university/.test(await p.locator('.ahead__st').innerText()), `${width}px: the copy starts at Submitted to university`);
    ok(/Jul 2027 intake/.test(await p.locator('.ahead__meta').innerText()), `${width}px: for the new intake`);
    ok(/Primary/.test(await p.locator('.ahead').innerText()) && !/Mark as Primary/.test(await p.locator('.ahead').innerText()), `${width}px: the copy takes the deferred one's place as primary`);
    const band = p.locator('.defer-band');
    ok(/Deferred from Feb 2027/.test(await band.innerText()) && /continues GSP-24102/.test(await band.innerText()), `${width}px: the copy says where it came from`);
    if (SHOT) { await p.locator('.ahead').screenshot({ path: `${SHOT}-copy-${width}.png` }); }
    await band.getByRole('button', { name: 'Open GSP-24102' }).click(); await wait(1000);
    ok(/Deferred/.test(await p.locator('.ahead__st').innerText()) && /Deferred to Jul 2027/.test(await p.locator('.defer-band').innerText()) && new RegExp(reason).test(await p.locator('.defer-band').innerText()), `${width}px: the old one is Deferred, with why, and links to the copy`);
    ok(!(await p.locator('.defer-row__go').count()), `${width}px: a deferred application can't be deferred again`);
    ok(!errs.length, `${width}px: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
