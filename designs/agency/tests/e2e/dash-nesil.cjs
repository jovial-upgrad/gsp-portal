// Jovial, 14 Dec: Nesil's dashboards in every role that has them, counting the platform's records: each section opens
// without a page error, the Overview counts the role's own applications (not Nesil's 1,900 sample), and nothing on any
// section names her sample people or partners.
const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const SAMPLE = /India North|India South|Vision Academy|Royal Overseas|Prime Careers|Southbridge Pathways|Northgate University Group|Ishaan Verma|E00\d{6}|\b1,900\b/; // Nesil's sample (her BDMs and managers are Admin's users in ours, so they can show)
(async () => {
  const b = await chromium.launch();
  // GSP · Admin: every section from the menu
  {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
    await ctx.addInitScript(() => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-admin'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('i', '1'); } });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 90000 }); await wait(1500);
    for (const sec of ['Overview', 'Admissions', 'Sales', 'Finance', 'Leadership', 'Targets', 'Dashboard settings']) {
      await p.evaluate(() => [...document.querySelectorAll('.shell__side nav button')].find((x) => /^Dashboards?$/.test(x.textContent.trim()))?.click()); await wait(500);
      await p.evaluate((s) => [...document.querySelectorAll('[role=menu] [role=menuitem], .nav-pop button, .gmenu button')].find((x) => x.textContent.trim() === s)?.click(), sec); await wait(1500);
      const t = await p.locator('main').innerText();
      ok(new RegExp(`^\\s*${sec === 'Dashboard settings' ? 'Dashboard settings' : sec}`, 'm').test(t) && !errs.length, `GSP · Admin › ${sec}: opens (${errs.join('; ').slice(0, 120)})`);
      const hit = t.match(SAMPLE);
      ok(!hit, `GSP · Admin › ${sec}: no sample names or counts (${hit ? hit[0] : 'none'})`);
      if (sec === 'Overview') {
        const n = Number((t.match(/All\s+([\d,]+)/) || [])[1]?.replace(/,/g, ''));
        ok(n > 0 && n !== 1900, `Overview counts the platform's applications (${n})`);
      }
      if (sec === 'Finance') ok(/Gross revenue[\s\S]*AUD [\d,]+/.test(t), 'Finance: gross revenue from the paid commission lines');
      if (sec === 'Targets') ok(/Revised 30 Oct/.test(t) && /How targets work/.test(t), 'Targets: the platform’s versions, with How targets work');
    }
    await ctx.close();
  }
  // every other GSP role with Dashboards: its sections from the picker
  for (const role of ['gsp-team', 'gsp-recruitment', 'gsp-globalops', 'gsp-finance', 'gsp-view', 'rp-ops', 'institution-partner']) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
    await ctx.addInitScript((r) => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('i', '1'); } }, role);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(URL + '#home'); await p.waitForSelector('.shell', { timeout: 90000 }); await wait(1500);
    const has = await p.evaluate(() => { const el = [...document.querySelectorAll('.shell__side nav button')].find((x) => /^Dashboards?$/.test(x.textContent.trim())); el?.click(); return !!el; }); await wait(1500);
    if (!has) { ok(true, `${role}: no Dashboards in the menu`); await ctx.close(); continue; }
    const opts = await p.locator('#dash-pick option').allInnerTexts().catch(() => []);
    for (const o of opts.length ? opts : ['(one)']) {
      if (opts.length) { await p.selectOption('#dash-pick', { label: o }); await wait(1500); }
      const t = await p.locator('main').innerText();
      ok(!errs.length && t.length > 200, `${role} › ${o}: opens (${errs.join('; ').slice(0, 120)})`);
      const hit = t.match(SAMPLE);
      ok(!hit, `${role} › ${o}: no sample names or counts (${hit ? hit[0] : 'none'})`);
    }
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
