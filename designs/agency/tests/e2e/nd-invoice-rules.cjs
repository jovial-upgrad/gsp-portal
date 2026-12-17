// Jovial, 17 Dec: Raise invoice refuses an invoice whose total (lines plus the credits on it) is below zero, and a credit
// can be left off it; Request invoice (RPs) takes lines of one RP in one currency.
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
  const rows = p.locator('main .cln-tab tbody tr');
  const bulk = p.locator('.cln-bulk');

  // 1. the test case (GSP-23610): T00492083 (AUD 2,025) with a credit that outweighs it by AUD 48.75. The seed has no
  // ready credit there, so Finance adds one (an Adjustment of −AUD 2,073.75) from the line's record, as Jovial's had
  await p.locator('#clines-q').fill('T00492083'); await wait(600);
  await rows.first().getByRole('button', { name: 'Open T00492083' }).click(); await wait(1000);
  await p.locator('#clr-more-T00492083').click(); await wait(300);
  await p.getByRole('menuitem', { name: /Add lines/ }).click(); await wait(600);
  await p.locator('#cadd-side-0').selectOption('uni').catch(() => {});
  await p.locator('#cadd-type-0').selectOption('Adjustment');
  await p.locator('#cadd-amt-0').fill('-2073.75'); await p.locator('#cadd-why').fill('A credit for the test');
  await p.getByRole('button', { name: 'Add', exact: true }).click(); await wait(500);
  await p.locator('#layer .confirm').getByRole('button', { name: 'Add', exact: true }).click(); await wait(800);
  await p.locator('main').getByRole('button', { name: 'Commission lines' }).first().click(); await wait(1200);
  await p.locator('#clines-stage-ready').click(); await wait(400);
  await p.locator('#clines-q').fill('GSP-23610'); await wait(600);
  const line = rows.filter({ has: p.locator('.cln-id', { hasText: 'T00492083' }) });
  ok(await line.count() === 1, 'T00492083 is Ready to invoice');
  await line.locator('.cln-tick input').first().check({ force: true }); await wait(200);
  await bulk.getByRole('button', { name: /^Raise invoice/ }).click(); await wait(500);
  const cr = p.locator('[id^=craise-cr-]');
  const crId = ((await cr.first().getAttribute('id').catch(() => '')) || '').replace('craise-cr-', '');
  ok(await cr.count() === 1 && await cr.first().isChecked(), `the credit ${crId} is on the invoice, ticked`);
  const below = await p.locator('#craise-below').innerText().catch(() => '');
  ok(/The credits are more than the lines \(−AUD 48\.75\)\. Add lines, or leave a credit off: it waits for the next invoice\./.test(below), `below zero: ${below}`);
  await p.locator('#cxero-no').fill('NEG-1'); await p.locator('.iform').getByRole('button', { name: 'Raise invoice' }).click(); await wait(400);
  ok(await p.locator('#craise-below').count() === 1 && await p.locator('#cxero-no').count() === 1, 'Raise invoice refuses it: the window stays open');
  // leave every credit off: the total is the line alone, and it can be raised
  for (const c of await p.locator('[id^=craise-cr-]').all()) await c.uncheck({ force: true });
  await wait(200);
  ok(await p.locator('#craise-below').count() === 0, 'with the credits left off, nothing is below zero');
  await p.locator('.iform').getByRole('button', { name: 'Raise invoice' }).click(); await wait(800);
  ok(await p.locator('#cxero-no').count() === 0, 'raised without the credits');
  await p.locator('#clines-q').fill(crId); await p.locator('#clines-stage-ready').click(); await wait(600);
  ok(!!crId && await rows.filter({ has: p.locator('.cln-id', { hasText: crId }) }).count() === 1, 'the credit left off stays Ready to invoice');
  await p.locator('#clines-q').fill(''); await wait(300);

  // 2. Request invoice: one RP, one currency
  await p.locator('.clines__segb', { hasText: /^RPs/ }).click(); await wait(600);
  await p.locator('#clines-stage-ready').click(); await wait(600);
  // find an RP with ready lines in two currencies
  const all = [];
  for (let pg = 0; pg < 30; pg++) {
    const got = await rows.evaluateAll((rs) => rs.map((r) => ({ id: (r.querySelector('.cln-id')?.textContent || '').trim(), who: (r.querySelector('td:nth-child(4)')?.innerText || '').split('\n')[0].trim(), cur: ((r.querySelector('.cln-money, td.td-amt')?.textContent || '').match(/[A-Z]{3}/) || [''])[0], tick: !!r.querySelector('.cln-tick input:not([disabled])') })));
    all.push(...got.map((x) => ({ ...x, pg })));
    const next = p.getByRole('button', { name: /^Next/ });
    if (!(await next.count()) || await next.first().isDisabled()) break;
    await next.first().click(); await wait(300);
  }
  const by = {};
  for (const r of all.filter((x) => x.tick && x.cur)) (by[r.who] ??= {})[r.cur] ??= r;
  const mixed = Object.entries(by).find(([, m]) => Object.keys(m).length > 1);
  ok(!!mixed, `an RP with ready lines in two currencies (${mixed ? `${mixed[0]}: ${Object.keys(mixed[1]).join(', ')}` : 'none'})`);
  if (mixed) {
    const [a, c] = Object.values(mixed[1]);
    // ticks are kept for the lines in view, so both are found with the RPs filter
    await p.locator('#clines-who').click(); await wait(300);
    await p.locator('.imp__opt', { hasText: mixed[0] }).first().locator('input').check(); await wait(300);
    await p.locator('.imp__acts').getByRole('button', { name: 'Done' }).click(); await wait(600);
    const tick = async (id) => { await rows.filter({ has: p.locator('.cln-id', { hasText: id }) }).first().locator('.cln-tick input').first().check({ force: true }); await wait(200); };
    await tick(a.id); await tick(c.id);
    ok(/^2 ticked/.test(await p.locator('.cln-bulk__n').innerText()), `${a.id} (${a.cur}) and ${c.id} (${c.cur}) ticked`);
    ok(await bulk.getByRole('button', { name: 'Request invoice' }).isDisabled(), 'two currencies: Request invoice is off');
    const hint = await p.locator('.cln-bulk__hint').innerText().catch(() => '');
    ok(/lines of one RP, in one currency\./.test(hint), `the reason: ${hint}`);
    await bulk.getByRole('button', { name: 'Clear' }).click(); await wait(200);
    await rows.first().locator('.cln-tick input').first().check({ force: true }); await wait(200);
    ok(!(await bulk.getByRole('button', { name: 'Request invoice' }).isDisabled()), 'one line, one currency: Request invoice is on');
  }
  ok(!errs.length, `no page errors ${errs.join(' | ')}`);
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
