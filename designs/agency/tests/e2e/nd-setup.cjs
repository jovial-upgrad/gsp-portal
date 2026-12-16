// Commissions › Setup in Nesil's layout (Jovial, 15 Dec: her layouts, our features): her tab order; the tab's main button in
// the page head; RP records with an In force column, a Sales region filter and the agreement in words; Agreements with
// Active / All and share pictures, "RPs on it" filtering RP records; Notices by status; Master partners with the split bar;
// University terms as rate chips with a Destination pick; Settings as cards; Logs folded at every tab's foot.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const init = (role) => (r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} };
(async () => {
  const b = await chromium.launch();
  for (const width of [1440, 390]) {
    const ctx = await b.newContext({ viewport: { width, height: 900 } });
    await ctx.addInitScript(init(), 'gsp-finance');
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    p.setDefaultTimeout(60000);
    // the page's own address (S23), so phones, whose menu hides Setup under More, open it too
    await p.goto(URL + '#home/setup'); await p.waitForSelector('.shell', { timeout: 120000 });
    await p.locator('main [role=tab]', { hasText: /^RP records/ }).first().waitFor({ timeout: 120000 }); await wait(800);
    const tab = async (re) => { await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: re }).first().click(); await wait(600); };
    const head = async () => (await p.locator('main .ihead__acts button').allInnerTexts()).map((x) => x.trim()).join('|');
    const over = async () => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

    const tabs = (await p.locator('main [role=tab]:not(.akeys__tabs *)').allInnerTexts()).map((x) => x.trim().split('\n')[0].replace(/\s*\d+$/, ''));
    ok(tabs.join('|') === 'RP records|Agreements|Notices|Master partners|University terms|Institution partners|Settings', `${width}px: Nesil's tab order (${tabs.join(', ')})`);
    ok((await head()) === 'Add RP record', `${width}px: RP records: Add RP record in the page head`);
    const heads = (await p.locator('main thead th').allInnerTexts()).map((x) => x.trim());
    ok(heads.includes('Active') && !heads.includes('In force') && !heads.includes('From') && !heads.includes('To'), `${width}px: RP records: Active in place of From and To`);
    // Jovial, 16 Dec: no actions column (no Edit or Open RP)
    ok(await p.locator('main tbody tr .iw-acts').count() === 0 && heads.length === 5, `${width}px: RP records: no ⋯ column`);
    ok(await p.locator('#cset-rp-region').count() === 1, `${width}px: RP records: a Sales region filter`);
    const ag = await p.locator('main tbody tr td:nth-child(3)').first().innerText();
    ok(!/flat|by enrolments/.test(ag) && ag.trim().length > 0, `${width}px: RP records: the agreement's name, no text under it (${ag.replace(/\n/g, ' / ')})`);
    ok(/No end date|to \d/.test(await p.locator('main tbody tr td:nth-child(5)').first().innerText()), `${width}px: RP records: Active says when it ends`);
    ok(await p.locator('#cset-rp-logs').count() === 1, `${width}px: RP records: Logs at the foot`);
    ok((await over()) <= 1, `${width}px: RP records: nothing wider than the page`);

    await tab(/^Agreements/);
    ok((await head()) === 'Add agreement', `${width}px: Agreements: Add agreement in the page head`);
    ok((await p.locator('#cset-ag-show').count()) === 0, `${width}px: Agreements: no Active / retired switch (Jovial, 15 Dec)`);
    ok((await p.locator('main .cset-split, main .cset-steps').count()) > 0, `${width}px: Agreements: a picture of each share`);
    ok(/Version \d+ · from/.test(await p.locator('main tbody').innerText()), `${width}px: Agreements: version and its date under the name`);
    if (width === 1440) {
      const link = p.locator('main tbody .cset-link').first();
      const n = parseInt(await link.innerText(), 10);
      // Jovial, 16 Dec: RPs on it opens a pop-up of its RPs (total, search, pages); Show in RP records keeps the filtered tab
      await link.click(); await wait(700);
      const dlg = p.getByRole('dialog');
      ok(new RegExp(`\\b${n} RPs?\\b`).test(await dlg.innerText()) && (await dlg.locator('tbody tr').count()) === Math.min(n, 10) && (await dlg.locator('input[type=search]').count()) === 1, `Agreements: RPs on it opens a pop-up of its ${n} RPs, with a search`);
      ok((await dlg.locator('thead th').allInnerTexts()).map((x) => x.trim()).join('|') === 'RP|RP ID|Sales region', 'the pop-up lists name, RP ID and sales region');
      await dlg.getByRole('button', { name: 'Show in RP records' }).click(); await wait(700);
      ok((await p.locator('main [role=tab][aria-selected=true]').innerText()).startsWith('RP records') && (await p.locator('main .cset-chip').count()) === 1, 'Show in RP records opens RP records, filtered to the agreement');
      ok(new RegExp(`^${n} record`).test((await p.locator('main .stools__count').innerText()).trim()), `the filter shows its ${n} RPs`);
      await p.locator('main .cset-chip').click(); await wait(400);
    }

    await tab(/^Notices/);
    ok((await head()) === 'Add notice', `${width}px: Notices: Add notice in the page head`);
    ok(await p.locator('#cset-nt-status').count() === 1, `${width}px: Notices: a status switch`);
    const nheads = (await p.locator('main thead th').allInnerTexts()).map((x) => x.trim());
    ok(['Who gets it', 'What the RP gets'].every((h) => nheads.includes(h)) && !nheads.includes('Which enrolments'), `${width}px: Notices: Nesil's columns`);

    await tab(/^Master partners/);
    ok((await head()) === 'Add master partner terms', `${width}px: Master partners: Add master partner terms in the page head`);
    ok((await p.locator('main tbody .cset-split').count()) > 0, `${width}px: Master partners: the split of GSP's commission`);

    await tab(/^University terms/);
    ok((await head()) === 'Add university terms', `${width}px: University terms: Add university terms in the page head`);
    ok((await p.locator('main tbody .cset-rate').count()) > 0, `${width}px: University terms: rate chips`);
    const theads = (await p.locator('main thead th').allInnerTexts()).map((x) => x.trim());
    ok(['What GSP earns', 'Paid', 'Pays within', 'Active'].every((h) => theads.includes(h)), `${width}px: University terms: Nesil's columns`);
    if (await p.locator('main .cset-note').count()) {
      await p.locator('main .cset-note button').click(); await wait(500);
      ok((await p.locator('main thead th').allInnerTexts()).map((x) => x.trim()).includes('Destination'), `${width}px: University terms: Show them lists the universities without terms`);
      await p.locator('main .cset-note button').click(); await wait(400);
    }

    await tab(/^Institution partners/);
    ok((await head()) === 'Add IP terms', `${width}px: Institution partners: Add IP terms in the page head`);
    await tab(/^Settings/);
    ok((await head()) === 'Edit settings', `${width}px: Settings: Edit settings in the page head`);
    ok((await p.locator('main .cset-scard').count()) >= 3, `${width}px: Settings: Nesil's cards`);
    ok((await over()) <= 1, `${width}px: Settings: nothing wider than the page`);

    if (width === 1440) {
      // the MP form in Nesil's numbered parts, with our fields
      await tab(/^Master partners/);
      await p.locator('main .ihead__acts button').click(); await wait(800);
      ok((await p.locator('.sheet .cset-part').count()) === 3, 'MP form: three numbered parts');
      ok((await p.locator('.sheet #cmp-addl').count()) === 0, 'MP form: no % of additional commission');
      await p.keyboard.press('Escape'); await wait(500);
    }
    ok(!errs.length, `${width}px: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }

  // RP Ops: only Notices, picking RPs; no Add notice
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(init(), 'rp-ops');
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home/commsetup'); await p.waitForSelector('.shell', { timeout: 120000 }); await wait(2000);
  if (!(await p.locator('main [role=tab]').count())) { await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /^(Notices|Commission setup|Setup)$/.test(x.textContent.trim()))?.click()); await wait(1000); }
  const txt = await p.locator('main').innerText();
  ok(/you pick the RPs/.test(txt), 'RP Ops: the notices lead says they pick the RPs');
  ok((await p.locator('main .ihead__acts button', { hasText: 'Add notice' }).count()) === 0, 'RP Ops: no Add notice');
  ok(!errs.length, `RP Ops: no page errors ${errs.join(' | ')}`);
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
