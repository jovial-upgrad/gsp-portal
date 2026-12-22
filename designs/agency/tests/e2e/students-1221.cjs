// Jovial, 21 Dec (R740–R745): Students after the three-way comparison. GSP's list by recruitment partner (column,
// filter, 20 a page, no counsellor pencil, no Counsellor or Consent filter); the counsellor is whoever added the student
// (no "No counsellor"); only GSP · Admissions changes students; no other-agency passport check (Phase 2); no Counsellor
// filter for a Counsellor; "Branch Manager"; the Master Partner's subtitle and Counsellor filter.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };

(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (role) => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript((r) => { if (!sessionStorage.getItem('i')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('i', '1'); } }, role);
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(`${role}: ${e.message}`));
    await p.goto(URL + '#students'); await p.waitForSelector('.shell', { timeout: 120000 }); await wait(1500);
    return { p, ctx };
  };

  // GSP · Admissions
  {
    const { p, ctx } = await open('gsp-team');
    const th = await p.locator('table.stab thead th').allInnerTexts();
    ok(th[0] === 'Student' && th[1] === 'Recruitment partner', `GSP list: Recruitment partner after Student (${th.join('|')})`);
    ok(await p.locator('#st-rp').count() === 1, 'GSP list: a Recruitment partner filter');
    ok(await p.locator('#st-who').count() === 0, 'GSP list: no Counsellor filter');
    ok(!/consent/i.test(await p.locator('.stools').innerText()), 'GSP list: no Consent filter');
    const rows = await p.locator('table.stab tbody tr').count();
    ok(rows > 0 && rows <= 20, `GSP list: 20 a page (${rows})`);
    ok(await p.locator('table.stab tbody .cpick, table.stab tbody button[aria-label^="Change counsellor"]').count() === 0, 'GSP list: no counsellor pencil');
    const cs = await p.locator('table.stab tbody td.srow__counsellor').allInnerTexts();
    ok(cs.length > 0 && cs.every((x) => x.trim() && x.trim() !== '—' && !/No counsellor/.test(x)), `GSP list: every student has a counsellor (${cs.slice(0, 4).join(', ')})`);
    const opts = await p.locator('#st-rp option').allInnerTexts();
    const pick = opts.find((x) => x && !/^All/.test(x) && x !== 'Horizon Overseas');
    await p.locator('#st-rp').selectOption({ label: pick }); await wait(600);
    const rps = await p.locator('table.stab tbody td.srow__rp').allInnerTexts();
    ok(rps.length > 0 && rps.every((x) => x.trim() === pick), `GSP list: the filter keeps one RP's students (${pick}: ${rps.length})`);
    const c1 = (await p.locator('table.stab tbody td.srow__counsellor').first().innerText()).trim();
    await p.locator('table.stab tbody tr').first().click(); await wait(900);
    ok(await p.locator('#rh-counsellor').count() === 0, 'GSP record: no counsellor picker');
    const head = await p.locator('.rhead').innerText();
    ok(head.includes('Recruitment partner') && head.includes(pick) && head.includes(c1), `GSP record: the counsellor (${c1}) and the recruitment partner`);
    ok(!/Checking with/.test(await p.locator('main').innerText()), 'GSP record: no other-agency check');
    await ctx.close();
  }

  // GSP · Admin and Global Ops: view only
  for (const role of ['gsp-admin', 'gsp-globalops']) {
    const { p, ctx } = await open(role);
    const main = await p.locator('main').innerText();
    ok(/View only/.test(main), `${role}: Students is view only`);
    ok(await p.getByRole('button', { name: 'Add student' }).count() === 0, `${role}: no Add student`);
    await ctx.close();
  }

  // RP Admin: no other-agency passport check
  {
    const { p, ctx } = await open('rp-admin');
    await p.getByRole('button', { name: 'Add student' }).first().click(); await wait(700);
    await p.locator('#as-passport').fill('P7712045'); await wait(400);
    const t = await p.locator('.ssheet, [role=dialog]').first().innerText();
    ok(!/another agency/i.test(t), 'RP Admin: Add a student says nothing about another agency');
    ok(await p.locator('#st-who').count() === 1, 'RP Admin: the Counsellor filter stays');
    await ctx.close();
  }

  // RP Counsellor: no Counsellor filter
  {
    const { p, ctx } = await open('rp-counsellor');
    ok(await p.locator('#st-who').count() === 0, 'RP Counsellor: no Counsellor filter');
    await ctx.close();
  }

  // Master Partner: subtitle and Counsellor filter
  {
    const { p, ctx } = await open('master-partner');
    const lead = await p.locator('.stu__lead').innerText();
    ok(/Your RPs’ students, from the day each RP was linked to .+\. Add a student for one of your RPs\./.test(lead), `MP: Nesil's subtitle (${lead})`);
    ok(await p.locator('#st-who').count() === 1 && (await p.locator('#st-who option').count()) > 1, 'MP: a Counsellor filter from its RPs’ teams');
    const names = await p.locator('.proto__role .proto__role-name').allInnerTexts().catch(() => []);
    await ctx.close();
  }

  // the role list says Branch Manager
  {
    const { p, ctx } = await open('rp-branch');
    const html = await p.content();
    ok(/Branch Manager/.test(html) && !/Branch Admin/.test(html), 'the branch seat reads Branch Manager (R790)');
    await ctx.close();
  }

  // Jovial, 22 Dec (R920): no profile readiness summary on the list, its export, filters, sort or the record header
  for (const role of ['rp-admin', 'gsp-team', 'master-partner']) {
    const { p, ctx } = await open(role);
    const th = await p.locator('table.stab thead th').allInnerTexts();
    ok(th.length > 0 && !th.includes('Profile'), `${role}: no Profile column (${th.join('|')})`);
    const tbl = await p.locator('table.stab').innerText();
    ok(!/\d+ to add|\bComplete\b/.test(tbl) && (await p.locator('.sprof').count()) === 0, `${role}: no "{n} to add" / "Complete" in the list`);
    ok((await p.locator('.stools [aria-label="Profile"]').count()) === 0 && !/Incomplete/.test(await p.locator('.stools').innerText()), `${role}: no All / Incomplete / Complete views`);
    const sortBtn = p.locator('[aria-label^="Sort:"], button:has-text("Sort:")').first();
    if (await sortBtn.count()) { await sortBtn.click(); await wait(300); ok(!/Least complete/.test(await p.locator('body').innerText()), `${role}: no Least complete first sort`); await p.keyboard.press('Escape'); }
    {
      const exp = p.getByRole('button', { name: 'Export' });
      if (await exp.count()) {
        const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 5000 }).catch(() => null), exp.click()]);
        if (dl) { const head = require('fs').readFileSync(await dl.path(), 'utf8').split('\n')[0]; ok(!/"Profile"/.test(head), `${role}: the export has no Profile column (${head})`); }
      }
    }
    await p.locator('table.stab tbody tr').first().click(); await wait(900);
    ok((await p.locator('.rprog').count()) === 0 && !/to add:|Profile complete|ready to apply/.test(await p.locator('.rhead').innerText()), `${role}: the record header has no readiness summary`);
    await ctx.close();
  }

  ok(errs.length === 0, `no page errors ${errs.slice(0, 3).join(' / ')}`);
  console.log(`${pass} passed, ${fail} failed`);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
