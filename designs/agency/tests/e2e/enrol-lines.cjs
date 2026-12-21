// Jovial, 16 Dec: walking an application through its stages makes its commission lines. GSP · Admissions marks
// GSP-23944 (Rohan Gupta, Northumbria) Primary and moves it to Confirmation letter received with its fees; GSP · Finance
// then finds its lines (University: Expected, an estimate; RPs: its RP's agreement). At Student enrolled the same lines
// stay (the same IDs), worked out from the real fees. The roles are connected (the prototype's default, All): with
// Off, each role keeps its own copy of the data and Finance sees none of Admissions' changes.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const APP = 'GSP-23944';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-team'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'all', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.setDefaultTimeout(20000);
  await p.goto(URL + '#home', { timeout: 120000 }); await wait(3500);
  const role = async (name) => { await p.locator('.proto__rolewrap button').filter({ hasText: /Role/ }).first().click().catch(() => {}); await wait(300); await p.locator('.proto__role', { hasText: name }).first().click(); await wait(2000); };
  const openApp = async () => { await p.locator('.shell__side nav button', { hasText: /^Applications$/ }).first().click(); await p.waitForSelector('.arow'); await wait(800); await p.getByText(APP, { exact: true }).first().click(); await p.waitForSelector('.gstat__change'); await wait(1200); };
  const pick = async (s, st) => { await p.locator('.gstat__change').first().click(); await p.waitForSelector('#gstat-stage'); await wait(300); await p.locator('#gstat-stage').click(); await wait(150); await p.locator('[role=option]', { hasText: s }).first().click(); await wait(150); await p.locator('#gstat-status').click(); await wait(150); await p.locator('[role=option]', { hasText: st }).first().click(); await wait(250); };
  const change = async () => { await p.locator('.gstat button', { hasText: /^Change status$/ }).click(); await wait(900); };
  const up = (n) => p.setInputFiles('#gstat-letter', { name: n, mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
  const lines = async () => {
    await role('GSP · Finance');
    await p.locator('.shell__side .pnav__group', { hasText: 'Commissions' }).click(); await wait(300);
    await p.locator('.pfly [role=menuitem]', { hasText: 'Commission lines' }).click(); await wait(1500);
    const out = {};
    for (const sd of ['Universities', 'RPs']) {
      await p.locator('button,[role=tab]', { hasText: new RegExp('^' + sd) }).first().click(); await wait(600);
      await p.getByPlaceholder('Student, GSP ID, line or invoice').fill(APP); await wait(1200);
      out[sd] = await p.locator('main .cln-tab tbody tr').evaluateAll((rs) => rs.map((r) => ({ id: r.querySelector('.cln-id')?.textContent.trim(), t: r.innerText.replace(/\s+/g, ' ') })));
    }
    return out;
  };

  await openApp();
  const mp = p.getByRole('button', { name: /Mark as Primary/i });
  if (await mp.count()) { await mp.first().click(); await wait(600); await p.locator('[role=dialog],[role=alertdialog]').filter({ hasText: 'primary application?' }).getByRole('button', { name: /^Mark as Primary$/ }).last().click(); await wait(800); }
  ok(/Primary/.test(await p.locator('main').innerText()), `${APP} is the student's primary application`);
  await pick('Submitted to University', 'Additional documents sent to university'); await p.locator('#gstat-ref').fill('NU-2611407'); await change();
  await pick('Offer Received', 'Conditional offer'); if (await p.locator('#gstat-letter').count()) await up('col.pdf'); await change();
  await pick('Deposit', 'Unconditional offer'); await up('uol.pdf'); await change();
  await pick('Confirmation Letter', /^\s*Confirmation letter received/); await up('cas.pdf'); await change();
  if (await p.locator('.gstat-fees').count()) {
    await p.locator('.gstat-fees').click(); await wait(600);
    // Jovial, 18 Dec (Q12): Contract details is one frame: Edit (the fee link may have opened it), fill, Save
    const cpan = p.locator('[data-keytab="contract"]'); if (!(await p.locator('#cfr-fee').count())) await cpan.locator('.cfr__head button').click(); await p.waitForSelector('#cfr-fee');
    await p.locator('#cfr-fee').fill('17500'); await p.locator('#cfr-schol').fill('0'); await p.locator('#cfr-start').fill('2027-01-25'); await cpan.getByRole('button', { name: 'Save' }).click(); await wait(500);
    await pick('Confirmation Letter', /^\s*Confirmation letter received/); await up('cas.pdf'); await change();
  }
  ok(/Status: Confirmation letter received/.test((await p.locator('main').innerText()).replace(/\s+/g, ' ')), 'at Confirmation letter received');

  const one = await lines();
  ok(one.Universities.length > 0 && one.Universities.every((r) => /Expected/.test(r.t)), `University lines from ${'Confirmation letter received'}: ${one.Universities.map((r) => r.id).join(', ')}`);
  ok(one.RPs.length > 0 && one.RPs.some((r) => /Horizon Overseas/.test(r.t)), `RP lines for its RP: ${one.RPs.map((r) => r.id).join(', ')}`);

  await role('GSP · Admissions'); await openApp();
  await pick('Enrolment', 'Student enrolled'); if (await p.locator('#gstat-letter').count()) await up('enr.pdf'); await change();
  ok(/Status: Student Enrolled/.test((await p.locator('main').innerText()).replace(/\s+/g, ' ')), 'at Student enrolled');
  const two = await lines();
  ok(two.Universities.map((r) => r.id).join() === one.Universities.map((r) => r.id).join(), `the same University lines once enrolled (${two.Universities.map((r) => r.id).join(', ')})`);
  ok(two.RPs.length === one.RPs.length, `the same RP lines once enrolled (${two.RPs.length})`);
  ok(!errs.length, `no page errors ${errs.join(' | ')}`);
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 300)); process.exit(1); });
