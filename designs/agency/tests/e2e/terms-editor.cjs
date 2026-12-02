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
  return { ctx, p, errs };
}
const overflow = (p) => p.evaluate(() => { const s = document.querySelector('.sheet'); if (!s) return 'no sheet'; const r = s.getBoundingClientRect(); return [...s.querySelectorAll('*')].filter((e) => { if (e.closest('.ced__map')) return false; const q = e.getBoundingClientRect(); return q.width > 0 && q.right > r.right + 1; }).slice(0, 3).map((e) => e.tagName + '.' + (e.className.baseVal ?? e.className)).join(' | '); });
const rowMenu = async (p, name, item) => { const row = p.locator('main tbody tr', { hasText: name }).first(); await row.locator('button[aria-label^="More for"]').click(); await wait(300); await p.getByRole('menuitem', { name: item }).first().click(); await wait(900); };
(async () => {
  const b = await chromium.launch();
  for (const width of [1440, 390]) {
    const { ctx, p, errs } = await open(b, width);
    await p.locator('main [role=tab]', { hasText: /^University terms/ }).first().click(); await wait(500);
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
    await p.locator('#sec-rows').getByRole('radio', { name: 'Its own tiers' }).first().click(); await wait(300);
    ok((await p.locator('[id^="cut-rows-bands-"]').count()) > 0, `${width}px A4: an exception can have its own tiers`);
    await p.locator('.sheet').getByRole('button', { name: 'Add tiers', exact: true }).first().click(); await wait(500);
    ok((await p.locator('#sec-tiers .cunit').count()) > 0, `${width}px A4: a tier band pays a % or an amount`);
    const ov = await overflow(p);
    ok(!ov, `${width}px: nothing wider than the editor ${ov}`);
    // an empty exception is an error: the map and the footer say where
    await p.locator('.sheet__foot').getByRole('button', { name: 'Save version' }).click(); await wait(500);
    ok((await p.locator('.ced__link--error').count()) > 0 && (await p.locator('.ced__errs').count()) === 1, `${width}px: errors show on the map and in the footer`);
    await p.keyboard.press('Escape'); await wait(400);
    ok(!errs.length, `${width}px: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  // a saved change becomes version 2; Versions shows what changed; Restore opens it as a new version
  {
    const { ctx, p, errs } = await open(b, 1440);
    await p.locator('main [role=tab]', { hasText: /^University terms/ }).first().click(); await wait(500);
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
    await p.keyboard.press('Escape'); await wait(400);
    // IP terms: an edit is a version too
    await p.locator('main [role=tab]', { hasText: /^Institution partners/ }).first().click(); await wait(500);
    const g = (await p.locator('main tbody tr').first().locator('td').first().innerText()).split('\n')[0].trim();
    await rowMenu(p, g, /^Edit/);
    ok((await p.locator('#cgr-from').count()) === 1 && (await p.locator('.ced__ver').count()) === 1, 'IP terms: an edit makes a new version from a date');
    await p.keyboard.press('Escape'); await wait(400);
    ok(!errs.length, `versions: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
