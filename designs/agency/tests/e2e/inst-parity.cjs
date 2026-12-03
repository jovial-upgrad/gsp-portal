// PARITY: an application as GSP · Institution sees it, against GSP · Admissions. Since the 6 Nov access sheet
// (REVIEW.md › GSP · Institution) GSP · Institution's applications are to look at: Chat, Mail and Submission V,
// Documents and commission not shown. So the same application shows the same content (student, status, Key details,
// chat, mail, Logs) with nothing to change, while GSP · Admissions keeps its controls.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/index.html')).href;
let pass = 0;
const fails = [];
const ok = (c, m, x = '') => { c ? pass++ : fails.push(m); console.log((c ? 'PASS ' : 'FAIL ') + ' ' + m + (x && !c ? '  ' + x : '')); };

(async () => {
  const b = await chromium.launch();
  const open = async (role, hash) => {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
    await ctx.addInitScript((r) => { try { localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); } catch {} }, role);
    const p = await ctx.newPage(); p.setDefaultTimeout(90000);
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(URL + '#' + hash); await p.waitForSelector('.ahead__title');
    await p.waitForTimeout(1600);
    return { p, ctx, errs };
  };
  const tabs = async (p) => (await p.locator('[role=tab]:not(.akeys__tabs *)').allInnerTexts()).map((t) => t.replace(/\s*\d+$/, '').trim());
  const buttons = (p, sel = 'main') => p.locator(`${sel} button:visible`).evaluateAll((e) => e.map((x) => (x.getAttribute('aria-label') || x.textContent).trim().replace(/\s+/g, ' ')).filter(Boolean));
  // 3 Dec: Key details in tabs; the shown panel (Course details), or every panel's rows
  const side = async (p, all = false) => (all ? (await p.locator('.abody__side .acard--keys .cdl__row').allTextContents()).join(' ') : await p.locator('.abody__side .akeys__panel:not([hidden])').innerText()).replace(/\s+/g, ' ');
  const read = async (p) => {
    const o = { title: await p.locator('.ahead__title').innerText(), course: await p.locator('.ahead__course').innerText(), st: await p.locator('.ahead__st').innerText(), msgs: (await p.locator('.achat__list > li').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').replace(/\d{1,2}:\d\d ?[ap]m/g, '')) }; // times are relative to when the page opened
    await p.getByRole('tab', { name: /^Logs/ }).click(); await p.waitForTimeout(500);
    o.logs = (await p.locator('.aact__text').allInnerTexts());
    await p.getByRole('tab', { name: /^Chat/ }).click(); await p.waitForTimeout(400);
    return o;
  };

  for (const hash of ['application-offer', 'application-reupload']) {
    const A = await open('gsp-team', hash);
    const I = await open('institution-partner', hash);
    const T = (m) => `${hash}: ${m}`;
    // the same application, the same content
    const a = await read(A.p), i = await read(I.p);
    ok(a.title === i.title && a.course === i.course && a.st === i.st, T('the same student, course and status: ' + i.title + ' · ' + i.st));
    ok(JSON.stringify(a.msgs) === JSON.stringify(i.msgs) && i.msgs.length > 0, T(`the same chat (${i.msgs.length} messages)`));
    ok(JSON.stringify(a.logs) === JSON.stringify(i.logs) && i.logs.length > 0, T(`the same Logs (${i.logs.length} lines)`));
    const strip = (s) => s.replace(/ Defer\b/g, '');
    ok(strip(await side(A.p)).startsWith(strip(await side(I.p)).slice(0, 200)), T('the same Key details'));
    // GSP · Institution: to look at
    ok(JSON.stringify(await tabs(I.p)) === JSON.stringify(['Chat', 'Mail', 'Submission', 'Logs']) && JSON.stringify(await tabs(A.p)) === JSON.stringify(['Chat', 'Mail', 'Documents', 'Submission', 'Logs']), T('tabs: GSP · Institution has no Documents (Chat, Mail, Submission, Logs); GSP · Admissions has them all'));
    ok((await I.p.locator('.iviewonly').allInnerTexts()).some((x) => x.includes('View only: the Institution Team can look at this page, not change it.')), T('GSP · Institution: the view-only line'));
    const ib = await buttons(I.p), ab = await buttons(A.p);
    const CHANGE = /^(Change status|Request document|Request conditions|Send|Defer|Add the |Edit the |Reassign the application|Change the application BDM)/;
    ok(!ib.some((x) => CHANGE.test(x)) && (await I.p.locator('#achat-input').count()) === 0 && (await I.p.locator('.gstat__change').count()) === 0, T('GSP · Institution: nothing to change (no status, chat box, requests or Key details pencils)'), ib.filter((x) => CHANGE.test(x)).join('|'));
    ok(['Change status', 'Request document', 'Request conditions'].every((x) => ab.includes(x)) && (await A.p.locator('#achat-input').count()) === 1, T('GSP · Admissions: Change status, the chat box and its requests'));
    ok(!(await side(I.p, true)).includes('Base commission') && !(await I.p.locator('main').innerText()).includes('Commission'), T('GSP · Institution: no commission'));
    // Mail: to read, not to write
    await I.p.getByRole('tab', { name: /^Mail/ }).click(); await I.p.waitForTimeout(600);
    const im = await I.p.locator('.gmail__item').count();
    ok(!(await buttons(I.p, 'main [role=tabpanel]')).some((x) => /^(New mail|Reply)$/.test(x)), T(`GSP · Institution › Mail: ${im} mails to read, no New mail`));
    if (im) { await I.p.locator('.gmail__item').first().click(); await I.p.waitForTimeout(500); ok(!(await buttons(I.p, 'main [role=tabpanel]')).some((x) => /^(Reply|Forward)$/.test(x)), T('…an open mail has no Reply')); }
    // Submission: to look at
    await I.p.getByRole('tab', { name: /^Submission/ }).click(); await I.p.waitForTimeout(600);
    ok(!(await buttons(I.p, 'main [role=tabpanel]')).some((x) => /^(Edit|Submit|Save)$/.test(x)) && (await I.p.locator('#gsub-ref-input:not([disabled])').count()) === 0, T('GSP · Institution › Submission: nothing to change'));
    ok(A.errs.length === 0 && I.errs.length === 0, T('no page errors ' + [...A.errs, ...I.errs].join(' | ')));
    await A.ctx.close(); await I.ctx.close();
  }

  // RP Admin's application page is its own
  {
    const { p, ctx, errs } = await open('rp-admin', 'application-offer');
    ok(JSON.stringify(await tabs(p)) === JSON.stringify(['Chat', 'Documents', 'Commission', 'Logs']), 'RP Admin: Chat, Documents, Commission, Logs: ' + (await tabs(p)));
    ok((await p.locator('.gstat__change').count()) === 0 && (await p.locator('.aperson .acard__title').innerText()) === 'Your GSP contact', 'RP Admin: no status change; its GSP contact');
    ok(errs.length === 0, 'no errors (RP): ' + errs.join('|'));
    await ctx.close();
  }

  await b.close();
  console.log(`${pass} passed, ${fails.length} failed`);
  process.exit(fails.length ? 1 : 0);
})();
