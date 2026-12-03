// Targets v2 (Jovial, 3 Dec): Admin › Dashboards › Targets: coverage per level, on-screen editing (a started version
// keeps its history: the change makes a version from today, which becomes the latest active), the log (who, old → new,
// version); the shared version picker (picked on one dashboard, the same on the others); "No target"; RP targets on
// Sales but not on An RP's view; a BDM (GSP · Recruitment, Aditya Rao) sees only their own and their region's; phones.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (role, width = 1440) => {
    const ctx = await b.newContext({ viewport: { width, height: width < 500 ? 844 : 1000 } });
    await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
    const p = await ctx.newPage(); p.setDefaultTimeout(60000);
    p.on('pageerror', (e) => errs.push(`${role}: ${e.message}`));
    await p.goto(URL + '#home'); await p.waitForSelector('.shell__side', { state: 'attached' }); await wait(1500);
    return [p, ctx];
  };
  const dash = async (p, label) => { await p.locator('.pnav__group', { hasText: 'Dashboards' }).first().click(); await wait(300); await p.locator('.pfly__item', { hasText: new RegExp('^\\s*' + label + '\\s*$') }).first().click(); await wait(1500); };
  const main = (p) => p.locator('main').innerText();
  const picked = (p) => p.$eval('select#tg-ver', (s) => s.options[s.selectedIndex].textContent.trim());

  /* ---------- 1. Admin: Targets, coverage, edit, log ---------- */
  {
    const [p, ctx] = await open('gsp-admin');
    await dash(p, 'Targets');
    let t = await main(p);
    ok(/Coverage/.test(t) && (await p.locator('.tg-cov__row').count()) === 7, 'coverage: a row per level (7)');
    const cov = await p.$$eval('.tg-cov__row', (r) => r.map((x) => x.getAttribute('aria-label')));
    ok(cov.some((x) => /^Company: 1 of 1/.test(x)) && cov.some((x) => /^Sales region: 5 of \d+/.test(x)) && cov.some((x) => /^RP: 7 of \d+/.test(x)) && cov.some((x) => /^IP: 3 of \d+/.test(x)), 'coverage counts: ' + cov.join(' | '));
    ok(/^Latest active: Revised 30 Oct/.test(await picked(p)), 'the picker defaults to the latest active version: ' + (await picked(p)));
    ok(/Revised 30 Oct had started|started on 30 Oct 2026: a change makes a new version from today/.test(t), 'says a change makes a new version from today');
    ok(/uploaded \d+ targets as Revised 30 Oct/.test(t), 'the log shows the version’s upload');
    // change Harsh's OND enrolments: 1 → 3
    await p.getByRole('button', { name: "Change Harsh, OND '26" }).click(); await wait(600);
    const sh = p.getByRole('dialog');
    ok(/has started: saving makes a new version from today/.test(await sh.innerText()), 'the change sheet says where it goes');
    await p.fill('#te-enrolled', '3');
    await sh.getByRole('button', { name: 'Save' }).click(); await wait(1000);
    t = await main(p);
    const pick = await picked(p);
    ok(/^Latest active: Revised \d+ \w+ \d{4}/.test(pick), 'the new version from today is now the latest active: ' + pick);
    ok(/made Revised \d+ \w+ \d{4} from Revised 30 Oct, in use from/.test(t), 'logged: the new version and why');
    ok(/changed Harsh \(BDM\), OND '26, Enrolments: 1 → 3, in Revised/.test(t), 'logged: who, old → new, the version');
    // a second change the same day goes into the same version
    await p.getByRole('button', { name: "Change Harsh, OND '26" }).click(); await wait(600);
    ok(/In Revised \d+ \w+ \d{4}/.test(await p.getByRole('dialog').innerText()), 'a second change goes into today’s version');
    await p.fill('#te-deposit', ''); await p.getByRole('dialog').getByRole('button', { name: 'Save' }).click(); await wait(1000);
    ok(/Deposits: 1 → no target/.test(await main(p)), 'clearing a value is logged as no target');
    ok((await p.$$eval('select#tg-ver option', (o) => o.length)) === 5, 'one new version, not two (latest + 4 versions)');
    // add a target
    await p.getByRole('button', { name: 'Add a target' }).click(); await wait(600);
    await p.selectOption('#te-level', 'Sales region'); await wait(200);
    await p.selectOption('#te-name', 'Africa'); await p.selectOption('#te-period', 'JFM 27');
    await p.fill('#te-received', '40'); await p.getByRole('dialog').getByRole('button', { name: 'Save' }).click(); await wait(1000);
    ok(/changed Africa \(Sales region\), JFM '27, Applications: no target → 40/.test(await main(p)), 'a new target is added and logged');
    const cov2 = await p.$$eval('.tg-cov__row', (r) => r.map((x) => x.getAttribute('aria-label')));
    ok(cov2.some((x) => /^Sales region: 6 of/.test(x)), 'coverage follows: 6 sales regions');
    // the old version stays as it was
    await p.selectOption('#tg-ver', 'tv-30oct'); await wait(800);
    const harsh = await p.locator('tr', { hasText: 'Harsh' }).first().innerText();
    ok(/OND '26/.test(harsh) && /\b1\b/.test(harsh.split('\t').slice(-8).join(' ')), 'Revised 30 Oct keeps Harsh’s 1');
    ok(!(await p.getByRole('button', { name: /^Delete$/ }).count()), 'a started version can’t be deleted');

    /* ---------- 2. the version picker is one choice for every dashboard ---------- */
    await dash(p, 'Overview');
    ok(/Revised 30 Oct/.test(await picked(p)), 'Overview has the version picked on Targets');
    await p.selectOption('#tg-ver', 'tv-aop'); await wait(1000);
    ok(/Targets: AOP FY27/.test(await main(p)) && (await p.locator('.tgm__pace').count()) > 0, 'Overview compares with AOP FY27, with pace');
    await dash(p, 'Sales');
    ok(/^AOP FY27/.test(await picked(p)) && /targets: AOP FY27/.test(await main(p)), 'Sales has the same choice');
    t = await main(p);
    ok(/No target/.test(t), 'a row with no target says No target');
    await p.getByRole('tab', { name: 'RP tracker' }).click().catch(async () => p.locator('.ins-tabs__t', { hasText: 'RP tracker' }).click()); await wait(1200);
    ok(/Applications vs target/.test(await main(p)) && (await p.locator('.tgm').count()) > 0, 'RP tracker: actual vs target per RP');
    await p.locator('.ins-tabs__t', { hasText: 'An RP’s view' }).click(); await wait(1200);
    ok((await p.locator('.tgm').count()) === 0 && !(await p.locator('#tg-ver').count()), 'An RP’s view shows no targets');
    await dash(p, 'Admissions');
    ok(/Enrolment targets by destination/.test(await main(p)) && /^AOP FY27/.test(await picked(p)), 'Admissions: destination and university targets, same version');
    await dash(p, 'Leadership');
    await p.locator('.ins-tabs__t', { hasText: 'Targets by level' }).click(); await wait(1500);
    for (const lv of ['IP', 'RP', 'University']) {
      await p.locator('[aria-label="Level"] button', { hasText: new RegExp('^' + lv + '$') }).click(); await wait(1200);
      ok(new RegExp(`${lv} targets, FY\\d\\d`).test(await main(p)) && (await p.locator('.tgm').count()) > 0, `Leadership › Targets by level: ${lv}`);
    }
    await p.selectOption('#tg-ver', ''); await wait(800);
    ok(/^Latest active/.test(await picked(p)), 'back to the latest active');
    await ctx.close();
  }

  /* ---------- 3. a BDM: their own and their region's ---------- */
  {
    const [p, ctx] = await open('gsp-recruitment');
    await p.locator('.pnav__label', { hasText: /^Dashboards$/ }).first().click(); await wait(1500);
    ok(!(await p.locator('.tgm').count()) || !/Against the company’s targets/.test(await main(p)), 'a BDM doesn’t see the company’s targets');
    await p.selectOption('#dash-pick', 'targets'); await wait(1500);
    const names = await p.$$eval('main .ins-tab tbody tr td:first-child', (td) => td.map((x) => x.textContent.trim()));
    ok(names.length > 0 && names.every((n) => n === 'Aditya Rao' || n === 'India' || /\(RP-\d+\)$/.test(n)), 'Targets: only Aditya’s, India’s and his RPs’: ' + [...new Set(names)].join(', '));
    ok(!(await p.locator('.tg-cov__row').count()) && !(await p.getByRole('button', { name: /^Change / }).count()), 'no coverage, no changes (view only)');
    await p.selectOption('#dash-pick', 'sales'); await wait(2000);
    const t = await main(p);
    ok(/Not shared with you/.test(t), 'Sales: other BDMs’ targets say Not shared with you');
    const own = await p.locator('tr', { hasText: 'Aditya Rao' }).nth(1).innerText(); // the BDM row (the first is his regional-manager group, Not shared: Mohd Sohail's is in it)
    ok(/ \/ \d/.test(own), 'Sales: Aditya’s own row shows actual / target');
    await ctx.close();
  }

  /* ---------- 4. phones ---------- */
  {
    const [p, ctx] = await open('gsp-admin', 390);
    await p.goto('about:blank'); await p.goto(URL + '#home/targets'); await p.waitForSelector('.dash-body', { state: 'attached' }); await wait(1500);
    const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok(over <= 1, `Targets at 390: nothing wider than the screen (${over})`);
    await ctx.close();
  }

  ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
