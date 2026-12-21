// Jovial, 17 Dec: Stage + Status for GSP · Finance on a commission line's record (Nesil's switcher, for lines). The
// button sits beside Role; its pop-up lists the line's stages, numbered, each with the statuses its records can reach;
// a pick moves the line there and the record shows the new status. University, RP and MP lines.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const SHOTS = process.env.SHOTS || '';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', 'gsp-finance'); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const btn = () => p.locator('.proto__rolebtn', { hasText: 'Stage + Status' });
  const statusNow = async () => (await p.locator('.clr-hero__money').first().innerText()).replace(/\s+/g, ' ');
  const pick = async (label) => {
    await btn().click(); await p.waitForSelector('.proto__stages'); await wait(300);
    await p.locator('.proto__stages .proto__role', { hasText: new RegExp(`^${label.replace(/[+·]/g, '.')}$`) }).first().click(); await wait(1500);
  };
  const openLine = async (id) => { await p.goto(URL + `#line/${id}`); await p.waitForSelector('.lw', { timeout: 300000 }); await wait(1200); };

  await p.goto(URL + '#home/commission-lines', { timeout: 120000 }); await p.waitForSelector('main .cln-tab', { timeout: 300000 }); await wait(800);
  ok(await btn().count() === 0, 'no Stage + Status on the lines list');

  // a university line
  await openLine('T00492014');
  ok(await btn().count() === 1, 'Stage + Status beside Role on a university line');
  await btn().click(); await p.waitForSelector('.proto__stages'); await wait(300);
  const heads = await p.locator('.proto__stages .proto__stage > .proto__label').allInnerTexts();
  ok(heads.every((h) => /^\d\. /.test(h)) && heads.length >= 3, `numbered stages (${heads.join(' | ')})`);
  const opts = (await p.locator('.proto__stages .proto__role').allInnerTexts()).map((x) => x.trim());
  ok(['Invoiced', 'Overdue', 'Held', 'Paid', 'Not payable'].every((x) => opts.includes(x)) && opts.some((x) => /Credit note/.test(x)) && opts.some((x) => /Clawback/.test(x)), `university statuses (${opts.join(', ')})`);
  ok(await p.locator('.proto__stages .proto__role[aria-checked=true]').innerText().then((x) => x.trim() === 'Overdue'), 'the line\'s status is ticked');
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/uni-popup.png` });
  await btn().click(); await wait(200);
  await pick('Paid');
  ok(/Paid/.test(await statusNow()), `university line → Paid (${(await statusNow()).slice(0, 120)})`);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/uni-paid.png` });
  await pick('Held');
  ok(/Held/.test(await statusNow()), 'university line → Held');
  await pick('Invoiced');
  ok(/Invoiced/.test(await statusNow()), 'university line → Invoiced');

  // its RP line follows: Waiting for university while GSP's line is invoiced; then the RP's own stages
  await openLine('T00492031');
  ok(/Waiting for university/.test(await statusNow()), 'RP line waits while GSP\'s is invoiced');
  await btn().click(); await p.waitForSelector('.proto__stages'); await wait(300);
  const rpOpts = (await p.locator('.proto__stages .proto__role').allInnerTexts()).map((x) => x.trim());
  ok(['Ready to request', 'Invoice pending', 'Invoice in review', 'Approved', 'Overdue to pay', 'On hold', 'Re-upload invoice', 'Paid', 'To recover', 'Recovered', 'Not payable'].every((x) => rpOpts.includes(x)), `RP statuses (${rpOpts.join(', ')})`);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/rp-popup.png` });
  await btn().click(); await wait(200);
  for (const st of ['Invoice in review', 'Re-upload invoice', 'Approved', 'Overdue to pay', 'Paid']) {
    await pick(st);
    ok(new RegExp(st).test(await statusNow()), `RP line → ${st}`);
  }
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/rp-paid.png` });
  await openLine('T00492014');
  ok(/Paid/.test(await statusNow()), 'paying the RP line paid GSP\'s line first (dragged along)');
  await openLine('T00492031');
  await pick('To recover');
  ok(/To recover/.test(await statusNow()) && !/T00492031/.test(await p.locator('.clr-id').innerText()), `To recover opens the recovery line (${await p.locator('.clr-id').innerText()})`);
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/rp-recovery.png` });
  await pick('Recovered');
  ok(/Recovered/.test(await statusNow()), 'recovery line → Recovered');

  // an MP line
  await openLine('T00492180');
  await pick('Approved');
  ok(/Approved/.test(await statusNow()), 'MP line → Approved');
  if (SHOTS) await p.screenshot({ path: `${SHOTS}/mp-approved.png` });

  // other roles: none
  ok(errs.length === 0, `no page errors (${errs.slice(0, 2).join(' | ')})`);
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
