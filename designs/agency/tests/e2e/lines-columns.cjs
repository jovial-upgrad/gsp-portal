// Finance, 1 Dec: Commission lines shows Course, Transaction date, GST (AUD) and Calculation ID; lines worked out on a
// promotion are tagged and can be filtered; Export CSV downloads the table's columns; nothing wider than the page.
const { chromium } = require('playwright');
const fs = require('fs');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  for (const width of [1440, 390]) {
    const ctx = await b.newContext({ viewport: { width, height: 900 }, acceptDownloads: true });
    await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(URL + '#home', { timeout: 120000 }); await p.waitForSelector('main', { timeout: 120000 }); await wait(2500);
    if (width < 900) { await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Commission lines')?.click()); }
    else await p.locator('.shell__side nav button', { hasText: /^Commission lines$/ }).first().click();
    await wait(1000);
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^All lines/ }).first().click({ timeout: 1500 }).catch(() => {}); await wait(800);
    // QA round 3 (S2): one column per thing, two short lines a cell; course under the university, the invoice's date
    // under its number, GST under the amount; the calculation ID in the line's window and the CSV
    const heads = (await p.locator('main table thead th').evaluateAll((hs) => hs.map((h) => [...h.childNodes].filter((n) => !(n.classList && (n.classList.contains('vh') || n.querySelector?.('.vh')))).map((n) => n.textContent).join('').trim()))).filter(Boolean);
    // UI review, 8 Dec (C1): the transaction date sits under the due date (Suman's date kept, "Dated …"), the total
    // with GST under the amount, so the table fits 1280 and 1440
    ok(heads.join('|') === 'Line|Student|University and course|Invoice|Due and dated|Amount|Status', `${width}px columns: ${heads.join(', ')}`);
    const body = await p.locator('main tbody').innerText();
    ok(/GST \d/.test(body) && /GSP-\d+/.test(body), `${width}px GST and the application show in their cells`);
    if (width === 1440) {
      const fit = await p.evaluate(() => {
        const w = document.querySelector('main .stab-wrap'); const t = w.querySelector('table');
        const st = [...t.querySelectorAll('thead th')].find((h) => h.textContent.trim() === 'Status').getBoundingClientRect();
        const rows = [...t.querySelectorAll('tbody tr')].map((r) => r.getBoundingClientRect().height);
        return { over: t.scrollWidth - w.clientWidth, status: st.right <= w.getBoundingClientRect().right + 1, tallest: Math.max(...rows), avg: rows.reduce((a, b) => a + b, 0) / rows.length };
      });
      ok(fit.over <= 1 && fit.status, `1440px: the table fits its card with Status in view (${fit.over}px over)`);
      ok(fit.tallest <= 112 && fit.avg <= 94, `1440px: rows stay short (tallest ${Math.round(fit.tallest)}px, average ${Math.round(fit.avg)}px)`);
      // QA r3b (N3): nothing in a cell is cut: pills keep their size, the line says its study period, totals their currency
      for (const sideName of ['Universities', 'RPs']) {
        await p.locator('main button', { hasText: new RegExp('^' + sideName) }).first().click(); await wait(800);
        const cut = await p.evaluate(() => [...document.querySelectorAll('main tbody tr')].flatMap((tr) => [...tr.querySelectorAll('.dpill, .td-due, .td-amt .cl-1, .td-amt .cl-2, .clines__kind')].filter((x) => { const td = x.closest('td').getBoundingClientRect(), r = x.getBoundingClientRect(); return x.scrollWidth > x.clientWidth + 1 || r.right > td.right + 0.5; }).map((x) => x.textContent.trim())));
        ok(!cut.length, `1440px ${sideName}: no pill, date, amount or line kind is cut (${cut.slice(0, 4).join(' | ')})`);
      }
      await p.locator('main button', { hasText: /^Universities/ }).first().click(); await wait(800);
      const kinds = await p.locator('main tbody .clines__kind').allInnerTexts();
      ok(kinds.some((k) => /Course commission[\s·]+Year \d, S\d/.test(k)), `1440px: a line says its study period (${kinds[0]?.replace(/\s+/g, ' ')})`);
      const tots = (await p.locator('main tbody .td-amt .cl-2').allInnerTexts()).map((x) => x.trim()).filter(Boolean);
      ok(tots.length > 0 && tots.every((x) => /^incl\. GST −?[\d,.]+$/.test(x)), `1440px: the total incl. GST shows under the amount (${tots[0]})`);
      const dated = await p.locator('main tbody .td-due').allInnerTexts();
      ok(dated.some((x) => /Dated \d/.test(x)), `1440px: the transaction date shows under Due (${dated.find((x) => /Dated/.test(x))?.replace(/\s+/g, ' ')})`);
    }
    if (width === 390) {
      // QA r3b (N6): on a phone each line is a card: nothing scrolls sideways, and its status and amount are in view
      const cards = await p.evaluate(() => [...document.querySelectorAll('main tbody tr')].map((tr) => { const r = tr.getBoundingClientRect(); const st = tr.querySelector('.td-st').getBoundingClientRect(); const am = tr.querySelector('.td-amt').getBoundingClientRect(); return { grid: getComputedStyle(tr).display === 'grid', fits: r.right <= innerWidth && st.right <= r.right && am.right <= r.right && st.width > 0 && am.width > 0 }; }));
      ok(cards.length > 0 && cards.every((c) => c.grid && c.fits), `390px: every line is a card with its status and amount in view (${cards.length})`);
      const wrap = await p.evaluate(() => { const w = document.querySelector('main .stab-wrap'); return w.scrollWidth - w.clientWidth; });
      ok(wrap <= 1, `390px: the lines don’t scroll sideways (${wrap}px)`);
    }
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, `${width}px nothing wider than the page (${over}px)`);
    if (width === 1440) {
      await p.locator('#clines-more[aria-expanded=false]').click({ timeout: 1500 }).catch(() => {}); await wait(200); ok(await p.locator('#clines-promo').count() === 1, 'a Promotion filter');
      await p.locator('#clines-promo').click(); await wait(300);
      const opt = p.locator('.imp__panel .imp__opt:not(.imp__opt--all)').first();
      const optText = (await opt.innerText().catch(() => '')).trim();
      await opt.click().catch(() => {}); await p.locator('.imp__panel .imp__acts button', { hasText: 'Done' }).click().catch(() => {}); await wait(600);
      const tags = await p.locator('main tbody .clines__promo').allInnerTexts();
      const rows = await p.locator('main tbody tr').count();
      ok(rows > 0 && tags.length === rows && new Set(tags).size === 1, `filtered by promotion: ${rows} lines, all tagged ${tags[0]} (${optText})`);
      await p.getByRole('button', { name: 'Clear filters' }).click().catch(() => {}); await wait(400);
      // Jovial with Suman, 8 Dec: Export CSV picks its columns, every one ticked at first
      await p.locator('#clines-export').click().then(() => p.getByRole('menuitem', { name: 'Export CSV' }).click()); await wait(500);
      const sheet = p.getByRole('dialog');
      const want = ['Line ID', 'Type', 'What it’s for', 'Application', 'Student', 'RP', 'Master partner', 'University', 'Course', 'Destination', 'Sales region', 'BDM', 'Intake', 'Currency', 'Course fee', 'Amount', 'GST', 'Total incl. GST', 'AUD from Xero', 'Transaction date', 'Due', 'Invoice', 'Bill', 'Status', 'Application stage', 'Application status', 'Enrolment status', 'Terms applied', 'Calculation ID'];
      const sheetText = await sheet.innerText();
      ok(want.every((w) => sheetText.includes(w)), `the picker lists every field${want.filter((w) => !sheetText.includes(w)).length ? ` (missing ${want.filter((w) => !sheetText.includes(w)).join(', ')})` : ''}`);
      let [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).catch(() => null), sheet.getByRole('button', { name: 'Download CSV' }).click()]);
      ok(!!dl, 'Export CSV downloads a file');
      if (dl) {
        const head = require('fs').readFileSync(await dl.path(), 'utf8').split('\n')[0];
        ok(want.every((w) => head.includes(w)), 'its header has every field');
      }
      // untick one: it leaves the file
      await p.locator('#clines-export').click().then(() => p.getByRole('menuitem', { name: 'Export CSV' }).click()); await wait(500);
      await p.getByRole('dialog').locator('label.xsheet__opt', { hasText: /^Destination$/ }).first().click(); await wait(200);
      [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).catch(() => null), p.getByRole('dialog').getByRole('button', { name: 'Download CSV' }).click()]);
      if (dl) ok(!require('fs').readFileSync(await dl.path(), 'utf8').split('\n')[0].includes('Destination'), 'an unticked field leaves the file');
      else ok(false, 'the second download');
      // put it back for the next run
      await p.locator('#clines-export').click().then(() => p.getByRole('menuitem', { name: 'Export CSV' }).click()); await wait(400); await p.getByRole('dialog').locator('.xsheet__all').getByRole('button', { name: 'Select all' }).click().catch(() => {}); await p.keyboard.press('Escape'); await wait(300);
      // Suman, 8 Dec: the other side's filter is in the main row
      ok(await p.locator('.stools__row:not(.stools__row--adv) #clines-other').count() === 1, 'RP (the other side) is a main filter on the Universities view');
      if (dl) {
        const head = fs.readFileSync(await dl.path(), 'utf8').split('\n')[0];
        ok(['Calculation ID', 'Promotion', 'Course', 'Transaction date', 'GST', 'Total incl. GST'].every((c) => head.includes(c)), 'the CSV has the table’s columns: ' + head.slice(0, 160));
      }
    }
    if (width === 1440) {
      // RP lines: the application opens from the line, like on university lines
      await p.locator('main [role=tab], main button', { hasText: /^RPs/ }).first().click(); await wait(800);
      const links = p.locator('main tbody tr td:nth-child(3) button.btn--link');
      const rowsN = await p.locator('main tbody tr').count();
      ok(rowsN > 0 && (await links.count()) === rowsN, `RP lines: every application is a link (${await links.count()} of ${rowsN})`);
      await links.first().click(); await wait(1200);
      const opened = (await p.getByRole('dialog').count()) > 0 || /applications/i.test(await p.evaluate(() => location.hash + document.querySelector("main")?.innerText.slice(0, 200)));
      ok(opened, 'an RP line opens its application');
    }
    ok(!errs.length, `${width}px no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
