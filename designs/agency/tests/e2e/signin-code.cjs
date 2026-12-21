// Sign in with an email and a code, in every role (Nesil, 23 Nov; Jovial, 3 Dec: final, R340): no passwords. The
// email, Send code, then the 6-digit code (000000 in the prototype); a wrong code says so; five pause sign-in; an
// email with no account is told the same and no code works. Become a partner: four fields, no password (R341).
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/index.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0;
const fails = [];
const ok = (m, c, extra = '') => (c ? (pass++, console.log('PASS ', m)) : (fails.push(m), console.log('FAIL ', m, extra)));
const typeCode = async (p, code) => {
  await p.locator('#si-code, [id$="-code"] input, input[autocomplete="one-time-code"]').first().click().catch(() => {});
  await p.keyboard.type(code, { delay: 30 });
};
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (role, hash) => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); sessionStorage.setItem('init', '1'); } } catch {} }, role);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(`${role}: ${e.message}`));
    await p.goto(URL + '#' + hash); await wait(1800);
    return { p, ctx };
  };

  for (const [role, label, email, first] of [['rp-admin', 'RP Admin', 'nesil@upgard.com', 'Nesil'], ['institution-partner', 'GSP · Institution', 'raj.shamani@gsp.upgrad.com', 'Raj'], ['gsp-team', 'GSP · Admissions (21 Dec: on the GSP sign-in)', 'freddy.forrest@gsp.upgrad.com', 'Freddy'], ['gsp-admin', 'GSP · Admin', 'ishaan.verma@gsp.upgrad.com', 'Ishaan'], ['rp-ops', 'GSP · RP Ops', 'rohan.desai@gsp.upgrad.com', 'Rohan'], ['gsp-finance', 'GSP · Finance', 'raj.shamani@gsp.upgrad.com', 'Raj'], ['gsp-view', 'GSP · View Only', 'raj.shamani@gsp.upgrad.com', 'Raj'], ['gsp-globalops', 'GSP · Global Ops', 'raj.shamani@gsp.upgrad.com', 'Raj'], ['gsp-recruitment', 'GSP · Recruitment', 'raj.shamani@gsp.upgrad.com', 'Raj'], ['gsp-instops', 'GSP · Institution Ops', 'raj.shamani@gsp.upgrad.com', 'Raj']]) {
    const { p, ctx } = await open(role, 'signin');
    const main = () => p.locator('.auth-form, .welcome').first().innerText();
    ok(`${label}: an email and Send code; no password, no Forgot password`, (await p.locator('#si-id').count()) === 1 && (await p.locator('input[type=password]').count()) === 0 && !/password\?|Forgot|Set up your password/i.test(await main()) && (await p.getByRole('button', { name: 'Send code' }).count()) === 1);
    await p.getByRole('button', { name: 'Send code' }).click(); await wait(200);
    ok(`${label}: …Send code with no email asks for it`, /Enter your (GSP )?email\./i.test(await main()));
    await p.fill('#si-id', email);
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForSelector('.code-mark', { timeout: 15000 }).catch(() => {}); await wait(600);
    ok(`${label}: the code step, to the masked email`, (await main()).includes('Check your email') && (await main()).includes(`${email[0]}`) && (await main()).includes('@' + email.split('@')[1]) && !(await main()).includes(email));
    ok(`${label}: …Send a new code waits 30 seconds`, /Send a new code in 0:\d\d/.test(await main()));
    await typeCode(p, '123456'); await wait(1000);
    ok(`${label}: a wrong code says so`, (await main()).includes('That code doesn’t match'));
    await typeCode(p, '000000'); await wait(1000);
    ok(`${label}: 000000 signs in: Welcome back, ${first}`, (await main()).includes(`Welcome back, ${first}`));
    await p.waitForSelector('.shell__side', { timeout: 30000 }).catch(() => {});
    ok(`${label}: …and the portal opens`, (await p.locator('.shell__side').count()) === 1);
    await ctx.close();
  }

  // an email with no account: told the same, and no code works; five wrong codes pause sign-in
  {
    const { p, ctx } = await open('rp-admin', 'signin');
    await p.fill('#si-id', 'nobody@example.com');
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForSelector('.code-mark', { timeout: 15000 }).catch(() => {}); await wait(600);
    const t = await p.locator('.auth-form').innerText();
    ok('an unknown email is told the same: “If … has an account, we’ve sent it a code”', t.includes('has an account, we’ve sent it a 6-digit code'));
    await typeCode(p, '000000'); await wait(1000);
    ok('…and 000000 doesn’t work for it', (await p.locator('.auth-form').innerText()).includes('That code doesn’t match'));
    for (let i = 0; i < 4; i++) { await typeCode(p, '000000'); await wait(900); }
    ok('five wrong codes pause sign-in for 15 minutes', /Sign-in is paused for 1[45]:\d\d/.test(await p.locator('.auth-form').innerText()));
    await p.getByRole('button', { name: 'Change email' }).click(); await wait(400);
    ok('Change email goes back, the email kept', (await p.inputValue('#si-id')) === 'nobody@example.com');
    await ctx.close();
  }

  // the Prototype panel's states
  {
    const { p, ctx } = await open('rp-admin', 'signin-code');
    ok('#signin-code opens the code step', (await p.locator('.auth-form').innerText()).includes('Check your email'));
    await ctx.close();
    const q = await open('gsp-admin', 'signin-locked');
    ok('#signin-locked in GSP · Admin opens it paused', (await q.p.locator('.auth-form').innerText()).includes('Sign-in is paused'));
    await q.ctx.close();
  }

  // Become a partner (R341): business name, country, mobile number with the flag and dial code, email; no password
  {
    const { p, ctx } = await open('rp-admin', 'signup');
    const t = await p.locator('.signup').innerText();
    ok('Become a partner: Business name, Country, Mobile number, Email', ['Business name', 'Country', 'Mobile number', 'Email'].every((w) => t.includes(w)));
    ok('…no names and no password', (await p.locator('#su-first, #su-last, input[type=password]').count()) === 0 && !/password/i.test(t));
    ok('…the flag and dial code beside the number', (await p.locator('.field:has(#su-phone) .phone__btn').innerText()).includes('+91'));
    ok('…no help text under the email (Jovial, 21 Dec)', !t.includes('This email gets admin rights and will see commissions.'));
    await p.getByRole('button', { name: 'Continue' }).click(); await wait(400);
    ok('…Continue with nothing filled asks for the business name first', (await p.evaluate(() => document.activeElement?.id)) === 'su-biz');
    await p.fill('#su-biz', 'Lotus Study Abroad'); await p.fill('#su-phone', '98450 22222'); await p.fill('#su-email', 'ananya@horizonoverseas.in'); await p.locator('#su-email').blur(); await wait(300);
    ok('…an email already on GSP can’t sign up (R313)', (await p.locator('.field:has(#su-email)').innerText()).includes('already has a GSP account'));
    await p.fill('#su-email', 'hello@lotusstudy.in'); await p.getByRole('button', { name: 'Continue' }).click(); await wait(1600);
    ok('…a new email goes on to the code', (await p.locator('main, .auth').first().innerText()).includes('Check your email'));
    await ctx.close();
  }

  /* ---------- Jovial, 21 Dec: the right code, but no way in ---------- */
  for (const [role, email, says] of [['gsp-team', 'rohit.bansal@gsp.upgrad.com', 'Your access has been turned off.'], ['rp-admin', 'kunal@horizonoverseas.in', 'You no longer have access to']]) {
    const { p, ctx } = await open(role, 'signin');
    await p.fill('#si-id', email);
    await p.getByRole('button', { name: 'Send code' }).click(); await p.waitForSelector('.code-mark', { timeout: 15000 }).catch(() => {}); await wait(600);
    await typeCode(p, '000000'); await wait(1200);
    const t = await p.locator('.auth-form').first().innerText();
    ok(`${role}: ${says} (not signed in)`, t.includes(says) && (await p.locator('.shell__side').count()) === 0, t.slice(0, 200));
    await ctx.close();
  }
  {
    const { p, ctx } = await open('gsp-team', 'signin');
    const t = await p.locator('.auth-form').first().innerText();
    ok('GSP · Admissions: the GSP sign-in (GSP email, with your GSP email, no sign-up)', t.includes('GSP email') && t.includes('Sign in to upGrad GSP with your GSP email.') && !t.includes('Become a GSP partner'), t.slice(0, 200));
    await ctx.close();
  }
  ok('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  await b.close();
  console.log(`${pass} passed, ${fails.length} failed`);
  fails.forEach((f) => console.log('FAIL ', f));
})();
