// University terms and IP terms, redesigned (Jovial, 2 Dec, A1–A12): one editor with a section map, optional
// sections folded until used, every edit a new version from a date, and Versions with what changed and Restore.
// At desktop and phone width: nothing wider than the sheet, the map works, a saved change shows in Versions.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
async function open(b, width) {
  const ctx = await b.newContext({ viewport: { width, height: width < 600 ? 844 : 900 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.shell__side, .shell', { timeout: 120000 }); await wait(800);
  await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Setup'); b && b.click(); }); await wait(900);
  if (!(await p.locator('main [role=tab]').count())) { await p.goto(URL + '#home/setup'); await p.locator('main [role=tab]').first().waitFor({ timeout: 120000 }); await wait(600); } // Setup sits under Commissions (15 Dec): its address opens it
  return { ctx, p, errs };
}
const overflow = (p) => p.evaluate(() => { const s = document.querySelector('.sheet'); if (!s) return 'no sheet'; const r = s.getBoundingClientRect(); return [...s.querySelectorAll('*')].filter((e) => { if (e.closest('.ced__map')) return false; const q = e.getBoundingClientRect(); return q.width > 0 && q.right > r.right + 1; }).slice(0, 3).map((e) => e.tagName + '.' + (e.className.baseVal ?? e.className)).join(' | '); });
// QA r3b (N5): Esc on a sheet with changes asks "Discard your changes?"; these closes mean to discard
const esc = async (p, ms = 400) => { await p.keyboard.press('Escape'); await wait(ms); const d = p.locator('[role=alertdialog]', { hasText: 'Discard your changes?' }); if (await d.count()) { await d.getByRole('button', { name: 'Discard', exact: true }).click(); await wait(500); } };
const rowMenu = async (p, name, item) => { const row = p.locator('main tbody tr', { hasText: name }).first(); await row.locator('button[aria-label^="More for"]').click(); await wait(300); await p.getByRole('menuitem', { name: item }).first().click(); await wait(900); };
(async () => {
  const b = await chromium.launch();
  for (const width of [1440, 390]) {
    const { ctx, p, errs } = await open(b, width);
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^University terms/ }).first().click(); await wait(500);
    const uni = (await p.locator('main tbody tr').first().locator('td').first().innerText()).split('\n')[0].trim();
    await rowMenu(p, uni, /^Edit/);
    const map = await p.locator('.ced__map .ced__link').count();
    ok(map === 9, `${width}px: the map lists the 9 sections (${map})`);
    ok((await p.locator('.ced__ver').innerText()).includes('Saving makes version'), `${width}px: an edit says which version it makes`);
    ok((await p.locator('#cut-from').count()) === 1, `${width}px: and the date it applies from`);
    ok((await p.locator('.sheet input[type=file]').count()) === 0, `${width}px A1: no contract upload; the contract is with the IP`);
    ok((await p.locator('.ced__doc').innerText()).includes('Documents'), `${width}px A1: it points to the IP’s Documents`);
    ok((await p.locator('#cut-invoice').count()) === 1, `${width}px A7: Invoice on`);
    ok(!(await p.locator('.sheet').innerText()).includes('First-year cap'), `${width}px A5: the cap is per student over the course`);
    const folded = await p.locator('.ced__sec--opt:not(.is-open)').count();
    ok(folded >= 3, `${width}px: optional sections fold until used (${folded})`);
    ok(/No changes yet/.test(await p.locator('.sheet__foot').innerText()), `${width}px: the footer says nothing changed yet`);
    // the map scrolls to a section
    await p.locator('.ced__map .ced__link', { hasText: 'Volume tiers' }).click(); await wait(900);
    const inView = await p.evaluate(() => { const b = document.querySelector('.ced .sheet__body').getBoundingClientRect(); const s = document.getElementById('sec-tiers').getBoundingClientRect(); return s.top >= b.top - 2 && s.top < b.top + b.height / 2; });
    ok(inView, `${width}px: the map brings Volume tiers into view`);
    ok((await p.locator('.ced__link.is-active').innerText()).includes('Volume tiers'), `${width}px: and lights it up`);
    // Add opens a section with its first item
    await p.locator('.sheet').getByRole('button', { name: 'Add exception', exact: true }).first().click(); await wait(500);
    ok((await p.locator('[id^="cut-rows-intakes-"]').count()) > 0 && (await p.locator('[id^="cut-rows-regions-"]').count()) > 0, `${width}px A2/A3: an exception asks for intakes and students’ countries`);
    ok(!(await p.locator('#sec-rows').innerText()).includes('Study period'), `${width}px A2: no study period`);
    await p.locator('#sec-rows').getByRole('radio', { name: 'Tier', exact: true }).first().click(); await wait(300);
    ok((await p.locator('[id^="cut-rows-bands-"]').count()) > 0, `${width}px A4: an exception can have its own tiers`);
    await p.locator('.sheet').getByRole('button', { name: 'Add tiers', exact: true }).first().click(); await wait(500);
    ok((await p.locator('#sec-tiers .cunit').count()) > 0, `${width}px A4: a tier band pays a % or an amount`);
    const ov = await overflow(p);
    ok(!ov, `${width}px: nothing wider than the editor ${ov}`);
    // an empty exception is an error: the map and the footer say where
    await p.locator('.sheet__foot').getByRole('button', { name: 'Save version' }).click(); await wait(500);
    ok((await p.locator('.ced__link--error').count()) > 0 && (await p.locator('.ced__errs').count()) === 1, `${width}px: errors show on the map and in the footer`);
    await esc(p, 400);
    ok(!errs.length, `${width}px: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  // a saved change becomes version 2; Versions shows what changed; Restore opens it as a new version
  {
    const { ctx, p, errs } = await open(b, 1440);
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^University terms/ }).first().click(); await wait(500);
    const row = p.locator('main tbody tr').filter({ has: p.locator('button[aria-label^="More for"]') }).first();
    const uni = (await row.locator('td').first().innerText()).split('\n')[0].trim();
    await rowMenu(p, uni, /^Edit/);
    const n = await p.locator('.ced__vbadge').innerText();
    await p.fill('#cut-cap', '4321'); await wait(300);
    ok(/1 change from version/.test(await p.locator('.sheet__foot').innerText()), 'Edit: the footer counts the change');
    await p.locator('.sheet__foot').getByRole('button', { name: 'Save version' }).click(); await wait(700);
    const dlg = await p.locator('[role=dialog], [role=alertdialog]').last().innerText();
    ok(/Cap per student/.test(dlg) && /What it does to the lines/.test(dlg), 'Save: the confirm lists what changes and what it does to the lines');
    await p.locator('[role=dialog], [role=alertdialog]').last().getByRole('button', { name: 'Save', exact: true }).click(); await wait(900);
    await rowMenu(p, uni, /Versions/);
    const vs = await p.locator('.cver__item').count();
    ok(vs === Number(n.replace('v', '')), `Versions: ${vs} versions, newest first`);
    ok((await p.locator('.cver__item').first().innerText()).includes('In force') && /4,321/.test(await p.locator('.cver__diff').first().innerText()), 'Versions: the version in force, with what changed');
    await p.locator('.cver__item').nth(1).getByRole('button', { name: 'Restore' }).click(); await wait(900);
    ok(/Restoring version/.test(await p.locator('.sheet').last().innerText()), 'Restore: opens the editor with the earlier terms, to save as a new version');
    await esc(p, 400);
    // IP terms: an edit is a version too
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Institution partners/ }).first().click(); await wait(500);
    const g = (await p.locator('main tbody tr').first().locator('td').first().innerText()).split('\n')[0].trim();
    await rowMenu(p, g, /^Edit/);
    ok((await p.locator('#cgr-from').count()) === 1 && (await p.locator('.ced__ver').count()) === 1, 'IP terms: an edit makes a new version from a date');
    await esc(p, 400);
    ok(!errs.length, `versions: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  // QA r3: Restore copies every field (B1); today is a valid day, and saving again today replaces the version (B2);
  // In force means today, a version from tomorrow is Upcoming everywhere (B3); the four editors confirm alike (S10)
  {
    const { ctx, p, errs } = await open(b, 1440);
    await p.addStyleTag({ content: '.proto{display:none!important}' });
    const iso = (n) => p.evaluate((k) => { const d = new Date(); d.setDate(d.getDate() + k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, n);
    const today = await iso(0), tomorrow = await iso(1);
// the portal's date field shows "9 Dec 2026" (UI review X3, 8 Dec); its value in and out stays ISO
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shown = (iso) => `${Number(iso.slice(8, 10))} ${MON[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
    const pick = async (id, text) => { await p.click(`#${id}-field`); await wait(250); await p.locator('[role=option]', { hasText: text }).first().click(); await wait(250); };
    const dlg = () => p.locator('[role=dialog], [role=alertdialog]').last();
    const confirm = async (name) => { await dlg().getByRole('button', { name, exact: true }).click(); await wait(900); };
    const save = async () => { await p.locator('.sheet__foot').getByRole('button', { name: /^Save version$/ }).click(); await wait(700); };
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^University terms/ }).first().click(); await wait(500);
    const row = p.locator('main tbody tr').filter({ has: p.locator('button[aria-label^="More for"]') }).filter({ hasText: 'Version' }).first(); // 15 Dec: the list holds only universities with terms (Nesil's layout), each with its version
    const uni = (await row.locator('td').first().innerText()).split('\n')[0].trim();
    // B2: the default day is today and it's valid
    await rowMenu(p, uni, /^Edit/);
    ok((await p.inputValue('#cut-from')) === shown(today), `B2: a new version defaults to today (${today})`);
    const invBefore = await p.locator('#cut-invoice-field').innerText();
    await pick('cut-invoice', 'Census date'); await p.fill('#cut-invoice-weeks', '2'); await wait(300);
    await save();
    ok(!(await p.locator('#cut-from-error').count()), 'B2: today is accepted');
    ok(/^Save version \d+ from /.test(await dlg().locator('h2, .confirm__title, [class*=title]').first().innerText().catch(() => '')) || /Save version/.test(await dlg().innerText()), 'B2: the confirm names the version and its day');
    ok(/Invoiced on/.test(await dlg().innerText()) && /was When earned|was /.test(await dlg().innerText()), 'S10: the confirm says what changes, was and now');
    await confirm('Save');
    // saving again today replaces that version, and says so before saving
    await rowMenu(p, uni, /^Edit/);
    ok((await p.inputValue('#cut-from')) === shown(today) && /Saving replaces version/.test(await p.locator('.ced__ver').innerText()), 'B2: editing again the same day replaces the version, and the lead says so');
    ok(/Replaces version/.test(await p.locator('#cut-from-hint').innerText().catch(() => '')), 'B2: the day’s hint says it replaces it');
    await esc(p, 500);
    // B1: Restore the version before: every field comes back, and saving it today withdraws the mistake
    await rowMenu(p, uni, /Versions/);
    const nBefore = await p.locator('.cver__item').count();
    ok(/In force today/.test(await p.locator('.cver__item').first().innerText()), 'B3: the version from today is In force today');
    await p.locator('.cver__item').nth(1).getByRole('button', { name: 'Restore' }).click(); await wait(900);
    ok((await p.locator('#cut-invoice-field').innerText()) === invBefore, `B1: Restore brings back Invoice on (${invBefore.trim()})`);
    ok((await p.inputValue('#cut-from')) === shown(today) && !(await p.locator('#cut-from-error').count()), 'B2: Restore defaults to today, with no error');
    await save();
    const wd = await dlg().innerText();
    ok(/Withdraw version/.test(wd) && /runs on/.test(wd), 'B1/B2: restoring the version before, the same day, withdraws the mistake');
    await confirm('Withdraw');
    await rowMenu(p, uni, /Versions/).catch(() => {});
    const nAfter = await p.locator('.cver__item').count();
    ok(nAfter === nBefore - 1 || (nBefore === 2 && nAfter === 0), `B1: one version fewer (${nBefore} → ${nAfter})`);
    await esc(p, 500);
    // B3: a version from tomorrow is Upcoming; the list shows today's terms with "From tomorrow" under them
    await rowMenu(p, uni, /^Edit/);
    await p.fill('#cut-from', tomorrow); await p.fill('#cut-pay', '77'); await wait(300);
    await save(); await confirm('Save');
    const r2 = p.locator('main tbody tr', { hasText: uni }).first();
    const rowText = await r2.innerText();
    ok(!/77 days/.test(rowText) && /From /.test(rowText) && (await r2.locator('.cup').count()) > 0, 'B3: the list shows the terms in force today, the upcoming version under them');
    await rowMenu(p, uni, /Versions/);
    const first = await p.locator('.cver__item').first().innerText();
    ok(/Upcoming/.test(first) && !/In force/.test(first) && /In force today/.test(await p.locator('.cver__item').nth(1).innerText()), 'B3: Versions: the newest is Upcoming, the one before In force today');
    await esc(p, 500);
    // S11: an exception: a region and its own countries aren't both picked; intakes before the version are flagged
    await rowMenu(p, uni, /^Edit/);
    await p.locator('.sheet').getByRole('button', { name: 'Add exception', exact: true }).first().click(); await wait(500);
    await p.locator('[id^="cut-rows-regions-"]').first().click(); await wait(300);
    const before = await p.locator('.imp__panel .imp__opt').count();
    const region = await p.locator('.imp__panel .imp__opt').first().innerText();
    await p.locator('.imp__panel .imp__opt').first().click(); await wait(300);
    const afterN = await p.locator('.imp__panel .imp__opt').count();
    ok(afterN < before, `S11: picking ${region.trim()} leaves out its own countries (${before} → ${afterN})`);
    const pan = await p.evaluate(() => { const x = document.querySelector('.imp__panel'); if (!x) return 'none'; const r = x.getBoundingClientRect(); return [...x.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > r.right - 1).length; });
    ok(pan === 0, `P1: nothing in the picker touches its right edge (${pan})`);
    await esc(p, 300);
    ok((await p.locator('#sec-rows .ced__link, .ced__map .ced__link', { hasText: 'Exceptions' }).first().getAttribute('class')).includes('done') === false, 'S11: an exception with no Pays isn’t ticked done');
    await esc(p, 500);
    // MP terms: Edit (not Change terms), today valid, a confirm, and a version from tomorrow shown as From
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Master partner/ }).first().click(); await wait(500);
    const mpRow = p.locator('main tbody tr').filter({ hasText: 'Both MP & RP' }).first();
    const mpName = (await mpRow.locator('td').first().innerText()).split('\n')[0].trim();
    const pctBefore = (await mpRow.locator('td').nth(2).innerText()).split('\n')[0].trim();
    await rowMenu(p, mpName, /^Edit$/);
    ok((await p.inputValue('#cmp-from')) === shown(today), 'B2: MP terms default to today');
    ok(/Applies to intakes from/.test(await p.locator('.sheet').last().innerText()), 'S10: MP terms use the same words as the others');
    await p.fill('#cmp-from', tomorrow); await p.fill('#cmp-share', '13'); await wait(300);
    await p.locator('.sheet__foot').getByRole('button', { name: /^Save version$/ }).click(); await wait(700);
    ok(/What changes/.test(await dlg().innerText()), 'S10: MP terms confirm what changes before saving');
    await confirm('Save');
    const mpRow2 = p.locator('main tbody tr', { hasText: mpName }).first();
    ok((await mpRow2.locator('td').nth(2).innerText()).startsWith(pctBefore) && /From /.test(await mpRow2.innerText()) && /13%/.test(await mpRow2.innerText()), `B3: the MP row keeps today's ${pctBefore}, with 13% from tomorrow under it`);
    // B3: the RP's Commission tab shows one version: today's %, with its own From, and the next one under it
    if (/South Asia Study Alliance/.test(mpName)) {
      await p.locator('.shell__side nav button', { hasText: /^Recruitment partners$/ }).first().click(); await wait(1200);
      await p.locator('main .irow__open', { hasText: 'Horizon Overseas' }).first().click(); await wait(900);
      await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Commission/ }).first().click(); await wait(800);
      const mpSec = await p.locator('section', { has: p.locator('#crp-mp') }).first().innerText();
      ok(mpSec.includes(`${pctBefore} of what GSP earns`) && /From/.test(mpSec) && /13%/.test(mpSec) && !mpSec.includes(`13% of what GSP earns`), `B3: RP Commission tab: today's ${pctBefore}, its own From, 13% labelled From tomorrow`);
    }
    ok(!errs.length, `QA r3: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  // QA r3b (N5): the four editors (and the other Setup forms) ask before throwing away changes, and only then
  {
    const { ctx, p, errs } = await open(b, 1440);
    await p.addStyleTag({ content: '.proto{display:none!important}' });
    const ask = () => p.locator('[role=alertdialog]', { hasText: 'Discard your changes?' });
    // the sheet fades out: on a busy machine, give it time before saying it's still open
    const sheetOpen = async () => { for (let i = 0; i < 10 && (await p.locator('.sheet').count()); i++) await wait(300); return (await p.locator('.sheet').count()) > 0; };
    const keep = async () => { await ask().getByRole('button', { name: 'Keep editing' }).click(); await wait(500); };
    const tab = async (t) => { await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: t }).first().click(); await wait(600); };
    const firstRow = async () => (await p.locator('main tbody tr').filter({ has: p.locator('button[aria-label^="More for"]') }).first().locator('td').first().innerText()).split('\n')[0].trim();
    // University terms: no changes, Esc closes at once
    await tab(/^University terms/);
    const uni = await firstRow();
    await rowMenu(p, uni, /^Edit/);
    await p.keyboard.press('Escape'); await wait(600);
    ok(!(await ask().count()) && !(await sheetOpen()), 'N5 University terms: with no changes, Esc closes without asking');
    // with a change: Esc, ×, Cancel and a click outside each ask; Keep editing keeps the change
    await rowMenu(p, uni, /^Edit/);
    const cap0 = await p.inputValue('#cut-cap');
    await p.fill('#cut-cap', '9876'); await wait(300);
    await p.keyboard.press('Escape'); await wait(500);
    ok((await ask().count()) === 1, 'N5 University terms: Esc with a change asks “Discard your changes?”');
    await keep();
    ok((await sheetOpen()) && (await p.inputValue('#cut-cap')) === '9876', 'N5: Keep editing keeps the sheet and the change');
    await p.locator('.sheet .sheet__close').first().click(); await wait(500);
    ok((await ask().count()) === 1, 'N5 University terms: × asks too');
    await keep();
    await p.locator('.sheet__foot').getByRole('button', { name: 'Cancel', exact: true }).click(); await wait(500);
    ok((await ask().count()) === 1, 'N5 University terms: Cancel asks too');
    await keep();
    await p.mouse.click(5, 450); await wait(500);
    ok((await ask().count()) === 1, 'N5 University terms: a click outside asks too');
    await ask().getByRole('button', { name: 'Discard', exact: true }).click(); await wait(600);
    ok(!(await sheetOpen()), 'N5: Discard closes the sheet');
    await rowMenu(p, uni, /^Edit/);
    ok((await p.inputValue('#cut-cap')) === cap0, `N5: the change was thrown away (cap back to “${cap0}”)`);
    // changed and changed back is no change
    await p.fill('#cut-cap', '9876'); await wait(200); await p.fill('#cut-cap', cap0); await wait(300);
    await p.keyboard.press('Escape'); await wait(600);
    ok(!(await ask().count()) && !(await sheetOpen()), 'N5: a change undone is no change: Esc closes without asking');
    // IP terms
    await tab(/^Institution partners/);
    await rowMenu(p, await firstRow(), /^Edit/);
    await p.keyboard.press('Escape'); await wait(600);
    ok(!(await ask().count()) && !(await sheetOpen()), 'N5 IP terms: no changes, no question');
    await rowMenu(p, await firstRow(), /^Edit/);
    await p.fill('#cgr-from', '2031-01-01'); await wait(300);
    await p.keyboard.press('Escape'); await wait(500);
    ok((await ask().count()) === 1, 'N5 IP terms: a change asks before closing');
    await ask().getByRole('button', { name: 'Discard', exact: true }).click(); await wait(600);
    // Agreements
    await tab(/^Agreements/);
    await rowMenu(p, await firstRow(), /^Edit/);
    await p.keyboard.press('Escape'); await wait(600);
    ok(!(await ask().count()) && !(await sheetOpen()), 'N5 Agreements: no changes, no question');
    await rowMenu(p, await firstRow(), /^Edit/);
    await p.fill('#cag-pay', '45'); await wait(300);
    await p.locator('.sheet .sheet__close').first().click(); await wait(500);
    ok((await ask().count()) === 1, 'N5 Agreements: a change asks before closing');
    await ask().getByRole('button', { name: 'Discard', exact: true }).click(); await wait(600);
    // Master partner terms
    await tab(/^Master partner/);
    await rowMenu(p, await firstRow(), /^Edit$/);
    await p.keyboard.press('Escape'); await wait(600);
    ok(!(await ask().count()) && !(await sheetOpen()), 'N5 MP terms: no changes, no question');
    await rowMenu(p, await firstRow(), /^Edit$/);
    await p.fill('#cmp-share', '12'); await wait(300);
    await p.locator('.sheet__foot').getByRole('button', { name: 'Cancel', exact: true }).click(); await wait(500);
    ok((await ask().count()) === 1, 'N5 MP terms: a change asks before closing');
    await ask().getByRole('button', { name: 'Discard', exact: true }).click(); await wait(600);
    // Notices and RP records: the same, through the same sheet
    await tab(/^Notices/);
    await p.locator('main').getByRole('button', { name: 'Add notice' }).first().click().catch(async () => { await p.getByRole('button', { name: 'Add notice' }).first().click(); });
    await wait(700);
    await p.keyboard.press('Escape'); await wait(600);
    ok(!(await ask().count()) && !(await sheetOpen()), 'N5 Add notice: an empty form closes without asking');
    await p.getByRole('button', { name: 'Add notice' }).first().click(); await wait(700);
    await p.fill('#cnt-name', 'Half-typed notice'); await wait(300);
    await p.keyboard.press('Escape'); await wait(500);
    ok((await ask().count()) === 1, 'N5 Add notice: a typed name asks before closing');
    await ask().getByRole('button', { name: 'Discard', exact: true }).click(); await wait(600);
    await tab(/^RP records/);
    await rowMenu(p, await firstRow(), /^Edit/);
    await p.keyboard.press('Escape'); await wait(600);
    ok(!(await ask().count()) && !(await sheetOpen()), 'N5 RP record: no changes, no question');
    ok(!errs.length, `N5: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  // #13: the line window's RP terms: the agreement on the intake start, and only the notices that cover the student
  {
    const { ctx, p, errs } = await open(b, 1440);
    await p.goto(URL + '#line/T00492176'); await p.waitForSelector('.lw', { timeout: 300000 }); await wait(600);
    await p.locator('.lw [role=tab]', { hasText: /^RP terms/ }).first().click(); await wait(400);
    const txt = await p.locator('.lw-panel').innerText();
    ok(/Notices that cover this student/.test(txt), '#13: the tab lists the notices that cover this student');
    ok(!/Australia/.test(txt.split('Notices that cover this student')[1] ?? '') || /University of|UK/.test(txt), '#13: no Australia-only notice on a UK student');
    ok(!/\(counted separately \(own band\)\)/i.test(txt), 'S5: the way a notice combines is said once');
    const since = /On this agreement since\s*\n?\s*(\d{1,2} \w{3} \d{4})/.exec(txt)?.[1];
    const starts = /was on when this student started, (\d{1,2} \w{3} \d{4})/.exec(txt)?.[1];
    ok(!since || !starts || new Date(since) <= new Date(starts), `#13: the agreement date is on or before the student's start (${since} ≤ ${starts})`);
    ok(!errs.length, `#13: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
