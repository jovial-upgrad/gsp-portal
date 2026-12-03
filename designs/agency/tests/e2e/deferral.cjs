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
    // Jovial, 3 Dec: GSP-24097's course has no intake after Feb 2027: Defer stays disabled, saying the Institution Team adds one first
    await p.getByText('GSP-24097', { exact: true }).first().click(); await p.waitForSelector('.ahead', { timeout: 60000 }); await wait(800);
    {
      const go = p.locator('.defer-row__go').first();
      const note = (await p.locator('.defer-row__note').first().innerText().catch(() => '')).trim();
      ok((await go.isDisabled()) && note === 'No intake after Feb 2027 yet. The Institution Team adds it first.', `${width}px 3 Dec: no later intake, Defer is disabled and says why (${note})`);
      await p.locator('#app-more').click(); await wait(400);
      const item = p.locator('.mmenu__item', { hasText: 'Defer to a later intake' });
      ok((await item.getAttribute('aria-disabled')) === 'true' && /The Institution Team adds it first/.test(await item.innerText()), `${width}px 3 Dec: …and in More, disabled with the same words`);
      await item.click({ force: true }); await wait(400);
      ok(!(await p.locator('.defer').isVisible().catch(() => false)), `${width}px 3 Dec: picking it opens nothing`);
      await p.keyboard.press('Escape'); await wait(300);
      if (SHOT) await p.screenshot({ path: `${SHOT}-defer-none-${width}.png`, fullPage: false });
    }
    await p.evaluate(() => [...document.querySelectorAll('.pnav__item, .tabbar__item, .mnav__item')].find((x) => x.textContent.trim() === 'Applications')?.click()); await wait(1200);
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
    ok(steps.length === 4 && /GSP-24102 closes as Deferred/.test(steps[0]) && /starts for Jul 2027/.test(steps[1]) && /At Submitted to university \(With the university\)/.test(steps[1]), `${width}px: what happens, before it happens`);
    // why is required
    await sheet.getByRole('button', { name: /^Defer to/ }).click(); await wait(400);
    ok(/Choose why it’s deferred/.test(await sheet.innerText()), `${width}px: why is required`);
    const ov = await p.evaluate(() => { const s = document.querySelector('.defer'); if (!s) return 'none'; const r = s.getBoundingClientRect(); return [...s.querySelectorAll('*')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && q.right > r.right + 1; }).length; });
    ok(ov === 0, `${width}px: nothing wider than the sheet`);
    if (SHOT) { await sheet.screenshot({ path: `${SHOT}-sheet-${width}.png` }); }
    await p.selectOption('#defer-why', { index: 1 }); await wait(200);
    const reason = await p.locator('#defer-why').inputValue();
    // QA r3b (N5): with a reason picked, Esc asks before throwing it away
    await p.keyboard.press('Escape'); await wait(500);
    const discard = p.locator('[role=alertdialog]', { hasText: 'Discard your changes?' });
    ok((await discard.count()) === 1, `${width}px N5: Esc with a reason picked asks first`);
    await discard.getByRole('button', { name: 'Keep editing' }).click(); await wait(500);
    ok((await p.locator('#defer-why').inputValue()) === reason, `${width}px N5: Keep editing keeps the reason`);
    await sheet.getByRole('button', { name: /^Defer to/ }).click(); await wait(1200);
    // lands on the copy
    const kicker = await p.locator('.ahead__kicker').first().innerText();
    const newId = (kicker.match(/GSP-\d+/) || [''])[0];
    ok(newId && newId !== 'GSP-24102', `${width}px: lands on the copy (${newId})`);
    ok(/^With the university$/.test(await p.locator('.ahead__st').innerText()) && (await p.locator('.strack__step.is-now .strack__name').innerText()) === 'Submitted to university', `${width}px: the copy starts at Submitted to university, With the university (2 Dec)`);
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
  // QA round 3 (B6, S17): with RP Admin and GSP connected (Prototype › Role › Connect: All, as QA r3b ran it),
  // a deferral reaches the RP and Finance like any status change does: the closed original, its copy, the primary and
  // the RP's notification; the original offers nothing live
  for (const width of [1440, 390]) {
    const ctx = await b.newContext({ viewport: { width, height: 1000 }, deviceScaleFactor: SHOT ? 2 : 1 });
    await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-team'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'all', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
    const p = await ctx.newPage(); p.setDefaultTimeout(120000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    const nav = async (t) => { await p.evaluate((t) => { const x = [...document.querySelectorAll('.pnav__item, .tabbar__item, .mnav__item')].find((x) => x.textContent.trim() === t); if (x) x.click(); else location.hash = ''; }, t); await wait(1500); };
    const role = async (name) => { await p.locator('.proto__rolebtn').click(); await wait(500); await p.locator('.proto__role', { hasText: name }).first().click(); await wait(3000); };
    const openApp = async (id) => { await p.getByText(id, { exact: true }).first().click(); await p.waitForSelector('.ahead', { timeout: 60000 }); await wait(900); };
    await p.goto(URL + '#home'); await p.waitForSelector('.pnav__item', { timeout: 240000, state: 'attached' }); await wait(800);
    await p.evaluate(() => [...document.querySelectorAll('.pnav__item')].find((x) => x.textContent.trim() === 'Applications').click()); await wait(1500);
    await openApp('GSP-23941');
    await p.locator('.defer-row__go').first().click(); await wait(700);
    await p.selectOption('#defer-why', { index: 1 }); await wait(200);
    await p.locator('.defer').getByRole('button', { name: /^Defer to/ }).click(); await wait(1500);
    const copyId = ((await p.locator('.ahead__kicker').first().innerText()).match(/GSP-\d+/) || [''])[0];
    ok(copyId && copyId !== 'GSP-23941', `${width}px connected: deferred, the copy is ${copyId}`);
    await p.locator('.defer-band').getByRole('button', { name: 'Open GSP-23941' }).click(); await wait(1000);
    ok(!(await p.locator('.gstat__change').count()), `${width}px S17: the deferred original has no Change status`);
    ok(!/Mark as Primary/.test(await p.locator('.ahead').innerText()), `${width}px S17: …and no Mark as Primary`);
    ok((await p.locator('.defer-foot').count()) === 1 && !(await p.locator('.gchat__tools').count()) && !(await p.locator('#achat-input').count()), `${width}px S17: …and its chat takes no message or request; it points to the copy`);
    if (SHOT && width === 1440) await p.screenshot({ path: `${SHOT}-old-gsp-${width}.png` });
    await p.locator('.defer-foot').getByRole('button', { name: `Open ${copyId}` }).click(); await wait(1000);
    ok(new RegExp(copyId).test(await p.locator('.ahead__kicker').first().innerText()), `${width}px S17: the chat's Open goes to the copy`);

    // the RP
    await role('RP Admin');
    await nav('Applications');
    ok(await p.getByText(copyId, { exact: true }).count() > 0 || /GSP-\d+/.test(copyId) && (await p.locator('main').innerText()).includes('May 2027'), `${width}px B6: RP Admin has the copy in Applications`);
    const bell = await p.evaluate(() => document.body.innerText);
    ok(/Deferred to the May 2027 intake|deferred to the May 2027 intake/.test(bell), `${width}px B6: RP Admin is told (notification)`);
    // QA r3b (N7): one deferral is one notification
    await p.locator('.ibtn[aria-label^="Notifications"]:visible').first().click(); await wait(700);
    const deferNotes = await p.locator('.inote').filter({ hasText: /deferred/i }).filter({ hasText: new RegExp(`GSP-23941|${copyId}`) }).count();
    ok(deferNotes === 1, `${width}px N7: RP Admin gets one notification for the deferral (${deferNotes})`);
    await p.keyboard.press('Escape'); await wait(500);
    await openApp('GSP-23941');
    ok(/Deferred/.test(await p.locator('.ahead').innerText()) && (await p.locator('.defer-band').count()) === 1, `${width}px B6: RP Admin sees the original closed as Deferred, linked to the copy`);
    ok(/Additional/.test(await p.locator('.ahead').innerText()), `${width}px B6: …no longer the primary`);
    ok(!(await p.locator('#achat-input').count()) && (await p.locator('.defer-foot').count()) === 1, `${width}px S17: RP Admin can't message on the deferred original`);
    if (SHOT && width === 1440) await p.screenshot({ path: `${SHOT}-old-rp-${width}.png` });
    await p.locator('.defer-band').getByRole('button', { name: `Open ${copyId}` }).click(); await wait(1200);
    ok(/Primary/.test(await p.locator('.ahead').innerText()) && /May 2027 intake/.test(await p.locator('.ahead').innerText()), `${width}px B6: the RP's copy is the primary, for May 2027`);

    // Finance
    await role('GSP · Finance');
    await p.evaluate(() => { const x = [...document.querySelectorAll('.pnav__item')].find((x) => x.textContent.trim() === 'Applications'); if (x) x.click(); }); await wait(1500);
    if (width === 1440) {
      await openApp('GSP-23941');
      ok((await p.locator('.defer-band').count()) === 1 && /Deferred to May 2027/.test(await p.locator('.defer-band').innerText()), `${width}px B6: Finance sees the deferral on the original`);
      ok(!(await p.locator('.gstat__change').count()), `${width}px S17: Finance has no Change status on it`);
      await p.locator('.defer-band').getByRole('button', { name: `Open ${copyId}` }).click(); await wait(1200);
      ok(/Deferred from Jan 2027/.test(await p.locator('.defer-band').innerText()), `${width}px B6: Finance's copy says where it came from`);
      await p.locator('.atabs__tab', { hasText: 'Commission' }).click(); await wait(1000);
      const comm = await p.locator('#apanel').innerText();
      ok(comm.length > 40 && !/undefined|NaN/.test(comm), `${width}px B6: the copy's Commission tab shows (${comm.replace(/\s+/g, ' ').slice(0, 90)}…)`);
      if (SHOT) await p.screenshot({ path: `${SHOT}-copy-commission-${width}.png`, fullPage: false });
    }
    ok(!errs.length, `${width}px connected: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
