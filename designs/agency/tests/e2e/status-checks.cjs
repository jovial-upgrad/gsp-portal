const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
const ok=(c,m)=>{ c ? pass++ : fail++; console.log((c?'PASS ':'FAIL ')+m); };
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.setItem('gsp-proto-role', 'gsp-team'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
const p = await ctx.newPage(); p.setDefaultTimeout(90000); const errs=[];  p.on('pageerror', e => errs.push(e.message));
await p.goto(URL + '#home'); await p.waitForSelector('.shell__side nav button'); await wait(1800);
await p.locator('.shell__side nav button', { hasText: /^Applications$/ }).first().click(); await p.waitForSelector('.arow'); await wait(1000);
// 18 Nov (R189–R196): stages move one way for Admissions (only Global Ops moves one back), so walk an application from
// Pre-screening forward: Rohan Gupta's GSP-23944
await p.getByText('GSP-23944', { exact: true }).first().click(); await p.waitForSelector('.gstat__change'); await wait(1500);
const pick = async (stageLabel, statusLabel) => {
  await p.locator('.gstat__change').first().click(); await p.waitForSelector('#gstat-stage'); await wait(500);
  await p.locator('#gstat-stage').click(); await wait(200); await p.locator('[role=option]', { hasText: stageLabel }).first().click(); await wait(200);
  await p.locator('#gstat-status').click(); await wait(200); await p.locator('[role=option]', { hasText: statusLabel }).first().click(); await wait(300);
};
const dlgText = async () => (await p.locator('.gstat').first().innerText()).replace(/\s+/g,' ');
// waits for the dialog to close (up to 8 s under load); a blocked change stays open
const change = async () => { await p.locator('.gstat button', { hasText: /^Change status$/ }).click(); await wait(500); await p.waitForFunction(() => { const g = document.querySelector('.gstat'); return !g || !g.checkVisibility(); }, null, { timeout: 8000 }).catch(() => {}); };
const open = async () => (await p.locator('.gstat').count()) && (await p.locator('.gstat').first().isVisible());
// 1 Submitted to university
await pick('Application', 'Submitted to university');
let t = await dlgText(); ok(/University reference ID/.test(t) && /No reference ID/.test(t), 'Submitted: asks reference or No reference ID');
await p.locator('#gstat-ref').fill(''); await change(); ok(await open(), 'Submitted: blocked without a reference');
await p.locator('#gstat-ref').fill('NU-2611407'); await change(); ok(!(await open()), 'Submitted: moves once the reference is in');
// 2 Conditional offer
await pick('Offer', 'Conditional offer');
t = await dlgText(); ok(/Conditional offer letter/.test(t), 'CoL: asks for the letter');
if (/already in Documents/.test(t)) { await change(); ok(!(await open()), 'CoL: letter already in Documents, so it moves'); }
else { await change(); ok(await open(), 'CoL: blocked without the letter'); await p.setInputFiles('#gstat-letter', { name: 'col.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') }); await change(); ok(!(await open()), 'CoL: moves once uploaded'); }
// UoL: no copy on file yet
await pick('Verification', 'Unconditional offer'); t = await dlgText(); ok(/Unconditional offer letter/.test(t), 'UoL: asks for the letter'); await change(); ok(await open(), 'UoL: blocked without the letter');
await p.setInputFiles('#gstat-letter', { name: 'uol.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') }); await change(); ok(!(await open()), 'UoL: moves once uploaded');
// Acceptance letter
await pick('Acceptance', 'Acceptance letter received'); t = await dlgText(); ok(/Acceptance letter/.test(t), 'Acceptance: asks for the letter'); await change(); ok(await open(), 'Acceptance: blocked without it');
await p.setInputFiles('#gstat-letter', { name: 'coe.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') }); await change();
// 17 Nov (after the Finance demo): commission is forecast from Acceptance letter received, so Key details' fees come first
t = await dlgText(); ok((await open()) && /Add the tuition fee, scholarship and course start date in Key details first/.test(t), 'Acceptance: with the letter, still waits for the fees in Key details (commission is forecast from here)');
await p.locator('.gstat-fees').click(); await wait(600);
ok(!(await open()), 'Acceptance: Go to the fees in Key details closes the dialog');
const fee = async (id, v) => { await p.locator(`#gfee-row-${id} button`).first().click(); await p.waitForSelector(`#gfee-${id}`); await p.locator(`#gfee-${id}`).fill(v); await p.locator(`#gfee-row-${id} button[type=submit]`).click(); await wait(400); };
await fee('fee', '17500'); await fee('schol', '0'); await fee('start', '2027-01-25');
await pick('Acceptance', 'Acceptance letter received');
await p.setInputFiles('#gstat-letter', { name: 'coe.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') }); await change(); ok(!(await open()), 'Acceptance: moves once the fees are in' + ((await open()) ? ' (still asks: ' + (await dlgText()).slice(0, 300) + ')' : ''));
// 3 Visa lodgement pending
await pick('Visa', 'Visa lodgement pending');
t = await dlgText(); ok(/Who lodges the visa/.test(t), 'Visa: asks who lodges'); await change(); ok(await open(), 'Visa: blocked until picked');
await p.locator('input[name=gstat-lodger][value=gsp]').check(); await change(); ok(!(await open()), 'Visa: moves once GSP picked' + ((await open()) ? ' (still asks: ' + (await dlgText()).slice(0, 300) + ')' : ''));
// 4 Visa granted (GSP lodged)
await pick('Visa', 'Visa granted');
t = await dlgText(); ok(/Visa grant letter/.test(t), 'Granted: asks grant letter when GSP lodged'); await change(); ok(await open(), 'Granted: blocked without it');
await p.setInputFiles('#gstat-letter', { name: 'grant.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') }); await change(); ok(!(await open()), 'Granted: moves once uploaded');
// Student enrolled: optional acceptance letter offered
await pick('Enrolment', 'Student enrolled'); t = await dlgText(); ok(/\(optional\)/.test(t) || /already in Documents/.test(t), 'Enrolled: acceptance letter offered as optional'); await p.locator('.gstat button', { hasText: /^Cancel$/ }).click(); await wait(300);
ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
console.log(`${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0); })().catch(e=>{console.log('THROW',e.message);process.exit(1)});
