// Finance, 1 Dec. (1) A university added on the portal makes Finance's set-up cases by rule (T81 terms, T99 GST and
// invoicing, T100 the IP agreement), and every task in My work opens the record it's about. (2) Past the visa stage
// (Settings' fee gate), an application can't move until Admissions has entered the tuition fee, material fee and
// scholarship; the block links to the fees in Key details, and once they're in it moves.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const ctxFor = async (b, role) => {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL + '#home'); await wait(1600);
  return { ctx, p, errs };
};
(async () => {
  const b = await chromium.launch();
  {
    const { ctx, p, errs } = await ctxFor(b, 'gsp-finance');
    await p.evaluate(() => [...document.querySelectorAll('.pnav__item')].find((x) => x.textContent.trim() === 'My work').click()); await wait(900);
    await p.locator('main button', { hasText: /^All my queues/ }).first().click(); await wait(600);
    // every page of the team's tasks
    let body = await p.locator('main').innerText();
    for (let i = 0; i < 5; i++) {
      const next = p.getByRole('button', { name: /^Next/ }).first();
      if (!(await next.count()) || (await next.isDisabled())) break;
      if (/Set GST and invoicing details for Wichita/.test(body)) break;
      await next.click(); await wait(400); body += await p.locator('main').innerText();
    }
    if (process.env.DBG) console.log(body.slice(0, 1500));
    ok(/Set GST and invoicing details for Wichita State University/.test(body), 'a new university makes the GST and invoicing case (T99)');
    ok(/Check .+ agreement covers Wichita State University/.test(body), 'and the IP agreement case (T100)');
    ok(/Enter commission terms for Wichita State University/.test(body), 'and the commission terms case (T81)');
    const link = p.locator('main tbody tr', { hasText: 'Set GST and invoicing details for Wichita' }).first().locator('.iw-reclink');
    ok(await link.count() === 1, 'the task links to its record');
    await link.click(); await wait(1200);
    ok(/Wichita State University/.test(await p.locator('main h1, main h2').first().innerText()), 'the link opens the university');
    ok(!errs.length, `Finance: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  {
    const { ctx, p, errs } = await ctxFor(b, 'gsp-team');
    await p.evaluate(() => [...document.querySelectorAll('.pnav__item')].find((x) => x.textContent.trim() === 'Applications').click()); await wait(1000);
    // GSP-23710 is at Visa decision pending (2 Dec), with no fees entered yet
    await p.getByText('GSP-23710', { exact: true }).first().click(); await wait(1500);
    await p.getByRole('tab', { name: 'Contract details' }).click(); await wait(300); // 3 Dec: the fees are on Key details' Contract details
    const pick = async (stageLabel, statusLabel) => {
      await p.locator('.gstat__change').first().click(); await wait(500);
      await p.locator('#gstat-stage').click(); await wait(200); await p.locator('[role=option]', { hasText: stageLabel }).first().click(); await wait(200);
      await p.locator('#gstat-status').click(); await wait(200); await p.locator('[role=option]', { hasText: statusLabel }).first().click(); await wait(300);
    };
    const open = async () => (await p.locator('.gstat').count()) && (await p.locator('.gstat').first().isVisible());
    const setFee = async (id, v) => {
      const row = p.locator(`#gfee-row-${id}`);
      if (!(await row.count())) return false;
      await row.locator('.gedit__pen').click(); await wait(200);
      await p.fill(`#gfee-${id}`, v); await row.getByRole('button', { name: 'Save' }).click(); await wait(300);
      return true;
    };
    ok(await p.locator('#gfee-row-material').count() === 1, 'Key details has a material fee row');
    await p.locator('#gfee-row-material .gedit__pen').click(); await wait(200);
    ok(/materials, equipment or lab kits/.test(await p.locator('#gfee-row-material').innerText()), 'the material fee says what goes in it');
    await p.locator('#gfee-row-material').getByRole('button', { name: 'Cancel' }).click(); await wait(200);
    await p.locator('#gfee-row-fee .gedit__pen').click(); await wait(200);
    ok(/first-year tuition fee on the student’s COI/.test(await p.locator('#gfee-row-fee').innerText()), 'the tuition fee says what goes in it');
    await p.locator('#gfee-row-fee').getByRole('button', { name: 'Cancel' }).click(); await wait(200);
    // past the visa stage: blocked until the fees are in
    await pick('Enrolment', 'Enrolment confirmation pending'); await wait(300);
    const t = (await p.locator('.gstat').innerText()).replace(/\s+/g, ' ');
    ok(/Add the tuition fee, material fee and scholarship in Key details › Contract details first/.test(t), `past the visa stage: the fees are asked for (${t.match(/Add the[^.]*\./)?.[0] ?? 'no message'})`);
    await p.locator('.gstat button', { hasText: /^Change status$/ }).click(); await wait(400);
    ok(await open(), 'it can’t move until then');
    await p.locator('.gstat-fees').click(); await wait(500);
    ok(!(await open()), 'Go to the fees in Key details closes the dialog');
    ok(await setFee('fee', '28000') && await setFee('material', '0') && await setFee('schol', '2000'), 'Admissions enters the tuition fee, material fee (0 for none) and scholarship');
    await pick('Enrolment', 'Enrolment confirmation pending'); await wait(300);
    ok(!/Add the [^.]*in Key details › Contract details first/.test(await p.locator('.gstat').innerText()), 'with the fees in, the gate lets it past the visa stage');
    ok(!errs.length, `Admissions: no page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
