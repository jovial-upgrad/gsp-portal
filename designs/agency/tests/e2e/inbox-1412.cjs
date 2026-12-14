// Jovial, 14 Dec (Inbox made as Nesil's): no category suggestion (Linked or not and Category filters kept), the Not
// linked nudge's close asks "Move this mail to Others?", the application picker groups the students the mail names
// first, marked "named in the mail", and Admin › Emails › Mail Categories has no Outlook source or suggestion words.
const { chromium } = require('playwright');
const URL = require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
async function open(b, role) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.addInitScript((r) => { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } }, role);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.setDefaultTimeout(60000);
  await p.goto(URL + '#home'); await p.waitForSelector('.shell'); await wait(1500);
  return { ctx, p, errs };
}
(async () => {
  const b = await chromium.launch();
  {
    const { ctx, p, errs } = await open(b, 'gsp-team');
    await p.locator('.shell__side nav button', { hasText: /^Inbox/ }).first().click(); await wait(900);
    ok((await p.locator('#mb-topic').count()) === 1 && /Linked or not/.test(await p.locator('main').innerText()), 'the Category and Linked or not filters stay');
    // 14 Dec: To sort: not linked, no category, or either
    await p.locator('#mb-sort').click(); await wait(250);
    const sortOpts = (await p.locator('[role=listbox] [role=option]').allInnerTexts()).map((x) => x.replace(/\s*\d+$/, '').trim());
    ok(sortOpts.join('|') === 'Sorted or not|Not linked|No category|Not linked or no category', `To sort offers ${sortOpts.join(', ')}`);
    await p.locator('[role=listbox] [role=option]', { hasText: 'Not linked or no category' }).click(); await wait(500);
    const rows = await p.locator('.mbx__row').count();
    ok(rows > 0, `To sort › Not linked or no category lists ${rows} mails`);
    await p.locator('#mb-sort').click(); await wait(250); await p.locator('[role=listbox] [role=option]', { hasText: 'Sorted or not' }).click(); await wait(400);
    await p.locator('.mbx__row').first().click(); await wait(600);
    ok((await p.locator('.mbx__facts').count()) === 1 && (await p.locator('.mbx__hint').count()) === 0 && !/Looks like/.test(await p.locator('main').innerText()), 'a mail has its Category, and no “Looks like …” suggestion');
    // a Not linked mail: the picker
    await p.locator('.mbx__row', { hasText: 'Not linked' }).first().click(); await wait(600);
    const nudge = p.locator('.mbx__nudge');
    ok((await nudge.count()) === 1, 'a Not linked mail shows the nudge');
    await nudge.locator('.imp__btn').first().click(); await wait(400);
    const panel = p.locator('.imp__panel');
    const groups = await panel.locator('.imp__group').allInnerTexts();
    const notes = await panel.locator('.imp__opt-note').allInnerTexts();
    ok(groups[groups.length - 1] === 'All applications' && groups.every((g) => ['The mail names this student', 'All applications'].includes(g)), `the picker: grouped, named students first (${groups.join(' | ')})`);
    ok(/^GSP-\d+$/.test(notes[notes.length - 1]), `each option notes its GSP ID (${notes[notes.length - 1]})`);
    // a mail that names its student: that application first, marked
    await p.keyboard.press('Escape'); await wait(300);
    const named = p.locator('.mbx__row', { hasText: 'Not linked' });
    let found = false;
    for (let i = 0; i < await named.count() && !found; i++) {
      await named.nth(i).click(); await wait(500);
      await p.locator('.mbx__nudge .imp__btn').first().click(); await wait(400);
      const g = await p.locator('.imp__panel .imp__group').allInnerTexts();
      if (g[0] === 'The mail names this student') {
        found = true;
        ok(/named in the mail$/.test((await p.locator('.imp__panel .imp__opt-note').allInnerTexts())[0]), 'a named student’s application comes first, marked “named in the mail”');
      }
      await p.keyboard.press('Escape'); await wait(300);
    }
    ok(found, 'a Not linked mail that names its student groups it first');
    await p.locator('.mbx__row', { hasText: 'Not linked' }).first().click(); await wait(500);
    // the close asks first
    const x = nudge.getByRole('button', { name: 'Close: this mail isn’t about an application' });
    ok((await x.count()) === 1, 'the nudge’s close says the mail isn’t about an application');
    await x.click(); await wait(400);
    const dlg = p.getByRole('alertdialog', { name: 'Move this mail to Others?' });
    ok((await dlg.count()) === 1 && /link or forward it later/.test(await dlg.innerText()), 'it asks “Move this mail to Others?” first');
    await dlg.getByRole('button', { name: 'Cancel' }).click(); await wait(300);
    ok((await p.locator('.mbx__nudge').count()) === 1, 'Cancel keeps it Not linked');
    await x.click(); await wait(400);
    await p.getByRole('alertdialog', { name: 'Move this mail to Others?' }).getByRole('button', { name: 'Move to Others' }).click(); await wait(600);
    ok((await p.locator('.mbx__nudge').count()) === 0 && /Moved to Others by you/.test(await p.locator('main').innerText()), 'Move to Others: the nudge goes, and the mail says who moved it');
    ok(errs.length === 0, `no page errors (${errs.join('; ')})`);
    await ctx.close();
  }
  {
    const { ctx, p, errs } = await open(b, 'gsp-admin');
    await p.locator('.shell__side nav button', { hasText: /^User Roles/ }).first().click(); await wait(500);
    await p.locator('.pfly [role=menuitem]', { hasText: /^\s*Inbox\s*$/ }).first().click(); await wait(900);
    const panel = p.locator('.cfg__panel', { hasText: 'Mail Categories' });
    const t = await panel.innerText();
    ok((await panel.count()) === 1 && !/Outlook|Portal|suggestion|Suggestion/.test(t), 'Mail Categories: no “From Outlook”, no Portal tag, no suggestion words');
    await panel.getByRole('button', { name: /^More for Offer/ }).click(); await wait(300);
    ok((await p.getByRole('menuitem', { name: 'Rename Category' }).count()) === 1, 'a category’s menu: Rename Category');
    await p.keyboard.press('Escape');
    ok(errs.length === 0, `no page errors (${errs.join('; ')})`);
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
