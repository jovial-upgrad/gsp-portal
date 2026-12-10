// Commission scenarios (Prototype panel, Jovial 12 Nov): every sandbox case opens as its own world, its lines worked
// out by the prototype's engine, seen by Finance (Commission lines) and the RP (Earnings); the clock moves the date and
// the lines' statuses with it; leaving brings back the prototype's own data. Desktop and phone; no page errors.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  for (const width of [1440, 390]) {
    const ctx = await b.newContext({ viewport: { width, height: 1000 } });
    await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
    const p = await ctx.newPage(); p.setDefaultTimeout(90000); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(URL + '#home'); await p.waitForSelector('.shell__side', { state: 'attached' }); await wait(1500);
    const nav = async (n) => { await p.evaluate((n) => { const x = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === n || e.getAttribute('aria-label') === n); x && x.click(); }, n); await wait(800); };
    const pick = async (id) => {
      await p.locator('.proto__fab').click(); await wait(300);
      await p.selectOption('select[aria-labelledby="proto-scen"]', id); await wait(600);
      await p.locator('.proto__close').click(); await wait(300);
    };
    await nav(width < 700 ? 'Lines' : 'Commission lines');
    const before = await p.locator('main').innerText();
    const ids = await p.evaluate(() => [...document.querySelectorAll('select')].length);
    await p.locator('.proto__fab').click(); await wait(300);
    const cases = await p.locator('select[aria-labelledby="proto-scen"] option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean));
    await p.locator('.proto__close').click(); await wait(200);
    ok(cases.length >= 38, `${width}px: ${cases.length} scenarios in the panel`);

    // every case opens without a page error and shows its own lines to Finance
    let shown = 0;
    for (const id of width < 700 ? ['IP2', 'RP4', 'C1'] : cases) {
      await pick(id);
      await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^All lines/ }).first().click({ timeout: 1500 }).catch(() => {}); await wait(400);
      const t = await p.locator('main').innerText();
      const bar = await p.locator('.scen').innerText().catch(() => '');
      if (bar.includes(`Scenario ${id}`) && /\(sample\)/.test(t)) shown++;
      else console.log(`  ${id}: bar ${bar.slice(0, 40)} | ${t.slice(0, 80)}`);
    }
    ok(shown === (width < 700 ? 3 : cases.length), `${width}px: each scenario shows its own (sample) lines to Finance (${shown})`);

    // every Finance page and tab opens inside a scenario (12 Nov: Setup failed on the case RPs' agreements)
    if (width === 1440) {
      await pick('C1');
      const broke = [];
      const navs = await p.evaluate(() => [...new Set([...document.querySelectorAll('nav button')].map((e) => e.textContent.trim()).filter(Boolean))]);
      for (const n of navs) {
        await p.evaluate((n) => { const x = [...document.querySelectorAll('nav button')].find((e) => e.textContent.trim() === n); x && x.click(); }, n); await wait(500);
        const tabs = await p.locator('main [role=tab]:not(.akeys__tabs *)').count();
        for (let i = -1; i < Math.min(tabs, 8); i++) {
          if (i >= 0) { await p.locator('main [role=tab]:not(.akeys__tabs *)').nth(i).click().catch(() => {}); await wait(250); }
          if ((await p.locator('body').innerText()).includes('This screen didn’t open')) {
            broke.push(`${n}${i >= 0 ? ` tab ${i + 1}` : ''}`);
            await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === 'Back to the screen'); x && x.click(); }); await wait(300);
          }
        }
      }
      ok(navs.length > 3 && broke.length === 0, `every Finance page and tab opens in a scenario (${navs.length} pages)${broke.length ? `: ${broke.join(', ')}` : ''}`);
      // a tab can open a pop-up (the line window stays open since QA round 3): close what's open before going on
      for (let i = 0; i < 4 && (await p.locator('.sheet').count()); i++) { await p.keyboard.press('Escape'); await wait(400); await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((e) => /^(Discard|Leave)/.test(e.textContent.trim())); x && x.click(); }); await wait(200); }
    }

    // the terms form shows what the case set up (12 Nov: VET and ELICOS rates, and scenario courses in rate rows, were missing)
    if (width === 1440) {
      await pick('IP6');
      await nav('Setup');
      await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^University terms/ }).click(); await wait(400);
      // 10 Dec: 10 universities a page, so find the case's university first
      await p.locator('#cset-tm-q').fill('Coastal University'); await wait(400);
      // R518 (8 Dec): English replaced ELICOS, and comes before VET
      ok(/English 20%.*VET 10%/.test((await p.locator('main tbody tr').first().locator('td[title]').first().getAttribute('title')) ?? ''), 'IP6: the terms list shows English and VET rates (in full on the Rates cell, 8 Dec)');
      await p.locator('main tbody tr').first().locator('button').last().click(); await wait(300);
      await p.getByRole('menuitem', { name: /Edit/ }).first().click(); await wait(700);
      const v = await p.locator('[role=dialog] select').evaluateAll((ss) => Object.fromEntries(ss.map((s) => [s.id, s.value])));
      ok(v['cut-rows-course-0'] === 'Nursing' && v['cut-rows-level-0'] === 'Undergraduate' && v['cut-rows-course-1'] === 'IT', 'IP6: the rate rows show their level and course in the form');
      ok((await p.locator('[role=dialog]').innerText()).includes('English'), 'IP6: the form has a rate field for English');
      // Q147 (Jovial, 16 Nov): no adding a level by hand; the levels are the university's own
      ok(!(await p.locator('#cut-add-level').count()), 'IP6: no Add a program level');
      await p.keyboard.press('Escape'); await wait(400);
      await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((e) => /^(Discard|Leave)/.test(e.textContent.trim())); x && x.click(); }); await wait(300);
    }

    // IP12B's group: tier and bonus per source country, and no empty conditions on the bonus (12 Nov)
    if (width === 1440) {
      await pick('IP12B');
      await nav('Setup');
      await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Institution partners/ }).click(); await wait(400);
      await p.locator('main tbody tr').first().locator('button').last().click(); await wait(300);
      await p.getByRole('menuitem', { name: /Edit/ }).first().click(); await wait(700);
      const g = await p.locator('[role=dialog] select').evaluateAll((ss) => Object.fromEntries(ss.map((s) => [s.id, s.value])));
      ok((await p.locator('#cgr-country').getAttribute('aria-checked')) === 'true' && (await p.locator('#cgr-schemes-pc-0').getAttribute('aria-checked')) === 'true', 'IP12B: the group tier and its bonus count per source country');
      ok((await p.locator('[role=dialog] .ccond__row').count()) === 0, 'IP12B: the group bonus has no empty conditions');
      await p.keyboard.press('Escape'); await wait(400);
      await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find((e) => /^(Discard|Leave)/.test(e.textContent.trim())); x && x.click(); }); await wait(300);
    }

    // the clock: a month on, the date and at least one line's status move (IP3: students reach their census dates)
    await pick('IP3');
    await nav(width < 700 ? 'Lines' : 'Commission lines');
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^All lines/ }).first().click({ timeout: 1500 }).catch(() => {}); await wait(400);
    const d0 = await p.locator('.scen__date').innerText();
    const s0 = await p.locator('main').innerText();
    for (let i = 0; i < 6; i++) { await p.locator('.scen__clock button', { hasText: '+1 month' }).click(); await wait(250); }
    const d1 = await p.locator('.scen__date').innerText();
    ok(d0 !== d1, `${width}px: the clock moves the date (${d0} → ${d1})`);
    // IP3's triggers are all before the case date (15 Sep 2026), so moving on changes no line; since 18 Nov the tiers
    // list keeps the new year's window too. A month back, before the July students' census (31 Aug), their lines are
    // Expected again, not Ready to invoice.
    await p.locator('.scen__clock button', { hasText: 'Case date' }).click(); await wait(400);
    const st = async () => (await p.locator('main tbody tr').allInnerTexts()).map((r) => (r.match(/(Ready to invoice|Expected|Paid|Invoiced|Overdue)\s*$/) || [])[1]).filter(Boolean);
    const r0 = await st();
    await p.locator('.scen__clock button', { hasText: '−1 month' }).click(); await wait(600);
    const r1 = await st();
    const n = (l, k) => l.filter((x) => x === k).length;
    ok(s0 !== (await p.locator('main').innerText()) && n(r0, 'Ready to invoice') > n(r1, 'Ready to invoice') && n(r1, 'Expected') > n(r0, 'Expected'), `${width}px: the lines change with the date (a month back, before the census: Ready to invoice ${n(r0, 'Ready to invoice')} → ${n(r1, 'Ready to invoice')}, Expected ${n(r0, 'Expected')} → ${n(r1, 'Expected')})`);
    await p.locator('.scen__clock button', { hasText: 'Case date' }).click(); await wait(400);

    // the checks: every one of the case's hand-worked values matches the engine
    await p.locator('.scen__more').click(); await wait(200);
    const bad = await p.locator('.scen__checks .is-bad').count();
    ok(bad === 0 && (await p.locator('.scen__checks .is-ok').count()) > 0, `${width}px: IP3's checks all match`);

    // the RP's side: Earnings as the case's RP
    await p.locator('.scen__go button', { hasText: 'RP Admin' }).click(); await wait(1200);
    await nav('Commission');
    const e = await p.locator('main').innerText();
    ok(/\(sample\)/.test(e), `${width}px: RP Admin › Earnings shows the case's RP`);

    // nothing off the page with the bar open
    ok((await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, `${width}px: nothing off the page`);

    // leaving: the prototype's own data again
    await p.locator('.scen__head button[aria-label="Leave the scenario"]').click(); await wait(600);
    ok((await p.locator('.scen').count()) === 0, `${width}px: leaving closes the bar`);
    await p.locator('.scen__go button').count();
    await p.evaluate(() => {});
    const after = await p.locator('main').innerText();
    ok(!/\(sample\)/.test(after), `${width}px: after leaving, no scenario data is left`);
    ok(errs.length === 0, `${width}px: no page errors ${errs.slice(0, 2).join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
