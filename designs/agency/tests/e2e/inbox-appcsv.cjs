// Jovial with Finance, 2 Dec: mail categories (from the mailbox's settings), a mail linked to one application or several
// (shown on each application's Mail), Reply all on every received mail, and Applications › Download with a column
// picker and a preview. GSP · Admissions (gsp-team) and GSP · Finance, at 1440 and 390.
const { chromium } = require('playwright');
const URL = process.env.GSP_URL || require('url').pathToFileURL(require('path').resolve(__dirname, '../../dist-artifact/gsp-partner-portal.html')).href;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
const T = 90000;
async function open(b, role, width) {
  const ctx = await b.newContext({ viewport: { width, height: width > 900 ? 1000 : 844 }, acceptDownloads: true });
  await ctx.addInitScript((r) => { try { if (!sessionStorage.getItem('init')) { localStorage.clear(); localStorage.setItem('gsp-proto-role', r); localStorage.setItem('gsp-theme', 'light'); localStorage.setItem('gsp-proto-link', JSON.stringify({ mode: 'off', app: '' })); sessionStorage.setItem('init', '1'); } } catch {} }, role);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  p.setDefaultTimeout(T);
  await p.goto(URL + '#home'); await wait(6000); console.log('nav', width, await p.locator('.shell__side nav button').count(), (await p.locator('body').innerText()).slice(0, 120).replace(/\s+/g, ' '));
  const go = async (name) => {
    if (width > 900) return p.locator('.shell__side nav button', { hasText: new RegExp(`^${name}$`) }).first().click();
    const tb = p.locator('.tabbar button', { hasText: new RegExp(`^${name}$`) });
    if (await tb.count()) return tb.first().click();
    await p.locator('.tabbar button', { hasText: /More/ }).first().click(); await wait(500);
    await p.getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
  };
  return { ctx, p, errs, go };
}
const pick = async (p, sel, label) => { await p.locator(sel).click(); await wait(250); await p.locator('[role=listbox] [role=option]', { hasText: label }).first().click(); await wait(350); };
(async () => {
  const b = await chromium.launch();
  {
    const { ctx, p, errs, go } = await open(b, 'gsp-team', 1440);
    await go('Inbox'); await wait(900);
    // the categories come from the mailbox's settings: GSP's ten, plus All and No category yet
    await p.locator('#mb-topic').click(); await wait(250);
    const opts = await p.locator('[role=listbox] [role=option]').allInnerTexts();
    ok(opts.length === 12 && /Offer/.test(opts.join()) && /Invoice \/ remittance/.test(opts.join()) && /No category yet/.test(opts.join()), `Category filter: All, the 10 categories and No category yet (${opts.length})`);
    await p.keyboard.press('Escape'); await wait(200);
    // a linked mail: the facts block with its category and application
    const row = p.locator('.mbx__row', { hasText: 'Conditional offer' }).first();
    await row.click(); await wait(600);
    ok(await p.locator('.mbx__facts').isVisible(), 'a mail shows its Category and Application');
    const hint = p.locator('.mbx__hint');
    ok((await hint.count()) === 1 && /Offer/.test(await hint.innerText()), 'GSP Assist suggests Offer from the mail’s words');
    await hint.click(); await wait(500);
    ok((await p.locator('.mbx__row.is-on .mbx__tag--topic', { hasText: 'Offer' }).count()) === 1, 'the suggestion, used, tags the mail Offer in the list');
    ok(/Freddy|you|,/.test(await p.locator('.mbx__fact-by').innerText()), 'who set the category and when');
    await pick(p, '#mb-topic', 'Offer');
    const offers = await p.locator('.mbx__row').count();
    ok(offers >= 1 && (await p.locator('.mbx__row .mbx__tag--topic', { hasText: 'Offer' }).count()) === offers, `filtering by Offer lists only Offer mail (${offers})`);
    await pick(p, '#mb-topic', 'All categories');
    // linking a second application (a group invoice): two chips, and the list says +1
    await p.locator('.mbx__row', { hasText: 'Conditional offer' }).first().click(); await wait(500);
    const first = (await p.locator('.mbx__appchip-id').first().innerText()).trim();
    await p.locator('.mbx__linkmore button').first().click(); await wait(300);
    const other = (await p.locator('.imp__panel .imp__opt').nth(0).innerText()).trim();
    await p.locator('.imp__panel .imp__opt').nth(0).click(); await wait(300);
    await p.locator('.imp__panel').getByRole('button', { name: 'Done' }).click().catch(() => {}); await wait(400);
    const chips = await p.locator('.mbx__appchip-id').allInnerTexts();
    const second = other.split(' · ')[0];
    ok(chips.length === 2 && chips.includes(first) && chips.includes(second), `linked to two applications (${chips.join(', ')})`);
    ok((await p.locator('.mbx__row.is-on .mbx__more', { hasText: '+1' }).count()) === 1, 'the list row shows the second as +1');
    // Reply all is offered on a received mail, and opens Reply all
    const ra = p.getByRole('button', { name: 'Reply all' });
    ok((await ra.count()) === 1, 'Reply all is on the mail');
    await ra.click(); await wait(500);
    ok(/Reply all/.test(await p.locator('.mbx__pane').innerText()), 'Reply all opens the reply to everyone');
    await p.getByRole('button', { name: /Discard|Cancel/ }).first().click().catch(() => {}); await wait(400);
    // the mail shows on the second application, under Mail
    await p.locator('.mbx__row', { hasText: 'Conditional offer' }).first().click(); await wait(500);
    await p.locator('.mbx__appchip', { hasText: second }).locator('.mbx__appchip-open').click(); await wait(1200);
    const mailTab = p.locator('[role=tab]', { hasText: /^Mail/ }).first();
    if (await mailTab.count()) { await mailTab.click(); await wait(600); }
    const lm = p.locator('.lmail');
    const lmText = (await lm.count()) ? await lm.first().innerText() : '';
    ok((await lm.count()) === 1 && /Also GSP-/.test(lmText) && /\bOffer\b/.test(lmText), `${second}’s Mail shows the linked mail with its category (${await lm.count()}: ${lmText.replace(/\s+/g, ' ').slice(0, 160)})`);
    await p.locator('.lmail__row').first().click(); await wait(300);
    ok(await p.locator('.lmail__body').isVisible(), 'it opens to read');
    // unlinking: back to one
    await go('Inbox'); await wait(800);
    await p.locator('.mbx__row', { hasText: 'Conditional offer' }).first().click(); await wait(500);
    await p.locator('.mbx__appchip', { hasText: second }).locator('.mbx__appchip-x').click(); await wait(500);
    ok((await p.locator('.mbx__appchip').count()) === 1, 'unlinking one leaves the other');
    // a mail GSP couldn't place: link it to two at once
    await pick(p, '#mb-cat', 'Not linked');
    const n0 = await p.locator('.mbx__row').count();
    await p.locator('.mbx__row').first().click(); await wait(500);
    await p.locator('.mbx__nudge').getByRole('button', { name: 'Link', exact: true }).click(); await wait(300);
    ok((await p.locator('.mbx__nudge .field__msg--error').count()) === 1, 'Link with nothing chosen says so');
    await p.locator('.mbx__nudge-row').first().locator('button').first().click(); await wait(300);
    await p.locator('.imp__panel .imp__opt').nth(0).click(); await p.locator('.imp__panel .imp__opt').nth(1).click(); await wait(200);
    await p.locator('.imp__panel').getByRole('button', { name: 'Done' }).click(); await wait(200);
    await p.locator('.mbx__nudge').getByRole('button', { name: 'Link', exact: true }).click(); await wait(600);
    ok((await p.locator('.mbx__row').count()) === n0 - 1, 'it leaves Not linked');
    await pick(p, '#mb-cat', 'Linked to an application');
    ok((await p.locator('.mbx__row .mbx__more', { hasText: '+1' }).count()) >= 1, 'and is linked to two');
    // Applications › Download: the column picker and preview
    await go('Applications'); await wait(900);
    // the application opened from the mail stays open; the menu item again goes back to the list
    if (!(await p.getByRole('button', { name: 'Download', exact: true }).count())) { await go('Applications'); await wait(900); }
    await p.getByRole('button', { name: 'Download', exact: true }).click(); await wait(700);
    const sheet = p.locator('.xsheet');
    ok(await sheet.isVisible(), 'Download opens the column picker');
    const ticked = await sheet.locator('.xsheet__opt.is-on').count();
    const heads = await sheet.locator('.xsheet__table th').allInnerTexts();
    ok(ticked === 11 && heads.length === 11 && heads[0] === 'Application', `the list’s own 11 columns start ticked, and the preview has them (${ticked}, ${heads.length})`);
    ok((await sheet.locator('.xsheet__table tbody tr').count()) === 5, 'the preview shows the first 5 rows');
    await sheet.locator('.xsheet__group', { hasText: 'Fees and dates' }).locator('.xsheet__gall').click(); await wait(300);
    const heads2 = await sheet.locator('.xsheet__table th').allInnerTexts();
    ok(heads2.includes('Scholarship') && heads2.includes('Material fee') && heads2.includes('Census dates'), 'Select all in Fees and dates adds them to the preview');
    await sheet.locator('.xsheet__find input').fill('nationality'); await wait(200);
    ok((await sheet.locator('.xsheet__opt').count()) === 1, 'Find a column narrows the list');
    await sheet.locator('.xsheet__find input').fill(''); await wait(200);
    const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), sheet.getByRole('button', { name: 'Download CSV' }).click()]);
    const fs = require('fs'); const path = await dl.path(); const text = fs.readFileSync(path, 'utf8').replace(/^﻿/, '');
    const head = text.split('\r\n')[0];
    ok(/^"Application","Started"/.test(head) && /"Scholarship"/.test(head) && head.split('","').length === heads2.length, `the file has the picked columns in the preview’s order (${head.split('","').length})`);
    await wait(900);
    ok(!(await p.locator('.xsheet').isVisible().catch(() => false)), 'the sheet closes after downloading');
    // remembered next time
    await p.getByRole('button', { name: 'Download', exact: true }).click(); await wait(600);
    ok((await p.locator('.xsheet .xsheet__opt.is-on').count()) === heads2.length, 'the choice is remembered');
    await p.locator('.xsheet').getByRole('button', { name: 'Cancel' }).click(); await wait(300);
    ok(errs.length === 0, 'no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  {
    // GSP · Finance: the commission inbox has the same categories, and its Applications list exports the same way
    const { ctx, p, errs, go } = await open(b, 'gsp-finance', 1440);
    await go('Inbox'); await wait(900);
    ok((await p.locator('#mb-topic').count()) === 1, 'Finance’s inbox has the Category filter');
    await p.locator('.mbx__row').first().click(); await wait(500);
    ok(await p.locator('.mbx__facts').isVisible(), 'and a mail shows its Category');
    // S18 (QA round 3): the suggestion weighs the subject's words, and says which words
    await p.locator('.mbx__row', { hasText: 'Commission claim for a July enrolment' }).first().click(); await wait(600);
    const hint = await p.locator('.mbx__hint').innerText();
    ok(/Commission inquiry/.test(hint) && /claim/.test(hint) && /subject/.test(hint), `S18 a commission claim looks like Commission inquiry, from its words (${hint.replace(/\s+/g, ' ')})`);
    // link it (the student's application at Capital Career Abroad, now on GSP's side) and find it on the application
    await p.locator('.mbx__nudge-row').first().locator('button').first().click(); await wait(300);
    const srch = p.locator('.imp__panel .imp__search input');
    if (await srch.count()) { await srch.fill('GSP-23615'); await wait(300); }
    await p.locator('.imp__panel .imp__opt', { hasText: 'GSP-23615' }).first().click(); await wait(200);
    await p.locator('.imp__panel').getByRole('button', { name: 'Done' }).click(); await wait(200);
    await p.locator('.mbx__nudge').getByRole('button', { name: 'Link', exact: true }).click(); await wait(800);
    await p.locator('.mbx__appchip', { hasText: 'GSP-23615' }).locator('.mbx__appchip-open').click(); await wait(1500);
    const tabs = (await p.locator('.atabs [role=tab]').allInnerTexts()).map((x) => x.trim());
    ok(tabs.some((t) => /^Mail/.test(t)), `S18 Finance has Mail on an application (${tabs.join(', ')})`);
    await p.locator('.atabs [role=tab]', { hasText: /^Mail/ }).first().click(); await wait(700);
    const card = await p.locator('#apanel').innerText();
    ok(/Commission claim for a July enrolment/.test(card) && /From GSP’s inboxes, linked to this application/.test(card), 'S18 …showing the mail Finance linked, from GSP’s inboxes');
    ok(!(await p.locator('#apanel .gmail__empty').count()) && !(await p.locator('#apanel').getByRole('button', { name: 'New mail' }).count()), 'S18 …with no university mail desk to write from');
    if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}-fin-mail-1440.png` });
    // the link is on the mail, so GSP · Admissions sees it on the same application
    await p.locator('.proto__rolebtn').click(); await wait(500);
    await p.locator('.proto__role', { hasText: 'GSP · Admissions' }).first().click(); await wait(3500);
    await go('Applications'); await wait(1200);
    await p.getByText('GSP-23615', { exact: true }).first().click(); await wait(1200);
    await p.locator('.atabs [role=tab]', { hasText: /^Mail/ }).first().click(); await wait(700);
    ok(/Commission claim for a July enrolment/.test(await p.locator('#apanel').innerText()), 'S18 GSP · Admissions sees the mail Finance linked, on the application');
    const pad = await p.evaluate(() => { const c = document.querySelector('#apanel .gmail'); const l = document.querySelector('#apanel .lmail'); if (!c || !l) return -1; return l.getBoundingClientRect().left - c.getBoundingClientRect().left; });
    ok(pad >= 12, `S18 the linked mail sits inside the card's padding (${Math.round(pad)}px)`);
    ok(!(await p.locator('#apanel .gmail__empty').count()) && /With Flinders University/.test(await p.locator('#apanel .gmail__part').innerText()), 'S18 below it, the university’s own mail is its own part');
    if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}-adm-mail-1440.png` });
    // an application with linked mail and none from the university yet: one quiet line, not a second empty state
    await go('Applications'); await wait(1000);
    await p.getByText('GSP-24055', { exact: true }).first().click(); await wait(1200);
    await p.locator('.atabs [role=tab]', { hasText: /^Mail/ }).first().click(); await wait(700);
    if (await p.locator('#apanel .lmail').count()) ok(!(await p.locator('#apanel .gmail__empty').count()) && (await p.locator('#apanel .gmail__none').count()) === 1, 'S18 GSP-24055: linked mail, then one line that the university hasn’t written yet');
    if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}-adm-mail2-1440.png` });
    await go('Applications'); await wait(900);
    if (!(await p.getByRole('button', { name: 'Download', exact: true }).count())) { await go('Applications'); await wait(900); }
    await p.getByRole('button', { name: 'Download', exact: true }).click(); await wait(700);
    ok(await p.locator('.xsheet').isVisible(), 'Applications › Download opens the picker');
    ok(errs.length === 0, 'Finance: no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  {
    const { ctx, p, errs, go } = await open(b, 'gsp-team', 390);
    const over = () => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    await go('Inbox'); await wait(900);
    await p.locator('.mbx__row').first().click(); await wait(600);
    ok(await p.locator('.mbx__facts').isVisible(), '390px: a mail shows its Category');
    ok((await over()) <= 1, `390px: no sideways scroll on a mail (${await over()})`);
    await go('Applications'); await wait(900);
    await p.getByRole('button', { name: 'Download', exact: true }).click(); await wait(700);
    const sw = await p.evaluate(() => { const s = document.querySelector('.xsheet'); const r = s.getBoundingClientRect(); return [...s.querySelectorAll('*')].filter((e) => { if (e.closest('.xsheet__scroll')) return false; const q = e.getBoundingClientRect(); return q.width > 0 && q.right > r.right + 1; }).length; });
    ok(sw === 0, `390px: the picker fits the screen; only the preview scrolls sideways (${sw})`);
    ok(await p.getByRole('button', { name: 'Download CSV' }).isVisible(), '390px: Download CSV stays in reach');
    ok(errs.length === 0, '390px: no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  await b.close();
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
