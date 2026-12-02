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
    await p.locator('main [role=tab]', { hasText: /^All lines/ }).first().click(); await wait(800);
    // QA round 3 (S2): one column per thing, two short lines a cell; course under the university, the invoice's date
    // under its number, GST under the amount; the calculation ID in the line's window and the CSV
    const heads = (await p.locator('main table thead th').evaluateAll((hs) => hs.map((h) => [...h.childNodes].filter((n) => !(n.classList && (n.classList.contains('vh') || n.querySelector?.('.vh')))).map((n) => n.textContent).join('').trim()))).filter(Boolean);
    ok(heads.join('|') === 'Line|Student|University and course|Invoice|Due|Amount|Total incl. GST|Status', `${width}px columns: ${heads.join(', ')}`);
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
      ok(fit.tallest <= 80, `1440px: rows are two short lines (tallest ${Math.round(fit.tallest)}px, average ${Math.round(fit.avg)}px)`);
    }
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, `${width}px nothing wider than the page (${over}px)`);
    if (width === 1440) {
      ok(await p.locator('#clines-promo').count() === 1, 'a Promotion filter');
      await p.locator('#clines-promo').click(); await wait(300);
      const opt = p.locator('.imp__panel .imp__opt:not(.imp__opt--all)').first();
      const optText = (await opt.innerText().catch(() => '')).trim();
      await opt.click().catch(() => {}); await p.locator('.imp__panel .imp__acts button', { hasText: 'Done' }).click().catch(() => {}); await wait(600);
      const tags = await p.locator('main tbody .clines__promo').allInnerTexts();
      const rows = await p.locator('main tbody tr').count();
      ok(rows > 0 && tags.length === rows && new Set(tags).size === 1, `filtered by promotion: ${rows} lines, all tagged ${tags[0]} (${optText})`);
      await p.getByRole('button', { name: 'Clear filters' }).click().catch(() => {}); await wait(400);
      const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }).catch(() => null), p.getByRole('button', { name: 'Export CSV' }).first().click()]);
      ok(!!dl, 'Export CSV downloads a file');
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
      const opened = (await p.getByRole('dialog').count()) > 0 || /applications/.test(await p.evaluate(() => location.hash + document.querySelector('main')?.innerText.slice(0, 200)));
      ok(opened, 'an RP line opens its application');
    }
    ok(!errs.length, `${width}px no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
