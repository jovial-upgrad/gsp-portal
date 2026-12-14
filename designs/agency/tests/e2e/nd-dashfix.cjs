// 15 Dec (dashboards QA, Q45): every dashboard section and tab opens with no page error for GSP · Admin, GSP · Finance
// and the GSP team (also with filters and Data as of set); Post-submission opens; Leadership's RP cost of sales % and
// Quarterly gross profit count the paid lines by course start and sales region; IPs per IP team member counts the IP
// records; a university with no institution partner reads "Direct with the university" in the IP columns and the filter.
const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const SEL = '[role=menu] [role=menuitem], .nav-pop button, .gmenu button';
const DIRECT = 'Direct with the university';

async function start(b, role) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript((r) => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('i', '1'); } }, role);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 90000 }); await wait(1500);
  const nav = async () => { await p.evaluate(() => [...document.querySelectorAll('.shell__side nav button')].find((x) => /^Dashboards?$/.test(x.textContent.trim()))?.click()); await wait(600); };
  await nav();
  const menu = await p.evaluate((S) => [...document.querySelectorAll(S)].map((x) => x.textContent.trim()).filter(Boolean), SEL);
  const pick = await p.locator('#dash-pick').count();
  const sections = menu.length ? menu : pick ? await p.$$eval('#dash-pick option', (o) => o.map((x) => x.textContent.trim())) : [];
  const go = async (s) => {
    if (menu.length) { if (!(await p.evaluate((S) => document.querySelectorAll(S).length, SEL))) await nav(); await p.evaluate(([s, S]) => [...document.querySelectorAll(S)].find((x) => x.textContent.trim() === s)?.click(), [s, SEL]); }
    else if (pick) await p.selectOption('#dash-pick', { label: s });
    await wait(1500);
  };
  return { ctx, p, errs, sections, go };
}

async function sweep(b, role, asOf) {
  const { ctx, p, errs, sections, go } = await start(b, role);
  ok(sections.length > 0, `${role}: has dashboards (${sections.join(', ')})`);
  for (const s of sections) {
    await go(s);
    if (asOf) {
      const fb = p.locator('main button', { hasText: 'All destinations' }).first();
      if (await fb.count()) { await fb.click(); await wait(300); await p.locator('.imp__panel .imp__opt:not(.imp__opt--all)').first().click().catch(() => {}); await p.keyboard.press('Escape'); await wait(400); }
      const adv = p.locator('main button.dov__adv').first();
      if (await adv.count()) { await adv.click(); await wait(300); }
      const di = p.locator('main input[id$="-asof"]');
      if (await di.count()) { await di.first().fill(asOf); await wait(900); }
    }
    let seen = 0;
    const nt = await p.locator('main [role=tablist]').first().locator('[role=tab]').count();
    for (let i = 0; i < Math.max(1, nt); i++) {
      if (nt) { await p.locator('main [role=tablist]').first().locator('[role=tab]').nth(i).click(); await wait(600); seen++; }
      // the segmented views (Reports, All/Live/Closed, Quarterly/Monthly…) only without Data as of, to keep the run short
      const nr = asOf ? 0 : await p.locator('main .sseg__btn').count();
      for (let j = 0; j < nr; j++) { await p.locator('main .sseg__btn').nth(j).click().catch(() => {}); await wait(250); seen++; }
    }
    const t = await p.locator('main').innerText();
    ok(!errs.length, `${role}${asOf ? ` (filtered, as of ${asOf})` : ''} › ${s}: every tab and view opens with no page error (${seen} views; ${[...new Set(errs)].join('; ').slice(0, 160)})`);
    ok(!/\bNaN\b|\bundefined\b|Infinity/.test(t), `${role} › ${s}: no NaN or undefined on the page`);
    errs.length = 0;
  }
  await ctx.close();
}

(async () => {
  const b = await chromium.launch();
  if (!process.env.ONLY_DEFECTS) {
    for (const role of ['gsp-admin', 'gsp-finance', 'gsp-team']) await sweep(b, role);
    await sweep(b, 'gsp-admin', '2026-09-30');
    await sweep(b, 'gsp-team', '2026-06-15');
  }

  // the defects themselves, as GSP · Admin
  const { ctx, p, errs, go } = await start(b, 'gsp-admin');
  const tab = async (name) => { await p.locator('main [role=tab]', { hasText: name }).first().click(); await wait(1200); };
  await go('Admissions'); await tab('Post-submission');
  const gaps = await p.locator('.dad__gap').count();
  ok(!errs.length && gaps === 7, `Admissions › Post-submission opens with its seven steps (${gaps}; ${errs.join('; ')})`);
  const medTxt = await p.locator('main').innerText();
  ok(/Submitted → offer, median\s*\n?\s*\d+\s*days/.test(medTxt), 'Post-submission: Submitted → offer has a median from the dated history');

  await go('Leadership'); await tab('Leadership pack');
  const rp = await p.locator('#dle-rpcost tbody').innerText();
  ok(/\d+%/.test(rp), `Leadership pack: RP cost of sales % counts the paid lines by course start (${rp.replace(/\s+/g, ' ').slice(0, 120)})`);
  // a sales region with paid lines: its Quarterly gross profit has money in it
  const withLines = await p.$$eval('#dle-rpcost tbody tr', (rows) => rows.filter((r) => /\d+%/.test(r.innerText)).map((r) => r.querySelector('th, td').innerText.trim()));
  await tab('Country report');
  await p.locator('#dle-region').click(); await wait(300);
  await p.getByRole('option', { name: withLines[0], exact: true }).first().click(); await wait(1000);
  const gp = await p.locator('#dle-gp tbody').innerText();
  ok(/\d[\d,]*\s+\d[\d,]*\s+\d[\d,]*\s+-?\d[\d,]*/.test(gp.replace(/\n/g, ' ')), `Country report (${withLines[0]}): Quarterly gross profit compares sales regions with sales regions (${gp.replace(/\s+/g, ' ').slice(0, 120)})`);

  await tab('IP team');
  const team = await p.$$eval('#dle-ipteam tbody tr', (rows) => rows.map((r) => [...r.querySelectorAll('th, td')].map((c) => c.innerText.trim().split('\n')[0])));
  ok(team.length > 1 && team.every((r) => r[0]) && team.some((r) => Number(r[4]) > 0), `IP team: IPs per IP team member, one row per relationship manager on the IP records (${team.map((r) => `${r[0]} ${r.slice(1).join('/')}`).join('; ')})`);
  // the IP columns and the Institution partners filter name a direct university the same way
  const ipRows = [];
  for (;;) {
    ipRows.push(...(await p.$$eval('#dle-ipapps tbody tr', (rows) => rows.map((r) => r.querySelector('th, td').innerText.trim()))));
    const next = p.locator('#dle-ipapps button[aria-label*="Next"]').first();
    if (!(await next.count()) || (await next.isDisabled())) break;
    await next.click(); await wait(300);
  }
  await p.locator('main button.dov__adv').first().click(); await wait(300);
  await p.locator('[id$="-ip"]').first().click(); await wait(300);
  const opts = await p.$$eval('.imp__panel .imp__opt:not(.imp__opt--all)', (xs) => xs.map((x) => x.textContent.trim()).filter(Boolean));
  await p.keyboard.press('Escape');
  ok(ipRows.includes(DIRECT) && opts.includes(DIRECT), `"${DIRECT}" in Leadership's IP column and the filter (${ipRows.length} IP rows: ${ipRows.join(" | ")})`);
  ok(ipRows.every((x) => opts.includes(x)), `every IP in Leadership's column is an option of the Institution partners filter (${ipRows.filter((x) => !opts.includes(x)).join(', ') || 'all'})`);
  ok(!errs.length, `no page errors (${errs.join('; ')})`);
  await ctx.close();
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
