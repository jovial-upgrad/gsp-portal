// A line's life, by hand (Jovial, 2 Dec, working session with Finance), as GSP · Finance on Commission lines:
// Raise invoice before the earned date (E33), Edit amount on an invoiced line not yet exported (E38), and Use another
// terms version for an application (A11), after a university's terms changed from a date. At 1440px and 390px.
//   SHOT=/path/prefix node tests/e2e/line-rules.cjs   (screenshots of each sheet)
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const SHOT = process.env.SHOT;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const open = async (width) => {
    const ctx = await b.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: SHOT ? 2 : 1 });
    await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    p.setDefaultTimeout(90000);
    await p.goto(URL + '#home', { timeout: 240000 }); await p.locator('main').first().waitFor({ timeout: 240000 }); await wait(1500);
    return { ctx, p, errs };
  };
  const go = async (p, width, item) => {
    if (width > 800) await p.locator('.shell__side nav button', { hasText: new RegExp(`^${item}$`) }).first().click();
    else await p.evaluate((t) => [...document.querySelectorAll('button,a')].find((x) => x.textContent.trim() === t)?.click(), item);
    await wait(1000);
  };
  const allLines = async (p) => { await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^All lines/ }).first().click({ timeout: 1500 }).catch(() => {}); await wait(800); };
  const rowOf = (p, status) => p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: new RegExp(`^${status}$`) }) });
  const idOf = async (r) => (await r.locator('td').nth(1).locator('.iw-strong').innerText()).trim();
  // a short row can sit under the phone's bottom bar: bring it to the middle first
  const menuOf = async (p, row) => { const b = row.locator('button[aria-label^="More for"]'); await b.evaluate((e) => { e.scrollIntoView({ block: 'center', inline: 'center' }); e.click(); }); await wait(400); };
  const sheetFits = async (p) => p.evaluate(() => { const d = document.querySelector('[role=dialog]'); if (!d) return false; const r = d.getBoundingClientRect(); return r.right <= window.innerWidth + 1 && r.left >= -1 && document.documentElement.scrollWidth <= window.innerWidth + 1; });

  for (const width of [1440, 390]) {
    const { ctx, p, errs } = await open(width);

    // A11: a university's terms change from 1 Jan 2026, so it has an earlier version
    await go(p, width, 'Setup');
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^University terms/ }).first().click(); await wait(600);
    const trow = p.locator('main tbody tr').first();
    const uni = (await trow.locator('td').first().innerText()).split('\n')[0].trim();
    await trow.locator('button').last().click(); await wait(300);
    await p.getByRole('menuitem', { name: /^Edit/ }).first().click(); await wait(800);
    const rate = p.locator('.sheet input[id^="cut-rate-"]').first();
    if (await rate.count()) { const v = Number((await rate.inputValue()) || '10'); await rate.fill(String(v + 2)); }
    if (await p.locator('#cut-from').count()) await p.fill('#cut-from', '2026-01-01');
    // 2 Dec (A11): an edit saves a new version
    await p.locator('.sheet__foot').getByRole('button', { name: /^Save( version)?$/ }).last().click(); await wait(600);
    const confirm = p.getByRole('button', { name: 'Save', exact: true });
    if (await confirm.count()) { await confirm.last().click(); await wait(800); }

    await go(p, width, 'Commission lines'); await allLines(p);
    // E33: Raise invoice before the earned date, from one line's menu
    const exp = rowOf(p, 'Expected').first();
    const eid = await idOf(exp);
    await menuOf(p, exp);
    const early = p.getByRole('menuitem', { name: 'Raise invoice (before earned date)' });
    ok(await early.count() === 1, `${width}px E33: an Expected line offers Raise invoice (before earned date)`);
    await early.first().click(); await wait(700);
    const rtext = await p.getByRole('dialog').innerText();
    ok(/Not at the earned date yet/.test(rtext) && rtext.includes(eid), `${width}px E33: the invoice says the line isn’t at its earned date yet`);
    ok(await sheetFits(p), `${width}px E33: the sheet fits the screen`);
    if (SHOT) await p.screenshot({ path: `${SHOT}-raise-${width}.png` });
    const num = p.locator('[role=dialog] input').first();
    if (await num.count()) await num.fill(`EARLY-${width}`);
    await p.getByRole('dialog').getByRole('button', { name: /Raise invoice|Record|Raise/ }).last().click(); await wait(800);
    const confirmR = p.getByRole('alertdialog').getByRole('button').last();
    if (await confirmR.count()) { await confirmR.click(); await wait(800); }
    await p.fill('#clines-q', eid); await wait(700);
    const after = await p.locator('main tbody tr').filter({ hasText: eid }).first().innerText();
    ok(/Invoiced|Overdue/.test(after), `${width}px E33: ${eid} is now invoiced (${after.replace(/\s+/g, ' ').slice(0, 80)})`);

    // E38: Edit amount on that invoiced line (nothing exported yet)
    await menuOf(p, p.locator('main tbody tr').filter({ hasText: eid }).first());
    const edit = p.getByRole('menuitem', { name: 'Edit amount', exact: true });
    ok(await edit.count() === 1, `${width}px E38: an invoiced line not exported offers Edit amount`);
    // QA round 3 (S4): and only that way to change its amount
    const others = await p.getByRole('menuitem').allInnerTexts();
    ok(!others.some((x) => /^(Override|Change amount|Change status)$/.test(x.trim())) && others.some((x) => x.trim() === 'Credit note') && others.some((x) => x.trim() === 'Edit (this month)'), `${width}px S4, R491, R493: no Override, Change amount or Change status beside it; Credit note, and Edit (this month) as it was invoiced this month (${others.map((x) => x.trim()).join(', ')})`);
    await edit.first().click(); await wait(600);
    const etext = await p.getByRole('dialog').innerText();
    ok(/not exported to Xero yet/.test(etext) && /Change amount or Credit note/.test(etext), `${width}px E38: the sheet says when it can be edited, and what after`);
    ok(await sheetFits(p), `${width}px E38: the sheet fits the screen`);
    if (SHOT) await p.screenshot({ path: `${SHOT}-edit-${width}.png` });
    await p.fill('#ccor-amt', '1000'); await p.fill('#ccor-why', 'The university’s statement says 1,000');
    await p.getByRole('dialog').getByRole('button', { name: 'Edit amount' }).click(); await wait(500);
    await p.getByRole('alertdialog').getByRole('button', { name: 'Edit amount' }).click(); await wait(900);
    const rows = await p.locator('main tbody').innerText();
    ok(/1,000/.test(rows) && !/Adjustment to/.test(rows), `${width}px E38: the line is 1,000, with no Adjustment line`);

    // A11: Use another terms version on a line of that university
    await p.fill('#clines-q', ''); await wait(500);
    await p.locator('main button, main [role=combobox]').filter({ hasText: /^All universities$/ }).first().click(); await wait(400);
    await p.locator('[role=option], label').filter({ hasText: new RegExp(`^${uni}$`) }).first().click(); await wait(400);
    await p.keyboard.press('Escape'); await wait(600);
    const urow = p.locator('main tbody tr').filter({ hasText: uni }).first();
    if (await urow.count()) {
      await menuOf(p, urow);
      const ver = p.getByRole('menuitem', { name: 'Use another terms version…' });
      ok(await ver.count() === 1, `${width}px A11: a line of ${uni} offers Use another terms version`);
      if (await ver.count()) {
        await ver.first().click(); await wait(600);
        const vtext = await p.getByRole('dialog').innerText();
        ok(/Terms version/.test(vtext) && /Why/.test(vtext), `${width}px A11: the sheet asks for the version and why`);
        ok(await sheetFits(p), `${width}px A11: the sheet fits the screen`);
        await p.locator('#cver-pick-field').click(); await wait(300);
        // one version model (2 Dec): options read "Version n of N, dates"; pick one not in use
        const opt = p.locator('[role=option]').filter({ hasText: /^Version \d+ of/ }).filter({ hasNotText: /in use now/ }).first();
        if (await opt.count()) await opt.click(); await wait(300);
        await p.fill('#cver-why', 'Applied before the new contract');
        if (SHOT) await p.screenshot({ path: `${SHOT}-version-${width}.png` });
        await p.getByRole('dialog').getByRole('button', { name: 'Use this version' }).click(); await wait(500);
        await p.getByRole('alertdialog').getByRole('button', { name: 'Use this version' }).click(); await wait(900);
        ok(!(await p.getByRole('dialog').count()), `${width}px A11: saved and closed`);
      } else await p.keyboard.press('Escape');
    } else ok(false, `${width}px A11: a line of ${uni} to try`);

    // QA round 3 (B4, S1): Record payment from the line's window takes what the university paid, GST included, and the
    // window stays open with the line Paid
    const winAct = async (item) => { await p.locator('.lw-foot').getByRole('button', { name: /^Actions/ }).click(); await wait(300); const m = p.getByRole('menuitem', { name: item, exact: true }); if (!(await m.count())) { await p.keyboard.press('Escape'); return false; } await m.first().click(); await wait(700); return true; };
    const closeAll = async () => { for (let i = 0; i < 3 && (await p.getByRole('dialog').count()); i++) { await p.locator('.sheet__close').last().click(); await wait(500); } };
    await closeAll();
    await p.fill('#clines-q', ''); await wait(300);
    await p.evaluate(() => [...document.querySelectorAll('main button')].find((b) => b.textContent.trim() === 'Clear filters')?.click()); await wait(600);
    await p.locator('main .clines__switch[aria-label="Status"] .ichip', { hasText: /^Invoiced/ }).evaluate((e) => e.click()); await wait(600);
    const gRow = p.locator('main tbody tr').filter({ hasText: /GST \d/ }).filter({ has: p.locator('.dpill', { hasText: /^(Invoiced|Overdue)$/ }) }).first();
    if (await gRow.count()) {
      const gid = await idOf(gRow);
      const total = (await gRow.locator('td').nth(7).innerText()).trim();
      await gRow.getByRole('button', { name: `Open ${gid}` }).evaluate((e) => e.scrollIntoView({ block: 'center' })); await gRow.getByRole('button', { name: `Open ${gid}` }).click(); await wait(800);
      ok(await winAct('Record payment'), `${width}px B4: ${gid}’s window offers Record payment`);
      const owed = await p.inputValue(`#cpay-${gid}`);
      const ptext = await p.getByRole('dialog').last().innerText();
      ok(owed && total.replace(/[^\d.]/g, '') === Number(owed.replace(/,/g, '')).toFixed(2) && /including GST/.test(ptext), `${width}px B4: what’s owed is the total including GST (${owed}, table ${total})`);
      const opts = await p.locator('#cpay-bank option').allInnerTexts();
      const bankOpt = opts.find((o) => /AUD\)/.test(o)) || opts.find((o) => /\(\d{6}, /.test(o));
      if (bankOpt) await p.selectOption('#cpay-bank', { label: bankOpt });
      if (!(await p.inputValue('#cpay-got'))) await p.fill('#cpay-got', owed);
      if (SHOT) await p.screenshot({ path: `${SHOT}-payment-gst-${width}.png` });
      await p.getByRole('dialog').last().getByRole('button', { name: 'Record payment' }).last().click(); await wait(500);
      // one pop-up at a time (R343): the confirmation hides the payment pop-up under it, so read that one's text directly
      ok(!/More than the/.test(await p.locator('.sheet').last().textContent()) && (await p.getByRole('alertdialog').count()) === 1, `${width}px B4: the total including GST is accepted`);
      await p.getByRole('alertdialog').getByRole('button', { name: 'Record payment' }).click(); await wait(1200);
      ok((await p.locator('.lw').count()) === 1 && /^Paid$/.test((await p.locator('.lw-hero__status .dpill').first().innerText()).trim()), `${width}px B4, S1: the window stays open and shows ${gid} Paid`);
      ok(/recorded into/.test(await p.locator('body').innerText()), `${width}px S1: a toast confirms it`);
      await closeAll();
    } else ok(false, `${width}px B4: an invoiced AUD line with GST to pay`);

    // QA round 3 (B5, S1): an exported line credited in full reads Credited, in place
    await p.locator('main .clines__switch[aria-label="Status"] .ichip', { hasText: /^Invoiced/ }).evaluate((e) => e.click()); await wait(600);
    let cid = '';
    for (const r of await p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: /^Overdue$/ }) }).all()) {
      const id = await idOf(r);
      await menuOf(p, r);
      const has = (await p.getByRole('menuitem', { name: 'Credit note', exact: true }).count()) > 0;
      await p.keyboard.press('Escape'); await wait(200);
      if (has) { cid = id; break; }
    }
    if (cid) {
      const ob = p.locator('main tbody tr').filter({ hasText: cid }).first().getByRole('button', { name: `Open ${cid}` }); await ob.evaluate((e) => e.scrollIntoView({ block: 'center' })); await ob.click(); await wait(800);
      // S1: Cancel on an action's sheet goes back to the window
      await winAct('Credit note');
      await p.getByRole('dialog').last().getByRole('button', { name: 'Cancel' }).click(); await wait(600);
      ok((await p.locator('.lw').count()) === 1, `${width}px S1: Cancel returns to ${cid}’s window`);
      await winAct('Credit note');
      await p.fill('#ccn-why', 'The student withdrew before the census date');
      await p.fill('#ccn-no', `T${width}`);
      await p.getByRole('dialog').last().getByRole('button', { name: 'Raise credit note' }).click(); await wait(500);
      await p.getByRole('alertdialog').getByRole('button', { name: 'Raise credit note' }).click(); await wait(1500);
      ok((await p.locator('.lw').count()) === 1 && /^Paid$/.test((await p.locator('.lw-hero__status .dpill').first().innerText()).trim()), `${width}px B5 (R491), S1: credited in full, the window stays open and reads Paid (settled by the credit note)`);
      ok(new RegExp(`Settled by credit note CN-T${width}`).test(await p.locator('.lw-hero').innerText()), `${width}px B5, R491: it says which credit note, numbered with the CN prefix`);
      await p.locator('.lw-foot').getByRole('button', { name: /^Actions/ }).click(); await wait(300);
      const acts = (await p.getByRole('menuitem').allInnerTexts()).map((x) => x.trim());
      await p.keyboard.press('Escape'); await wait(200);
      ok(!acts.includes('Record payment') && !acts.includes('Credit note'), `${width}px B5: nothing left to pay or credit (${acts.join(', ')})`);
      if (SHOT) await p.screenshot({ path: `${SHOT}-credited-${width}.png` });
      const capp = (await p.locator('.lw-hero .lw-applink, .lw-hero .num').first().innerText()).trim();
      await closeAll();
      // QA r3b (N11): the credit-note line is a Credit note in the table as in its window, and the summary says what the lines are
      await p.locator('main .clines__switch[aria-label="Status"] .ichip', { hasText: /^All/ }).evaluate((e) => e.click()); await wait(400);
      await p.fill('#clines-q', capp); await wait(700);
      const kinds = (await p.locator('main tbody .clines__kind').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
      ok(kinds.some((k) => /^Credit note/.test(k)) && !kinds.some((k) => /^Adjustment/.test(k)), `${width}px N11: the credit-note line reads Credit note in the table, as in its window (${kinds.join(' | ')})`);
      await p.fill('#clines-q', ''); await wait(400);
    } else ok(false, `${width}px B5: an exported Overdue line to credit`);

    ok(!errs.length, `${width}px: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
