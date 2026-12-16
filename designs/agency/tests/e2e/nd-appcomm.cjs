// Nesil's design on the Commission tabs (15 Dec, Jovial: "take her layouts, keep our features"): an application's
// Commission tab (Commission by kind in her left-aligned table, Terms folded to one line with Show all, no Tiers and no
// "Who sees what"), its empty state, the RP's Commission tab (agreement with Preview and Edit in Setup, notices as her
// list with Preview, each active one with its fields), the university's (terms as fields) and the RP's own view.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const errs = [];
const open = async (b, role) => {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
  const p = await ctx.newPage(); p.setDefaultTimeout(60000);
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await p.waitForSelector('.shell__side nav button', { state: 'visible', timeout: 240000 }); await wait(800);
  return p;
};
const nav = async (p, label, group) => {
  const direct = p.locator('.shell__side nav button', { hasText: new RegExp(`^${label}$`) });
  if (await direct.count()) await direct.first().click();
  else { await p.locator('.shell__side .pnav__group', { hasText: group }).first().click(); await wait(300); await p.locator('.pfly__item', { hasText: new RegExp(`^${label}$`) }).first().click(); }
  await wait(1200);
};
const commTab = async (p) => { await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Commission/ }).first().click(); await wait(1000); };
(async () => {
  const b = await chromium.launch();
  // 1. Finance › an application with lines
  let p = await open(b, 'gsp-finance');
  await nav(p, 'Applications');
  await p.locator('main input[type=search]').first().fill('Kavya Reddy'); await wait(900);
  await p.locator('main tbody tr').first().click(); await wait(1500);
  await commTab(p);
  const kind = p.locator('.capp-sum table.rpc-kind');
  ok(await kind.count() === 1, 'Commission by kind in Nesil’s table');
  const aligns = await kind.evaluate((t) => [...t.querySelectorAll('td, th')].map((c) => getComputedStyle(c).textAlign));
  ok(aligns.every((a) => a === 'left' || a === 'start'), 'every column left-aligned, as hers');
  ok(await p.locator('.apc-wrap .apc-terms').count() === 1 && /Terms/.test(await p.locator('.apc-terms h2').innerText()), 'Terms folded to one line');
  await p.locator('.apc-terms button', { hasText: /^Show all/ }).click(); await wait(300);
  const terms = await p.locator('.apc-terms__all').innerText();
  ok(/University pays GSP/.test(terms) && /GSP pays the RP/.test(terms) && /Active terms/.test(terms), 'Show all: what every line is worked out from');
  const main = await p.locator('main').innerText();
  ok(!/\bTiers\b/.test(main.replace(/Tiers? (?:band|apply)/g, '')) && !/Who sees what/.test(main), 'no Tiers section and no Who sees what (decided)');
  ok(await p.locator('main .clines--app, main .citem, main [id^=citem-]').count() > 0, 'the lines are on the tab');
  // 2. an RP's Commission tab
  await nav(p, 'Recruitment partners', 'Partners');
  await p.locator('main .irow__open', { hasText: 'Horizon Overseas' }).first().click(); await wait(1200);
  await commTab(p);
  const ag = p.locator('section', { has: p.locator('#crp-ag') });
  ok(await ag.locator('.irsec__head button', { hasText: 'Preview' }).count() === 1, 'RP › Agreement: Preview in its head');
  ok(/Retrospective/.test(await ag.innerText()) && /Pay within/.test(await ag.innerText()) && /Document/.test(await ag.innerText()) && /Share of GSP’s commission/.test(await ag.innerText()) && /Registered for tax/.test(await ag.innerText()), 'RP › Agreement: Nesil’s fields (16 Dec)');
  const n = await p.locator('section:has(#crp-notices) .rpc-notices > li').count();
  ok(n > 0, `RP › Notices in her list (${n})`);
  if (n) {
    const li = p.locator('section:has(#crp-notices) .rpc-notices > li').first();
    ok(await li.locator('button', { hasText: 'Preview' }).count() === 1 && / to .* · /.test(await li.innerText()) && /\.pdf/.test(await li.innerText()), 'each notice: Preview, its dates · where · benefit line and its file (Nesil, 16 Dec)');
  }
  // 3. a university's Commission tab
  await nav(p, 'Universities', 'Partners');
  await p.locator('main tbody tr', { hasText: 'Flinders University' }).first().click(); await wait(1500);
  await commTab(p);
  const u = await p.locator('main').innerText();
  ok(/Currency/.test(u) && /Invoice on/.test(u) && /Institution partner terms/.test(u), 'university › Commission: terms as fields');
  await p.context().close();
  // 4. the RP's own view of an application's commission
  p = await open(b, 'rp-admin');
  await nav(p, 'Applications');
  await p.locator('main input[type=search]').first().fill('Kavya Reddy'); await wait(900);
  await p.locator('main tbody tr').first().click(); await wait(1500);
  await commTab(p);
  const r = await p.locator('main').innerText();
  ok(/Your commission by kind/.test(r) && !/University → GSP/.test(r) && !/University pays GSP/.test(r), 'RP: its own side only, never GSP’s rate');
  ok(await p.locator('.apc #citem-rp').count() === 1, 'RP: GSP → RP in Nesil’s card');
  ok(!errs.length, 'no page errors ' + errs.join(' | '));
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
