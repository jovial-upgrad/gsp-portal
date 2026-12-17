// Jovial, 17 Dec: Mark refunded. A Less credit note on a university line paid in full (T00492009, −400) gives a line
// Owed to the university; Finance marks it refunded (the date, today by default, and a bank reference, optional) from
// the row's dots, the ticked-lines bar or the line's own page, and the line is Paid: "Refunded to the university on …".
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const T = (x) => x.replace(/\s+/g, ' ');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const openLine = async (id) => { await p.goto(URL + `#line/${id}`); await p.waitForSelector('.lw', { timeout: 300000 }); await wait(1200); };
  const list = async () => { await p.goto(URL + '#home/commission-lines', { timeout: 120000 }); await p.waitForSelector('main .cln-tab', { timeout: 300000 }); await wait(800); };
  // from a line's page, its back link
  const back = async () => { await p.locator('.clr-back').first().click(); await p.waitForSelector('main .cln-tab', { timeout: 60000 }); await wait(800); };

  // a Less credit note of 400 on the paid line, from its page
  await list();
  await openLine('T00492009');
  ok(/Paid/.test(T(await p.locator('.clr-hero__money').first().innerText())), 'T00492009 is Paid');
  await p.locator('#clr-more-T00492009').click(); await wait(300);
  await p.getByRole('menuitem', { name: 'Credit note' }).first().click(); await wait(600);
  await p.locator('input[id="ccn2-T00492009"]').fill('400');
  await p.getByRole('button', { name: 'Raise credit note' }).click(); await wait(1500);
  console.log('after credit note:', T((await p.locator('.toast, [role=status]').allInnerTexts()).join(' | ')).slice(0, 160));

  // the credit note's line: Owed to the university
  await back();
  await p.locator('#clines-q').fill('GSP-23120'); await wait(800);
  let row = p.locator('main .cln-tab tbody tr', { hasText: 'Owed to the university' }).first();
  ok(await row.count() === 1, 'the credit note line is Owed to the university');
  const id = (await row.locator('.cln-id').innerText()).trim();

  // the ticked-lines bar offers Mark refunded for it
  await row.locator('.cln-tick input').first().check({ force: true }); await wait(300);
  const bulk = p.locator('.cln-bulk').getByRole('button', { name: 'Mark refunded' });
  ok(await bulk.count() === 1 && await bulk.isEnabled(), 'ticked: Mark refunded in the bar');
  await p.locator('.cln-bulk').getByRole('button', { name: 'Clear' }).click(); await wait(200);

  // its page: Mark refunded in the header
  await openLine(id);
  ok(await p.locator('.clr-head__acts').getByRole('button', { name: 'Mark refunded' }).count() === 1, `${id}: Mark refunded in the line's header`);

  // the row's dots: Mark refunded; the sheet asks the date (today) and a reference (optional)
  await back();
  await p.locator('#clines-q').fill('GSP-23120'); await wait(800);
  await p.locator(`#clines-m-${id}`).click(); await wait(300);
  const items = (await p.getByRole('menuitem').allInnerTexts()).map((x) => x.split('\n')[0].trim());
  ok(items.includes('Mark refunded') && !items.includes('Mark paid'), `row menu: ${items.join(', ')}`);
  await p.getByRole('menuitem', { name: 'Mark refunded' }).click(); await wait(500);
  const date = await p.locator('#crf-date').inputValue().catch(() => '');
  const today = await p.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  ok(!!date, `refund date filled in (${date}; today ${today})`);
  ok(await p.locator('#crf-ref').count() === 1, 'bank reference field');
  await p.locator('#crf-ref').fill('BNK-4471');
  await p.getByRole('button', { name: 'Mark refunded' }).last().click(); await wait(1500);

  row = p.locator('main .cln-tab tbody tr', { hasText: id }).first();
  const rt = T(await row.innerText());
  const why = (await row.locator('.clines__why').getAttribute('aria-label').catch(() => '')) || '';
  ok(/Paid/.test(rt) && !/Owed to the university/.test(rt) && /Refunded to the university on \d/.test(why) && /BNK-4471/.test(why), `the line is Paid, its status note: ${why}`);

  // its page: the refund and the log
  await openLine(id);
  const page = T(await p.locator('.lw').first().innerText());
  ok(/Refunded to the university on/.test(page) && /BNK-4471/.test(page), 'its page says when it was refunded, with the reference');
  const tab = p.getByRole('tab', { name: /^Log|Activity|History/ }).first();
  if (await tab.count()) { await tab.click(); await wait(500); }
  ok(/refunded to/.test(T(await p.locator('.lw').first().innerText())), 'logged on the line');
  ok(!errs.length, `no page errors ${errs.join(' | ').slice(0, 200)}`);
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
