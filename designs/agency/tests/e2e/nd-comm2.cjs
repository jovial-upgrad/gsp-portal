// Jovial, 15 Dec: (1) a % of tuition notice says how its % is worked out; (2) a withdrawal's credit notes take
// Finance's numbers (no automatic CN-{invoice}), one per invoiced line, and in the upload's review step (Jovial, 17 Dec); (3) the Commissions
// email on RP Admin's Profile and RP Ops' record, one value, every change logged.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const T = (s) => s.replace(/\s+/g, ' ').slice(0, 300);
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const STEP = process.env.STEP || 'all';
(async () => {
  const b = await chromium.launch();
  const open = async (role) => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.setDefaultTimeout(15000);
    await p.goto(URL + '#home'); await p.locator('main').first().waitFor(); await wait(1500);
    return { p, ctx, errs };
  };
  const role = async (p, label) => { await p.click('.proto__rolebtn'); await p.click(`.proto__role:has(.proto__role-name:text-is("${label}"))`); await p.waitForSelector('.shell__side'); await wait(1500); };

  // (1) the notice form's words
  if (STEP === 'all' || STEP === '1') {
    const { p, ctx, errs } = await open('gsp-finance');
    await p.evaluate(() => { location.hash = '#home/setup'; }); await wait(1200);
    await p.locator('main [role=tab]:not(.akeys__tabs *)', { hasText: /^Notices/ }).first().click(); await wait(500);
    const row = p.locator('main tbody tr', { hasText: 'UK tuition offer, January 2027' }).first();
    await row.locator('button').last().click(); await wait(300);
    await p.getByRole('menuitem', { name: /^Edit/ }).first().click(); await wait(800);
    const txt = (await p.locator('[role=dialog]').last().innerText()).replace(/\s+/g, ' ');
    ok(/year 1’s net tuition \(the tuition fee less scholarships and discounts, less the material fee\), once per student\. Paid alone: no agreement commission on that student\./.test(txt), '% of tuition: worked out on year 1’s net tuition, once per student, paid alone');
    ok(!errs.length, 'no page errors: ' + errs.join(' | '));
    await ctx.close();
  }
  if (STEP === 'all' || STEP === '2') {
    const { p, ctx, errs } = await open('gsp-finance');
    await p.evaluate(() => { location.hash = '#home/commission-lines'; }); await p.waitForSelector('main .cln-tab', { timeout: 120000 }); await wait(800);
    const dlg = () => p.locator('[role=dialog]');
    // an invoiced University → GSP line, from its record's More
    await p.locator('#clines-stage-invoiced').click(); await wait(600);
    const rows = p.locator('main .cln-tab tbody tr');
    const id = (await rows.first().locator('.cln-id').innerText()).trim();
    await rows.first().getByRole('button', { name: `Open ${id}` }).click(); await wait(1200);
    const app = (await p.locator('main').innerText()).match(/GSP-\d{3,}/)?.[0];
    await p.locator('main button', { hasText: /^More$/ }).first().click(); await wait(400);
    await p.getByRole('menuitem', { name: 'Student withdrew' }).click(); await wait(800);
    await p.fill('#cwd-date', '2020-01-01'); await wait(300);
    await p.fill('#cwd-why', 'The university says the student left');
    // Jovial, 17 Dec (keeps 15 Dec, Q49/Q50): a credit note number for each invoiced line, empty, Finance's
    const cnIds = await p.locator('input[id^="cwd-cn-"]').evaluateAll((els) => els.map((e) => e.id));
    ok(cnIds.length > 0 && cnIds.includes(`cwd-cn-${id}`), `${id}: a credit note number for each invoiced line (${cnIds.length})`);
    for (let i = 0; i < cnIds.length; i++) await p.fill(`#${cnIds[i]}`, `WD-${i + 1}`);
    await p.locator('main .asf__acts').getByRole('button', { name: 'Record withdrawal' }).click(); await wait(600);
    const ask = T(await p.locator('.confirm').innerText());
    ok(/credited in full \(CN-WD-1 on /.test(ask), 'the confirmation: invoiced lines credited on Finance’s numbers: ' + ask);
    await p.locator('.confirm').getByRole('button', { name: 'Record withdrawal' }).click(); await wait(1000);
    // the upload: a review step asks each invoiced line's number
    await p.locator('main button', { hasText: /^Commission lines$/ }).first().click(); await p.waitForSelector('main .cln-tab', { timeout: 120000 }); await wait(800);
    await p.locator('#clines-stage-invoiced').click(); await wait(600);
    const apps = (await p.locator('main .cln-tab tbody').innerText()).match(/GSP-\d{3,}/g) || [];
    const app2 = apps.find((x) => x !== app);
    await p.getByRole('button', { name: 'Upload withdrawals' }).click(); await wait(600);
    await p.setInputFiles('#cbw-file', { name: 'w.csv', mimeType: 'text/csv', buffer: Buffer.from(`GSP application ID,Withdrew on,Reason\n${app2},2020-01-01,Left before census\n`) }); await wait(600);
    await dlg().last().getByRole('button', { name: 'Review' }).click(); await wait(600);
    const bIds = await p.locator('input[id^="cbw-cn-"]').evaluateAll((els) => els.map((e) => e.id));
    ok(bIds.length > 0, `upload: the review step asks ${bIds.length} credit note number(s)`);
    for (let i = 0; i < bIds.length; i++) await p.fill(`#${bIds[i]}`, `WB-${i + 1}`);
    await dlg().last().getByRole('button', { name: /^Record 1 withdrawal/ }).click(); await wait(600);
    ok(/credited in full \(CN-WB-1 on /.test(T(await p.locator('.confirm').innerText())), 'upload: invoiced lines are credited on Finance’s numbers');
    await p.locator('.confirm').getByRole('button', { name: 'Record withdrawals' }).click(); await wait(1000);
    ok(!errs.length, 'no page errors: ' + errs.join(' | '));
    await ctx.close();
  }
  if (STEP === 'all' || STEP === '3') {
    const { p, ctx, errs } = await open('rp-admin');
    await p.locator('.topend__me, .pnav__item:has-text("Profile")').first().click(); await wait(1200);
    const fact = () => p.locator('#pcomm-value').innerText();
    ok(/^Same as the sign-up email \(\S+@\S+\)$/.test(await fact()), 'RP Admin: ' + (await fact()));
    await p.getByRole('button', { name: /Change the Commissions email/ }).click();
    await p.fill('#pcomm-email', 'not-an-email'); await p.getByRole('button', { name: 'Save' }).click(); await wait(300);
    ok(/Enter a full email address/.test(await p.locator('main').innerText()), 'checked as an email');
    await p.fill('#pcomm-email', 'accounts@horizonoverseas.in'); await p.getByRole('button', { name: 'Save' }).click(); await wait(300);
    ok((await fact()) === 'accounts@horizonoverseas.in', 'RP Admin saves it');
    await role(p, 'GSP · RP Ops');
    await p.locator('.pnav__item, .pnav__group', { hasText: /^\s*Recruitment partners\s*$/ }).first().click(); await wait(1000);
    await p.locator('main tbody tr', { hasText: 'Horizon Overseas' }).first().locator('a, button').first().click(); await wait(1000);
    ok(/Commissions email\s*accounts@horizonoverseas\.in/.test(await p.locator('main').innerText()), 'RP Ops reads the same value');
    await p.getByRole('button', { name: /Edit the details/ }).click(); await wait(500);
    await p.fill('#orp-e-comm', 'bad'); await p.getByRole('button', { name: 'Save' }).last().click(); await wait(300);
    ok(/leave it empty for the sign-up email/.test(await p.locator('[role=dialog]').last().innerText()), 'RP Ops: checked as an email');
    await p.fill('#orp-e-comm', ''); await p.getByRole('button', { name: 'Save' }).last().click(); await wait(500);
    ok(/Same as the sign-up email \(ananya@horizonoverseas\.in\)/.test(await p.locator('main').innerText()), 'RP Ops empties it: Same as the sign-up email');
    await p.locator('main [role=tab]', { hasText: /^Logs/ }).first().click(); await wait(500);
    const logs = (await p.locator('main').innerText()).replace(/\s+/g, ' ');
    ok(/Commissions email changed by [^:]+: the sign-up email → accounts@horizonoverseas\.in/.test(logs) && /Commissions email changed by [^:]+: accounts@horizonoverseas\.in → the sign-up email/.test(logs), 'both changes are in the Logs (who, when, from → to)');
    await role(p, 'RP Admin');
    await p.locator('.topend__me, .pnav__item:has-text("Profile")').first().click(); await wait(1200);
    ok(/^Same as the sign-up email/.test(await fact()), 'RP Admin reads RP Ops’ change');
    ok(!errs.length, 'no page errors: ' + errs.join(' | '));
    await ctx.close();
  }
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
