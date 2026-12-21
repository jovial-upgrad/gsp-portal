const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0, fail = 0;
const ok=(c,m,d)=>{ c ? pass++ : fail++; console.log((c?'PASS ':'FAIL ')+m+(!c&&d?' :: '+d:'')); };
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('init')) { localStorage.setItem('gsp-proto-role', 'gsp-team'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} });
const p = await ctx.newPage(); p.setDefaultTimeout(90000); const errs=[];  p.on('pageerror', e => errs.push(e.message));
await p.goto(URL + '#home'); await p.waitForSelector('.shell__side nav button'); await wait(1800);
await p.locator('.shell__side nav button', { hasText: /^Applications$/ }).first().click(); await p.waitForSelector('.arow'); await wait(1000);
// 18 Nov (R189–R196): stages move one way for Admissions (only Global Ops moves one back), so walk an application from
// Quality check forward (2 Dec stage names): Rohan Gupta's GSP-23944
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
// 1 Submitted to university, at its entry status With the university
await pick('Submitted to University', 'Additional documents sent to university');
let t = await dlgText(); ok(/University reference ID/.test(t) && /No reference ID/.test(t), 'Submitted: asks reference or No reference ID');
await p.locator('#gstat-ref').fill(''); await change(); ok(await open(), 'Submitted: blocked without a reference');
await p.locator('#gstat-ref').fill('NU-2611407'); await change(); ok(!(await open()), 'Submitted: moves once the reference is in');
// 2 Conditional offer
await pick('Offer Received', 'Conditional offer');
t = await dlgText(); ok(/Conditional offer letter/.test(t), 'CoL: asks for the letter');
if (/already in Documents/.test(t)) { await change(); ok(!(await open()), 'CoL: letter already in Documents, so it moves'); }
else { await change(); ok(await open(), 'CoL: blocked without the letter'); await p.setInputFiles('#gstat-letter', { name: 'col.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') }); await change(); ok(!(await open()), 'CoL: moves once uploaded'); }
// UoL: no copy on file yet; 2 Dec: it lives at Deposit
await pick('Deposit', 'Unconditional offer'); t = await dlgText(); ok(/Unconditional offer letter/.test(t), 'UoL: asks for the letter'); await change(); ok(await open(), 'UoL: blocked without the letter');
await p.setInputFiles('#gstat-letter', { name: 'uol.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') }); await change(); ok(!(await open()), 'UoL: moves once uploaded');
// Confirmation letter (2 Dec: was the acceptance letter); 3 Dec: one name everywhere, the destination's own is the hint
await pick('Confirmation Letter', /^\s*Confirmation letter received/); t = await dlgText(); ok(/Confirmation letter/.test(t) && !/Confirmation letter \(/.test(t) && /In the UK this is the Confirmation of Acceptance for Studies \(CAS\)/.test(t), 'Confirmation letter: asks for the Confirmation letter, the CAS only as the hint under it'); await change(); ok(await open(), 'Confirmation letter: blocked without it');
await p.setInputFiles('#gstat-letter', { name: 'coe.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') }); await change();
// 17 Nov (after the Finance demo): commission is forecast from Confirmation letter received, so Key details' fees come first
t = await dlgText(); ok((await open()) && /Add the tuition fee, scholarship and course start date in Key details › Contract details first/.test(t), 'Confirmation letter: with the letter, still waits for the fees in Key details (commission is forecast from here)');
await p.locator('.gstat-fees').click(); await wait(600);
ok(!(await open()), 'Confirmation letter: Go to the fees in Key details closes the dialog');
// Jovial, 18 Dec (Q12): Contract details is one frame: Edit (the fee link may have opened it), fill, Save
const cpan = p.locator('[data-keytab="contract"]'); if (!(await p.locator('#cfr-fee').count())) await cpan.locator('.cfr__head button').click(); await p.waitForSelector('#cfr-fee');
await p.locator('#cfr-fee').fill('17500'); await p.locator('#cfr-schol').fill('0'); await p.locator('#cfr-start').fill('2027-01-25'); await cpan.getByRole('button', { name: 'Save' }).click(); await wait(500);
await pick('Confirmation Letter', /^\s*Confirmation letter received/);
await p.setInputFiles('#gstat-letter', { name: 'coe.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') }); await change(); ok(!(await open()), 'Confirmation letter: moves once the fees are in' + ((await open()) ? ' (still asks: ' + (await dlgText()).slice(0, 300) + ')' : ''));
// 3 Visa decision pending (2 Dec: Visa lodgement pending is dropped; who lodges, and the lodgement proof, come in here)
await pick('Visa', 'Visa decision pending');
t = await dlgText(); ok(/Who lodges the visa/.test(t), 'Visa: asks who lodges'); await change(); ok(await open(), 'Visa: blocked until picked');
await p.locator('input[name=gstat-lodger][value=gsp]').check(); await wait(200);
t = await dlgText(); ok(/Visa lodgement proof/.test(t), 'Visa: GSP lodges, so it asks for the lodgement proof'); await change(); ok(await open(), 'Visa: blocked without the lodgement proof');
await p.setInputFiles('#gstat-letter', { name: 'immi_lodgement.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') }); await change(); ok(!(await open()), 'Visa: moves once GSP picked and the proof is in' + ((await open()) ? ' (still asks: ' + (await dlgText()).slice(0, 300) + ')' : ''));
// 4 Visa granted (GSP lodged)
await pick('Visa', 'Visa granted');
t = await dlgText(); ok(/Visa grant letter/.test(t), 'Granted: asks grant letter when GSP lodged'); await change(); ok(await open(), 'Granted: blocked without it');
await p.setInputFiles('#gstat-letter', { name: 'grant.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') }); await change(); ok(!(await open()), 'Granted: moves once uploaded');
// Jovial, 17 Dec: Student enrolled asks nothing for the Confirmation letter (it came in at Confirmation letter received)
await pick('Enrolment', 'Student enrolled'); t = await dlgText(); ok(!(await p.locator('#gstat-letter').count()) && !/\(optional\)/.test(t) && !/already in Documents/.test(t) && !/Confirmation of Acceptance/.test(t), 'Enrolled: no Confirmation letter upload, no note about it', t.slice(0, 300));
// Jovial, 17 Dec: the footer holds only Cancel and Change status (no Deferred line, no Logs note)
{ const ft = (await p.locator('.gstat .asf').first().innerText()).replace(/\s+/g, ' ').trim(); ok(!/Deferred needs|goes into Logs|Ask the Institution team/.test(ft) && (await p.locator('.gstat .asf .asf__note').count()) === 0 && (await p.locator('.gstat .asf button').count()) === 2, 'footer: only Cancel and Change status', ft); }
await p.locator('.gstat button', { hasText: /^Cancel$/ }).click(); await wait(300);
// Jovial, 17 Dec: Deferred can be picked with no later intake; the body (not the footer) says why and asks the
// Institution team to add one, which marks the application so T109 makes the Institution team's task (rules.mjs checks the task)
await pick('Visa', /^Deferred/);
{ const box = p.locator('.gstat .gstat-defer'); t = await dlgText();
  ok((await box.count()) === 1 && /No intake after .+ yet/.test(await box.innerText()), 'Deferred, no later intake: the body explains it under the status', t.slice(0, 300));
  ok((await p.locator('.gstat .gstat-defer .gstat-ask', { hasText: /^Ask the Institution team to add one$/ }).count()) === 1, 'Deferred: the Ask the Institution team to add one action shows');
  ok((await p.locator('.gstat .asf .asf__note').count()) === 0 && !/goes into Logs|Deferred needs/.test(await p.locator('.gstat .asf').first().innerText()), 'Deferred: nothing in the footer, no Logs note');
  ok(await p.locator('.gstat button', { hasText: /^Change status$/ }).isDisabled(), 'Deferred: Change status waits for the intake');
  await p.locator('.gstat .gstat-ask').click(); await wait(500);
  ok(/The Institution team was asked on/.test(await box.innerText()) && !(await p.locator('.gstat .gstat-ask').count()), 'Deferred: sent, it says when the Institution team was asked'); }
await p.locator('.gstat button', { hasText: /^Cancel$/ }).click(); await wait(300);
// another status at the same stage shows no ask
await pick('Visa', 'Visa decision pending'); ok(!(await p.locator('.gstat .gstat-defer').count()), 'another status: no intake ask');
await p.locator('.gstat button', { hasText: /^Cancel$/ }).click(); await wait(300);
// Jovial, 17 Dec: no GSP Assist card offering a university letter from the mail
ok(!(await p.locator('.gnudge').count()) && !/we’ve received the|Yes, add to documents/.test(await p.locator('main').first().innerText()), 'no GSP Assist mail-letter card on the application');
ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
console.log(`${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0); })().catch(e=>{console.log('THROW',e.message);process.exit(1)});
