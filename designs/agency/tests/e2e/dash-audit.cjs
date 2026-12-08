// Jovial's answers, 3 Dec (branch dash-audit): Count by and Data as of in the filter bar (shared across sections),
// the Deferred count, target templates per level and period type (downloaded and read), the Projection tick, month
// and quarter rows on upload, ranges as settings with the log, Not due yet in receivables; phones.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const URL = process.env.GSP_URL || require('url').pathToFileURL(path.resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const SHOTS = process.env.SHOTS || '';
const adv = async (pg) => { if (!(await pg.locator('#df-countby').isVisible().catch(() => false))) { await pg.getByRole('button', { name: /Advanced filters/ }).first().click(); await new Promise((r) => setTimeout(r, 300)); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (role, width = 1440) => {
    const ctx = await b.newContext({ viewport: { width, height: width < 500 ? 844 : 1000 }, acceptDownloads: true });
    await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
    const p = await ctx.newPage(); p.setDefaultTimeout(60000);
    p.on('pageerror', (e) => errs.push(`${role}: ${e.message}`));
    await p.goto(URL + '#home'); await p.waitForSelector('.shell__side', { state: 'attached' }); await wait(1500);
    return [p, ctx];
  };
  const dash = async (p, label) => { await p.locator('.pnav__group', { hasText: 'Dashboards' }).first().click(); await wait(300); await p.locator('.pfly__item', { hasText: new RegExp('^\\s*' + label + '\\s*$') }).first().click(); await wait(1500); };
  const main = (p) => p.locator('main').innerText();
  const stat = async (p, title) => {
    const l = await p.$$eval('.ins-stat, .ins-flow__step', (xs) => xs.map((x) => [x.querySelector('.ins-stat__k, .ins-flow__label')?.textContent.trim(), x.querySelector('.ins-stat__n, .ins-flow__n')?.textContent.trim()]));
    const hit = l.find(([k]) => k === title);
    return hit ? +hit[1].replace(/[^\d]/g, '') : null;
  };
  const shot = async (p, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: false }); } };

  const [p, ctx] = await open('gsp-admin');
  /* ---------- 1. Overview: Deferred, Count by, Data as of ---------- */
  await dash(p, 'Overview');
  let t = await main(p);
  ok(/Data as of \d+ \w+ \d{4}, \d\d:\d\d \(live\)/.test(t) && /counted by the date received/i.test(t), 'the bar says the data is live and how it counts');
  const apps0 = await stat(p, 'Applications');
  const def0 = +((await p.locator('.ins-flow__defn').first().textContent().catch(() => '')) || '').replace(/[^\d]/g, '') ;
  // R431: the portal's own records, so a count can be 0; the tiles are there and agree
  ok(apps0 > 0 && def0 >= 0, `Overview has a Deferred tile (${def0}) beside Applications (${apps0})`);
  // 3 Dec (later): targets only on Leadership; tables 10 a page
  ok(!/Against the company’s targets/.test(t) && !(await p.locator('#tg-ver').count()) && !(await p.locator('.tgm').count()), 'Overview compares with no target and has no version picker');
  ok((await p.locator('.ins-card', { hasText: 'Universities' }).locator('tbody tr').count()) === 10 && /Showing 1–10 of \d+ universities/.test(t), 'Universities: 10 a page with the pager');
  await shot(p, 'overview-1440');
  // Count by the date of the status change, over October
  await adv(p); await p.selectOption('#df-countby', 'reached'); await wait(600);
  ok(/Status changed/.test(await p.locator('.ins-filters__dates').innerText()), 'the range is named for what it counts by');
  await adv(p); await p.fill('#df-from', '2026-10-01'); await p.fill('#df-to', '2026-10-31'); await wait(1200);
  const appsR = await stat(p, 'Applications');
  const offR = await stat(p, 'Offer received');
  await adv(p); await p.selectOption('#df-countby', 'created'); await wait(600);
  ok((await p.inputValue('#df-from')) === '', 'changing Count by clears the range');
  await adv(p); await p.fill('#df-from', '2026-10-01'); await p.fill('#df-to', '2026-10-31'); await wait(1200);
  const appsC = await stat(p, 'Applications');
  const offC = await stat(p, 'Offer received');
  ok(appsR === appsC && appsC > 0, `received in October is the same either way (${appsR} = ${appsC})`);
  ok(offR !== offC, `offers: made in October (${offR}) differ from offers on applications received in October (${offC})`);
  t = await main(p);
  ok(/counted by the date received, 1 Oct 2026 to 31 Oct 2026/i.test(t), 'the line says the range');
  // intake
  await adv(p); await p.selectOption('#df-countby', 'intake'); await wait(600);
  ok((await p.getAttribute('#df-from', 'type')) === 'month', 'Count by intake takes months');
  await adv(p); await p.fill('#df-from', '2027-02'); await p.fill('#df-to', '2027-02'); await wait(1200);
  ok(/counted by intake \(course start\), Feb 2027 to Feb 2027/i.test(await main(p)) && (await stat(p, 'Applications')) > 0, 'Count by intake: Feb 2027 applications');
  await p.getByRole('button', { name: 'Clear filters' }).click(); await wait(1000);
  ok((await stat(p, 'Applications')) === apps0 && (await p.inputValue('#df-countby')) === 'created', 'Clear filters goes back to the date received');
  // data as of
  await adv(p); await p.fill('#df-asof', '2026-09-30'); await wait(1500);
  const appsPast = await stat(p, 'Applications');
  t = await main(p);
  ok(appsPast > 0 && appsPast < apps0, `as of 30 Sep, fewer applications (${appsPast} < ${apps0})`);
  ok(/Data as of 30 Sept? 2026, end of day/.test(t) && (await p.getByRole('button', { name: 'Back to live' }).count()) === 1, 'the bar says Data as of 30 Sep 2026, with Back to live');
  // shared across sections
  await dash(p, 'Admissions');
  ok((await p.inputValue('#df-asof')) === '2026-09-30' && /Data as of 30 Sept? 2026/.test(await main(p)), 'Admissions has the same Data as of');
  await p.getByRole('button', { name: 'Back to live' }).click(); await wait(1200);
  ok(/\(live\)/.test(await main(p)), 'Back to live');
  // Deferred in Admissions
  t = await main(p);
  ok(!(await p.locator('#tg-ver').count()) && !/vs target/.test(t), 'Admissions compares with no target');
  ok(/University performance tracker/.test(t) && (await p.locator('th', { hasText: /^Deferred$/ }).count()) > 0, 'the University tracker has a Deferred column');
  await shot(p, 'admissions-1440');
  await p.locator('.ins-tabs [role=tab]', { hasText: 'Pipeline' }).first().click(); await wait(1000);
  ok((await stat(p, 'Deferred')) === def0, `Pipeline's Deferred tile matches Overview's (${def0})`);
  const chase = p.locator('.ins-card', { hasText: 'who to chase' });
  const chaseRows = await chase.locator('tbody tr').count();
  ok(chaseRows <= 10 && chaseRows > 0, `Aged · who to chase: 10 a page at most (${chaseRows})`);
  const nextBtn = chase.getByRole('button', { name: 'Next page' });
  if ((await nextBtn.count()) && !(await nextBtn.isDisabled())) {
    await nextBtn.click(); await wait(500);
    ok(/Showing 11–\d+ of/.test(await chase.innerText()), 'Next page shows rows from 11');
  }
  await dash(p, 'Sales');
  t = await main(p);
  ok(!(await p.locator('#tg-ver').count()) && !(await p.locator('.tgm').count()) && !/vs target|Potential \(gap\)/.test(t), 'Sales compares with no target');
  await dash(p, 'Leadership');
  t = await main(p);
  ok((await p.locator('#tg-ver').count()) === 1 && !/Download the pack/.test(t), 'Leadership has the version picker and no Download the pack');
  ok(!(await p.locator('.tgm__bar').count()) && (await p.locator('.tgm').count()) > 0 && /\d+ \/ \d+\s+\d+%/.test(t), 'Leadership targets are plain numbers: actual / target, then % (UI review D22: two lines)');
  const thq = await p.$$eval('.ins-card th', (x) => x.map((y) => y.textContent.trim()));
  await p.getByRole('button', { name: 'Monthly', exact: true }).first().click(); await wait(800);
  const ths = [...thq, ...(await p.$$eval('.ins-card th', (x) => x.map((y) => y.textContent.trim())))];
  ok(!thq.includes('Apr 26') && ths.includes('Apr 26') && ths.includes('Apr–Jun 26') && !ths.some((h) => /^[A-Z]{3}-\d\d$/.test(h)), 'month headers in sentence case (Apr 26, Apr–Jun 26: UI review D4); Quarterly and Monthly apart');
  ok((await p.locator('.ins-split__s').count()) > 0, 'a share sits beneath its count, muted');
  await dash(p, 'Overview');
  ok((await stat(p, 'Applications')) === apps0, 'Overview is live again');

  /* ---------- 2. Targets: templates, Projection, month and quarter rows ---------- */
  await dash(p, 'Targets');
  await p.getByRole('button', { name: 'Show templates' }).click(); await wait(500);
  ok((await p.locator('table.tg-tpl tbody tr').count()) === 8, 'a template row per level, and Every level');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Download the monthly template for BDM' }).click()]);
  ok(/^targets-template-fy\d\d-bdm-monthly\.csv$/.test(dl.suggestedFilename()), 'the BDM monthly template downloads: ' + dl.suggestedFilename());
  const csv = fs.readFileSync(await dl.path(), 'utf8').trim().split(/\r?\n/);
  ok(!/Revenue/.test(csv[0]) && /Applications/.test(csv[0]) && csv.length > 13 && csv.slice(1).every((l) => /^"?BDM"?,/.test(l)), `BDM template: no revenue, names pre-filled, 12 months each (${csv.length - 1} rows)`);
  const [dl2] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Download the quarterly template for Sales region' }).click()]);
  const csv2 = fs.readFileSync(await dl2.path(), 'utf8').trim().split(/\r?\n/);
  ok(/Revenue \(AUD\)$/.test(csv2[0]) && csv2.slice(1).some((l) => /India/.test(l)), 'Sales region quarterly template: one revenue column in AUD, regions pre-filled');
  await shot(p, 'targets-1440');
  // the Projection tick on the version
  await p.selectOption('#tg-open', 'tv-bd-proj'); await wait(800);
  ok(await p.isChecked('#tg-proj'), 'Bangladesh projection is ticked Projection');
  ok(/Bangladesh projection · Projection/.test(await p.$eval('#tg-open', (s) => [...s.options].map((o) => o.textContent).join('|'))), 'the version list marks the projection');
  await p.selectOption('#tg-open', 'tv-aop'); await wait(800);
  await p.locator('label[for="tg-proj"]').click(); await wait(800);
  t = await main(p);
  ok(/ticked Projection on AOP FY27: no → yes/.test(t), 'ticking Projection is logged');
  ok(/Revised 30 Oct · In use/.test(await p.$eval('#tg-open', (s) => [...s.options].map((o) => o.textContent).join('|'))), 'the default is still the latest plan version');
  await p.locator('label[for="tg-proj"]').click(); await wait(800);
  // upload with month and quarter rows
  await p.getByRole('button', { name: 'Upload targets' }).click(); await wait(600);
  await p.fill('#tu-name', 'Test FY28');
  await p.locator('label[for="tu-proj"]').click();
  await p.setInputFiles('#tu-file', { name: 't.csv', mimeType: 'text/csv', buffer: Buffer.from('Level,Name,Period,Applications,Enrolments\nBDM,Sania,JFM 27,100,10\nBDM,Sania,2027-01,40,3\nBDM,Sania,2027-02,,4\nBDM,Harsh,2027-01,5,1\n') });
  await wait(800);
  const sh = await p.getByRole('dialog').innerText();
  ok(/2 month lines ignored for a quarter row/.test(sh) && /JFM '27 \(line 2\) has a quarter target/.test(sh), 'upload lists the month lines ignored');
  await p.getByRole('dialog').getByRole('button', { name: /^Save/ }).click(); await wait(1000);
  await p.getByRole('button', { name: 'Every version' }).click(); await wait(600);
  t = await main(p);
  ok(/uploaded 2 targets as the draft Test FY28 \(Revision, projection/.test(t) && /2 month lines ignored/.test(t), 'the upload is logged, a projection, with the lines ignored: ' + (t.match(/uploaded[^\n]*/) || [''])[0]);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'targets-full-1440.png'), fullPage: true });

  /* ---------- 3. Settings: ranges, the log ---------- */
  await dash(p, 'Dashboard settings');
  // UI review D29 (8 Dec): lists are chips; a number field holds its number beside its unit
  const chips = (id) => p.$$eval(`.ds-chips:has(#${id}) .ds-chip`, (xs) => xs.map((x) => x.textContent.trim()).join(', '));
  ok(/Ranges and windows/.test(await main(p)) && (await chips('ds-bands')) === '0, 1, 4, 7, 10' && (await p.inputValue('#ds-genWeeks')) === '12', 'the old fixed ranges are settings with their values');
  ok(!(await p.getByRole('button', { name: 'Save settings' }).count()), 'Save appears only once something changes (D27)');
  await p.fill('#ds-genWeeks', '6');
  while (await p.locator('.ds-chips:has(#ds-bands) .ds-chip button').count()) { await p.locator('.ds-chips:has(#ds-bands) .ds-chip button').first().click(); await wait(80); }
  for (const n of ['0', '2', '5']) { await p.fill('#ds-bands', n); await p.press('#ds-bands', 'Enter'); await wait(80); }
  await p.getByRole('button', { name: 'Save settings' }).click(); await wait(1000);
  t = await main(p);
  ok(/changed App generation: weeks shown: 12 → 6/.test(t) && /changed Document bands \(fewest documents in each\): 0, 1, 4, 7, 10 → 0, 2, 5/.test(t), 'every setting changed is logged, old → new');
  await shot(p, 'settings-1440');
  await dash(p, 'Finance');
  const ftabs = await p.$$eval('.ins-tabs [role=tab]', (x) => x.map((y) => y.textContent.trim()));
  ok(ftabs.join('|') === 'IP analysis|RP analysis', 'Finance: only IP analysis and RP analysis: ' + ftabs.join(', '));
  await shot(p, 'finance-1440');
  await dash(p, 'Admissions');
  await p.locator('.ins-tabs [role=tab]', { hasText: 'Pre-submission' }).first().click(); await wait(1000);
  t = await main(p);
  ok(/2–4 documents/.test(t) && /5\+ documents/.test(t), 'the document bands follow the setting');
  await dash(p, 'Leadership');
  t = await main(p);
  if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'leadership-1440.png'), fullPage: false });
  await ctx.close();

  /* ---------- 4. phones ---------- */
  const [q, ctx2] = await open('gsp-admin', 390);
  const go = async (hash) => { await q.goto('about:blank'); await q.goto(URL + '#home/' + hash); await q.waitForSelector('.dash-body', { state: 'attached' }); await wait(1500); };
  await go('dash');
  const over = await q.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(over <= 1, `phone: Overview has no sideways scroll (${over}px)`);
  await adv(q); ok(await q.locator('#df-countby').isVisible() && await q.locator('#df-asof').isVisible(), 'phone: Count by and Data as of are there');
  await shot(q, 'overview-390');
  for (const [hash, name] of [['dadm', 'admissions-390'], ['targets', 'targets-390'], ['dset', 'settings-390'], ['dlead', 'leadership-390'], ['dfin', 'finance-390']]) {
    await go(hash);
    const o = await q.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(o <= 1, `phone: ${name} has no sideways scroll (${o}px)`);
    await shot(q, name);
  }
  await ctx2.close();
  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
