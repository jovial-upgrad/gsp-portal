// 15 Dec (Jovial's dashboard decisions): every page reads its Dashboard setting (a saved change shows on the page);
// the admission and direct-type defaults; registered and active RPs by the settings; one forecast rule; the money cards
// say the filters and Data as of don't apply; Targets upload reads the file; no City column on the Sales tracker; Needed
// for top slab counts the engine's enrolled students in the tier's window; a BDM sees their own targets first; money
// amounts open Commission lines on exactly their lines.
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const URL = require('url').pathToFileURL(path.resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const SEL = '[role=menu] [role=menuitem], .nav-pop button, .gmenu button';

async function start(b, role) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript((r) => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('i', '1'); } }, role);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 90000 }); await wait(1500);
  const nav = async () => { await p.evaluate(() => [...document.querySelectorAll('.shell__side nav button')].find((x) => /^Dashboards?$/.test(x.textContent.trim()))?.click()); await wait(600); };
  const go = async (s) => {
    await nav();
    if (await p.evaluate((S) => document.querySelectorAll(S).length, SEL)) await p.evaluate(([s, S]) => [...document.querySelectorAll(S)].find((x) => x.textContent.trim() === s)?.click(), [s, SEL]);
    else if (await p.locator('#dash-pick').count()) await p.selectOption('#dash-pick', { label: s });
    await wait(1500);
  };
  const tab = async (t) => { await p.evaluate((t) => [...document.querySelectorAll('main [role=tab]')].find((x) => x.textContent.trim().startsWith(t))?.click(), t); await wait(900); };
  const text = () => p.locator('main').innerText();
  return { ctx, p, errs, go, tab, text };
}

(async () => {
  const b = await chromium.launch();
  const { ctx, p, errs, go, tab, text } = await start(b, 'gsp-admin');

  // Dashboard settings: the defaults Jovial set, then a few changes saved
  await go('Dashboard settings');
  ok(/Student enrolled/.test(await p.locator('#dse-admissionMeans').innerText().catch(() => '')), 'an admission is Student enrolled by default');
  const direct = await p.$$eval('#dse-directTypes [aria-pressed=true]', (b) => b.map((x) => x.textContent.trim()));
  ok(['Course commission', 'IP commission', 'Adjustment'].every((t) => direct.includes(t)) && direct.length === 3, `direct line types are Course commission, IP commission, Adjustment (${direct.join(', ')})`);
  const types = await p.$$eval('#dse-rpCostTypes button', (b) => b.map((x) => x.textContent.trim()));
  ok(types.includes('Tier bonus') && types.includes('Clawback'), 'line type choices come from the commission model');
  for (const [id, v] of [['#dse-idleDays', '7'], ['#dse-rpTrackerMonths', '3'], ['#dse-genDays', '10'], ['#dse-incentivePer', '7000'], ['#dse-forecastMonths', '6']]) { await p.fill(id, v); await wait(100); }
  await p.locator('button:has-text("Save settings")').click(); await wait(800);

  await go('Overview');
  ok(/Idle 7\+ days|7\+ days/.test(await text()), 'Overview: idle reads the saved 7 days');

  await go('Sales');
  await tab('Sales tracker');
  const head = await p.$$eval('main table thead th', (t) => t.map((x) => x.textContent.trim()));
  ok(head.length > 0 && !head.some((h) => /^City$/i.test(h)), `Sales tracker has no City column (${head.slice(0, 4).join(', ')}…)`);
  await tab('RP tracker');
  ok(/Last application M-3/.test(await text()), 'RP tracker names three months (setting 3)');
  ok(/Idle 7\+ days/.test(await text()), 'RP tracker: idle 7+ days');
  await tab('Potential to earn');
  ok((await p.inputValue('#dsa-amount')) === '7000', 'Potential to earn: the incentive starts at the saved 7,000');
  ok(/Student enrolled or later/.test(await text()) && /last 6 months/.test(await text()), 'Potential to earn: the admission step and the forecast months from the settings');
  await tab('App generation');
  ok(/The last 10 days/.test(await text()) && /A day, over 10 days/.test(await text()), 'App generation: the days from the setting');
  await p.locator('#dsa-14-unit button:has-text("Month")').click(); await wait(500);
  ok(/The last 12 months/.test(await text()), 'App generation by month: the months from the setting');

  await go('Admissions');
  await tab('University');
  const ut = await text();
  ok(/counting window/.test(ut) && /enrolled students only/i.test(ut), 'Needed for top slab: the lead says enrolled students, the tier’s window, whatever the filters');
  ok(/No tiers/.test(ut) || /of \d+ enrolled/.test(ut), 'Needed for top slab: No tiers, or the engine’s count of the top tier');

  await go('Leadership');
  await tab('Leadership pack');
  const lp = await text();
  ok(/RP status Verified or Active/.test(lp), 'Active RPs: registered by the setting’s statuses');
  ok(/filters and Data as of don’t apply/.test(lp), 'Leadership money cards say the filters and Data as of don’t apply');
  await tab('Country report');
  ok(/finished \(enrolled or closed\) in the last 6 months/.test(await text()), 'Forecast: learns from applications finished in the setting’s months');

  await go('Finance');
  ok(/don’t apply/.test(await p.locator('#dfi-note').innerText().catch(() => '')), 'Finance: the totals say the filters and Data as of don’t apply');
  await p.locator('main .dst__tile:has-text("Gross revenue")').first().click(); await wait(1800);
  const chip = await p.locator('#clines-only').innerText().catch(() => '');
  ok(/From the dashboard: Gross revenue · [\d,]+ lines?/.test(chip), `a money amount opens Commission lines on its lines (${chip})`);
  const n = Number((await p.locator('#clines-count .cln-count__n').innerText().catch(() => '0')).replace(/\D/g, ''));
  ok(n > 0, `Commission lines shows those lines (${n})`);
  await p.locator('#clines-only button').click(); await wait(500);
  ok(!(await p.locator('#clines-only').count()), 'the chip clears');

  // Targets: the uploaded file is read
  await go('Targets');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nd2-'));
  const csv = path.join(dir, 'targets.csv');
  fs.writeFileSync(csv, ['Level,Name,Period,Applications,Enrolments,Revenue (AUD)', 'Company,Global Study Partners,Apr 26,900,120,', 'University,Univ. of Nowhere,Apr 26,10,2,', 'Company,Global Study Partners,May 26,lots,3,', 'Company,Global Study Partners,Apr–Jun 26,5,1,', 'Company,Global Study Partners,Apr 26,1,1,'].join('\n'));
  await p.locator('button:has-text("Upload targets")').first().click(); await wait(500);
  await p.setInputFiles('#dtg-up-input', csv); await wait(800);
  const rep = await p.locator('#dtg-up-report').innerText().catch(() => '');
  ok(/1\s*targets read · 4\s*lines left out/.test(rep), `the file is read: 1 target, 4 lines left out (${rep.split('\n')[0]})`);
  ok(/isn’t one of the universities/.test(rep) && /not a number/.test(rep) && /set by the month/.test(rep) && /same target is on line 2/.test(rep), 'each line left out says why');
  ok(/no line for May 26/.test(rep), 'missing periods are listed');
  ok(/Against .+: \d+ changed, \d+ new/.test(rep), 'what changes against the version in use');
  await p.fill('#dtg-up-name', 'Upload test 15 Dec');
  await p.locator('[role=dialog] button:has-text("Upload as a draft")').click(); await wait(800);
  ok(/Upload test 15 Dec/.test(await text()), 'saved as a new draft version');
  const xl = path.join(dir, 'targets.xlsx'); fs.writeFileSync(xl, 'x');
  await p.locator('button:has-text("Upload targets")').first().click(); await wait(500);
  await p.setInputFiles('#dtg-up-input', xl); await wait(500);
  ok(/save the sheet as CSV/i.test(await p.locator('#dtg-up-error').innerText().catch(() => '')), 'an Excel file says to save it as CSV');
  ok(!errs.length, `GSP · Admin: no page errors (${errs.slice(0, 2).join('; ')})`);
  await ctx.close();

  // a BDM sees their own targets first
  const r = await start(b, 'gsp-recruitment');
  await r.go('Targets');
  const mine = await r.p.locator('#dtg-mine').innerText().catch(() => '');
  ok(/Your targets/.test(mine) && /BDM/.test(mine), 'GSP · Recruitment (a BDM): Your targets first, their own BDM row');
  await r.p.locator('#dtg-mine-m button:has-text("Applications")').click(); await wait(300);
  ok(/\d+\s*\/\s*[\d,]+/.test(await r.p.locator('#dtg-mine').innerText()), 'actual / target by period');
  ok(await r.p.locator('#dtg-mine ~ *').count() > 0, 'everyone’s targets are still below');
  ok(!r.errs.length, `GSP · Recruitment: no page errors (${r.errs.slice(0, 2).join('; ')})`);
  await r.ctx.close();

  // GSP · Finance: a Leadership or Finance amount opens its Commission lines
  const f = await start(b, 'gsp-finance');
  await f.go('Finance');
  await f.p.locator('main .dst__tile:has-text("RP cost of sales")').first().click(); await wait(1800);
  ok(/From the dashboard: RP cost of sales/.test(await f.p.locator('#clines-only').innerText().catch(() => '')), 'GSP · Finance: RP cost of sales opens Commission lines');
  ok(!f.errs.length, `GSP · Finance: no page errors (${f.errs.slice(0, 2).join('; ')})`);
  await f.ctx.close();

  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
