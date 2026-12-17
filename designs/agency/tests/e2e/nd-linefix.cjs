// Jovial, 17 Dec: the rerun's still-failing line cases in the browser: U22 (Edit's Status never offers Held, nothing on a
// held line), U41 (Dated is the line's date; the line page has one Line date and the invoice date), U42 (Terms tab:
// Invoice on, no Earned), U23 (one full stop in a held line's reasons), C60/B25 (T00492023 is the MP's AUD 3,825).
//   NODE_PATH=/opt/node-tools/node_modules node tests/e2e/nd-linefix.cjs
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const openLine = async (id) => { await p.goto(URL + `#line/${id}`); await p.reload(); await p.waitForSelector('.lw', { timeout: 300000 }); await wait(700); const k = await p.locator('.clr-head__kicker, .lw .sheet__title').first().innerText(); if (!k.includes(id)) console.log('note: opened', k.replace(/\s+/g, ' ')); };
  const edit = async () => { const bt = p.locator('.lw').getByRole('button', { name: /^Edit/ }); if (await bt.count()) await bt.first().click(); else { await p.locator('.lw').getByRole('button', { name: /^More/ }).first().click(); await wait(300); await p.getByRole('menuitem', { name: /^Edit/ }).first().click(); } await wait(700); };
  const statusOpts = async () => (await p.locator('#cov-status option').allInnerTexts()).map((x) => x.trim()).filter((x) => x && x !== 'No change');

  // U22: Ready → Expected only; Expected → Ready to invoice only; Held → nothing
  await openLine('T00492054'); await edit();
  let o = await statusOpts();
  ok(o.join('|') === 'Expected', `U22 T00492054 (Ready to invoice): ${o.join(', ')}`);
  await openLine('T00492030'); await edit();
  o = await statusOpts();
  ok(!o.includes('Held') && !o.includes('On hold'), `U22 T00492030: no Held or On hold (${o.join(', ')})`);
  await openLine('T00492061'); await edit();
  o = await statusOpts();
  ok(o.length === 0, `U22 T00492061 (Held): no status to set (${o.join(', ')})`);

  // U41: the line page has one Line date (and the invoice date where invoiced)
  await openLine('T00492047');
  let over = await p.locator('.lw-panel').innerText();
  ok(/Line date/.test(over) && !/Transaction date/.test(over) && !/Once invoiced\s*\n?\s*Due/.test(over.split('Line date')[1]?.slice(0, 30) ?? ''), 'U41 T00492047: one Line date, no Transaction date');
  ok(/Line date\s*21 Aug 2026/.test(over), `U41 T00492047's Line date is its Invoice on date (${(over.match(/Line date[^\n]*\n?[^\n]*/) || [''])[0].replace(/\s+/g, ' ')})`);
  // U42: Terms tab says Invoice on, never Earned / When earned
  await p.locator('.lw [role=tab]', { hasText: /^Terms/ }).first().click(); await wait(400);
  const terms = await p.locator('.lw-panel').innerText();
  ok(/Invoice on/.test(terms) && !/\bEarned\b|When earned|Invoiced on/.test(terms), 'U42 Terms: Invoice on, no Earned, When earned or Invoiced on');
  await openLine('T00492014');
  over = await p.locator('.lw-panel').innerText();
  ok(/Line date/.test(over) && /Invoice date/.test(over), 'U41 an invoiced line shows its Line date and its Invoice date');
  // C60 / B25: T00492023 is the master partner's line, AUD 3,825, not on hold
  await openLine('T00492023');
  const hero = await p.locator('.clr-hero').innerText();
  ok(/AUD 3,825/.test(hero) && !/On hold/.test(hero), `C60 T00492023: AUD 3,825, not on hold (${hero.replace(/\s+/g, ' ').slice(0, 80)})`);

  // U41 on Commission lines: "Dated" on lines not invoiced; U23: one full stop between notes
  await p.locator('.clr-back').click(); await wait(1500);
  const dated = await p.locator('main .cln-date').allInnerTexts();
  ok(dated.some((x) => /^Dated \d/.test(x)), `U41 Dated shows on lines (${dated.filter((x) => /Dated/.test(x)).length} rows)`);
  const notes = await p.locator('main .clines__why').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') || ''));
  ok(!notes.some((x) => /\.\./.test(x)), `U23 no double full stop in the status notes (${notes.find((x) => /\.\./.test(x)) ?? 'none'})`);

  ok(!errs.length, `no page errors ${errs.join(' | ')}`);
  console.log(`nd-linefix: ${pass} passed, ${fail} failed`);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
