// Jovial, 15 Dec: a commission line's record in Nesil's layout. Her header (as a page: "← Commission lines", the ID chip,
// side and state, the big title, the route, the actions), her Amount and Where it is cards, her tabs with Overview first
// (Who pays whom from our linked lines, The line with our AUD and Earned on), our Key details on Line, no Calculation ID,
// none of her actions we don't have, lining figures and no monospaced IDs. Works as a page (asPage) or in the pop-up.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const ID = 'T00492014';
(async () => {
  const b = await chromium.launch();
  for (const width of [1440, 390]) {
    const ctx = await b.newContext({ viewport: { width, height: 900 } });
    await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(URL + `#line/${ID}`);
    await p.waitForSelector('.lw', { timeout: 300000 }); await wait(800);
    await p.addStyleTag({ content: '.proto{display:none!important}' });
    const page = (await p.locator('.lw--page').count()) === 1;
    const W = `${width}px ${page ? 'page' : 'pop-up'}:`;
    if (page) {
      ok(/Commission lines/.test(await p.locator('.clr-back').innerText()), `${W} "← Commission lines" at the top`);
      const kick = await p.locator('.clr-head__kicker').innerText();
      ok(kick.includes(ID) && /University line/.test(kick) && /To review|Verified by/.test(kick), `${W} the ID chip, the side and its state (${kick.replace(/\s+/g, ' ')})`);
      ok(/^Course commission/.test(await p.locator('.clr-head__title').innerText()), `${W} the big title is the line's kind and period`);
      ok(/University → GSP/.test(await p.locator('.clr-head__sub').innerText()), `${W} the route in our words`);
      ok((await p.locator('.clr-head__acts .btn--primary, .clr-head__acts button.btn').count()) >= 2, `${W} the actions on the right`);
    } else {
      ok((await p.locator('.lw .sheet__title').innerText()).startsWith(ID), `${W} the pop-up's title starts with the line ID`);
    }
    const hero = await p.locator('.clr-hero').textContent();
    ok(/Amount/i.test(hero) && /AUD/.test(hero) && /Where it is/i.test(hero) && (await p.locator('.clr-hero .dpill').count()) >= 1, `${W} the Amount card (amount, GST, status) and Where it is`);
    ok((await p.locator('.clr-path li').count()) === 4, `${W} our four stages`);
    const tabs = (await p.locator('.lw [role=tab]').allInnerTexts()).map((x) => x.replace(/\s*\d+$/, '').trim());
    ok(tabs.join('|') === 'Overview|Documents|Terms|Application|Log', `${W} her tabs, Overview first (${tabs.join(', ')})`);
    const over = await p.locator('.lw-panel').innerText();
    ok(/Who pays whom/.test(over) && (await p.locator('.clr-node--uni').count()) === 1 && (await p.locator('.clr-node--gsp').count()) === 1 && (await p.locator('.clr-node--rp').count()) === 1, `${W} Overview: Who pays whom, University → GSP → RP`);
    ok(/This line/.test(await p.locator('.clr-flow').innerText()), `${W} the flow marks this line's leg`);
    ok(/The line/.test(over) && /GST amount/.test(over) && /Total incl. GST/.test(over) && /Course fee/.test(over) && /Status/.test(over) && /Line date/.test(over) && !/Transaction date/.test(over) && /Invoice date/.test(over) && /Due/.test(over) && /Invoice/.test(over) && /AUD/.test(over), `${W} Overview: The line, with AUD, one Line date and the invoice date (Jovial, 17 Dec, U41)`);
    ok(/Invoice and payment/.test(over) && /How the amount was worked out/.test(over), `${W} Overview: Invoice and payment, then How it was worked out`);
    await p.locator('.lw [role=tab]', { hasText: /^Application/ }).first().click(); await wait(300);
    const appT = await p.locator('.lw-panel').innerText();
    ok(/Nationality/.test(appT) && /Study mode/.test(appT) && /(Commission details|Key details)[\s\S]*Tuition fee a year/.test(appT), `${W} Application: student, application, course and commission details`);
    await p.locator('.lw [role=tab]', { hasText: /^Overview/ }).first().click(); await wait(300);
    ok(!/Calculation ID/.test(await p.locator('.lw').innerText()), `${W} no Calculation ID`);
    // her actions we don't have are never offered
    const more = p.locator('.lw').getByRole('button', { name: /^More/ }).first();
    if (await more.count()) { await more.click(); await wait(300); }
    const acts = [...(await p.getByRole('menuitem').allInnerTexts()), ...(await p.locator('.lw button').allInnerTexts())].map((x) => x.trim());
    await p.keyboard.press('Escape'); await wait(200);
    ok(!acts.some((x) => /^(Part paid|Mark the rest paid|Write off the rest|Lift the hold|Confirm continuing)$/.test(x)), `${W} none of Part paid, Mark the rest paid, Write off the rest, Lift the hold, Confirm continuing`);
    const figs = await p.evaluate(() => [...document.querySelectorAll('.lw .clr-hero *, .lw .clr-id, .lw .clr-fact *')].filter((e) => /tabular-nums/.test(getComputedStyle(e).fontVariantNumeric) || /mono/i.test(getComputedStyle(e).fontFamily)).length);
    ok(figs === 0, `${W} lining figures, no monospaced IDs (${figs} found)`);
    const sov = await p.evaluate(() => { const s = document.querySelector('.lw'); const r = s.getBoundingClientRect(); return [...s.querySelectorAll('*')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && q.right > r.right + 1 && !e.closest('[role=tablist]'); }).slice(0, 3).map((e) => e.className).join(' | '); });
    ok(!sov, `${W} nothing wider than the record ${sov}`);
    if (page) {
      await p.locator('.clr-back').click(); await wait(600);
      ok(!(await p.locator('.lw--page').count()), `${W} "← Commission lines" goes back to the list`);
    }
    ok(!errs.length, `${W} no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
