// 15 Dec (Nesil's layout, Jovial: "take her layouts, keep our features"): Commission lines' list. The stages as tiles
// in the card, the filters on one row, the count and totals per currency under them, her columns with our Invoice, the
// ticked-lines bar with its hint, the row menu in her order, and a line that opens as its own page in place of the list.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home/commission-lines', { timeout: 120000 }); await p.waitForSelector('main .cln-tab', { timeout: 300000 }); await wait(800);

  // the stage tiles: label, count, bar; All picked at first; the counts add up to All
  const tiles = await p.locator('main .cln-pipe .cln-stage').evaluateAll((bs) => bs.map((x) => ({ label: x.querySelector('.cln-stage__label').textContent.trim(), n: Number(x.querySelector('.cln-stage__n').textContent.replace(/,/g, '')), bar: !!x.querySelector('.cln-stage__bar'), on: x.getAttribute('aria-pressed') === 'true' })));
  ok(tiles.map((t) => t.label).join('|') === 'Not ready yet|Ready to invoice|Invoiced|Paid|All', `tiles: ${tiles.map((t) => t.label).join(', ')}`);
  ok(tiles.every((t) => t.bar) && tiles[4].on, 'each tile has a bar; All is picked');
  ok(tiles.slice(0, 4).reduce((n, t) => n + t.n, 0) <= tiles[4].n && tiles[4].n > 0, `stage counts within All (${tiles.map((t) => t.n).join(', ')})`);
  ok(await p.locator('main .cln .cln-pipe').count() === 1, 'the tiles sit inside the table card');

  // the filters on one row, in her order with our RPs; the count and totals under them
  const tops = await p.locator('main .cln-filters > *').evaluateAll((xs) => xs.map((x) => Math.round(x.getBoundingClientRect().top)));
  ok(new Set(tops).size === 1, `filters on one row (${tops.length} controls)`);
  const ids = await p.locator('main .cln-filters [id]').evaluateAll((xs) => xs.map((x) => x.id).filter((i) => /^clines-(q|who|other|status|intake|more)$/.test(i)));
  ok(ids.join(',').startsWith('clines-q,clines-who') && ids.includes('clines-other') && ids.includes('clines-more'), `search, Universities, RPs, Statuses, Intakes, More filters (${ids.join(', ')})`);
  const count = await p.locator('#clines-count').innerText();
  ok(/\d+\s+lines/.test(count) && /[A-Z]{3} [\d,.]+/.test(count), `count line with totals per currency (${count.replace(/\s+/g, ' ').slice(0, 80)})`);

  // the columns, the ID chip, the type and period under it
  const heads = (await p.locator('main .cln-tab thead th').allInnerTexts()).map((x) => x.trim()).filter((x) => x && !/^Tick|^Actions$/.test(x));
  ok(heads.join('|') === 'Line|Student|University and course|Invoice|Amount|Due and dated|Status', `columns: ${heads.join(', ')}`);
  const chip = await p.locator('main .cln-tab tbody .cln-id').first().evaluate((x) => ({ b: getComputedStyle(x).borderTopStyle, f: getComputedStyle(x).fontVariantNumeric, ff: getComputedStyle(x).fontFamily }));
  ok(chip.b === 'solid' && !/tabular/.test(chip.f) && !/mono/i.test(chip.ff), 'the line ID is an outlined chip, not monospaced or tabular');
  const amtAlign = await p.locator('main .cln-tab tbody td.td-amt').first().evaluate((x) => getComputedStyle(x).textAlign);
  ok(/left|start/.test(amtAlign), `amounts left-aligned (${amtAlign})`);

  // Verified shows under a verified application's lines
  await p.locator('#clines-more').click(); await wait(200); await p.locator('#clines-review-field').click(); await wait(200);
  await p.locator('[role=option]', { hasText: /^Verified$/ }).first().click(); await wait(600);
  ok((await p.locator('main .cln-tab tbody .cln-ver').count()) === (await p.locator('main .cln-tab tbody tr').count()), 'Verified: every verified line shows the tick');
  await p.locator('.cln-clear').click(); await wait(400);

  // ticked lines: her bar and hint, with our Credit note
  await p.locator('#clines-stage-ready').click(); await wait(500);
  const rows = p.locator('main .cln-tab tbody tr');
  await rows.nth(0).locator('.cln-tick input').first().check({ force: true }); await wait(200);
  ok(await p.locator('.cln-bulk').getByRole('button', { name: 'Credit note' }).count() === 1 && await p.locator('.cln-bulk').getByRole('button', { name: /^Raise invoice/ }).count() === 1, 'the ticked bar: Raise invoice, Mark paid, Credit note');
  const hint = await p.locator('.cln-bulk__hint').innerText().catch(() => '');
  ok(/Raise invoice: lines to invoice from one .+, in one currency\. Mark paid: its invoiced lines\./.test(hint), `the hint (${hint})`);
  await p.locator('.cln-bulk').getByRole('button', { name: 'Clear' }).click(); await wait(200);

  // the row menu: Open first, then Edit; never Part paid and the like
  await p.locator('#clines-stage-all').click(); await wait(400);
  const firstId = (await rows.first().locator('.cln-id').innerText()).trim();
  await p.locator(`#clines-m-${firstId}`).click(); await wait(300);
  const items = (await p.getByRole('menuitem').allInnerTexts()).map((x) => x.split('\n')[0].trim());
  ok(items[0] === 'Open' && /^Edit/.test(items[1] ?? ''), `row menu: ${items.join(', ')}`);
  ok(!items.some((x) => /Part paid|Mark the rest paid|Write off the rest|Lift the hold|Confirm continuing/.test(x)), 'no Part paid, Mark the rest paid, Write off the rest, Lift the hold or Confirm continuing');
  await p.keyboard.press('Escape'); await wait(200);

  // a line opens in place of the list; the list's filters are there on the way back
  await p.locator('#clines-q').fill('GSP-'); await wait(500);
  const id = (await rows.first().locator('.cln-id').innerText()).trim();
  await rows.first().getByRole('button', { name: `Open ${id}` }).click(); await wait(1000);
  ok(!(await p.locator('main .cln-pipe').count()) && !(await p.locator('main .cln-tab').count()), 'an open line replaces the list');
  ok(new RegExp(id).test(await p.evaluate(() => location.hash)), 'the line has its own address');
  if (await p.locator('.clr-back, .lw-back, [data-back]').count()) await p.locator('.clr-back, .lw-back, [data-back]').first().click(); else await p.keyboard.press('Escape');
  await wait(800);
  ok(await p.locator('main .cln-tab').count() === 1 && (await p.locator('#clines-q').inputValue()) === 'GSP-', 'back on the list, the search is kept');
  ok(!errs.length, `no page errors ${errs.join(' | ')}`);
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
