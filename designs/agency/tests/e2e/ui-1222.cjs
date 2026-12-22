// UI polish, 22 Dec (Jovial; R870–R874): the Credit note type switch reads Less, More, Clawback on one line each, with
// the chosen type's line under it; an application with no lines yet is one card (figure tiles, checklist, footer with
// Trigger commission lines); the shared lines table keeps each row short (the period under the ID, "on a fee of …"
// under the amount, the estimate in the status's (i)); an RP invoice in a line's record reads file, pill, then
// "Sent … · Approved … · To pay by …". 1440 and 390; no page errors.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const open = async (b, role, width) => {
  const ctx = await b.newContext({ viewport: { width, height: 1000 } });
  await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
  const p = await ctx.newPage(); p.setDefaultTimeout(30000); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('main', { timeout: 120000 }); await wait(1500);
  return p;
};
const go = async (p, hash) => { await p.evaluate((h) => { location.hash = h; }, hash); await wait(1300); };
(async () => {
  const b = await chromium.launch();
  const errs = [];
  for (const width of [1440, 390]) {
    // 1. Credit note: one short word per type, one line each, the chosen type's line under the switch
    let p = await open(b, 'gsp-finance', width);
    await go(p, '#home/commission-lines');
    const row = p.locator('main table.cln-tab tbody tr').filter({ has: p.locator('.dpill', { hasText: /^Paid$/ }) }).first();
    await row.locator('.cln-acts button').evaluate((e) => e.click()); await wait(300);
    await p.getByRole('menuitem', { name: 'Credit note' }).evaluate((e) => e.click()); await wait(600);
    const opts = await p.locator('#ccn2-way button').evaluateAll((bs) => bs.map((x) => ({ t: x.textContent.trim(), h: x.getBoundingClientRect().height, lines: Math.round(x.querySelector('.sseg__label').getBoundingClientRect().height / parseFloat(getComputedStyle(x).lineHeight || '20')) })));
    ok(opts.map((o) => o.t).join('|') === 'Less|More|Clawback', `${width}px R870: the types read ${opts.map((o) => o.t).join('|')}`);
    ok(opts.every((o) => o.h <= 40 && o.lines <= 1), `${width}px R870: each type on one line (${opts.map((o) => Math.round(o.h)).join(', ')}px)`);
    const says1 = (await p.locator('#ccn2-way-says').innerText()).trim();
    await p.locator('#ccn2-way button', { hasText: 'Clawback' }).click(); await wait(200);
    const says2 = (await p.locator('#ccn2-way-says').innerText()).trim();
    ok(/money back/.test(says1) && /recovered/.test(says2), `${width}px R870: the chosen type's line follows it (${says1} → ${says2})`);
    await p.keyboard.press('Escape'); await wait(300);

    // 4. an RP invoice in a line's record: file; pill; Sent … · Approved/Sent back … (no leading dot, nothing run together)
    await go(p, '#home/commission-lines');
    await p.locator('.clines__switch button', { hasText: /^RPs/ }).click(); await wait(500);
    await p.fill('#clines-q', 'GSP-23120'); await wait(500);
    await p.evaluate(() => [...document.querySelectorAll('main tbody tr')].find((r) => /Paid/.test(r.textContent))?.querySelector('.cln-id')?.click()); await wait(1000);
    await p.getByRole('tab', { name: /^RP invoice/ }).click(); await wait(400);
    const metas = await p.locator('.lw-rpinv__meta').evaluateAll((ms) => ms.map((m) => ({ pill: m.querySelector('.dpill')?.textContent.trim(), facts: m.querySelector('.lw-rpinv__facts')?.textContent.trim() })));
    ok(metas.length >= 2, `${width}px R873: the invoice now and an earlier upload (${metas.length})`);
    ok(metas.every((m) => m.pill && /^(To check|Approved|Sent back)$/.test(m.pill)), `${width}px R873: each has its state as a pill (${metas.map((m) => m.pill).join(', ')})`);
    ok(metas.every((m) => /^Sent \d{1,2} \w+ \d{4} by [^·]+?( · (Approved|Sent back) \d{1,2} \w+ \d{4} by .+)?( · To pay by \d{1,2} \w+ \d{4})?$/.test(m.facts) && !/[a-z][A-Z]/.test(m.facts.replace(/GSP|AUD|USD/g, ''))), `${width}px R873: "Sent … · Approved …", each part apart (${metas.map((m) => m.facts).join(' | ').slice(0, 220)})`);
    errs.push(...p.errs); await p.context().close();

    // 3. the RP's lines: the period under the ID on one line, "on a fee of …" under the amount, no estimate sentence in a cell
    p = await open(b, 'rp-admin', width);
    await go(p, '#home/earnings');
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Commission lines/ }).first().click(); await wait(700);
    const rows = await p.locator('main table.cln-tab tbody tr').evaluateAll((rs) => rs.map((r) => {
      const k = r.querySelector('.clines__kind'); const lh = parseFloat(getComputedStyle(k).lineHeight) || 18;
      return { kindLines: Math.round(k.getBoundingClientRect().height / lh), kind: k.textContent.trim(), text: r.innerText, amt: r.querySelector('.td-amt').innerText, due: r.querySelector('.td-due').innerText, tip: [...r.querySelectorAll('.cln-info')].map((x) => x.getAttribute('data-tip')).join(' '), h: r.getBoundingClientRect().height };
    }));
    ok(rows.length > 0 && rows.every((r) => r.kindLines <= 1), `${width}px R871: each line's type and period on one line under its ID (${rows.slice(0, 3).map((r) => r.kind).join(' | ')})`);
    ok(rows.every((r) => !/Expected, can change until GSP is paid/.test(r.text) && !/paid once it pays GSP/.test(r.text)), `${width}px R871: no estimate or payment sentence in a cell`);
    const est = rows.filter((r) => /\bExpected\b/.test(r.text) && !/this amount stands/.test(r.tip));
    ok(est.length > 0 && est.every((r) => /Expected, can change until GSP is paid/.test(r.tip)), `${width}px R871: an estimate says so in its status's (i) (${est.length})`);
    const fees = rows.filter((r) => /on a fee of/.test(r.amt));
    ok(fees.length > 0 && fees.every((r) => /^[A-Z]{3} [\d,.]+\s+on a fee of [A-Z]{3} [\d,.]+$/.test(r.amt.trim())), `${width}px R871: the amount, then "on a fee of …" (${fees[0]?.amt.replace(/\s+/g, ' ')})`);
    ok(rows.filter((r) => /\d{4}\s+From the university$/.test(r.due.trim())).length > 0 && rows.every((r) => !/;/.test(r.due)), `${width}px R872: Due reads the date and a short line ("From the university"), no sentence`);
    if (width === 1440) {
      const avg = rows.reduce((n, r) => n + r.h, 0) / rows.length;
      ok(avg <= 80, `1440px R871: rows stay short (average ${Math.round(avg)}px)`);
    }
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    ok(over <= 1, `${width}px nothing wider than the page (${over}px)`);
    errs.push(...p.errs); await p.context().close();

    // 2. no lines yet: one card with tiles, checklist and a footer; disabled says what's missing; view only has no button
    p = await open(b, 'gsp-finance', width);
    await go(p, '#home/applications/GSP-25160');
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Commission/ }).first().click(); await wait(900);
    const card = p.locator('.apc-none');
    ok(await card.locator('.apc-none__tile').count() === 2 && await card.locator('.apc-none__list li.is-ok').count() === 2, `${width}px R874: two figure tiles and both checks ticked`);
    ok(await card.locator('.apc-none__foot').getByRole('button', { name: 'Trigger commission lines' }).isEnabled(), `${width}px R874: Trigger commission lines in the card's footer, enabled`);
    await go(p, '#home/applications/GSP-25482');
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Commission/ }).first().click(); await wait(900);
    const btn = card.locator('.apc-none__foot').getByRole('button', { name: 'Trigger commission lines' });
    const say = await card.locator('.apc-none__say').innerText();
    ok((await btn.isDisabled()) && /triggered from|Contract details first/.test(say) && (await card.locator('.apc-none__list li:not(.is-ok)').count()) >= 1, `${width}px R874: disabled, it says what's missing (${say})`);
    errs.push(...p.errs); await p.context().close();
    if (width === 1440) {
      p = await open(b, 'gsp-view', width);
      await go(p, '#home/applications/GSP-25160');
      await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Commission/ }).first().click(); await wait(900);
      ok((await p.locator('.apc-none').count()) === 1 && !(await p.locator('.apc-none button', { hasText: 'Trigger commission lines' }).count()) && /Finance triggers/.test(await p.locator('.apc-none__say').innerText()), 'View only R874: the card, no button, "Finance triggers the lines"');
      errs.push(...p.errs); await p.context().close();
    }
  }
  ok(!errs.length, `no page errors ${errs.join(' | ')}`);
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
