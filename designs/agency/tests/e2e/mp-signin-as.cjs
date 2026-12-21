// Jovial, 17 Dec: the Master Partner role signs in as either Master Partner (the Role panel's "Sign in as", listing the
// Master Partners with an active user, from their records). Himalaya Partner Network is the default; South Asia Study
// Alliance (over Horizon Overseas) gets its own portal: its lines, and its invoice upload. GSP-23944 (Horizon, Rohan
// Gupta) is walked to Student enrolled (connected, All) to make South Asia's MP lines; GSP · Finance asks for the
// invoice (Stage + Status); South Asia uploads it. RP Admin (Horizon) is unaffected.
//   cd designs/agency && npm run build:artifact && node tests/e2e/mp-signin-as.cjs
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const APP = 'GSP-23944';
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'master-partner'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'all', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.setDefaultTimeout(20000);
  await p.goto(URL + '#home', { timeout: 120000 }); await p.waitForSelector('main'); await wait(2500);
  const panel = async () => { await p.locator('.proto__rolebtn').filter({ hasText: /Role/ }).first().click(); await wait(300); };
  const role = async (name) => { await panel(); await p.locator('.proto__role', { hasText: name }).first().click(); await wait(2000); };
  const signInAs = async (name) => { await panel(); const sel = p.locator('.proto__roles select[aria-labelledby=proto-mp]'); const v = await sel.locator('option', { hasText: name }).getAttribute('value'); await sel.selectOption(v); await wait(1200); if (await p.locator('.proto__roles').count()) await p.locator('.proto__rolebtn').filter({ hasText: /Role/ }).first().click(); await wait(300); };
  // Jovial, 21 Dec (R820): the lines are on the Commission lines tab (Finance's table)
  const commission = async () => { await p.locator('.shell__side nav button', { hasText: /^Commission$/ }).first().click(); await wait(1500); await p.locator('main [role=tab]', { hasText: /^Commission lines/ }).first().click().catch(() => {}); await wait(500); };

  // the picker: the Master Partners with a user, Himalaya by default
  ok(/Hello, Ramesh/.test(await p.locator('main').innerText()), 'Master Partner signs in as Himalaya Partner Network by default');
  await panel();
  const opts = await p.locator('.proto__roles select[aria-labelledby=proto-mp] option').allInnerTexts();
  ok(opts.some((o) => /Himalaya Partner Network/.test(o)) && opts.some((o) => /South Asia Study Alliance/.test(o)), `Sign in as lists both Master Partners (${opts.join(' | ')})`);
  await p.keyboard.press('Escape'); await wait(300);
  await signInAs('South Asia Study Alliance');
  const home = await p.locator('main').innerText();
  ok(/Hello, Neha/.test(home) && /South Asia Study Alliance/.test(home), 'signed in as South Asia Study Alliance (Neha Kulkarni)');
  ok(/1\s*Recruitment partners/.test(home), 'its own linked RP only (1 Recruitment partner)');

  // walk GSP-23944 to Student enrolled (GSP · Admissions)
  await role('GSP · Admissions');
  await p.locator('.shell__side nav button', { hasText: /^Applications$/ }).first().click(); await p.waitForSelector('.arow'); await wait(800);
  await p.getByText(APP, { exact: true }).first().click(); await p.waitForSelector('.gstat__change'); await wait(1200);
  const pick = async (s, st) => { await p.locator('.gstat__change').first().click(); await p.waitForSelector('#gstat-stage'); await wait(300); await p.locator('#gstat-stage').click(); await wait(150); await p.locator('[role=option]', { hasText: s }).first().click(); await wait(150); await p.locator('#gstat-status').click(); await wait(150); await p.locator('[role=option]', { hasText: st }).first().click(); await wait(250); };
  const change = async () => { await p.locator('.gstat button', { hasText: /^Change status$/ }).click(); await wait(900); };
  const up = (n) => p.setInputFiles('#gstat-letter', { name: n, mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
  const prim = p.getByRole('button', { name: /Mark as Primary/i });
  if (await prim.count()) { await prim.first().click(); await wait(600); await p.locator('[role=dialog],[role=alertdialog]').filter({ hasText: 'primary application?' }).getByRole('button', { name: /^Mark as Primary$/ }).last().click(); await wait(800); }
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
  await pick('Enrolment', 'Student enrolled'); if (await p.locator('#gstat-letter').count()) await up('enr.pdf'); await change();
  ok(/Status: Student Enrolled/.test((await p.locator('main').innerText()).replace(/\s+/g, ' ')), `${APP} at Student enrolled`);

  // South Asia's portal: its MP lines for GSP-23944
  await role('Master Partner');
  ok(/Hello, Neha/.test(await p.locator('main').innerText()), 'the pick stays: still South Asia Study Alliance');
  await commission();
  const lines = await p.locator('main .ern-lines tbody tr').evaluateAll((rs) => rs.map((r) => r.innerText.replace(/\s+/g, ' ')));
  const mine = lines.filter((t) => t.includes(APP));
  const ids = mine.map((t) => (t.match(/T\d{8}/) || [''])[0]);
  ok(mine.length > 0 && mine.every((t) => /Horizon Overseas/.test(t)), `South Asia sees its ${APP} lines, for Horizon Overseas (${ids.join(', ')})`);

  // GSP · Finance asks South Asia for the invoice on its first line (Stage + Status), then South Asia uploads it
  await role('GSP · Finance');
  await p.evaluate((id) => { location.hash = `#line/${id}`; }, ids[0]); await p.waitForSelector('.lw', { timeout: 60000 }); await wait(1200);
  await p.locator('.proto__rolebtn', { hasText: 'Stage + Status' }).click(); await p.waitForSelector('.proto__stages'); await wait(300);
  await p.locator('.proto__stages .proto__role', { hasText: /^Invoice requested$/ }).first().click(); await wait(1500);
  ok(/Invoice requested/.test(await p.locator('.clr-hero__money').first().innerText()), `${ids[0]} → Invoice requested`);
  await role('Master Partner');
  await p.evaluate(() => { location.hash = '#home'; }); await wait(800);
  await commission();
  // R820: the line GSP asked for is ticked in the table, then Upload invoice on the ticked bar
  await p.evaluate((id) => document.getElementById(`cearn-t-${id}`)?.click(), ids[0]); await wait(300);
  ok(/Hello|Commission/.test(await p.locator('main').innerText()) && (await p.locator('main .cln-bulk').getByRole('button', { name: 'Upload invoice' }).count()) === 1, 'South Asia: Upload invoice');
  await p.locator('main .cln-bulk').getByRole('button', { name: 'Upload invoice' }).click(); await wait(500);
  const sheet = p.locator('.sheet').last();
  ok(new RegExp(ids[0]).test(await sheet.innerText()), `the upload lists ${ids[0]}`);
  await sheet.locator('input[type=file]').setInputFiles({ name: 'SASA-invoice-001.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
  ok(!(await p.locator('#cup-no').count()), 'R821: no invoice number to type');
  const box = sheet.locator(`#cup-${ids[0]}`);
  if (!(await box.isChecked().catch(() => false))) await sheet.locator(`label[for="cup-${ids[0]}"]`).first().click().catch(() => box.check({ force: true }));
  await sheet.getByRole('button', { name: 'Send to GSP' }).click(); await wait(800);
  ok(/Invoice sent to GSP for 1 line/.test(await p.locator('body').innerText()), 'South Asia sends its invoice to GSP');

  // Himalaya's portal doesn't have South Asia's lines; RP Admin (Horizon) is unaffected
  await signInAs('Himalaya Partner Network');
  await commission();
  ok(/Hello|Commission/.test(await p.locator('main').innerText()) && !(await p.locator('main').innerText()).includes(APP), 'Himalaya Partner Network: none of South Asia’s lines');
  await role('RP Admin');
  await panel();
  ok((await p.locator('.proto__roles select[aria-labelledby=proto-mp]').count()) === 0, 'RP Admin: no Sign in as');
  await p.locator('.proto__rolebtn').filter({ hasText: /Role/ }).first().click(); await wait(300);
  ok(/Horizon/.test(await p.locator('body').innerText()), 'RP Admin is still Horizon Overseas');
  ok(!errs.length, `no page errors ${errs.join(' | ')}`);
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('FAIL', e.message.slice(0, 300)); process.exit(1); });
