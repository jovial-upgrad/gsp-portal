// Jovial and Suman, 8 Dec: every line's three dots are the same few actions (Open, Edit, its invoice, Mark paid, Credit
// note), the rest is in its record; an action picked in the record opens alone and the record comes back after; a
// credit note takes the amount to credit (whole line by default, paid lines too, Why optional); Mark paid asks no bank
// or date; an RP invoice is approved in the line's record.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = (s) => s.replace(/\n+/g, ' / ').slice(0, 400);
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.setDefaultTimeout(15000);
  await p.goto(URL + '#home'); await p.locator('main').first().waitFor(); await wait(1500);
  await p.locator('.shell__side nav button', { hasText: /^Commission lines$/ }).first().click(); await wait(1500);
  const dlg = () => p.locator('[role=dialog]');
  const menu = async (id) => { await p.fill('#clines-q', id); await wait(500); await p.locator('main tbody tr').filter({ hasText: id }).first().locator('button[aria-label^="More for"]').click(); await wait(300); return (await p.getByRole('menu').innerText()).split('\n').map((x) => x.trim()).filter(Boolean); };
  const r = p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: /^Ready to invoice$/ }) }).first();
  const id = (await r.locator('td').nth(1).locator('.iw-strong').innerText()).trim();
  let items = await menu(id); ok(items.length <= 5 && items[0] === 'Open' && items.includes('Edit') && items.some((x) => /^Raise invoice/.test(x)), `${id} dots: ${items.join(' · ')}`);
  await p.keyboard.press('Escape');
  // record: Edit closes the record, opens Override; Cancel brings the record back
  await p.locator('main tbody tr').filter({ hasText: id }).first().getByRole('button', { name: `Open ${id}` }).click(); await wait(600);
  const foot = await dlg().last().locator('.lw-foot__acts').innerText(); const top = await dlg().last().locator('.lw-top').innerText();
  ok(/Edit/.test(foot) && /More/.test(foot) && /Mark verified/.test(top) && /Raise invoice/.test(top) && /Add lines/.test(top), 'record: Mark verified, Raise invoice and Add lines at the top; Edit and More at the foot: ' + T(top + ' | ' + foot));
  await dlg().last().locator('.lw-foot__acts').getByRole('button', { name: 'Edit' }).click(); await wait(600);
  ok(await dlg().count() === 1 && /Edit /.test(await dlg().locator('.lw-pane').innerText()) && await dlg().locator('#cov-status').count() === 1, 'Edit opens inside the record (Change status is part of it), no second window');
  ok(await dlg().locator('.lw-pane .sheet-inline').count() === 2 && /Key details/.test(await dlg().locator('.lw-pane .sheet-inline').first().innerText()), 'Edit has Key details to change above the line (Jovial, 10 Dec)');
  await dlg().locator('.lw-pane').getByRole('button', { name: 'Cancel' }).click(); await wait(500);
  ok(await dlg().count() === 1 && !(await dlg().locator('.lw-pane').count()) && /What it is/.test(await dlg().innerText()), 'Cancel closes the form (and Key details with it); the record stays');
  ok(/Key details[\s\S]*What it is/.test(await dlg().locator('.lw-panel').innerText()), 'Key details show on the Line tab, above What it is (Jovial, 10 Dec; Overview first since 15 Dec)');
  for (const item of ['Student withdrew', 'Mark not payable']) {
    await dlg().locator('.lw-foot__acts').getByRole('button', { name: /^More/ }).click(); await wait(300);
    if (item === 'Student withdrew') ok(!(await p.getByRole('menuitem', { name: 'Edit key details' }).count()), 'no Edit key details in More (Jovial, 10 Dec)');
    await p.getByRole('menuitem', { name: item }).click(); await wait(700);
    ok(await dlg().count() === 1 && await dlg().locator('.lw-pane .sheet-inline').count() === 1, `${item} opens inside the record`);
    await dlg().locator('.lw-pane .sheet-inline__x').first().click(); await wait(400);
  }
  // 14 Dec: the line has its AUD at Admin's rate already, so the button is Change
  await dlg().locator('.lw-aud button', { hasText: /^(Enter|Change)$/ }).click(); await dlg().locator('.lw-aud input').fill('1234'); await dlg().locator('.lw-aud').getByRole('button', { name: 'Save' }).click(); await wait(500);
  ok(/AUD 1,234/.test(await dlg().locator('.lw-aud').innerText()), 'the AUD is entered in the record, in place of the converted amount');
  // raise invoice from the record's top (its own window; the record comes back)
  await dlg().locator('.lw-top').getByRole('button', { name: /^Raise invoice/ }).click(); await wait(600);
  await dlg().last().locator('input').first().fill('8101'); await dlg().last().getByRole('button', { name: 'Raise invoice' }).click(); await wait(1000);
  ok(await dlg().count() === 1 && /INV-8101/.test(await dlg().innerText()), 'invoice raised, the record is back, showing INV-8101');
  // credit note from the record: default the whole line
  await dlg().locator('.lw-foot__acts').getByRole('button', { name: 'Credit note' }).click(); await wait(600);
  const cn = await dlg().locator('.lw-pane').innerText(); ok(/amount to take off/.test(cn) && !/New invoice number/.test(cn) && /Why \(optional\)/.test(cn), 'credit note asks the amount to take off, Why optional: ' + T(cn).slice(0, 200));
  await dlg().getByRole('button', { name: 'Raise credit note' }).click(); await wait(1200);
  const toast = (await p.locator('.toast, [role=status]').allInnerTexts()).join(' | '); ok(/Credit note CN-?\S* raised/.test(toast), 'credit note raised: ' + T(toast).slice(0, 200));
  ok(await dlg().count() === 1 && !(await dlg().locator('.lw-pane').count()), 'one window: the record, its form closed');
  await p.keyboard.press('Escape'); await wait(400);
  items = await menu(id); ok(!items.includes('Credit note'), `credited in full, no second credit note: ${items.join(' · ')}`); await p.keyboard.press('Escape');
  // a second line: raise, mark paid, then credit note (less) on the paid line
  await p.fill('#clines-q', ''); await wait(400);
  const r2 = p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: /^Ready to invoice$/ }) }).nth(1);
  const id2 = (await r2.locator('td').nth(1).locator('.iw-strong').innerText()).trim();
  items = await menu(id2); await p.getByRole('menuitem', { name: /Mark paid/ }).click(); await wait(500);
  const mp = await dlg().innerText(); ok(/Invoice number/.test(mp) && !/Bank/i.test(mp) && !/Date received/i.test(mp), 'Mark paid (early): invoice number, no bank or date: ' + T(mp).slice(0, 160));
  await p.fill('#cmp-inv', '8102'); const audF = await p.locator('#cmp-aud').count(); if (audF) await p.fill('#cmp-aud', '1000');
  await dlg().getByRole('button', { name: 'Mark paid' }).click(); await wait(1000);
  await p.fill('#clines-q', id2); await wait(500);
  ok(/Paid/.test(await p.locator('main tbody tr').filter({ hasText: id2 }).first().innerText()), `${id2} is Paid`);
  items = await menu(id2); ok(items.includes('Credit note'), `a paid line takes a credit note: ${items.join(' · ')}`);
  await p.getByRole('menuitem', { name: 'Credit note' }).click(); await wait(500);
  await dlg().locator('input[id^="ccn2-T"]').fill('100'); await dlg().getByRole('button', { name: 'Raise credit note' }).click(); await wait(1200);
  ok(!(await dlg().count()), 'credit note of 100 on a paid line saved');
  const t2 = (await p.locator('[role=status]').allInnerTexts()).join(' | '); console.log('toast2', T(t2));
  const cnNo = (t2.match(/Credit note (\S+) raised/) || [])[1] || 'CN-';
  await p.fill('#clines-q', cnNo); await wait(500);
  const rows = await p.locator('main tbody tr').allInnerTexts(); ok(rows.some((x) => /-.*100|−.*100|100\.00/.test(x) && /CN/.test(x)), 'its credit note line shows: ' + T(rows.join(' || ')).slice(0, 300));
  // RP: a line with an invoice to check
  await p.fill('#clines-q', ''); await p.locator('.clines__switch').first().getByRole('button', { name: /RPs/ }).click(); await wait(800);
  const rr = p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: /^Invoice in review$/ }) }).first();
  if (await rr.count()) {
    const rid = (await rr.locator('td').nth(1).locator('.iw-strong').innerText()).trim();
    items = await menu(rid); ok(items.includes('Check RP invoice') && items.length <= 5, `${rid} RP dots: ${items.join(' · ')}`);
    await p.getByRole('menuitem', { name: 'Check RP invoice' }).click(); await wait(800);
    const rec = await dlg().innerText(); ok(/Approve/.test(rec) && /Send back/.test(rec), 'record shows Approve and Send back');
    await dlg().getByRole('button', { name: 'Approve', exact: true }).click(); await wait(400);
    ok(/Approve .*\?/.test(await dlg().locator('.lw-rpinv__confirm').innerText()), 'Approve asks first, inside the record');
    await dlg().getByRole('button', { name: 'Confirm approve' }).click(); await wait(800);
    ok(/Approved/.test(await dlg().innerText()), 'approved in the record: ' + T(await dlg().locator('.clr-hero__pill').innerText()));
    await p.keyboard.press('Escape');
  } else ok(false, 'no RP line Invoice in review to test');
  // Lav via Suman: Choose notices on an RP line whose application a notice covers
  await p.fill('#clines-q', ''); await wait(600);
  let picked = false;
  const rows2 = p.locator('main tbody tr');
  for (let i = 0; i < Math.min(await rows2.count(), 40) && !picked; i++) {
    const rid = (await rows2.nth(i).locator('td').nth(1).locator('.iw-strong').innerText()).trim();
    await rows2.nth(i).getByRole('button', { name: `Open ${rid}` }).click(); await wait(600);
    await dlg().last().locator('.lw-foot__acts').getByRole('button', { name: /^More/ }).click(); await wait(300);
    const item = p.getByRole('menuitem', { name: /Choose notices/ });
    if (await item.count()) {
      await item.click(); await wait(600);
      const boxes = dlg().locator('.cpick input[type=checkbox]');
      const n = await boxes.count();
      ok(n > 0 && /Notices for GSP-/.test(await dlg().innerText()), `Choose notices lists the ${n} covering notices`);
      for (let k = 0; k < n; k++) if (await boxes.nth(k).isChecked()) await dlg().locator('.cpick .check__label').nth(k).click();
      await dlg().getByRole('button', { name: 'Save' }).click(); await wait(1000);
      ok(/no notice applies/.test((await p.locator('[role=status]').allInnerTexts()).join(' ')), 'saving none: no notice applies to the RP commission');
      picked = true;
    } else await p.keyboard.press('Escape');
    await p.keyboard.press('Escape'); await wait(300);
  }
  ok(picked, 'an RP line offers Choose notices');
  // Suman, 8 Dec: closing a record with a form open inside it doesn't break the three dots after
  await p.fill('#clines-q', ''); await p.locator('.clines__switch').first().getByRole('button', { name: /Universities/ }).click(); await wait(600);
  const rz = p.locator('main tbody tr').first(); const idz = (await rz.locator('td').nth(1).locator('.iw-strong').innerText()).trim();
  await rz.getByRole('button', { name: `Open ${idz}` }).click(); await wait(600);
  await dlg().locator('.lw-foot__acts').getByRole('button', { name: /^Edit/ }).click(); await wait(500);
  await p.keyboard.press('Escape'); await wait(500);
  await rz.locator('button[aria-label^="More for"]').click(); await wait(300); await p.getByRole('menuitem', { name: /^Edit/ }).first().click(); await wait(600);
  ok(await dlg().count() === 1, 'after closing a record with Edit open in it, Edit from the three dots opens');
  await p.keyboard.press('Escape'); await wait(300);
  // Jovial and Suman, 8 Dec: a paid line can be edited in place
  await p.fill('#clines-q', 'T00492003'); await wait(600);
  items = await menu('T00492003'); ok(items.includes('Edit (paid)'), 'a paid line offers Edit (paid): ' + items.join(' · '));
  await p.getByRole('menuitem', { name: 'Edit (paid)' }).click(); await wait(600);
  await dlg().locator('#cov-amount').fill('1600'); await dlg().getByRole('button', { name: 'Save' }).click(); await wait(500);
  // Jovial, 23 Dec (R938): a changed amount needs a reason
  ok(/Say why the amount changes/.test(await dlg().first().innerText()), 'R938 a changed amount with no reason is refused: Say why the amount changes');
  await dlg().locator('#cov-reason').fill('Paid amount per the university statement'); await dlg().getByRole('button', { name: 'Save' }).click(); await wait(600);
  { const ch = p.getByRole('button', { name: 'Change amount' }); if (await ch.count()) { await ch.first().click(); await wait(800); } }
  ok(/1,600/.test(await p.locator('main tbody tr').filter({ hasText: 'T00492003' }).first().innerText()), 'its amount changes in place');
  await p.fill('#clines-q', '');
  // Suman, 8 Dec: RP lines edit like university lines (amount, GST, total, dates, fee; status before it's asked for)
  await p.locator('.clines__switch').first().getByRole('button', { name: /RPs/ }).click(); await wait(600);
  const re = p.locator('main tbody tr').filter({ has: p.locator('.dpill', { hasText: /^Expected$/ }) }).first();
  await re.locator('button[aria-label^="More for"]').click(); await wait(300); await p.getByRole('menuitem', { name: /^Edit/ }).first().click(); await wait(600);
  ok(await dlg().locator('#cov-amount').isEnabled() && await dlg().locator('#cov-gst').count() === 1 && await dlg().locator('#cov-total').count() === 1 && await dlg().locator('#cov-status').count() === 1, 'an RP line’s Edit has amount, GST, total and status');
  await dlg().locator('#cov-reason').fill('Test'); await dlg().getByRole('button', { name: 'Save' }).click(); await wait(800);
  ok(!(await dlg().count()), 'an RP line with no due date yet saves');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  console.log(`${pass} passed, ${fail} failed`); await b.close();
})();
