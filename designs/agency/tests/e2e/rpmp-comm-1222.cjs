// Jovial, 22 Dec (R910–R915): the Commission tab on an RP record and on a Master Partner record, as GSP · Finance. Each
// reads Finance › Setup: the RP's agreement (with its version) and notices; the MP's terms. Each has a Documents list:
// the RP's signed agreement, its agreement document and every notice's document; the MP terms document; each row with
// Preview (which opens) and Download, and "No document yet." where a record has none. Desktop; no page errors.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.setDefaultTimeout(30000);
  await p.goto(URL + '#home'); await p.waitForSelector('.shell__side nav button', { state: 'visible', timeout: 240000 }); await wait(1000);
  const go = async (label) => {
    const direct = p.locator('.shell__side nav button', { hasText: new RegExp(`^${label}$`) });
    if (await direct.count()) await direct.first().click();
    else { await p.locator('.shell__side .pnav__group', { hasText: 'Partners' }).first().click(); await wait(300); await p.locator('.pfly__item', { hasText: new RegExp(`^${label}$`) }).first().click(); }
    await p.locator('main h1', { hasText: new RegExp(`^${label}$`) }).first().waitFor({ timeout: 120000 }); await wait(400);
  };
  const commTab = async () => { await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Commission/ }).first().click(); await wait(700); };
  const previewOpens = async (sel, what) => {
    const row = p.locator(`${sel} .ced__agrdoc`).filter({ has: p.locator('button[title=Preview]') }).first();
    const file = (await row.locator('.ced__agrdocn').innerText()).trim();
    ok((await row.locator('button[title=Download]').count()) === 1, `${what}: ${file} has Download`);
    await row.locator('button[title=Preview]').click(); await wait(500);
    const sheet = p.locator('.dprev').last();
    ok((await sheet.count()) === 1 && (await sheet.innerText()).includes(file), `${what}: Preview opens ${file}`);
    await p.keyboard.press('Escape'); await wait(400);
  };

  // the RP record
  await go('Recruitment partners');
  await p.locator('main .irow__open', { hasText: 'Horizon Overseas' }).first().click(); await wait(900);
  await commTab();
  const rp = await p.locator('main').innerText();
  ok(/Agreement/.test(rp) && !/Version \d+ of \d+/.test(rp) && /Pay within/.test(rp) && /Share of GSP’s commission/.test(rp), 'RP › Commission: the agreement’s terms, no version (R753)');
  ok(/Notices/.test(rp), 'RP › Commission: the notices');
  const rpDocs = await p.locator('section[aria-labelledby=crp-docs]').innerText().catch(() => '');
  ok(/Signed agreement/.test(rpDocs) && /Standard agreement 2026, version \d/.test(rpDocs), `RP › Commission › Documents: the signed agreement and the agreement document`);
  const notices = await p.locator('section[aria-labelledby=crp-notices] .rpc-notices > li').count();
  const noticeRows = await p.locator('section[aria-labelledby=crp-docs] .ced__agrdoc', { hasText: 'Notice:' }).count();
  ok(noticeRows === notices && notices > 0, `RP › Commission › Documents: one row per notice (${noticeRows} of ${notices})`);
  ok((await p.locator('section[aria-labelledby=crp-docs] .ced__agrdoc').filter({ has: p.locator('button[title=Preview]') }).count()) >= 2, 'RP › Commission › Documents: rows with Preview');
  await previewOpens('section[aria-labelledby=crp-docs]', 'RP › Commission');
  ok(!/tabular-nums/.test(await p.evaluate(() => getComputedStyle(document.querySelector('section[aria-labelledby=crp-docs] .num') || document.body).fontVariantNumeric)), 'RP documents: no tabular figures');

  // the Master Partner records: one with an MP terms document, one without
  await go('Master Partners');
  await p.locator('main .irow__open, main tbody tr', { hasText: 'Himalaya Partner Network' }).first().click(); await wait(900);
  await commTab();
  const mp = await p.locator('main').innerText();
  ok(/Commission terms/.test(mp) && /Share of what GSP earns/.test(mp) && /Version \d+ of \d+/.test(mp) && /Pay within/.test(mp) && /RPs under it/.test(mp), 'MP › Commission: its MP terms, with version and Pay within');
  const mpDocs = await p.locator('section[aria-labelledby=omp-docs]').innerText().catch(() => '');
  ok(/MP terms, version \d/.test(mpDocs) && /\.pdf/.test(mpDocs), 'MP › Commission › Documents: the MP terms document');
  await previewOpens('section[aria-labelledby=omp-docs]', 'MP › Commission');
  await go('Master Partners');
  await p.locator('main .irow__open, main tbody tr', { hasText: 'South Asia Study Alliance' }).first().click(); await wait(900);
  await commTab();
  const mp2 = await p.locator('section[aria-labelledby=omp-docs]').innerText().catch(() => '');
  ok(/No document yet\./.test(mp2) && (await p.locator('section[aria-labelledby=omp-docs] button[title=Preview]').count()) === 0, 'MP without a document: "No document yet." and no Preview');

  ok(!errs.length, `no page errors ${errs.join(' | ')}`);
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
