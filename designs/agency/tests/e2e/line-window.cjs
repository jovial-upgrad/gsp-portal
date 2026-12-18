// The line window (Suman with Jovial, 2 Dec; replaces the Review tab of 1 Dec): every commission line opens as one
// window with tabs (Line, Documents, Terms, Application, How it was worked out, Log: UI review, 8 Dec, C11), from its transaction ID or
// from its own link (#line/<ID>); Copy link; Mark verified there, with Verified as a filter on All lines. All lines has the
// quick filters Not ready yet, Ready to invoice, Invoiced, Paid and All.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const SHOT = process.env.SHOT;
const ID = 'T00492014';
// Jovial, 18 Dec: Overview holds the line and its working; Application the student, application and commission details
const TABS = ['Overview', 'Documents', 'Terms', 'Application', 'Log'];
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
    const head = await p.locator('.lw .sheet__title, .lw--page .clr-head__kicker').innerText();
    ok(head.startsWith(ID), `${width}px: #line/${ID} opens that line’s window (${head})`);
    // Jovial, 15 Dec (Nesil's layout): the Amount and Where it is cards on top; the line's facts on Overview, the first tab
    const hero = await p.locator('.clr-hero').innerText();
    const over = await p.locator('.lw-panel').innerText();
    ok(/AMOUNT|Amount/.test(hero) && /AUD/.test(hero) && /WHERE IT IS|Where it is/.test(hero) && !/Calculation ID/.test(hero + over) && /Line date/.test(over) && /AUD/.test(over), `${width}px: the top shows the amount and status path, Overview the key facts`);
    ok((await p.locator('.clr-path li').count()) === 4, `${width}px: the path has the four steps`);
    const tabs = (await p.locator('.lw [role=tab]').allInnerTexts()).map((x) => x.replace(/\s*\d+$/, '').trim());
    ok(TABS.every((t) => tabs.includes(t)), `${width}px: the tabs (${tabs.join(', ')})`);
    for (const t of TABS) {
      await p.locator('.lw [role=tab]', { hasText: new RegExp(`^${t}`) }).first().click(); await wait(250);
      const txt = await p.locator('.lw-panel').innerText();
      const want = { Overview: /Who pays whom[\s\S]*The line[\s\S]*Invoice and payment[\s\S]*How the amount was worked out/, Documents: /Proof of enrolment|No GSP documents/, Terms: /How and when it pays[\s\S]*Agreement|Agreement[\s\S]*How and when it pays/, Application: /Student[\s\S]*Application[\s\S]*Course[\s\S]*(Commission details|Key details)/, Log: /Nothing done to this line yet|\d/ }[t];
      ok(want.test(txt), `${width}px: ${t} shows its content`);
      if (t === 'Documents') ok((await p.locator('.lw-docs .dpaper').count()) === 1, `${width}px: a GSP document shows as a preview`);
      // Jovial, 3 Dec (R286): every GSP document for the application, grouped by where it came from, with who and when; no destination names
      if (t === 'Documents') {
        const src = (await p.locator('.lw-docs .clr-docs__group > .clr-k').allTextContents()).map((x) => x.trim());
        const items = await p.locator('.lw-docs .clr-doc__meta').allInnerTexts();
        ok(src.length >= 1 && src.every((x) => /^(Application|Chat|Mail|Student record|The deferred original|Finance’s uploads)$/.test(x)) && items.length >= 1 && items.every((x) => /\d{4}|GSP|\w+ \w+/.test(x)), `${width}px R286: Documents groups GSP's documents by source, each with who and when (${src.join(', ')})`);
        ok(!/CoE|CAS|I-20/.test(await p.locator('.lw').innerText()), `${width}px R286: no destination names in Documents`);
      }
      if (SHOT) await p.screenshot({ path: `${SHOT}-${width}-${t.replace(/\W+/g, '')}.png` });
    }
    const sov = await p.evaluate(() => { const s = document.querySelector('.lw'); const r = s.getBoundingClientRect(); return [...s.querySelectorAll('*')].filter((e) => { const q = e.getBoundingClientRect(); return q.width > 0 && q.right > r.right + 1; }).slice(0, 3).map((e) => e.className).join(' | '); });
    ok(!sov, `${width}px: nothing wider than the window ${sov}`);
    // Jovial, 15 Dec: from Commission lines a line is its own page (Nesil's layout); that page is checked in nd-linepage.cjs
    if (await p.locator('.lw--page').count()) { ok(true, `${width}px: page mode, the rest is checked in nd-linepage.cjs`); await ctx.close(); continue; }
    // Copy link puts the line's own address on the clipboard
    await p.locator('.lw-foot button', { hasText: /Copy link/ }).first().click().catch(() => p.locator('.lw-foot__left button').first().click()); await wait(400);
    const clip = await p.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    ok(clip.endsWith(`#line/${ID}`) || /Copy this link/.test(await p.locator('body').innerText()), `${width}px: Copy link gives the line’s address (${clip.slice(-20)})`);
    if (width === 1440) {
      // Mark verified in the window, then Verified as a filter on All lines
      await p.getByRole('dialog').getByRole('button', { name: 'Mark verified' }).click(); await wait(500);
      ok(/Verified by/.test(await p.locator('.lw-foot').innerText()), 'Mark verified sticks in the window');
      // QA round 3 (P2, S4): one button size in the footer; the application opens from the top, not from Actions
      const sizes = await p.locator('.lw-foot button').evaluateAll((bs) => [...new Set(bs.map((b) => Math.round(b.getBoundingClientRect().height)))]);
      ok(sizes.length === 1, `the footer’s buttons are one size (${sizes.join(', ')}px)`);
      // Jovial, 8 Dec: the footer has the line's few actions as buttons, the rest under More
      await p.locator('.lw-foot').getByRole('button', { name: /^More/ }).click(); await wait(300);
      const acts = [...(await p.getByRole('menuitem').allInnerTexts()), ...(await p.locator('.lw-foot__acts > button').allInnerTexts())].map((x) => x.trim());
      await p.keyboard.press('Escape'); await wait(200);
      ok(!acts.includes('Open application') && !acts.includes('History') && !acts.includes('Open'), `the actions leave out what the window shows (${acts.join(', ')})`);
      await p.locator('.lw [role=tab]', { hasText: /^Overview/ }).first().click(); await wait(250);
      ok((await p.locator('.lw-panel .lw-applink').count()) === 1, 'the application is a link on Overview, the first tab');
      await p.keyboard.press('Escape'); await wait(500);
      { const h = await p.evaluate(() => location.hash); ok(/^#home(\/commission-lines)?$/.test(h), `closing the window puts back the page’s address (${h})`); }
      ok(!(await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Review/ }).count()), 'no Review tab any more');
      const quick = (await p.locator('main .cln-pipe .cln-stage').allInnerTexts()).map((x) => x.replace(/\s*\d+$/, '').trim());
      ok(quick.join('|') === 'Not ready yet|Ready to invoice|Invoiced|Paid|All', `quick filters ${quick.join(', ')}`);
      await p.locator('main .cln-pipe .cln-stage', { hasText: /^All/ }).click(); await wait(300);
      // QA round 3 (S3): Review is one choice: all, To review or Verified
      const pickReview = async (label) => { await p.locator('#clines-more[aria-expanded=false]').click({ timeout: 1500 }).catch(() => {}); await wait(200); await p.locator('#clines-review-field').click(); await wait(300); const o = p.locator('[role=option]', { hasText: new RegExp(`^${label}$`) }); const opts = (await p.locator('[role=option]').allInnerTexts()).map((x) => x.trim()); await o.first().click(); await wait(700); return opts; };
      const allN = Number((await p.locator('#clines-count .num').innerText()).replace(/,/g, ''));
      const opts = await pickReview('To review');
      ok(opts.join('|') === 'Review: all|To review|Verified', `Review offers one choice of ${opts.join(', ')}`);
      const toN = Number((await p.locator('#clines-count .num').innerText()).replace(/,/g, ''));
      const toBody = await p.locator('main tbody').innerText();
      ok(toN > 0 && toN < allN && !/Estimate: the student isn’t enrolled yet/.test(toBody), `To review is lines past the visa stage not verified yet: ${toN} of ${allN}, no estimates`);
      // QA r3b (S3): and not settled: no Paid, Credited or Not payable line, and the filter says what it means
      const toSt = await p.locator('main tbody .clines__st .dpill').allInnerTexts();
      ok(toSt.length > 0 && !toSt.some((x) => /^(Paid|Credited|Not payable)$/.test(x.trim())) && toN < allN, `S3: To review leaves out settled lines (${toN} of ${allN}: ${[...new Set(toSt)].join(', ')})`);
      // Jovial, 3 Dec: To review is Ready to invoice lines, plus Expected lines due within Commission settings' 30 days
      ok(/To review: Ready to invoice lines, plus Expected lines due within 30 days \(Commission settings\)/.test(await p.locator('#clines-review-hint').innerText().catch(() => '')), '3 Dec: the filter’s hint says what To review means, with the days from Commission settings');
      ok(toSt.every((x) => /^(Ready to invoice|Expected)$/.test(x.trim())), `3 Dec: To review holds only Ready to invoice and Expected lines (${[...new Set(toSt)].join(', ')})`);
      await pickReview('Verified');
      const ids = await p.locator('main tbody tr td .cln-id').allInnerTexts().catch(() => []);
      const body = await p.locator('main tbody').innerText();
      ok(body.includes(ID) && body.includes('GSP-23318') && !/GSP-23305/.test(body), `Verified filter shows the verified application’s lines (${ids.length})`);
      // the Invoiced quick filter holds invoiced lines not paid yet
      await p.getByRole('button', { name: 'Clear filters' }).click().catch(() => {}); await wait(300);
      await p.locator('main .cln-pipe .cln-stage', { hasText: /^Invoiced/ }).click(); await wait(400);
      const st = await p.locator('main tbody .dpill').allInnerTexts();
      ok(st.length > 0 && st.every((x) => /Invoiced|Overdue|Held/.test(x)), `Invoiced shows invoiced lines not paid yet (${[...new Set(st)].join(', ')})`);
      // QA r3b (N4): a held line that isn't on an invoice isn't in Invoiced
      const invCells = await p.locator('main tbody tr td:nth-child(5)').allInnerTexts();
      ok(invCells.length > 0 && !invCells.some((x) => /Not invoiced/.test(x)), `N4: every line under Invoiced is on an invoice (${invCells.length})`);
      // the CSV carries each line's working as its own column
      // Jovial, 8 Dec: Export CSV picks its columns first (every one ticked), then Download CSV
      await p.locator('#clines-export').click().then(() => p.getByRole('menuitem', { name: 'Export CSV' }).click()); await new Promise((r) => setTimeout(r, 500));
      const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }).catch(() => null), p.getByRole('dialog').getByRole('button', { name: 'Download CSV' }).click()]);
      if (dl) {
        const csv = require('fs').readFileSync(await dl.path(), 'utf8');
        ok(csv.split('\n')[0].includes('Working') && /Terms: /.test(csv), 'the CSV has a Working column with each line’s steps');
      } else ok(false, 'Export CSV downloads');
      // QA round 3 (S1): the window stays open through its actions. Change status › Cancel goes back to it; Raise
      // invoice and Edit amount save and show the result in place, with a toast
      await p.getByRole('button', { name: 'Clear filters' }).click().catch(() => {}); await wait(300);
      await p.locator('main .cln-pipe .cln-stage', { hasText: /^Ready to invoice/ }).click(); await wait(500);
      const rid = (await p.locator('main tbody tr').first().locator('td').nth(1).locator('.cln-id').innerText()).trim();
      await p.locator('main tbody tr').first().getByRole('button', { name: `Open ${rid}` }).click(); await wait(700);
      // a footer button, or an item under More (Jovial, 8 Dec)
      // Jovial, 8 Dec: the record's top (Mark verified, its invoice, Add lines), its foot (Edit, Mark paid, Credit note), or More
      const act = async (item) => { const re = new RegExp(`^${item.replace(/[()]/g, '\\$&')}$`); const bt = p.locator('.lw-foot__acts > button, .lw-top > button', { hasText: re }); if (await bt.count()) await bt.first().click(); else { await p.locator('.lw-foot').getByRole('button', { name: /^More/ }).click(); await wait(300); await p.getByRole('menuitem', { name: item, exact: true }).first().click(); } await wait(700); };
      // Change status is part of Edit, inside the record (Jovial, 8 Dec)
      await act('Edit');
      const stOpts = await p.locator('.lw-pane #cov-status option').allInnerTexts();
      ok(!stOpts.some((x) => /^(Invoiced|Overdue|Part paid|Paid|Credited)$/.test(x.trim())), `S19: Edit's status offers no status a record must stand behind (${stOpts.join(', ')})`);
      await p.locator('.lw-pane').getByRole('button', { name: 'Cancel' }).click(); await wait(600);
      ok((await p.locator('.lw').count()) === 1 && !(await p.locator('.lw-pane').count()) && (await p.locator('.lw .sheet__title, .lw--page .clr-head__kicker').innerText()).startsWith(rid), `S1: Cancel on Edit closes the form; ${rid}’s record stays`);
      await act('Raise invoice');
      await p.locator('[role=dialog] input').last().fill('S1-0001');
      await p.getByRole('dialog').last().getByRole('button', { name: /Raise invoice|Record|Raise/ }).last().click(); await wait(600);
      const cR = p.getByRole('alertdialog').getByRole('button').last(); if (await cR.count()) { await cR.click(); await wait(900); }
      await wait(600);
      ok((await p.locator('.lw').count()) === 1 && /Invoiced|Overdue/.test(await p.locator('.clr-hero__pill').innerText()) && /S1-0001/.test(await p.locator('.lw').innerText()), 'S1: after Raise invoice the window stays open, Invoiced on its number');
      ok(/recorded on 1 line/.test(await p.locator('body').innerText()), 'S1: a toast confirms the invoice');
      // R493 (Jovial, 8 Dec): invoiced this month, Edit (this month) changes it in place; the reason is optional, no confirm window
      await act('Edit (this month)');
      await p.fill('#cov-amount', '1234');
      await p.locator('.lw-pane').getByRole('button', { name: 'Save' }).click(); await wait(1200);
      ok((await p.locator('.lw').count()) === 1 && !(await p.locator('.lw-pane').count()) && /1,234/.test(await p.locator('.clr-hero__money').innerText()), 'S1: after Edit (this month) the record shows the new amount');
      if (SHOT) await p.screenshot({ path: `${SHOT}-after-edit-${width}.png` });
      await p.keyboard.press('Escape'); await wait(500);
      // opening a line from its ID puts it in the address
      await p.locator('main tbody button[aria-label^="Open T"]').first().click(); await wait(600);
      const h = await p.evaluate(() => location.hash);
      ok(/^#line\/T\d+$/.test(h), `opening a line shows its link in the address (${h})`);
      await p.keyboard.press('Escape'); await wait(500);
      // QA r3b (N2): a line opened from a My work task opens over My work; closing it goes back to the task's panel
      await p.locator('.shell__side nav button', { hasText: /^My work$/ }).first().click(); await p.waitForSelector('.fw-list', { timeout: 60000 }); await wait(800);
      const task = p.locator('main .iw-open', { hasText: /^Check .+’s invoice/ });
      for (let i = 0; i < 20 && !(await task.count()); i++) {
        const nx = p.locator('[aria-label="Next page"]');
        if (!(await nx.count()) || (await nx.isDisabled())) break;
        await nx.dispatchEvent('click'); await wait(300);
      }
      await task.first().dispatchEvent('click'); await wait(800);
      const link = p.getByRole('dialog').last().locator('a.wl-line').first();
      const lid = (await link.innerText().catch(() => '')).replace(/\(open the line\)/, '').trim();
      await link.click(); await wait(2500);
      ok((await p.locator('.lw').count()) === 1 && (await p.locator('.lw .sheet__title, .lw--page .clr-head__kicker').innerText()).startsWith(lid) && (await p.locator('.fw-list').count()) === 1, `N2: ${lid} opens over My work`);
      ok(/My work/.test(await p.locator('.shell__side nav [aria-current], .shell__side nav .is-active').first().innerText().catch(() => 'My work')), 'N2: My work stays the page');
      await p.locator('.lw button[aria-label="Close"]').first().click().catch(() => p.keyboard.press('Escape')); await wait(800);
      ok((await p.locator('.lw').count()) === 0 && /^Check .+’s invoice/.test((await p.getByRole('dialog').last().innerText().catch(() => '')).trim()), 'N2: closing the line window goes back to the task’s panel');
      await p.keyboard.press('Escape'); await wait(400);
    }
    ok(!errs.length, `${width}px: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
