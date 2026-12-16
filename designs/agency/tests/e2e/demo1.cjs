// Deepesh's Demo 1 review (30 Nov), built 3 Dec (Jovial): admins change and transfer; one email, one account; phone
// flags; Pending review / Re-upload requested next to the name (14 Dec: tech's names) with an upload in each card; Send back until the agreement is
// signed; document history; the larger preview; toasts top-centre; passport names; More on every GSP role's phone bar.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/index.html')).href;
let pass = 0, fail = 0;
const ok = (l, c, x = '') => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${l}${x ? '  ' + x : ''}`); };
const wait = (p, ms = 500) => p.waitForTimeout(ms);
const JPG = (name) => ({ name, mimeType: 'image/jpeg', buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46]) });
const PDF = (name) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 x') });
(async () => {
  const b = await chromium.launch();
  const errs = [];
  const open = async (hash, role = 'rp-admin', vp = { width: 1440, height: 900 }) => {
    const ctx = await b.newContext({ viewport: vp });
    await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
    const p = await ctx.newPage(); p.setDefaultTimeout(60000);
    p.on('pageerror', (e) => errs.push(hash + ': ' + e.message));
    await p.goto(URL + '#' + hash); await wait(p, 2000);
    return { p, ctx };
  };
  const sheet = (p) => p.locator('.sheet').last();
  const nav = async (p, n) => { await p.locator('.pnav__item', { hasText: new RegExp(`^\\s*${n}\\s*$`) }).first().click(); await wait(p, 900); };

  /* ---------- Become a partner: the email's help text, one account per email, the phone's flag ---------- */
  { const { p, ctx } = await open('signup');
    ok('sign-up: the email says it gets admin rights and sees commissions', (await p.locator('#su-email-hint, .field:has(#su-email) .field__msg').first().innerText()).includes('This email gets admin rights and will see commissions.'));
    ok('phone: the dial code shows its country’s flag (India)', (await p.locator('.phone__flag').first().innerText()).trim() === '🇮🇳');
    await p.click('#su-phone .. >> .phone__btn').catch(async () => { await p.locator('.phone__btn').first().click(); }); await wait(p, 300);
    const opts = await p.locator('[role=option]').allInnerTexts();
    ok('…and every country in its list has its flag', opts.length > 50 && opts.slice(0, 5).every((t) => /\p{Regional_Indicator}{2}/u.test(t)), opts.slice(0, 2).join(' | '));
    await p.keyboard.press('Escape'); await wait(p, 200);
    // an RP's user
    await p.fill('#su-email', 'ananya@horizonoverseas.in'); await p.locator('#su-email').blur(); await wait(p, 300);
    await p.click('button[type=submit]'); await wait(p, 400);
    ok('unique email: an RP user’s email can’t sign up, said inline', (await p.locator('.field:has(#su-email)').innerText()).includes('already has a GSP account'));
    // a GSP user's
    await p.fill('#su-email', 'ishaan.verma@gsp.upgrad.com'); await wait(p, 300);
    ok('…nor a GSP user’s', (await p.locator('.field:has(#su-email)').innerText()).includes('already has a GSP account'));
    // the same domain is fine
    await p.fill('#su-email', 'someone.new@horizonoverseas.in'); await wait(p, 300);
    ok('…a second person on the same company domain is fine (no domain check)', !(await p.locator('.field:has(#su-email)').innerText()).includes('already has a GSP account'));
    await ctx.close(); }

  /* ---------- Onboarding copy and the commission picker ---------- */
  { const { p, ctx } = await open('portal-setup');
    ok('Home’s contact card: “Finish your onboarding so we can assign you a BDM”', (await p.locator('.home__side').innerText()).includes('Finish your onboarding so we can assign you a BDM'));
    ok('Home says the next step once (audit, 9 Dec): in the setup card, no second Next step card', (await p.locator('.nstep').count()) === 0 && /business details/i.test(await p.locator('main').innerText()));
    ok('no commission statements recipient in the details form (8 Dec)', (await p.locator('#su-cemail').count()) === 0 && !(await p.locator('body').innerText()).includes('Commission statements'));
    await ctx.close(); }

  /* ---------- RP side: a rejected document, its own upload, the history, one notification ---------- */
  { const { p, ctx } = await open('portal-sent-back');
    ok('Home: the next step names the document to upload', /Next: upload a new PAN card/.test(await p.locator('.nstep').innerText()), await p.locator('.nstep').innerText());
    await p.locator('button[aria-label^="Notifications"]:visible').first().click(); await wait(p, 500);
    const titles = await p.locator('.inote__title').allInnerTexts();
    ok('one notification for the send-back', titles.filter((t) => /rejected/i.test(t)).length === 1 && titles.some((t) => t.includes('GSP rejected 1 document')), titles.join(' | '));
    await p.keyboard.press('Escape'); await wait(p, 300);
    await p.locator('.nstep').getByRole('button', { name: /Go to your documents/ }).click(); await wait(p, 800);
    const card = p.locator('.sdoc.is-rejected').first();
    ok('Profile › Documents: the rejected one reads “Re-upload requested”, next to its name', (await card.locator('.sdoc__name').innerText()).includes('Re-upload requested'));
    ok('…with GSP’s reason', (await card.innerText()).includes('Why it was rejected'));
    ok('…its own “Upload new document” inside the card', (await card.getByText('Upload new document').count()) === 1);
    ok('…the RP can open the rejected file', (await card.getByRole('button', { name: /Open rejected file/ }).count()) === 1);
    ok('…a verified one reads Verified beside its name; “Under review” and “Verifying” are gone here', (await p.locator('.sdoc__name').allInnerTexts()).some((t) => t.includes('Verified')) && !(await p.locator('main').innerText()).includes('Under review'));
    await card.getByRole('button', { name: /Open rejected file/ }).click(); await wait(p, 600);
    ok('preview: a larger window with zoom and rotate', (await p.locator('.dprev__tools').count()) === 1 && ((await p.locator('.sheet.dprev').boundingBox()).width > 800));
    await p.getByRole('button', { name: 'Zoom in' }).click(); await p.getByRole('button', { name: 'Rotate' }).click(); await wait(p, 300);
    ok('…zoom in (125%) and rotate (90°)', (await p.locator('.dprev__zoom').innerText()).trim() === '125%' && (await p.locator('.dprev__view').getAttribute('data-turn')) === '90');
    await sheet(p).getByRole('button', { name: 'Close' }).first().click(); await wait(p, 500);
    const input = card.locator('input[type=file]');
    await input.setInputFiles(PDF('PAN-card-new.pdf')); await wait(p, 1800);
    const done = p.locator('.sdoc', { hasText: 'PAN card' }).first();
    ok('…a new file: “New file ready”, and Send to GSP again turns on', (await done.innerText()).includes('New file ready') && (await p.locator('.pdocs__send').getByRole('button', { name: /Send to GSP again/ }).isEnabled()));
    // Jovial, 4 Dec: before the agreement is signed the history is open from the start
    ok('…history open before the agreement is signed', (await done.getByRole('button', { name: /History/ }).getAttribute('aria-expanded')) === 'true');
    const hist = await done.locator('.dhist__list').innerText();
    ok('document history: the earlier file, Rejected, who uploaded it, GSP’s reason (view only)', hist.includes('PAN-card.jpg') && hist.includes('Re-upload requested') && hist.includes('Uploaded by') && hist.includes('blurred') && (await done.locator('.dhist__list input, .dhist__list [type=file]').count()) === 0, hist.replace(/\s+/g, ' ').slice(0, 200));
    await p.locator('.pdocs__send').getByRole('button', { name: /Send to GSP again/ }).click(); await wait(p, 1500);
    ok('…sent again: the document is Under review', (await p.locator('.sdoc', { hasText: 'PAN card' }).first().locator('.sdoc__name').innerText()).includes('Pending review'));
    await ctx.close(); }

  /* ---------- RP side: change admins (add, remove, transfer), logged ---------- */
  { const { p, ctx } = await open('home');
    await p.locator('.topend__me, .pnav__item:has-text("Profile")').first().click(); await wait(p, 800);
    await p.getByRole('tab', { name: 'Branches and team' }).click(); await wait(p, 500);
    await p.getByRole('button', { name: 'Change admins' }).click(); await wait(p, 500);
    const boxes = sheet(p).locator('input[type=checkbox]');
    const n = await boxes.count();
    for (let i = 0; i < n; i++) if (await boxes.nth(i).isChecked()) await boxes.nth(i).uncheck({ force: true });
    await sheet(p).getByRole('button', { name: 'Save' }).click(); await wait(p, 300);
    ok('Change admins: at least one admin, always', (await sheet(p).innerText()).includes('Keep at least one RP Admin.'));
    await sheet(p).locator('label', { hasText: 'Karthik Nair' }).click(); await wait(p, 200);
    await sheet(p).getByRole('button', { name: 'Save' }).click(); await wait(p, 600);
    const t = await p.locator('main').innerText();
    ok('…transfer: Karthik Nair is the RP Admin now; the one who signed in steps down', /RP Admin\s+Karthik Nair/.test(t) && !/RP Admin\s+[^\n]*\(you\)/.test(t), (await p.locator('.tadmins').innerText()));
    ok('…logged on Branches and team', t.includes('Admins changed: Karthik Nair made RP Admin'));
    await p.getByRole('button', { name: 'Invite team member' }).click(); await wait(p, 400);
    await p.fill('#tm-name', 'Rohan Desai'); await p.fill('#tm-email', 'rohan.desai@gsp.upgrad.com'); await p.fill('#tm-phone', '98450 11111');
    await sheet(p).getByRole('button', { name: 'Send invitation' }).click(); await wait(p, 300);
    ok('unique email: a GSP user can’t be invited to an RP’s team', (await sheet(p).innerText()).includes('already has a GSP account'));
    await ctx.close(); }

  /* ---------- RP Ops: Under review, Send back until the agreement is signed, history, the log, admins ---------- */
  { const { p, ctx } = await open('home', 'rp-ops');
    await nav(p, 'Recruitment partners'); await p.locator('.irow__open', { hasText: 'Colombo' }).click(); await wait(p, 800);
    await p.getByRole('tab', { name: /^Documents/ }).click(); await wait(p, 500);
    const owner = p.locator('.ops-doc', { hasText: 'Owner’s ID' });
    ok('RP Ops: the sent-back one reads “Re-upload requested”, next to its name', (await owner.innerText()).includes('Re-upload requested'));
    ok('…no upload or edit of the RP’s documents', (await p.locator('.ops-doc input[type=file]').count()) === 0 && (await p.locator('.ops-doc').getByRole('button', { name: /^(Upload|Replace|Edit)/ }).count()) === 0);
    ok('…a verified document has no Send back (Jovial, 16 Dec)', (await p.getByRole('button', { name: /^Send back Company profile/ }).count()) === 0);
    const reg = p.locator('.ops-doc', { hasText: 'Business registration certificate' });
    await reg.locator('.ops-hist-btn').click(); await wait(p, 400);
    { const h = await p.locator('.sheet, [role=dialog]').last().innerText();
      ok('document history (pop-up, 16 Dec): the earlier file, sent back, with the reason and who decided', h.includes('Shop_licence.pdf') && /shop licence/i.test(h) && h.includes('Garima Bhardwaj'), h.slice(0, 300)); }
    await p.keyboard.press('Escape'); await wait(p, 300);
    // Jovial, 16 Dec: no Send back on verified documents; the RP uploads Owner’s ID again, then RP Ops sends it back
    await owner.getByRole('button', { name: /Prototype: the RP uploads/ }).click(); await wait(p, 400);
    await owner.getByRole('button', { name: /^Send back/ }).click(); await wait(p, 500);
    const st = await sheet(p).innerText();
    ok('Send back: says what it does, and asks the question', st.includes('Rejects this document and sends it to the RP to fix.') && st.includes('What’s wrong, and what should the RP fix?') && !st.includes('undoes'), st.replace(/\s+/g, ' ').slice(0, 220));
    await sheet(p).getByRole('button', { name: 'Reject and send back' }).click(); await wait(p, 300);
    ok('…the answer is required', (await sheet(p).locator('.field__msg--error').count()) === 1);
    await p.fill('#ops-why', 'The profile is from 2019. Upload this year’s.'); await sheet(p).getByRole('button', { name: 'Reject and send back' }).click(); await wait(p, 600);
    const tb = await p.locator('.toast-wrap:has(.toast) .toast').first().boundingBox();
    ok('toast: top centre', !!tb && tb.y < 120 && Math.abs(tb.x + tb.width / 2 - (272 + (1440 - 272) / 2)) < 40, JSON.stringify(tb));
    await owner.getByRole('button', { name: /Prototype: the RP uploads/ }).click(); await wait(p, 400);
    ok('…the RP’s new file: Under review, the rejected one in its history', (await owner.innerText()).includes('Pending review') && /sent back (once|twice)/.test(await owner.innerText()) && (await owner.locator('.ops-hist-btn').count()) === 1, await owner.innerText());
    await owner.getByRole('button', { name: /^Preview/ }).click(); await wait(p, 500);
    ok('preview: the larger window, zoom and rotate (RP Ops)', (await p.locator('.dprev__tools').count()) === 1);
    await sheet(p).getByRole('button', { name: 'Close' }).first().click(); await wait(p, 400);
    await p.getByRole('tab', { name: /Logs/ }).click(); await wait(p, 400);
    const logs = await p.locator('main').innerText();
    ok('logs name the document type, never the file', /(Company profile|Owner’s ID) sent back by Rohan Desai/.test(logs) && !/sent back by[^\n]*\.pdf/.test(logs));
    // Horizon's agreement is signed: no Send back on its verified documents
    await nav(p, 'Recruitment partners'); await p.locator('.irow__open', { hasText: 'Horizon' }).click(); await wait(p, 800);
    await p.getByRole('tab', { name: /^Documents/ }).click(); await wait(p, 500);
    ok('after the agreement is signed, Send back isn’t offered on verified documents', (await p.locator('.ops-doc').getByRole('button', { name: /^Send back/ }).count()) === 0);
    // admins, from the RP record
    // R420 (4 Dec): the Team is a tab of its own on the RP record
    await p.getByRole('tab', { name: /^Team/ }).click(); await wait(p, 500);
    ok('no RP Admin line above the team (16 Dec)', (await p.locator('.ops-admins').count()) === 0);
    await p.getByRole('button', { name: 'Change RP Admin' }).click(); await wait(p, 500);
    await sheet(p).locator('label', { hasText: 'Vikram Desai' }).click(); await sheet(p).locator('label', { hasText: 'Ananya Rao' }).click(); await wait(p, 200);
    await sheet(p).getByRole('button', { name: 'Save' }).click(); await wait(p, 600);
    ok('RP Ops changes the RP’s admin (transfer from the one who signed up)', /RP Admin/.test(await p.locator('main tr', { hasText: 'Vikram Desai' }).first().innerText()) && !/RP Admin/.test(await p.locator('main tr', { hasText: 'Ananya Rao' }).first().innerText()));
    await p.getByRole('tab', { name: /Logs/ }).click(); await wait(p, 400);
    ok('…logged', (await p.locator('main').innerText()).includes('Admins changed: Vikram Desai made RP Admin; Ananya Rao now'));
    await ctx.close(); }

  /* ---------- Add a student: the passport's names, nothing greyed ---------- */
  { const { p, ctx } = await open('students-add');
    await p.setInputFiles('#as-file', JPG('priya_lakshmi_raman_passport.jpg')); await wait(p, 2000);
    const first = await p.inputValue('#as-first'), last = await p.inputValue('#as-last');
    ok('passport: both given names to the first name, the surname to the last name', first === 'Priya Lakshmi' && last === 'Raman', `${first} / ${last}`);
    const bg = async (id) => p.locator(`.control:has(#${id})`).evaluate((e) => getComputedStyle(e).backgroundColor);
    ok('…prefilled fields don’t look greyed or locked', (await bg('as-first')) === (await bg('as-email')) && !(await p.locator('#as-first').isDisabled()) && (await p.locator('#as-first').getAttribute('readonly')) === null);
    ok('…a small “From passport” hint', (await p.locator('.field:has(#as-first)').innerText()).includes('From passport'));
    await ctx.close(); }

  /* ---------- More on every GSP role's phone tab bar ---------- */
  for (const role of ['gsp-team', 'institution-partner', 'gsp-admin', 'rp-ops', 'gsp-finance', 'gsp-globalops', 'gsp-recruitment', 'gsp-instops']) {
    const { p, ctx } = await open('home', role, { width: 390, height: 844 });
    const more = p.locator('.tabbar').getByRole('button', { name: /^More/ });
    const tabs = await p.locator('.tabbar .tab').count();
    let items = 0;
    if (await more.count()) { await more.click(); await wait(p, 500); items = await p.locator('.tmore__item').count(); }
    ok(`${role}: phone tab bar has More, holding the other menu pages`, (await more.count()) === 1 && items > 0 && tabs <= 5, `${tabs} tabs, ${items} in More`);
    await ctx.close();
  }

  ok('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
  console.log(`\n${pass} passed, ${fail} failed`);
  await b.close();
  process.exit(fail ? 1 : 0);
})();
